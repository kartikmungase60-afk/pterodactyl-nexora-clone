<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. See LICENSE.txt.
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;
use Throwable;

/**
 * 1.8.30 Discord Bot addon (Theme Editor -> Addons -> Discord Bot): the panel's own Discord bot.
 *
 * How it fits together:
 *   - The bot is a small Node.js program in <panel>/nexora-bot/bot.mjs (no npm packages, Node 22 is needed for the
 *     panel build anyway). It holds the connection to Discord (the bot is "online") and passes every slash command,
 *     button and autocomplete to the panel. The panel decides everything (who may do what) and answers; the bot only
 *     delivers. It runs as the "nexora-bot" systemd service (set up by the installer) or, without the service, the
 *     panel cron starts it by itself (Auto Start).
 *   - The bot and the panel talk over /api/nexora-bot/* with a key from storage/nexora/discord-bot.key, a file only
 *     the panel user can read. The bot token never leaves the panel database except to the bot.
 *   - Users link their Discord account on Account -> Overview (a code for /link) or with /link in Discord (a button
 *     that opens the panel). Every action is checked against the panel permissions of the linked account: the owner,
 *     subusers with the right permission, roles with server permissions, and administrators.
 *   - Status boards: a message in a Discord channel that shows a server live (/statusboard add), refreshed by the bot.
 *   - Watchdog alerts (crash, freeze, back online...) can arrive as direct messages.
 */
final class DiscordBot
{
    public const string LINKS = 'nexora_discord_links';

    public const string BOARDS = 'nexora_discord_boards';

    public const string OUTBOX = 'nexora_discord_outbox';

    /** Protocol version between the panel and bot.mjs. */
    public const int PROTOCOL = 1;

    /** Permissions the invite link asks for: View Channels, Send Messages, Embed Links, Attach Files, Read Message History. */
    public const int INVITE_PERMISSIONS = 1024 | 2048 | 16384 | 32768 | 65536;

    private const string BEAT = 'nexora:dbot:beat';

    private const string APP = 'nexora:dbot:app';

    private const string RESTART = 'nexora:dbot:restart';

    public const string SERVICE_FILE = '/etc/systemd/system/nexora-bot.service';

    /* ------------------------------------------------------------------ settings */

    public static function settings(): NexoraSettings
    {
        return app(NexoraSettings::class);
    }

    public static function get(string $key, string $default = ''): string
    {
        return (string) (self::settings()->all()[$key] ?? $default);
    }

    public static function on(string $key, bool $default = false): bool
    {
        return (self::settings()->all()[$key] ?? ($default ? '1' : '0')) === '1';
    }

    public static function enabled(): bool
    {
        return self::on('dbot_enabled');
    }

    public static function token(): string
    {
        return trim(self::get('dbot_client_secret'));
    }

    /** Ready to run: switched on and a token saved. */
    public static function ready(): bool
    {
        return self::enabled() && self::token() !== '';
    }

    /** Embed colour: the setting, else the theme's primary colour. */
    public static function color(): int
    {
        $hex = self::on('dbot_color_custom') ? self::get('dbot_color') : self::get('color_primary', '#4a63ff');
        if (! preg_match('/^#[0-9a-f]{6}$/i', $hex)) {
            $hex = '#4a63ff';
        }

        return (int) hexdec(substr($hex, 1));
    }

    public static function brand(): string
    {
        try {
            $name = MailTemplates::brandName();
        } catch (Throwable) {
            $name = '';
        }

        return $name !== '' ? $name : (string) config('app.name', 'Pterodactyl');
    }

    public static function panelUrl(string $path = ''): string
    {
        return rtrim((string) config('app.url'), '/') . $path;
    }

    /** A picture of the panel (logo) as a full URL, for embeds. '' when it is not public. */
    public static function logoUrl(): string
    {
        $logo = self::get('logo_dark');
        if ($logo === '') {
            $logo = '/nexora/logo.png';
        }
        if (str_starts_with($logo, '/')) {
            $logo = self::panelUrl($logo);
        }

        return str_starts_with($logo, 'https://') ? $logo : '';
    }

