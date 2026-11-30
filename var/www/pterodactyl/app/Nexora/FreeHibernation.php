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
use Illuminate\Support\Facades\Log;
use Pterodactyl\Models\Server;
use Throwable;

/**
 * 1.8.32 Free Servers -> Hibernation: free Minecraft servers (Paper / Spigot / Purpur) only work while somebody plays.
 *
 * The panel keeps the Nexora Hibernate plugin (resources/nexora/minecraft/NexoraHibernate.jar) on every free server
 * of the chosen eggs:
 *   - put into plugins/ before every start from the panel and checked every few minutes (put back when it was
 *     deleted or replaced, also through SFTP); plugins/NexoraHibernate/config.properties holds the admin's messages
 *   - the file manager refuses to delete, rename, overwrite or move it
 *   - the plugin refuses PlugMan / ServerUtils commands that name it; a server that runs without it (disabled some
 *     other way, deleted before a start through SFTP) is restarted while nobody is online
 * The plugin hibernates the server after the idle minutes (worlds saved, chunks unloaded, almost no CPU), shows the
 * admin's message in the server list ("Server is currently hibernating" / "Powered by <host> · <domain>") and wakes
 * up when a player joins. It reports to plugins/NexoraHibernate/state.json.
 */
final class FreeHibernation
{
    public const string JAR = '/plugins/NexoraHibernate.jar';

    public const string DIR = '/plugins/NexoraHibernate';

    /** Servers looked at per minute (each check is a few small file reads on the node). */
    private const int CHECKS_PER_TICK = 30;

    public function __construct(private NexoraSettings $settings) {}

    public static function make(): self
    {
        return new self(app(NexoraSettings::class));
    }

    public function enabled(): bool
    {
        return $this->settings->bool('free_servers') && $this->settings->bool('free_hibernate');
    }

    /** @return list<int> eggs the admin picked; empty = every Free Servers egg that runs Bukkit plugins */
    public function eggIds(): array
    {
        return array_values(array_filter(array_map('intval', explode(',', $this->settings->get('free_hibernate_eggs')))));
    }

    /** Does hibernation apply to this server? (a free server of a chosen egg) */
    public function appliesTo(Server $server, ?WingsFiles $files = null): bool
    {
        if (! $this->enabled()) {
            return false;
        }
        try {
            if (! DB::table(FreeServers::TABLE)->where('server_id', $server->id)->exists()) {
                return false;
            }
        } catch (Throwable) {
            return false;
        }
        $eggs = $this->eggIds();
        if ($eggs !== []) {
            return in_array((int) $server->egg_id, $eggs, true);
        }
        // No eggs picked: every free server that runs Spigot / Paper / Purpur (remembered per server).
        $key = 'nexora:hib:bukkit:' . $server->id;
        $known = Cache::get($key);
        if (is_bool($known)) {
            return $known;
        }
        $bukkit = (new McPlayerIntel($files ?? new WingsFiles($server)))->bukkit();
        Cache::put($key, $bukkit, $bukkit ? 86400 : 600);

        return $bukkit;
    }

    /* ------------------------------------------------------------------ files */

    public static function jarBytes(): string
    {
        static $bytes = null;
        if ($bytes === null) {
            $path = base_path('resources/nexora/minecraft/NexoraHibernate.jar');
            $bytes = is_file($path) ? (string) file_get_contents($path) : '';
        }

        return $bytes;
    }

    /** config.properties from the Theme Editor (Free Servers -> Hibernation). */
    public function config(): string
    {
        $host = trim($this->settings->get('free_hibernate_host'));
        if ($host === '') {
            try {
                $host = MailTemplates::brandName();
            } catch (Throwable) {
                $host = '';
            }
            $host = $host !== '' ? $host : (string) config('app.name', 'our host');
        }
        $domain = trim($this->settings->get('free_hibernate_domain'));
        if ($domain === '') {
            $domain = (string) (parse_url((string) config('app.url'), PHP_URL_HOST) ?: '');
        }
        $vars = ['{host}' => $host, '{domain}' => $domain, '{minutes}' => (string) $this->idleMinutes()];
        $line = fn (string $key, string $default): string => strtr(str_replace(["\r", "\n"], ' ', $this->settings->get($key, $default)), $vars);
        $motd = $line('free_hibernate_motd1', '&e&lServer is currently hibernating') . '\n' . $line('free_hibernate_motd2', '&7Powered by &b{host} &8• &f{domain}');

        $props = [
            'idle-minutes' => (string) $this->idleMinutes(),
            'motd' => $motd,
            'wake-message' => $line('free_hibernate_wake', '&aThe server woke up. Have fun! &7Hosted by {host} ({domain})'),
            'console-message' => 'No players for {minutes} minutes: the server hibernates. It wakes up when a player joins. Free server by ' . $host . ' (' . $domain . ').',
            'blocked-message' => '&cHibernation is part of this free server and can not be disabled.',
        ];
        $out = "# Written by the panel (Free Servers -> Hibernation). Changes here are replaced.\n";
        foreach ($props as $k => $v) {
            $out .= $k . '=' . self::escape($v) . "\n";
        }

        return $out;
    }

    /** java.util.Properties value: non-ASCII as \uXXXX, keep our "\n" marker. */
    private static function escape(string $v): string
    {
        $out = '';
        foreach (mb_str_split($v) as $ch) {
            $code = mb_ord($ch);
            if ($ch === '\\') {
                $out .= '\\\\';
            } elseif ($code < 0x20) {
                continue;
            } elseif ($code > 0x7E) {
                if ($code > 0xFFFF) {
                    $code -= 0x10000;
                    $out .= sprintf('\\u%04x\\u%04x', 0xD800 + ($code >> 10), 0xDC00 + ($code & 0x3FF));
                } else {
                    $out .= sprintf('\\u%04x', $code);
                }
            } else {
                $out .= $ch;
            }
        }

        // the "\n" between the two MOTD lines becomes "\\n" here, which Properties reads back as "\n" (the plugin's line break)
        return $out;
    }

    public function idleMinutes(): int
    {
        $v = (int) $this->settings->get('free_hibernate_minutes', '5');

        return max(1, min(120, $v ?: 5));
    }

    /**
     * Puts the plugin and its config on the server when they are missing or different.
     *
     * @return array{jar: bool, config: bool} what was written
     */
    public function ensure(Server $server, ?WingsFiles $files = null): array
    {
        $files ??= new WingsFiles($server);
        $jar = self::jarBytes();
        $wrote = ['jar' => false, 'config' => false];
        if ($jar === '') {
            return $wrote;
        }
        $current = '';
        try {
            $current = $files->read(self::JAR, 5_000_000);
        } catch (Throwable) {
            $current = '';
        }
        if ($current === '' || ! hash_equals(sha1($jar), sha1($current))) {
            $files->write(self::JAR, $jar);
            $wrote['jar'] = true;
        }
        $config = $this->config();
        $old = '';
        try {
            $old = $files->read(self::DIR . '/config.properties', 200_000);
        } catch (Throwable) {
            $old = '';
        }
        if ($old !== $config) {
            $files->write(self::DIR . '/config.properties', $config);
            $wrote['config'] = true;
        }

        return $wrote;
    }

    /** state.json of the plugin, null without one. */
    public static function readState(WingsFiles $files): ?array
    {
        try {
            $raw = $files->read(self::DIR . '/state.json', 100_000);
        } catch (Throwable) {
            return null;
        }
        $json = $raw !== '' ? json_decode($raw, true) : null;

        return is_array($json) ? $json : null;
    }

    /** For the panel pages: on, hibernating now, since when (from the last check). @return array<string, mixed>|null */
    public function infoFor(int $serverId, int $eggId): ?array
    {
        if (! $this->enabled()) {
            return null;
        }
        $eggs = $this->eggIds();
        if ($eggs !== [] && ! in_array($eggId, $eggs, true)) {
            return null;
        }
        if ($eggs === [] && Cache::get('nexora:hib:bukkit:' . $serverId) === false) {
            return null;
        }
        $state = Cache::get('nexora:hib:state:' . $serverId);
        $fresh = is_array($state) && (int) ($state['time'] ?? 0) > (time() - 600) * 1000 && empty($state['disabled']);

        return [
            'on' => true,
            'minutes' => $this->idleMinutes(),
            'hibernating' => $fresh ? (bool) ($state['hibernating'] ?? false) : null,
            'since' => $fresh && ! empty($state['since']) ? gmdate('c', intdiv((int) $state['since'], 1000)) : null,
        ];
    }

    /* ------------------------------------------------------------------ before a start (FreeServerGuard) */