    /* ------------------------------------------------------------------ the key between panel and bot */

    public static function keyPath(): string
    {
        return storage_path('nexora/discord-bot.key');
    }

    /** The shared key; made on first use (only the panel user can read the file). */
    public static function key(): string
    {
        $path = self::keyPath();
        $key = is_file($path) ? trim((string) @file_get_contents($path)) : '';
        if (strlen($key) >= 32) {
            return $key;
        }
        $key = Str::random(64);
        try {
            if (! is_dir(dirname($path))) {
                @mkdir(dirname($path), 0750, true);
            }
            file_put_contents($path, $key . "\n", LOCK_EX);
            @chmod($path, 0640);
            self::giveToPanelUser($path);
        } catch (Throwable $e) {
            Log::warning('Nexora Discord bot: could not write ' . $path . ': ' . $e->getMessage());
        }

        return $key;
    }

    /** Is this request from the bot? */
    public static function fromBot(Request $request): bool
    {
        $sent = (string) $request->header('X-Nexora-Bot-Key', '');

        return $sent !== '' && hash_equals(self::key(), $sent);
    }

    /** Files made by the cron (root) belong to the panel user, so the bot (running as that user) can read them. */
    private static function giveToPanelUser(string $path): void
    {
        if (! function_exists('posix_geteuid') || posix_geteuid() !== 0) {
            return;
        }
        $owner = @fileowner(base_path('artisan'));
        $group = @filegroup(base_path('artisan'));
        if (is_int($owner) && $owner > 0) {
            @chown($path, $owner);
            @chown(dirname($path), $owner);
        }
        if (is_int($group) && $group > 0) {
            @chgrp($path, $group);
            @chgrp(dirname($path), $group);
        }
    }

    /* ------------------------------------------------------------------ bot state */

    /** @param array<string, mixed> $data */
    public static function heartbeat(array $data): void
    {
        $beat = [
            'at' => time(),
            'status' => in_array($data['status'] ?? '', ['online', 'connecting', 'idle', 'error', 'disabled'], true) ? $data['status'] : 'online',
            'error' => mb_substr((string) ($data['error'] ?? ''), 0, 300),
            'user' => is_array($data['user'] ?? null) ? array_intersect_key($data['user'], array_flip(['id', 'username', 'avatar'])) : null,
            'guilds' => max(0, (int) ($data['guilds'] ?? 0)),
            'ping' => max(0, (int) ($data['ping'] ?? 0)),
            'version' => mb_substr((string) ($data['version'] ?? ''), 0, 20),
            'pid' => max(0, (int) ($data['pid'] ?? 0)),
            'spawned' => (bool) ($data['spawned'] ?? false),
            'since' => max(0, (int) ($data['since'] ?? 0)),
        ];
        try {
            Cache::put(self::BEAT, $beat, 3600);
            $app = (string) ($data['application_id'] ?? '');
            if (preg_match('/^\d{15,22}$/', $app)) {
                Cache::forever(self::APP, $app);
            }
        } catch (Throwable) {
            // no cache: the status is unknown
        }
    }

    /** @return array<string, mixed> what the bot reported last, with "online" (reported in the last 90 seconds) */
    public static function state(): array
    {
        try {
            $beat = Cache::get(self::BEAT);
        } catch (Throwable) {
            $beat = null;
        }
        $beat = is_array($beat) ? $beat : [];
        $fresh = (int) ($beat['at'] ?? 0) > time() - 90;

        return $beat + ['online' => $fresh && ($beat['status'] ?? '') === 'online', 'running' => $fresh, 'at' => 0];
    }

    public static function applicationId(): string
    {
        try {
            return (string) (Cache::get(self::APP) ?? '');
        } catch (Throwable) {
            return '';
        }
    }