    /** Start / restart from the panel: the plugin is put in place first. Never stops the start. */
    public static function beforeStart(string $identifier): void
    {
        try {
            $self = self::make();
            if (! $self->enabled()) {
                return;
            }
            $server = Server::query()->where('uuidShort', $identifier)->orWhere('uuid', $identifier)->first();
            if (! $server instanceof Server) {
                return;
            }
            $files = new WingsFiles($server);
            if ($self->appliesTo($server, $files)) {
                $self->ensure($server, $files);
            }
        } catch (Throwable $e) {
            Log::info('Nexora hibernation: could not prepare ' . $identifier . ': ' . $e->getMessage());
        }
    }

    /**
     * File manager requests that would delete, move, rename or overwrite the plugin of a hibernating free server.
     * Returns the reason, null when the request is fine. Administrators may do it.
     */
    public static function blockedFileRequest(Request $request): ?string
    {
        $path = trim($request->path(), '/');
        if (! $request->isMethod('post') || ! preg_match('#^api/client/servers/([A-Za-z0-9-]{8,36})/files/(delete|rename|write|chmod|decompress|pull|copy|create-folder)$#', $path, $m)) {
            return null;
        }
        try {
            $self = self::make();
            if (! $self->enabled() || (bool) $request->user()?->root_admin) {
                return null;
            }
            $server = Server::query()->where('uuidShort', $m[1])->orWhere('uuid', $m[1])->first();
            if (! $server instanceof Server || ! DB::table(FreeServers::TABLE)->where('server_id', $server->id)->exists()) {
                return null;
            }
            $touched = [];
            $root = (string) $request->input('root', '/');
            switch ($m[2]) {
                case 'delete':
                case 'chmod':
                    foreach ((array) $request->input('files', []) as $f) {
                        $touched[] = $root . '/' . (is_array($f) ? (string) ($f['file'] ?? '') : (string) $f);
                    }
                    break;
                case 'rename':
                    foreach ((array) $request->input('files', []) as $f) {
                        if (is_array($f)) {
                            $touched[] = $root . '/' . (string) ($f['from'] ?? '');
                            $touched[] = $root . '/' . (string) ($f['to'] ?? '');
                        }
                    }
                    break;
                case 'write':
                    $touched[] = (string) $request->query('file', '');
                    break;
                case 'decompress':
                    $touched[] = $root . '/' . (string) $request->input('file', '');
                    $touched[] = $root . '/plugins/NexoraHibernate.jar'; // an archive could contain it
                    break;
                case 'pull':
                    $touched[] = (string) $request->input('directory', $root) . '/' . (string) $request->input('filename', '');
                    break;
                case 'copy':
                    $touched[] = (string) $request->input('location', '');
                    break;
                case 'create-folder':
                    $touched[] = $root . '/' . (string) $request->input('name', '');
                    break;
            }
            foreach ($touched as $t) {
                if (self::protectedPath($t, $m[2])) {
                    return $self->appliesTo($server) ? 'NexoraHibernate is part of this free server (hibernation while nobody plays) and can not be changed or removed.' : null;
                }
            }
        } catch (Throwable) {
            return null;
        }

        return null;
    }

    /** Is this path the plugin, its folder, or a folder above it? */
    private static function protectedPath(string $path, string $action): bool
    {
        $p = '/' . strtolower(trim((string) preg_replace('#/+#', '/', str_replace('\\', '/', $path)), '/'));
        // resolve "." and ".."
        $parts = [];
        foreach (explode('/', $p) as $seg) {
            if ($seg === '' || $seg === '.') {
                continue;
            }
            if ($seg === '..') {
                array_pop($parts);

                continue;
            }
            $parts[] = $seg;
        }
        $p = '/' . implode('/', $parts);
        $targets = ['/plugins/nexorahibernate.jar', '/plugins/nexorahibernate'];
        foreach ($targets as $t) {
            if ($p === $t || str_starts_with($p, $t . '/')) {
                return true;
            }
            // deleting / renaming / compressing (with removal) a folder above it
            if (in_array($action, ['delete', 'rename'], true) && ($p === '/' || str_starts_with($t, rtrim($p, '/') . '/'))) {
                return true;
            }
        }
        // another jar that is NexoraHibernate under a new name is fine; a jar named like ours is not
        return (bool) preg_match('#^/plugins/nexorahibernate[^/]*\.jar$#', $p);
    }