    public static function inviteUrl(?string $app = null): string
    {
        $app ??= self::applicationId();
        if ($app === '') {
            return '';
        }

        return 'https://discord.com/oauth2/authorize?' . http_build_query([
            'client_id' => $app,
            'scope' => 'bot applications.commands',
            'permissions' => (string) self::INVITE_PERMISSIONS,
        ], '', '&', PHP_QUERY_RFC3986);
    }

    /** Asks the bot to reconnect (new token, new presence...). It sees it within 30 seconds. */
    public static function requestRestart(): void
    {
        try {
            Cache::forever(self::RESTART, time());
        } catch (Throwable) {
            // ignore
        }
    }

    public static function restartMark(): int
    {
        try {
            return (int) (Cache::get(self::RESTART) ?? 0);
        } catch (Throwable) {
            return 0;
        }
    }

    /**
     * Checks a bot token with Discord: who is the bot and which application.
     *
     * @return array{ok: bool, message: string, app?: string, name?: string}
     */
    public static function checkToken(string $token): array
    {
        $token = trim($token);
        if ($token === '' || ! preg_match('/^[A-Za-z0-9_\-.]{50,100}$/', $token)) {
            return ['ok' => false, 'message' => 'That does not look like a bot token. Copy it from Discord Developer Portal -> your application -> Bot -> Reset Token.'];
        }
        try {
            $me = Http::withHeaders(['Authorization' => 'Bot ' . $token])->acceptJson()->timeout(8)->get('https://discord.com/api/v10/users/@me');
            if ($me->status() === 401) {
                return ['ok' => false, 'message' => 'Discord does not accept this token (401). Reset the token in the Developer Portal and paste the new one.'];
            }
            $me->throw();
            $app = Http::withHeaders(['Authorization' => 'Bot ' . $token])->acceptJson()->timeout(8)->get('https://discord.com/api/v10/applications/@me');
            $appId = (string) ($app->json('id') ?? $me->json('id') ?? '');
        } catch (Throwable $e) {
            return ['ok' => false, 'message' => 'Discord could not be reached: ' . $e->getMessage()];
        }
        if ($appId !== '') {
            try {
                Cache::forever(self::APP, $appId);
            } catch (Throwable) {
            }
        }
        $name = (string) ($me->json('username') ?? 'bot');

        return ['ok' => true, 'message' => 'Token works: the bot is ' . $name . ' (application ' . $appId . ').', 'app' => $appId, 'name' => $name];
    }

    /* ------------------------------------------------------------------ starting the bot without the service */

    /**
     * Every minute from the panel cron: starts bot.mjs when the addon is on, the bot is not running and there is no
     * systemd service (that one keeps the bot running by itself). Off with Theme Editor -> Discord Bot -> Auto Start.
     */
    public static function supervise(): void
    {
        try {
            if (! self::ready() || ! self::on('dbot_autostart', true) || self::state()['running']) {
                return;
            }
            if (is_file(self::SERVICE_FILE)) {
                return;
            }
            $script = base_path('nexora-bot/bot.mjs');
            if (! is_file($script) || ! function_exists('proc_open')) {
                return;
            }
            $pidFile = storage_path('nexora/discord-bot.pid');
            $pid = is_file($pidFile) ? (int) trim((string) @file_get_contents($pidFile)) : 0;
            if ($pid > 0 && is_dir('/proc/' . $pid) && str_contains((string) @file_get_contents('/proc/' . $pid . '/cmdline'), 'bot.mjs')) {
                return;
            }
            // Not more than once in 3 minutes (a bot that stops right away is not started in a loop).
            if (! Cache::add('nexora:dbot:spawn', time(), 180)) {
                return;
            }
            $node = self::nodeBinary();
            if ($node === '') {
                Log::warning('Nexora Discord bot: Node.js was not found, the bot can not be started. Install Node.js 22 or set up the nexora-bot service.');

                return;
            }
            self::key();
            $log = storage_path('logs/nexora-bot.log');
            $inner = sprintf('cd %s && nohup %s %s --spawned >> %s 2>&1 & echo $!', escapeshellarg(base_path()), escapeshellarg($node), escapeshellarg($script), escapeshellarg($log));
            $cmd = ['/bin/sh', '-c', $inner];
            // The cron of the panel runs as root: the bot runs as the panel user, never as root.
            if (function_exists('posix_geteuid') && posix_geteuid() === 0 && function_exists('posix_getpwuid')) {
                $owner = @fileowner(base_path('artisan'));
                $user = is_int($owner) && $owner > 0 ? (posix_getpwuid($owner)['name'] ?? '') : '';
                if ($user === '') {
                    Log::warning('Nexora Discord bot: the panel folder belongs to root, the bot is not started as root. Set up the nexora-bot service instead.');

                    return;
                }
                $cmd = is_executable('/usr/sbin/runuser') || is_executable('/sbin/runuser')
                    ? [is_executable('/usr/sbin/runuser') ? '/usr/sbin/runuser' : '/sbin/runuser', '-u', $user, '--', '/bin/sh', '-c', $inner]
                    : ['su', '-s', '/bin/sh', $user, '-c', $inner];
            }
            $proc = proc_open($cmd, [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
            if (! is_resource($proc)) {
                return;
            }
            $out = trim((string) stream_get_contents($pipes[1]));
            fclose($pipes[1]);
            fclose($pipes[2]);
            proc_close($proc);
            if (ctype_digit($out)) {
                @file_put_contents($pidFile, $out);
                self::giveToPanelUser($pidFile);
                Log::info('Nexora Discord bot started (pid ' . $out . ').');
            }
        } catch (Throwable $e) {
            Log::warning('Nexora Discord bot: start failed: ' . $e->getMessage());
        }
    }

    public static function nodeBinary(): string
    {
        foreach (['/usr/bin/node', '/usr/local/bin/node', '/opt/node22/bin/node', '/snap/bin/node'] as $path) {
            if (is_executable($path)) {
                return $path;
            }
        }
        if (function_exists('shell_exec')) {
            $found = trim((string) @shell_exec('command -v node 2>/dev/null'));
            if ($found !== '' && is_executable($found)) {
                return $found;
            }
        }

        return '';
    }

    /* ------------------------------------------------------------------ linked accounts */

    /** The panel user of a Discord account (also linked automatically through "Continue with Discord"). */
    public static function userFor(string $discordId, array $discordUser = []): ?User
    {
        if (! preg_match('/^\d{15,22}$/', $discordId)) {
            return null;
        }
        try {
            $link = DB::table(self::LINKS)->where('discord_id', $discordId)->first();
        } catch (Throwable) {
            return null;
        }
        if ($link === null && self::on('dbot_social_link', true)) {
            try {
                $social = DB::table('nexora_social_accounts')->where('provider', 'discord')->where('provider_id', $discordId)->value('user_id');
            } catch (Throwable) {
                $social = null;
            }
            if ($social !== null && ! DB::table(self::LINKS)->where('user_id', (int) $social)->exists()) {
                self::link((int) $social, $discordId, $discordUser, 'social');
                $link = DB::table(self::LINKS)->where('discord_id', $discordId)->first();
            }
        }
        if ($link === null) {
            return null;
        }
        $user = User::query()->find((int) $link->user_id);
        if (! $user instanceof User) {
            DB::table(self::LINKS)->where('id', $link->id)->delete();

            return null;
        }
        try {
            // Keep the name / picture fresh and remember when it was used (at most once a minute).
            if ($discordUser !== [] && ($link->last_used_at === null || strtotime((string) $link->last_used_at) < time() - 60)) {
                DB::table(self::LINKS)->where('id', $link->id)->update([
                    'discord_name' => self::discordName($discordUser) ?: (string) $link->discord_name,
                    'discord_avatar' => self::avatarUrl($discordUser) ?: (string) $link->discord_avatar,
                    'last_used_at' => now(),
                ]);
            }
        } catch (Throwable) {
        }

        return $user;
    }

    public static function linkOf(int $userId): ?object
    {
        try {
            return DB::table(self::LINKS)->where('user_id', $userId)->first();
        } catch (Throwable) {
            return null;
        }
    }

    /** @param array<string, mixed> $discordUser */
    public static function link(int $userId, string $discordId, array $discordUser, string $via): void
    {
        DB::transaction(static function () use ($userId, $discordId, $discordUser, $via): void {
            DB::table(self::LINKS)->where('user_id', $userId)->orWhere('discord_id', $discordId)->delete();
            DB::table(self::LINKS)->insert([
                'user_id' => $userId,
                'discord_id' => $discordId,
                'discord_name' => self::discordName($discordUser),
                'discord_avatar' => self::avatarUrl($discordUser),
                'via' => $via,
                'dm_alerts' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        });
        try {
            if (class_exists(\Pterodactyl\Facades\Activity::class)) {
                $user = User::query()->find($userId);
                if ($user instanceof User) {
                    \Pterodactyl\Facades\Activity::event('user:nexora.discord-link')->subject($user)->property(['discord' => self::discordName($discordUser), 'via' => $via])->log();
                }
            }
        } catch (Throwable) {
        }
    }

    public static function unlink(int $userId): void
    {
        DB::table(self::LINKS)->where('user_id', $userId)->delete();
        DB::table(self::BOARDS)->where('user_id', $userId)->delete();
    }

    /** @param array<string, mixed> $u */
    public static function discordName(array $u): string
    {
        $name = (string) ($u['global_name'] ?? '') !== '' ? (string) $u['global_name'] : (string) ($u['username'] ?? '');

        return mb_substr($name, 0, 100);
    }

    /** @param array<string, mixed> $u */
    public static function avatarUrl(array $u): string
    {
        $id = (string) ($u['id'] ?? '');
        $hash = (string) ($u['avatar'] ?? '');
        if (! preg_match('/^\d{15,22}$/', $id)) {
            return '';
        }
        if ($hash !== '' && preg_match('/^(a_)?[a-f0-9]{32}$/', $hash)) {
            return 'https://cdn.discordapp.com/avatars/' . $id . '/' . $hash . '.png?size=128';
        }

        return 'https://cdn.discordapp.com/embed/avatars/' . ((int) substr($id, -3) % 6) . '.png';
    }

    /** A code for "/link code:" (Account -> Overview). Valid 10 minutes; a new code replaces the old one. */
    public static function newCode(int $userId): string
    {
        $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        $code = '';
        for ($i = 0; $i < 8; $i++) {
            $code .= $alphabet[random_int(0, strlen($alphabet) - 1)];
        }
        $code = substr($code, 0, 4) . '-' . substr($code, 4);
        $old = Cache::get('nexora:dbot:code-of:' . $userId);
        if (is_string($old)) {
            Cache::forget('nexora:dbot:code:' . $old);
        }
        Cache::put('nexora:dbot:code:' . $code, $userId, 600);
        Cache::put('nexora:dbot:code-of:' . $userId, $code, 600);

        return $code;
    }

    /** Uses a code typed in Discord: the user id it was made for, null when wrong or expired. */
    public static function useCode(string $code): ?int
    {
        $code = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', $code) ?? '');
        if (strlen($code) !== 8) {
            return null;
        }
        $code = substr($code, 0, 4) . '-' . substr($code, 4);
        $userId = Cache::pull('nexora:dbot:code:' . $code);
        if (! is_int($userId) && ! (is_string($userId) && ctype_digit($userId))) {
            return null;
        }
        Cache::forget('nexora:dbot:code-of:' . $userId);

        return (int) $userId;
    }

    /**
     * "/link" without a code: a one-time link to the panel. The signed-in panel user confirms there.
     *
     * @param  array<string, mixed>  $discordUser
     */
    public static function webLink(array $discordUser): string
    {
        $token = Str::random(40);
        Cache::put('nexora:dbot:web:' . $token, [
            'id' => (string) ($discordUser['id'] ?? ''),
            'username' => (string) ($discordUser['username'] ?? ''),
            'global_name' => (string) ($discordUser['global_name'] ?? ''),
            'avatar' => (string) ($discordUser['avatar'] ?? ''),
        ], 600);

        return self::panelUrl('/account?discord_link=' . $token);
    }

    /** @return array<string, string>|null the Discord user behind a link token (not used up) */
    public static function peekWebLink(string $token): ?array
    {
        if (! preg_match('/^[A-Za-z0-9]{40}$/', $token)) {
            return null;
        }
        $data = Cache::get('nexora:dbot:web:' . $token);

        return is_array($data) && preg_match('/^\d{15,22}$/', (string) ($data['id'] ?? '')) ? $data : null;
    }

    public static function useWebLink(string $token): ?array
    {
        $data = self::peekWebLink($token);
        if ($data !== null) {
            Cache::forget('nexora:dbot:web:' . $token);
        }

        return $data;
    }

    /* ------------------------------------------------------------------ servers and permissions */

    /** May this user do $permission on the server? (owner, administrator, subuser or role) */
    public static function can(User $user, Server $server, string $permission): bool
    {
        if ($user->root_admin || (int) $server->owner_id === (int) $user->id) {
            return true;
        }
        $perms = \Pterodactyl\Http\Controllers\Nexora\DashboardController::permissionsFor((int) $user->id, (int) $server->id);
        if ($perms === null) {
            return false;
        }

        return $permission === '' || in_array('*', $perms, true) || in_array($permission, $perms, true);
    }

    /** A server the user can see, by short id, uuid or exact name. */
    public static function findServer(User $user, string $value): ?Server
    {
        $value = trim($value);
        if ($value === '') {
            return null;
        }
        $query = $user->root_admin && self::on('dbot_admin_all', true) ? Server::query() : $user->accessibleServers();
        $server = (clone $query)->where(static function ($q) use ($value): void {
            $q->where('servers.uuidShort', $value)->orWhere('servers.uuid', $value);
        })->first();
        if ($server === null) {
            $server = (clone $query)->where('servers.name', $value)->first();
        }
        if ($server instanceof Server && ! $user->root_admin && ! self::can($user, $server, '')) {
            return null;
        }

        return $server instanceof Server ? $server : null;
    }

    /**
     * Servers for the autocomplete of the "server" option (25 at most).
     *
     * @return list<array{name: string, value: string}>
     */
    public static function suggest(User $user, string $typed): array
    {
        $typed = trim($typed);
        $query = $user->root_admin && self::on('dbot_admin_all', true) && $typed !== '' ? Server::query() : $user->accessibleServers();
        if ($typed !== '') {
            $like = '%' . str_replace(['%', '_'], ['\\%', '\\_'], $typed) . '%';
            $query->where(static function ($q) use ($like): void {
                $q->where('servers.name', 'like', $like)->orWhere('servers.uuidShort', 'like', $like);
            });
        }
        if (method_exists(Server::class, 'allocation')) {
            $query->with('allocation');
        }
        $out = [];
        foreach ($query->orderBy('servers.name')->limit(25)->get() as $server) {
            $address = self::address($server);
            $label = (string) $server->name . ($address !== '' ? ' · ' . $address : '') . ' · ' . $server->uuidShort;
            $out[] = ['name' => mb_substr($label, 0, 100), 'value' => (string) $server->uuidShort];
        }

        return $out;
    }

    public static function address(Server $server): string
    {
        try {
            $a = $server->allocation;

            return $a === null ? '' : (($a->ip_alias ?: $a->ip) . ':' . $a->port);
        } catch (Throwable) {
            return '';
        }
    }

    /* ------------------------------------------------------------------ status boards */

    /** Boards the bot has to post or refresh now. @return list<array<string, mixed>> */
    public static function dueBoards(int $limit = 25): array
    {
        if (! self::on('dbot_cmd_boards', true)) {
            return [];
        }
        $every = max(30, min(600, (int) self::get('dbot_board_interval', '60')));
        try {
            $rows = DB::table(self::BOARDS)
                ->where(static function ($q) use ($every): void {
                    $q->whereNull('message_id')->orWhereNull('refreshed_at')->orWhere('refreshed_at', '<=', now()->subSeconds($every - 5));
                })
                ->orderByRaw('message_id IS NOT NULL')->orderBy('refreshed_at')
                ->limit($limit)->get();
        } catch (Throwable) {
            return [];
        }
        if ($rows->isEmpty()) {
            return [];
        }
        $servers = Server::query()->whereIn('id', $rows->pluck('server_id')->unique()->all())->get()->keyBy('id');
        $live = LiveStats::many($servers->values());
        $out = [];
        foreach ($rows as $row) {
            $server = $servers->get($row->server_id);
            if (! $server instanceof Server) {
                DB::table(self::BOARDS)->where('id', $row->id)->delete();

                continue;
            }
            $out[] = [
                'id' => (int) $row->id,
                'channel_id' => (string) $row->channel_id,
                'message_id' => $row->message_id !== null ? (string) $row->message_id : null,
                'payload' => DiscordBotCommands::boardMessage($server, $live[$server->uuid] ?? LiveStats::one($server)),
            ];
        }

        return $out;
    }

    /**
     * What the bot did with the boards: the new message id, refreshed, or gone (message / channel deleted, no access).
     *
     * @param  list<array<string, mixed>>  $reports
     */
    public static function boardReports(array $reports): void
    {
        foreach (array_slice($reports, 0, 100) as $r) {
            $id = (int) ($r['id'] ?? 0);
            if ($id <= 0) {
                continue;
            }
            if (! empty($r['gone'])) {
                DB::table(self::BOARDS)->where('id', $id)->delete();

                continue;
            }
            if (! empty($r['failed'])) {
                $failures = (int) DB::table(self::BOARDS)->where('id', $id)->value('failures') + 1;
                if ($failures >= 10) {
                    DB::table(self::BOARDS)->where('id', $id)->delete();
                } else {
                    DB::table(self::BOARDS)->where('id', $id)->update(['failures' => $failures, 'refreshed_at' => now()]);
                }

                continue;
            }
            $update = ['refreshed_at' => now(), 'failures' => 0, 'updated_at' => now()];
            $message = (string) ($r['message_id'] ?? '');
            if (preg_match('/^\d{15,22}$/', $message)) {
                $update['message_id'] = $message;
            }
            DB::table(self::BOARDS)->where('id', $id)->update($update);
        }
    }

    /* ------------------------------------------------------------------ outbox (direct messages) */

    /** @param array<string, mixed> $payload a Discord message (content / embeds / components) */
    public static function queue(string $kind, string $target, array $payload): void
    {
        try {
            DB::table(self::OUTBOX)->insert([
                'kind' => $kind,
                'target' => $target,
                'payload' => (string) json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
                'attempts' => 0,
                'available_at' => now(),
                'created_at' => now(),
            ]);
        } catch (Throwable) {
        }
    }

    /** @return list<array{id: int, kind: string, target: string, payload: array<string, mixed>}> */
    public static function outbox(int $limit = 20): array
    {
        try {
            // Old messages are not worth sending any more.
            DB::table(self::OUTBOX)->where('created_at', '<', now()->subHours(6))->delete();
            $rows = DB::table(self::OUTBOX)->where('available_at', '<=', now())->orderBy('id')->limit($limit)->get();
            if ($rows->isEmpty()) {
                return [];
            }
            // Handed to the bot: not again for 2 minutes unless it reports back.
            DB::table(self::OUTBOX)->whereIn('id', $rows->pluck('id')->all())->update(['available_at' => now()->addMinutes(2)]);
        } catch (Throwable) {
            return [];
        }
        $out = [];
        foreach ($rows as $row) {
            $payload = json_decode((string) $row->payload, true);
            if (is_array($payload)) {
                $out[] = ['id' => (int) $row->id, 'kind' => (string) $row->kind, 'target' => (string) $row->target, 'payload' => $payload];
            }
        }

        return $out;
    }

    /** @param list<array<string, mixed>> $reports */
    public static function outboxReports(array $reports): void
    {
        foreach (array_slice($reports, 0, 100) as $r) {
            $id = (int) ($r['id'] ?? 0);
            if ($id <= 0) {
                continue;
            }
            if (! empty($r['ok']) || ! empty($r['gone'])) {
                DB::table(self::OUTBOX)->where('id', $id)->delete();

                continue;
            }
            $attempts = (int) DB::table(self::OUTBOX)->where('id', $id)->value('attempts') + 1;
            if ($attempts >= 4) {
                DB::table(self::OUTBOX)->where('id', $id)->delete();
            } else {
                DB::table(self::OUTBOX)->where('id', $id)->update(['attempts' => $attempts, 'available_at' => now()->addMinutes($attempts * 2)]);
            }
        }
    }

    /**
     * Server Watchdog event -> a direct message to the owner and the subusers who linked Discord and want alerts.
     * Called from Watchdog::event(); never throws.
     */
    public static function alert(Server $server, string $type, string $message, ?int $duration = null): void
    {
        try {
            if (! self::ready() || ! self::on('dbot_dm_alerts', true) || ! in_array($type, ['crash', 'freeze', 'restart_failed', 'limit', 'recovered'], true)) {
                return;
            }
            $ids = [(int) $server->owner_id];
            foreach (DB::table('subusers')->where('server_id', $server->id)->get(['user_id', 'permissions']) as $sub) {
                $perms = is_array($sub->permissions) ? $sub->permissions : json_decode((string) $sub->permissions, true);
                if (is_array($perms) && (in_array('control.restart', $perms, true) || in_array('control.start', $perms, true))) {
                    $ids[] = (int) $sub->user_id;
                }
            }
            $links = DB::table(self::LINKS)->whereIn('user_id', array_unique($ids))->where('dm_alerts', true)->get();
            foreach ($links as $link) {
                self::queue('dm', (string) $link->discord_id, DiscordBotCommands::alertMessage($server, $type, $message, $duration));
            }
        } catch (Throwable) {
            // an alert must never break the watchdog
        }
    }

    /** Counts for the presence text ({servers}, {users}). @return array{servers: int, users: int} */
    public static function counts(): array
    {
        try {
            return Cache::remember('nexora:dbot:counts', 300, static fn (): array => [
                'servers' => (int) DB::table('servers')->count(),
                'users' => (int) DB::table('users')->count(),
            ]);
        } catch (Throwable) {
            return ['servers' => 0, 'users' => 0];
        }
    }

    /** Everything bot.mjs needs to run. @return array<string, mixed> */
    public static function botConfig(): array
    {
        $counts = self::counts();
        $text = strtr(self::get('dbot_activity_text', 'your servers · /help'), [
            '{servers}' => (string) $counts['servers'],
            '{users}' => (string) $counts['users'],
            '{brand}' => self::brand(),
        ]);

        return [
            'protocol' => self::PROTOCOL,
            'enabled' => self::ready(),
            'token' => self::ready() ? self::token() : '',
            'restart' => self::restartMark(),
            'presence' => [
                'status' => in_array(self::get('dbot_status', 'online'), ['online', 'idle', 'dnd'], true) ? self::get('dbot_status', 'online') : 'online',
                'type' => in_array(self::get('dbot_activity_type', '3'), ['0', '2', '3', '4', '5'], true) ? (int) self::get('dbot_activity_type', '3') : 3,
                'text' => mb_substr($text, 0, 120),
            ],
            'commands' => DiscordBotCommands::definitions(),
            'private' => self::on('dbot_private', true),
            'boards' => self::on('dbot_cmd_boards', true),
            'poll' => 15,
        ];
    }
}