    /* ------------------------------------------------------------------ scheduler */

    /** Every minute from Scheduler. Never throws. */
    public static function tick(): void
    {
        try {
            $self = self::make();
            if (! $self->enabled() || ! \Illuminate\Support\Facades\Schema::hasTable(FreeServers::TABLE)) {
                return;
            }
            $self->run();
        } catch (Throwable $e) {
            Log::warning('Nexora hibernation: scheduler run failed', ['error' => $e->getMessage()]);
        }
    }

    private function run(): void
    {
        $deadline = microtime(true) + 25;
        $done = 0;
        $rows = DB::table(FreeServers::TABLE . ' as f')->join('servers as s', 's.id', '=', 'f.server_id')
            ->whereNull('f.suspended_at')->whereNull('s.status')
            ->select('f.*')->get();
        foreach ($rows as $row) {
            if ($done >= self::CHECKS_PER_TICK || microtime(true) > $deadline) {
                break;
            }
            if (FreeServers::isStopped($row)) {
                continue;
            }
            $due = (int) Cache::get('nexora:hib:next:' . $row->server_id, 0);
            if ($due > time()) {
                continue;
            }
            $done++;
            try {
                $this->check((int) $row->server_id, $row);
            } catch (Throwable $e) {
                Cache::put('nexora:hib:next:' . $row->server_id, time() + 300, 600);
                Log::info('Nexora hibernation: server ' . $row->server_id . ': ' . $e->getMessage());
            }
        }
    }

    private function check(int $serverId, object $row): void
    {
        $server = Server::query()->find($serverId);
        if (! $server instanceof Server) {
            return;
        }
        $files = new WingsFiles($server);
        if (! $this->appliesTo($server, $files)) {
            Cache::put('nexora:hib:next:' . $serverId, time() + 900, 1800);

            return;
        }
        $wrote = $this->ensure($server, $files);
        $live = LiveStats::one($server);
        $running = $live !== null && in_array($live['state'], ['running', 'starting'], true);
        $state = self::readState($files);
        Cache::put('nexora:hib:state:' . $serverId, $state ?? [], 1800);

        if ($running && $this->settings->get('free_hibernate_enforce', '1') === '1') {
            $uptime = intdiv((int) ($live['uptime'] ?? 0), 1000);
            $stale = $state === null || ! empty($state['disabled']) || (int) ($state['time'] ?? 0) < (time() - 180) * 1000
                // the state is older than this start: written by the previous run
                || ((int) ($state['time'] ?? 0) < (time() - $uptime) * 1000 && $uptime > 0);
            if ($stale && $uptime > 300) {
                $this->restartWithoutPlugin($server, $row, (bool) $wrote['jar']);
            }
        }
        Cache::put('nexora:hib:next:' . $serverId, time() + ($running ? 120 : 600), 1800);
    }

    /** A running free server without the plugin: restarted (so it loads it) when nobody is online. */
    private function restartWithoutPlugin(Server $server, object $row, bool $justPut): void
    {
        $players = null;
        try {
            $players = GameQuery::players($server, FreeServers::make()->kindOf($server))['players'];
        } catch (Throwable) {
            $players = null;
        }
        if ($players !== null && $players > 0) {
            return; // somebody plays: not now, next check
        }
        if (! Cache::add('nexora:hib:restarted:' . $server->id, time(), 900)) {
            return; // at most once in 15 minutes
        }
        try {
            (new WingsFiles($server))->command('say [Hibernation] Restarting to load the hibernation of this free server.');
        } catch (Throwable) {
        }
        try {
            $contract = 'Pterodactyl\\Contracts\\Servers\\SendsServerPower';
            $repo = 'Pterodactyl\\Repositories\\Wings\\DaemonPowerRepository';
            if (interface_exists($contract) && app()->bound($contract)) {
                app($contract)->send($server, 'restart');
            } elseif (class_exists($repo)) {
                app($repo)->setServer($server)->send('restart');
            } else {
                (new WingsFiles($server))->power('restart');
            }
            Log::info('Nexora hibernation: restarted free server ' . $server->uuidShort . ($justPut ? ' (plugin was missing, put back)' : ' (plugin not running)'));
        } catch (Throwable $e) {
            Log::info('Nexora hibernation: restart of ' . $server->uuidShort . ' failed: ' . $e->getMessage());
        }
    }
}
