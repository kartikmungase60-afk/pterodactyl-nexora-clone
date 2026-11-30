<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. See LICENSE.txt.
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;
use RuntimeException;
use Throwable;

/**
 * 1.8.30 Discord Bot addon: the slash commands, buttons and messages. The bot (nexora-bot/bot.mjs) passes every
 * interaction from Discord to handle() and sends the answer back unchanged.
 *
 *   /help                         what the bot can do, and whether the account is linked
 *   /link [code]                  link the panel account (code from Account -> Overview, or a button to the panel)
 *   /unlink                       remove the link
 *   /servers                      the servers of the account with live status, and a menu to open one
 *   /server <server>              status, address, usage and the power buttons of one server
 *   /power <server> <action>      start, stop, restart or kill
 *   /console <server> <command>   send a console command
 *   /logs <server> [lines]        the last lines of the console
 *   /backups <server>             the last backups
 *   /alerts <on>                  watchdog alerts (crash, back online...) as direct messages
 *   /statusboard add|remove|list  a live status message of a server in a channel (needs "Manage Server")
 *
 * Every action is checked against the panel permissions of the linked account, also for buttons clicked by
 * somebody else than the person who ran the command.
 */
final class DiscordBotCommands
{
    private const int PING = 1;

    private const int COMMAND = 2;

    private const int COMPONENT = 3;

    private const int AUTOCOMPLETE = 4;

    private const int R_MESSAGE = 4;

    private const int R_UPDATE = 7;

    private const int R_CHOICES = 8;

    private const int EPHEMERAL = 64;

    private const int RED = 0xEF4444;

    private const int GREEN = 0x22C55E;

    /** Discord permission bits. */
    private const int P_ADMINISTRATOR = 0x8;

    private const int P_MANAGE_GUILD = 0x20;

    private const array POWER_PERMISSION = ['start' => 'control.start', 'stop' => 'control.stop', 'restart' => 'control.restart', 'kill' => 'control.stop'];

    /* ------------------------------------------------------------------ command list (registered by the bot) */

    /** @return list<array<string, mixed>> */
    public static function definitions(): array
    {
        $server = static fn (string $text = 'The server (start typing its name)'): array => ['type' => 3, 'name' => 'server', 'description' => $text, 'required' => true, 'autocomplete' => true];
        $user = DiscordBot::on('dbot_user_install');
        $everywhere = $user ? ['integration_types' => [0, 1], 'contexts' => [0, 1, 2]] : [];

        $list = [
            ['name' => 'help', 'description' => 'What this bot can do for your servers'] + $everywhere,
            ['name' => 'link', 'description' => 'Link your panel account to Discord', 'options' => [
                ['type' => 3, 'name' => 'code', 'description' => 'The code from Account → Overview on the panel (leave empty for a link)', 'required' => false, 'min_length' => 8, 'max_length' => 12],
            ]] + $everywhere,
            ['name' => 'unlink', 'description' => 'Remove the link between Discord and your panel account'] + $everywhere,
            ['name' => 'servers', 'description' => 'Your servers with their live status'] + $everywhere,
            ['name' => 'server', 'description' => 'Status, address, usage and power buttons of a server', 'options' => [$server()]] + $everywhere,
        ];
        if (DiscordBot::on('dbot_cmd_power', true)) {
            $list[] = ['name' => 'power', 'description' => 'Start, stop, restart or kill a server', 'options' => [
                $server(),
                ['type' => 3, 'name' => 'action', 'description' => 'What to do', 'required' => true, 'choices' => [
                    ['name' => 'Start', 'value' => 'start'], ['name' => 'Restart', 'value' => 'restart'],
                    ['name' => 'Stop', 'value' => 'stop'], ['name' => 'Kill (stop at once, no saving)', 'value' => 'kill'],
                ]],
            ]] + $everywhere;
        }
        if (DiscordBot::on('dbot_cmd_console', true)) {
            $list[] = ['name' => 'console', 'description' => 'Send a command to the server console', 'options' => [
                $server(),
                ['type' => 3, 'name' => 'command', 'description' => 'The command, e.g. say Hello or whitelist add Steve', 'required' => true, 'max_length' => 500],
            ]] + $everywhere;
        }
        if (DiscordBot::on('dbot_cmd_logs', true)) {
            $list[] = ['name' => 'logs', 'description' => 'The last lines of the server console', 'options' => [
                $server(),
                ['type' => 4, 'name' => 'lines', 'description' => 'How many lines (10 - 100, default 30)', 'required' => false, 'min_value' => 10, 'max_value' => 100],
            ]] + $everywhere;
        }
        if (DiscordBot::on('dbot_cmd_backups', true)) {
            $list[] = ['name' => 'backups', 'description' => 'The last backups of a server', 'options' => [$server()]] + $everywhere;
        }
        if (DiscordBot::on('dbot_dm_alerts', true)) {
            $list[] = ['name' => 'alerts', 'description' => 'Get a direct message when one of your servers crashes or comes back', 'options' => [
                ['type' => 5, 'name' => 'enabled', 'description' => 'On or off', 'required' => true],
            ]] + $everywhere;
        }
        if (DiscordBot::on('dbot_cmd_boards', true)) {
            $list[] = [
                'name' => 'statusboard',
                'description' => 'A live status message of a server in this Discord server',
                'default_member_permissions' => (string) self::P_MANAGE_GUILD,
                'contexts' => [0],
                'options' => [
                    ['type' => 1, 'name' => 'add', 'description' => 'Post a live status message of a server', 'options' => [
                        $server(),
                        ['type' => 7, 'name' => 'channel', 'description' => 'Where to post it (default: this channel)', 'required' => false, 'channel_types' => [0, 5]],
                    ]],
                    ['type' => 1, 'name' => 'remove', 'description' => 'Remove the status message of a server', 'options' => [$server()]],
                    ['type' => 1, 'name' => 'list', 'description' => 'The status messages of this Discord server'],
                ],
            ];
        }

        return $list;
    }

    /* ------------------------------------------------------------------ entry point */

    /**
     * One interaction from Discord.
     *
     * @param  array<string, mixed>  $i
     * @return array{response: array<string, mixed>, poll?: bool, actions?: list<array<string, mixed>>}
     */
    public static function handle(array $i): array
    {
        $type = (int) ($i['type'] ?? 0);
        if ($type === self::PING) {
            return ['response' => ['type' => 1]];
        }
        $discordUser = is_array($i['member']['user'] ?? null) ? $i['member']['user'] : (is_array($i['user'] ?? null) ? $i['user'] : []);
        $discordId = (string) ($discordUser['id'] ?? '');
        $data = is_array($i['data'] ?? null) ? $i['data'] : [];

        try {
            if ($type === self::AUTOCOMPLETE) {
                $user = DiscordBot::userFor($discordId, $discordUser);
                $focused = self::focused($data['options'] ?? []);

                return ['response' => ['type' => self::R_CHOICES, 'data' => ['choices' => $user instanceof User ? DiscordBot::suggest($user, $focused) : []]]];
            }

            if ($type === self::COMMAND) {
                $name = (string) ($data['name'] ?? '');
                $options = self::options($data['options'] ?? []);
                if ($name === 'help') {
                    return self::help(DiscordBot::userFor($discordId, $discordUser));
                }
                if ($name === 'link') {
                    return self::link($discordUser, (string) ($options['code'] ?? ''));
                }
                $user = DiscordBot::userFor($discordId, $discordUser);
                if (! $user instanceof User) {
                    return self::notLinked();
                }

                return match ($name) {
                    'unlink' => self::unlink($user),
                    'servers' => self::servers($user),
                    'server' => self::serverCommand($user, (string) ($options['server'] ?? '')),
                    'power' => self::powerCommand($user, (string) ($options['server'] ?? ''), (string) ($options['action'] ?? '')),
                    'console' => self::consoleCommand($user, (string) ($options['server'] ?? ''), (string) ($options['command'] ?? '')),
                    'logs' => self::logsCommand($user, (string) ($options['server'] ?? ''), (int) ($options['lines'] ?? 30)),
                    'backups' => self::backupsCommand($user, (string) ($options['server'] ?? '')),
                    'alerts' => self::alertsCommand($user, (bool) ($options['enabled'] ?? true)),
                    'statusboard' => self::statusboard($user, $i, $data),
                    default => self::error('This command is not available on this panel any more.'),
                };
            }

            if ($type === self::COMPONENT) {
                $user = DiscordBot::userFor($discordId, $discordUser);
                if (! $user instanceof User) {
                    return self::notLinked();
                }

                return self::component($user, (string) ($data['custom_id'] ?? ''), is_array($data['values'] ?? null) ? $data['values'] : []);
            }
        } catch (Throwable $e) {
            Log::warning('Nexora Discord bot: ' . $e->getMessage());

            return self::error('Something went wrong on the panel. Try again in a moment.');
        }

        return self::error('This kind of interaction is not supported.');
    }

    /* ------------------------------------------------------------------ commands */

    private static function help(?User $user): array
    {
        $lines = [
            '`/servers` — your servers with their live status',
            '`/server` — status, address, usage and power buttons',
        ];
        if (DiscordBot::on('dbot_cmd_power', true)) {
            $lines[] = '`/power` — start, stop, restart or kill';
        }
        if (DiscordBot::on('dbot_cmd_console', true)) {
            $lines[] = '`/console` — send a console command';
        }
        if (DiscordBot::on('dbot_cmd_logs', true)) {
            $lines[] = '`/logs` — the last lines of the console';
        }
        if (DiscordBot::on('dbot_cmd_backups', true)) {
            $lines[] = '`/backups` — the last backups';
        }
        if (DiscordBot::on('dbot_dm_alerts', true)) {
            $lines[] = '`/alerts` — a direct message when a server crashes or comes back';
        }
        if (DiscordBot::on('dbot_cmd_boards', true)) {
            $lines[] = '`/statusboard` — a live status message in a channel (needs Manage Server)';
        }
        $lines[] = '`/link` · `/unlink` — connect your panel account';

        $status = $user instanceof User
            ? '✅ Linked to **' . self::md((string) $user->username) . '** on the panel.'
            : '🔗 Not linked yet: run `/link` or open **Account → Overview → Discord** on the panel.';

        return self::reply('', [[
            'title' => DiscordBot::brand() . ' bot',
            'url' => DiscordBot::panelUrl('/'),
            'description' => "Manage your game servers right from Discord.\n\n" . $status . "\n\n" . implode("\n", $lines),
            'color' => DiscordBot::color(),
            'thumbnail' => DiscordBot::logoUrl() !== '' ? ['url' => DiscordBot::logoUrl()] : null,
            'footer' => ['text' => 'Only servers you can open on the panel can be managed here.'],
        ]], [self::row([self::linkButton('Open the panel', DiscordBot::panelUrl('/'))])], true);
    }

    /** @param array<string, mixed> $discordUser */
    private static function link(array $discordUser, string $code): array
    {
        $discordId = (string) ($discordUser['id'] ?? '');
        $current = DiscordBot::userFor($discordId, $discordUser);
        if ($code === '') {
            if ($current instanceof User) {
                return self::reply('✅ Your Discord account is linked to **' . self::md((string) $current->username) . '**. Use `/unlink` to remove the link.', [], [], true);
            }

            return self::reply('', [[
                'title' => 'Link your panel account',
                'description' => "Press the button, sign in to the panel if needed and confirm.\nThe link is only for you and works for 10 minutes.\n\nOr make a code on **Account → Overview → Discord** and run `/link code:`.",
                'color' => DiscordBot::color(),
            ]], [self::row([self::linkButton('Link my account', DiscordBot::webLink($discordUser))])], true);
        }

        $userId = DiscordBot::useCode($code);
        if ($userId === null) {
            return self::error('That code is wrong or expired (codes work for 10 minutes). Make a new one on **Account → Overview → Discord**.');
        }
        $user = User::query()->find($userId);
        if (! $user instanceof User) {
            return self::error('That panel account does not exist any more.');
        }
        if (Demo::isDemoAccount($user)) {
            return self::error('The demo account can not be linked to Discord.');
        }
        DiscordBot::link($userId, $discordId, $discordUser, 'code');

        return self::reply('✅ Linked to **' . self::md((string) $user->username) . '**. Try `/servers`.', [], [], true);
    }

    private static function unlink(User $user): array
    {
        DiscordBot::unlink((int) $user->id);

        return self::reply('Your Discord account is no longer linked to the panel. Status boards you made were removed too.', [], [], true);
    }

    private static function notLinked(): array
    {
        return self::reply('', [[
            'title' => 'Link your panel account first',
            'description' => 'Run `/link`, or make a code on **Account → Overview → Discord** on the panel and run `/link code:`.',
            'color' => DiscordBot::color(),
        ]], [self::row([self::linkButton('Open Account', DiscordBot::panelUrl('/account'))])], true);
    }

    private static function servers(User $user): array
    {
        $query = $user->accessibleServers();
        if (method_exists(Server::class, 'allocation')) {
            $query->with('allocation');
        }
        $servers = $query->orderBy('servers.name')->limit(25)->get();
        if ($servers->isEmpty()) {
            return self::reply('You have no servers on the panel yet.', [], [self::row([self::linkButton('Open the panel', DiscordBot::panelUrl('/'))])]);
        }
        $live = LiveStats::many($servers);
        $lines = [];
        $options = [];
        foreach ($servers as $server) {
            [, $label, $emoji] = self::state($server, $live[$server->uuid] ?? null);
            $address = DiscordBot::address($server);
            $usage = isset($live[$server->uuid]) && ($live[$server->uuid]['state'] ?? '') === 'running'
                ? ' · ' . self::bytes($live[$server->uuid]['memory']) . ' RAM · ' . round((float) $live[$server->uuid]['cpu']) . '% CPU'
                : '';
            $lines[] = $emoji . ' **' . self::md((string) $server->name) . '**' . ($address !== '' ? ' · `' . $address . '`' : '') . $usage;
            $options[] = [
                'label' => mb_substr((string) $server->name, 0, 100),
                'value' => (string) $server->uuidShort,
                'description' => mb_substr($label . ($address !== '' ? ' · ' . $address : ''), 0, 100),
                'emoji' => ['name' => $emoji],
            ];
        }
        $more = $user->accessibleServers()->count() > 25 ? "\n\n…and more. Use `/server` and type the name." : '';

        return self::reply('', [[
            'title' => 'Your servers',
            'url' => DiscordBot::panelUrl('/'),
            'description' => mb_substr(implode("\n", $lines), 0, 3900) . $more,
            'color' => DiscordBot::color(),
            'footer' => ['text' => DiscordBot::brand()],
            'timestamp' => now()->toIso8601String(),
        ]], [['type' => 1, 'components' => [[
            'type' => 3, 'custom_id' => 'nx:open', 'placeholder' => 'Open a server…', 'options' => $options,
        ]]]]);
    }

    private static function serverCommand(User $user, string $value): array
    {
        $server = DiscordBot::findServer($user, $value);
        if (! $server instanceof Server) {
            return self::error('Server not found. Pick it from the list while typing.');
        }

        $live = LiveStats::one($server);

        return self::reply('', [self::serverEmbed($server, $live)], self::serverButtons($user, $server, $live));
    }

    private static function powerCommand(User $user, string $value, string $action): array
    {
        $server = DiscordBot::findServer($user, $value);
        if (! $server instanceof Server) {
            return self::error('Server not found. Pick it from the list while typing.');
        }
        $error = self::power($user, $server, $action);
        if ($error !== null) {
            return self::error($error);
        }

        return self::reply(self::powerDone($server, $action), [], [], true);
    }

    private static function consoleCommand(User $user, string $value, string $command): array
    {
        if (! DiscordBot::on('dbot_cmd_console', true)) {
            return self::error('Console commands are switched off on this panel.');
        }
        $server = DiscordBot::findServer($user, $value);
        if (! $server instanceof Server) {
            return self::error('Server not found. Pick it from the list while typing.');
        }
        if (! DiscordBot::can($user, $server, 'control.console')) {
            return self::error('You are not allowed to use the console of **' . self::md((string) $server->name) . '**.');
        }
        $command = trim(preg_replace('/[\x00-\x1F\x7F]+/', ' ', $command) ?? '');
        if ($command === '') {
            return self::error('Type a command.');
        }
        if (ServerStatus::busy($server)) {
            return self::error('**' . self::md((string) $server->name) . '** is ' . self::busyText($server) . '.');
        }
        try {
            (new WingsFiles($server))->command(mb_substr($command, 0, 500));
        } catch (RuntimeException $e) {
            return self::error($e->getMessage());
        }
        self::activity('server:console.command', $server, $user, ['command' => mb_substr($command, 0, 500)]);

        return self::reply('⌨️ Sent to **' . self::md((string) $server->name) . '**: `' . str_replace('`', 'ˋ', mb_substr($command, 0, 200)) . '`', [], [], true);
    }

    private static function logsCommand(User $user, string $value, int $lines): array
    {
        $server = DiscordBot::findServer($user, $value);
        if (! $server instanceof Server) {
            return self::error('Server not found. Pick it from the list while typing.');
        }

        return self::logs($user, $server, $lines);
    }

    private static function logs(User $user, Server $server, int $lines): array
    {
        if (! DiscordBot::on('dbot_cmd_logs', true)) {
            return self::error('Console logs are switched off on this panel.');
        }
        if (! DiscordBot::can($user, $server, 'websocket.connect') && ! DiscordBot::can($user, $server, 'control.console')) {
            return self::error('You are not allowed to see the console of **' . self::md((string) $server->name) . '**.');
        }
        try {
            $output = (new WingsFiles($server))->logs(max(10, min(100, $lines)));
        } catch (RuntimeException $e) {
            return self::error($e->getMessage());
        }
        $clean = array_map(static fn (string $l): string => rtrim((string) preg_replace(['/\x1B\[[0-9;?]*[ -\/]*[@-~]/', '/\x1B\][^\x07]*\x07/', '/[\x00-\x08\x0B-\x1F\x7F]/'], '', $l)), $output);
        $text = trim(implode("\n", $clean));
        if ($text === '') {
            $text = '(no output yet)';
        }
        $text = str_replace('```', "`\u{200B}``", $text);
        if (mb_strlen($text) > 3900) {
            $text = '…' . mb_substr($text, -3900);
        }

        return self::reply('', [[
            'title' => 'Console · ' . mb_substr((string) $server->name, 0, 200),
            'url' => DiscordBot::panelUrl('/server/' . $server->uuidShort),
            'description' => "```\n" . $text . "\n```",
            'color' => DiscordBot::color(),
            'footer' => ['text' => 'Last ' . count($clean) . ' lines'],
            'timestamp' => now()->toIso8601String(),
        ]], [self::row([
            self::button('Refresh', 'nx:l:' . $server->uuidShort, 2, '🔄'),
            self::linkButton('Open console', DiscordBot::panelUrl('/server/' . $server->uuidShort)),
        ])], true);
    }

    private static function backupsCommand(User $user, string $value): array
    {
        $server = DiscordBot::findServer($user, $value);
        if (! $server instanceof Server) {
            return self::error('Server not found. Pick it from the list while typing.');
        }

        return self::backups($user, $server);
    }

    private static function backups(User $user, Server $server): array
    {
        if (! DiscordBot::can($user, $server, 'backup.read')) {
            return self::error('You are not allowed to see the backups of **' . self::md((string) $server->name) . '**.');
        }
        try {
            $rows = DB::table('backups')->where('server_id', $server->id)->whereNull('deleted_at')->orderByDesc('created_at')->limit(10)
                ->get(['name', 'bytes', 'is_successful', 'is_locked', 'completed_at', 'created_at']);
        } catch (Throwable) {
            $rows = collect();
        }
        $lines = [];
        foreach ($rows as $b) {
            $ok = $b->completed_at === null ? '⏳' : ((bool) $b->is_successful ? '✅' : '❌');
            $when = $b->created_at !== null ? '<t:' . strtotime((string) $b->created_at) . ':R>' : '';
            $lines[] = $ok . ' **' . self::md(mb_substr((string) $b->name, 0, 80)) . '** · ' . self::bytes((int) $b->bytes) . ' · ' . $when . ((bool) $b->is_locked ? ' 🔒' : '');
        }

        return self::reply('', [[
            'title' => 'Backups · ' . mb_substr((string) $server->name, 0, 200),
            'url' => DiscordBot::panelUrl('/server/' . $server->uuidShort . '/backups'),
            'description' => $lines === [] ? 'No backups yet.' : implode("\n", $lines),
            'color' => DiscordBot::color(),
        ]], [self::row([self::linkButton('Manage backups', DiscordBot::panelUrl('/server/' . $server->uuidShort . '/backups'))])], true);
    }

    private static function alertsCommand(User $user, bool $on): array
    {
        DB::table(DiscordBot::LINKS)->where('user_id', $user->id)->update(['dm_alerts' => $on, 'updated_at' => now()]);

        return self::reply($on
            ? '🔔 Alerts are on: you get a direct message when one of your servers crashes, freezes or comes back (needs the Server Watchdog on the panel). Keep direct messages from this server open.'
            : '🔕 Alerts are off.', [], [], true);
    }

    /** @param array<string, mixed> $i @param array<string, mixed> $data */
    private static function statusboard(User $user, array $i, array $data): array
    {
        if (! DiscordBot::on('dbot_cmd_boards', true)) {
            return self::error('Status boards are switched off on this panel.');
        }
        $guild = (string) ($i['guild_id'] ?? '');
        if ($guild === '') {
            return self::error('Status boards work in a Discord server, not in direct messages.');
        }
        $perms = (int) ($i['member']['permissions'] ?? 0);
        if (($perms & (self::P_ADMINISTRATOR | self::P_MANAGE_GUILD)) === 0) {
            return self::error('You need the **Manage Server** permission in this Discord server.');
        }
        $sub = is_array($data['options'][0] ?? null) ? $data['options'][0] : [];
        $action = (string) ($sub['name'] ?? '');
        $options = self::options($sub['options'] ?? []);

        if ($action === 'list') {
            $rows = DB::table(DiscordBot::BOARDS)->where('guild_id', $guild)->orderBy('id')->get();
            if ($rows->isEmpty()) {
                return self::reply('No status boards in this Discord server yet. Add one with `/statusboard add`.', [], [], true);
            }
            $names = Server::query()->whereIn('id', $rows->pluck('server_id')->all())->pluck('name', 'id');
            $lines = $rows->map(static fn ($r): string => '• **' . self::md((string) ($names[$r->server_id] ?? 'deleted server')) . '** in <#' . $r->channel_id . '>')->all();

            return self::reply("Status boards here:\n" . implode("\n", $lines), [], [], true);
        }

        $server = DiscordBot::findServer($user, (string) ($options['server'] ?? ''));
        if (! $server instanceof Server) {
            return self::error('Server not found. Pick it from the list while typing.');
        }

        if ($action === 'remove') {
            $rows = DB::table(DiscordBot::BOARDS)->where('guild_id', $guild)->where('server_id', $server->id)->get();
            if ($rows->isEmpty()) {
                return self::error('There is no status board of **' . self::md((string) $server->name) . '** here.');
            }
            DB::table(DiscordBot::BOARDS)->whereIn('id', $rows->pluck('id')->all())->delete();
            $actions = [];
            foreach ($rows as $r) {
                if ($r->message_id !== null) {
                    $actions[] = ['type' => 'delete_message', 'channel_id' => (string) $r->channel_id, 'message_id' => (string) $r->message_id];
                }
            }

            return self::reply('🗑️ Removed the status board of **' . self::md((string) $server->name) . '**.', [], [], true) + ['actions' => $actions];
        }

        // add
        $channel = (string) ($options['channel'] ?? $i['channel_id'] ?? '');
        if (! preg_match('/^\d{15,22}$/', $channel)) {
            return self::error('Pick a text channel.');
        }
        $limit = max(1, min(50, (int) DiscordBot::get('dbot_board_limit', '10')));
        if (DB::table(DiscordBot::BOARDS)->where('guild_id', $guild)->count() >= $limit) {
            return self::error('This Discord server already has ' . $limit . ' status boards (the most this panel allows). Remove one first.');
        }
        if (DB::table(DiscordBot::BOARDS)->where('channel_id', $channel)->where('server_id', $server->id)->exists()) {
            return self::error('<#' . $channel . '> already has a status board of **' . self::md((string) $server->name) . '**.');
        }
        DB::table(DiscordBot::BOARDS)->insert([
            'guild_id' => $guild, 'channel_id' => $channel, 'message_id' => null, 'server_id' => (int) $server->id, 'user_id' => (int) $user->id,
            'failures' => 0, 'refreshed_at' => null, 'created_at' => now(), 'updated_at' => now(),
        ]);

        return self::reply('📌 The status board of **' . self::md((string) $server->name) . '** appears in <#' . $channel . '> in a few seconds and refreshes every '
            . max(30, min(600, (int) DiscordBot::get('dbot_board_interval', '60'))) . ' seconds. The bot needs **View Channel**, **Send Messages** and **Embed Links** there.', [], [], true) + ['poll' => true];
    }

    /* ------------------------------------------------------------------ buttons and menus */

    /** @param list<string> $values */
    private static function component(User $user, string $id, array $values): array
    {
        if ($id === 'nx:open') {
            $server = DiscordBot::findServer($user, (string) ($values[0] ?? ''));
            if (! $server instanceof Server) {
                return self::error('Server not found.');
            }
            $live = LiveStats::one($server);

            return self::reply('', [self::serverEmbed($server, $live)], self::serverButtons($user, $server, $live));
        }

        $parts = explode(':', $id);
        if (($parts[0] ?? '') !== 'nx' || count($parts) < 3) {
            return self::error('This button is from an older version of the bot. Run the command again.');
        }
        $what = $parts[1];
        $server = DiscordBot::findServer($user, (string) end($parts));
        if (! $server instanceof Server) {
            return self::error('Server not found, or you can not open it.');
        }

        switch ($what) {
            case 's': // refresh
                $live = LiveStats::one($server);

                return ['response' => ['type' => self::R_UPDATE, 'data' => ['embeds' => [self::serverEmbed($server, $live)], 'components' => self::serverButtons($user, $server, $live)]]];
            case 'k': // kill: ask first
                if (! DiscordBot::can($user, $server, 'control.stop')) {
                    return self::error('You are not allowed to stop **' . self::md((string) $server->name) . '**.');
                }

                return self::reply('Kill **' . self::md((string) $server->name) . '**? It stops at once, without saving the world.', [], [self::row([
                    self::button('Kill now', 'nx:p:kill:' . $server->uuidShort, 4, '☠️'),
                ])], true);
            case 'p': // power
                $signal = (string) ($parts[2] ?? '');
                $error = self::power($user, $server, $signal);
                if ($error !== null) {
                    return self::error($error);
                }
                if ($signal === 'kill') {
                    return ['response' => ['type' => self::R_UPDATE, 'data' => ['content' => self::powerDone($server, 'kill'), 'embeds' => [], 'components' => []]]];
                }
                $live = LiveStats::one($server);
                $embed = self::serverEmbed($server, $live, self::powerDone($server, $signal));

                return ['response' => ['type' => self::R_UPDATE, 'data' => ['embeds' => [$embed], 'components' => self::serverButtons($user, $server, $live)]]];
            case 'l':
                return self::logs($user, $server, 30);
            case 'b':
                return self::backups($user, $server);
        }

        return self::error('Unknown button.');
    }

    /* ------------------------------------------------------------------ power */

    /** Sends a power action. Returns an error text, null when it was sent. */
    private static function power(User $user, Server $server, string $signal): ?string
    {
        if (! DiscordBot::on('dbot_cmd_power', true)) {
            return 'Power actions are switched off on this panel.';
        }
        if (! isset(self::POWER_PERMISSION[$signal])) {
            return 'Unknown action.';
        }
        if (! DiscordBot::can($user, $server, self::POWER_PERMISSION[$signal])) {
            return 'You are not allowed to ' . $signal . ' **' . self::md((string) $server->name) . '**.';
        }
        if (ServerStatus::busy($server)) {
            return '**' . self::md((string) $server->name) . '** is ' . self::busyText($server) . '.';
        }
        // Free Servers addon: an expired free server stays off until it is renewed on the panel.
        if (in_array($signal, ['start', 'restart'], true)) {
            try {
                $row = DB::table(FreeServers::TABLE)->where('server_id', $server->id)->first();
                if ($row !== null && FreeServers::isStopped($row)) {
                    return 'This free server was switched off because it was not renewed in time. Press **Renew** on the panel to start it again.';
                }
            } catch (Throwable) {
            }
        }
        try {
            $contract = 'Pterodactyl\\Contracts\\Servers\\SendsServerPower';
            $repo = 'Pterodactyl\\Repositories\\Wings\\DaemonPowerRepository';
            if (interface_exists($contract) && app()->bound($contract)) {
                app($contract)->send($server, $signal);
            } elseif (class_exists($repo)) {
                app($repo)->setServer($server)->send($signal);
            } else {
                (new WingsFiles($server))->power($signal);
            }
        } catch (Throwable $e) {
            return 'The node did not accept it: ' . mb_substr($e->getMessage(), 0, 200);
        }
        // Logged like a power action on the panel: the Server Watchdog sees that it was on purpose.
        self::activity('server:power.' . $signal, $server, $user, []);

        return null;
    }

    private static function powerDone(Server $server, string $signal): string
    {
        $text = ['start' => '▶️ Starting', 'restart' => '🔄 Restarting', 'stop' => '⏹️ Stopping', 'kill' => '☠️ Killed'][$signal] ?? 'Sent';

        return $text . ' **' . self::md((string) $server->name) . '**…';
    }

    /** @param array<string, mixed> $props */
    private static function activity(string $event, Server $server, User $user, array $props): void
    {
        try {
            if (! class_exists(\Pterodactyl\Facades\Activity::class)) {
                return;
            }
            $log = \Pterodactyl\Facades\Activity::event($event)->subject($server);
            if (method_exists($log, 'actor')) {
                $log = $log->actor($user);
            }
            $log->property(['nexora' => 'discord-bot'] + $props)->log();
        } catch (Throwable) {
            // the action was done; only the log line is missing
        }
    }

    /* ------------------------------------------------------------------ messages */

    /** @return array{0: string, 1: string, 2: string, 3: int} key, label, emoji, colour */
    private static function state(Server $server, ?array $live): array
    {
        $status = ServerStatus::of($server);

        return match (true) {
            $status === 'suspended' => ['suspended', 'Suspended', '⛔', 0xEF4444],
            $status === 'installing' => ['installing', 'Installing', '🛠️', 0xF59E0B],
            in_array($status, ['install_failed', 'reinstall_failed'], true) => ['failed', 'Install failed', '⚠️', 0xEF4444],
            $status === 'restoring_backup' => ['restoring', 'Restoring a backup', '♻️', 0xF59E0B],
            $live === null => ['unknown', 'Unknown (node not reachable)', '❔', 0x71717A],
            $live['state'] === 'running' => ['running', 'Running', '🟢', self::GREEN],
            $live['state'] === 'starting' => ['starting', 'Starting', '🟡', 0xF59E0B],
            $live['state'] === 'stopping' => ['stopping', 'Stopping', '🟠', 0xF97316],
            default => ['offline', 'Offline', '🔴', 0x71717A],
        };
    }

    private static function busyText(Server $server): string
    {
        return match (ServerStatus::of($server)) {
            'suspended' => 'suspended',
            'installing' => 'installing',
            'restoring_backup' => 'restoring a backup',
            default => 'not ready (install failed)',
        };
    }

    /** @return array<string, mixed> */
    public static function serverEmbed(Server $server, ?array $live, string $note = ''): array
    {
        [$key, $label, $emoji, $color] = self::state($server, $live);
        $address = DiscordBot::address($server);
        $fields = [
            ['name' => 'Status', 'value' => $emoji . ' ' . $label, 'inline' => true],
            ['name' => 'Address', 'value' => $address !== '' ? '`' . $address . '`' : '—', 'inline' => true],
        ];
        $kind = self::kind($server);
        if ($kind['label'] !== '') {
            $fields[] = ['name' => 'Game', 'value' => $kind['label'], 'inline' => true];
        }
        if ($live !== null && in_array($key, ['running', 'starting', 'stopping'], true)) {
            $cpuLimit = (int) $server->cpu;
            $fields[] = ['name' => 'CPU', 'value' => round((float) $live['cpu'], 1) . '% / ' . ($cpuLimit > 0 ? $cpuLimit . '%' : '∞'), 'inline' => true];
            $fields[] = ['name' => 'Memory', 'value' => self::bytes($live['memory']) . ' / ' . ((int) $server->memory > 0 ? self::bytes((int) $server->memory * 1048576) : '∞'), 'inline' => true];
            $fields[] = ['name' => 'Uptime', 'value' => self::uptime((int) $live['uptime']), 'inline' => true];
        }
        $watch = self::watch($server);
        if ($watch !== null && $key === 'running' && $watch->players !== null) {
            $fields[] = ['name' => 'Players', 'value' => (string) (int) $watch->players, 'inline' => true];
        }
        if ($live !== null) {
            $fields[] = ['name' => 'Disk', 'value' => self::bytes($live['disk']) . ' / ' . ((int) $server->disk > 0 ? self::bytes((int) $server->disk * 1048576) : '∞'), 'inline' => true];
        }
        $location = self::location($server);
        if ($location !== '') {
            $fields[] = ['name' => 'Location', 'value' => $location, 'inline' => true];
        }

        return array_filter([
            'title' => mb_substr((string) $server->name, 0, 250),
            'url' => DiscordBot::panelUrl('/server/' . $server->uuidShort),
            'description' => $note !== '' ? $note : (trim((string) $server->description) !== '' ? mb_substr(trim((string) $server->description), 0, 300) : null),
            'color' => $color,
            'fields' => $fields,
            'thumbnail' => $kind['logo'] !== '' ? ['url' => $kind['logo']] : null,
            'footer' => ['text' => DiscordBot::brand() . ' · ' . $server->uuidShort],
            'timestamp' => now()->toIso8601String(),
        ], static fn ($v) => $v !== null);
    }

    /** @return list<array<string, mixed>> */
    private static function serverButtons(User $user, Server $server, ?array $live): array
    {
        $id = (string) $server->uuidShort;
        $state = $live['state'] ?? 'offline';
        $busy = ServerStatus::busy($server);
        $power = [];
        if (DiscordBot::on('dbot_cmd_power', true) && ! $busy) {
            $running = in_array($state, ['running', 'starting'], true);
            if (DiscordBot::can($user, $server, 'control.start')) {
                $power[] = self::button('Start', 'nx:p:start:' . $id, 3, '▶️', $running);
            }
            if (DiscordBot::can($user, $server, 'control.restart')) {
                $power[] = self::button('Restart', 'nx:p:restart:' . $id, 1, '🔄', $state === 'offline');
            }
            if (DiscordBot::can($user, $server, 'control.stop')) {
                $power[] = self::button('Stop', 'nx:p:stop:' . $id, 4, '⏹️', $state === 'offline');
                $power[] = self::button('Kill', 'nx:k:' . $id, 2, '☠️', $state === 'offline');
            }
        }
        $more = [self::button('Refresh', 'nx:s:' . $id, 2, '🔁')];
        if (DiscordBot::on('dbot_cmd_logs', true) && (DiscordBot::can($user, $server, 'websocket.connect') || DiscordBot::can($user, $server, 'control.console'))) {
            $more[] = self::button('Console', 'nx:l:' . $id, 2, '📜');
        }
        if (DiscordBot::on('dbot_cmd_backups', true) && DiscordBot::can($user, $server, 'backup.read')) {
            $more[] = self::button('Backups', 'nx:b:' . $id, 2, '💾');
        }
        $more[] = self::linkButton('Open in panel', DiscordBot::panelUrl('/server/' . $id));

        return array_values(array_filter([$power !== [] ? self::row($power) : null, self::row($more)]));
    }

    /** The live status message of a server in a channel (status boards). @return array<string, mixed> */
    public static function boardMessage(Server $server, ?array $live): array
    {
        [$key, $label, $emoji, $color] = self::state($server, $live);
        $address = DiscordBot::address($server);
        $kind = self::kind($server);
        $lines = ['## ' . $emoji . ' ' . $label];
        if ($address !== '') {
            $lines[] = '**Address** `' . $address . '`';
        }
        if ($kind['label'] !== '') {
            $lines[] = '**Game** ' . $kind['label'];
        }
        if ($live !== null && $key === 'running') {
            $lines[] = '**Uptime** ' . self::uptime((int) $live['uptime']);
            $lines[] = '**CPU** ' . round((float) $live['cpu'], 1) . '%  ·  **Memory** ' . self::bytes($live['memory']);
        }
        $location = self::location($server);
        if ($location !== '') {
            $lines[] = '**Location** ' . $location;
        }
        $lines[] = '';
        $lines[] = '-# Updated <t:' . time() . ':R>';

        $buttons = [];
        $watch = self::watch($server);
        if ($watch !== null && $key === 'running' && $watch->players !== null && (bool) ($watch->status_players ?? true)) {
            array_splice($lines, 1, 0, ['**Players** ' . (int) $watch->players]);
        }
        if ($watch !== null && DiscordBot::on('status_pages') && (bool) $watch->status_page && (string) $watch->status_slug !== '') {
            $buttons[] = self::linkButton('Status page', DiscordBot::panelUrl('/status/' . $watch->status_slug));
        }

        return [
            'embeds' => [array_filter([
                'title' => mb_substr((string) $server->name, 0, 250),
                'description' => implode("\n", $lines),
                'color' => $color,
                'thumbnail' => $kind['logo'] !== '' ? ['url' => $kind['logo']] : null,
                'footer' => ['text' => DiscordBot::brand()],
            ], static fn ($v) => $v !== null)],
            'components' => $buttons !== [] ? [self::row($buttons)] : [],
            'allowed_mentions' => ['parse' => []],
        ];
    }

    /** A Server Watchdog alert as a direct message. @return array<string, mixed> */
    public static function alertMessage(Server $server, string $type, string $message, ?int $duration): array
    {
        [$title, $color, $emoji] = match ($type) {
            'crash' => ['crashed', self::RED, '💥'],
            'freeze' => ['froze', 0xF59E0B, '🥶'],
            'restart_failed' => ['could not be started', 0xDC2626, '⚠️'],
            'limit' => ['keeps crashing', 0xF97316, '🛑'],
            'recovered' => ['is back online', self::GREEN, '✅'],
            default => ['needs a look', DiscordBot::color(), '🔔'],
        };
        $fields = [];
        if ($duration !== null) {
            $fields[] = ['name' => 'Downtime', 'value' => self::uptime($duration * 1000), 'inline' => true];
        }
        $address = DiscordBot::address($server);
        if ($address !== '') {
            $fields[] = ['name' => 'Address', 'value' => '`' . $address . '`', 'inline' => true];
        }

        return [
            'embeds' => [[
                'title' => mb_substr($emoji . ' ' . $server->name . ' ' . $title, 0, 250),
                'description' => mb_substr($message, 0, 1000),
                'color' => $color,
                'fields' => $fields,
                'footer' => ['text' => DiscordBot::brand() . ' Watchdog · /alerts enabled:False turns these off'],
                'timestamp' => now()->toIso8601String(),
            ]],
            'components' => [self::row([self::linkButton('Open the server', DiscordBot::panelUrl('/server/' . $server->uuidShort . '/watchdog'))])],
        ];
    }

    /* ------------------------------------------------------------------ helpers */

    /** @param list<array<string, mixed>> $embeds @param list<array<string, mixed>> $components */
    private static function reply(string $content, array $embeds = [], array $components = [], ?bool $ephemeral = null): array
    {
        $private = $ephemeral ?? DiscordBot::on('dbot_private', true);
        $data = ['allowed_mentions' => ['parse' => []]];
        if ($content !== '') {
            $data['content'] = mb_substr($content, 0, 2000);
        }
        if ($embeds !== []) {
            $data['embeds'] = $embeds;
        }
        if ($components !== []) {
            $data['components'] = $components;
        }
        if ($private) {
            $data['flags'] = self::EPHEMERAL;
        }

        return ['response' => ['type' => self::R_MESSAGE, 'data' => $data]];
    }

    private static function error(string $text): array
    {
        return self::reply('', [['description' => '⚠️ ' . mb_substr($text, 0, 1000), 'color' => self::RED]], [], true);
    }

    /** @param list<array<string, mixed>> $components */
    private static function row(array $components): array
    {
        return ['type' => 1, 'components' => array_slice($components, 0, 5)];
    }

    private static function button(string $label, string $id, int $style, string $emoji = '', bool $disabled = false): array
    {
        return array_filter([
            'type' => 2, 'style' => $style, 'label' => $label, 'custom_id' => mb_substr($id, 0, 100),
            'emoji' => $emoji !== '' ? ['name' => $emoji] : null, 'disabled' => $disabled ?: null,
        ], static fn ($v) => $v !== null);
    }

    private static function linkButton(string $label, string $url): array
    {
        return ['type' => 2, 'style' => 5, 'label' => $label, 'url' => $url];
    }

    /** Option values by name (also inside a sub command). @return array<string, mixed> */
    private static function options(mixed $options): array
    {
        $out = [];
        foreach (is_array($options) ? $options : [] as $o) {
            if (is_array($o) && isset($o['name']) && array_key_exists('value', $o)) {
                $out[(string) $o['name']] = $o['value'];
            }
        }

        return $out;
    }

    /** The text typed into the option that is being completed. */
    private static function focused(mixed $options): string
    {
        foreach (is_array($options) ? $options : [] as $o) {
            if (! is_array($o)) {
                continue;
            }
            if (! empty($o['focused'])) {
                return mb_substr((string) ($o['value'] ?? ''), 0, 100);
            }
            if (isset($o['options'])) {
                $inner = self::focused($o['options']);
                if ($inner !== '') {
                    return $inner;
                }
            }
        }

        return '';
    }

    /** @return array{label: string, logo: string} */
    private static function kind(Server $server): array
    {
        try {
            $k = EggKinds::describe(Watchdog::kindOf($server));
            $logo = (string) ($k['official'] ?? '');

            return ['label' => $k['id'] === 'server' ? '' : (string) $k['label'], 'logo' => str_starts_with($logo, 'https://') && empty($k['officialWide']) ? $logo : ''];
        } catch (Throwable) {
            return ['label' => '', 'logo' => ''];
        }
    }

    /** The Server Watchdog row (players seen in the last 5 minutes, status page), null without one. */
    private static function watch(Server $server): ?object
    {
        try {
            $row = DB::table('nexora_watchdog')->where('server_id', $server->id)->first(['players', 'status_page', 'status_slug', 'status_players', 'checked_at']);
        } catch (Throwable) {
            return null;
        }
        if ($row === null) {
            return null;
        }
        if ($row->checked_at === null || strtotime((string) $row->checked_at) < time() - 300) {
            $row->players = null;
        }

        return $row;
    }

    private static function location(Server $server): string
    {
        try {
            $l = $server->node?->location;
            if ($l === null) {
                return '';
            }
            $flag = '';
            $code = strtolower((string) (LocationFlags::resolve((int) $l->id, (string) $l->short, (string) $l->long)['country'] ?? ''));
            if (preg_match('/^[a-z]{2}$/', $code)) {
                $flag = mb_chr(0x1F1E6 + ord($code[0]) - 97) . mb_chr(0x1F1E6 + ord($code[1]) - 97) . ' ';
            }

            return $flag . mb_substr((string) ($l->long ?: $l->short), 0, 60);
        } catch (Throwable) {
            return '';
        }
    }

    public static function bytes(int|float $bytes): string
    {
        $bytes = (float) $bytes;
        if ($bytes < 1024 * 1024) {
            return round($bytes / 1024) . ' KiB';
        }
        if ($bytes < 1024 ** 3) {
            return round($bytes / 1024 ** 2) . ' MiB';
        }

        return number_format($bytes / 1024 ** 3, $bytes < 10 * 1024 ** 3 ? 2 : 1) . ' GiB';
    }

    /** Uptime from milliseconds: 3d 4h, 2h 5m, 4m. */
    public static function uptime(int $ms): string
    {
        $s = intdiv(max(0, $ms), 1000);
        $d = intdiv($s, 86400);
        $h = intdiv($s % 86400, 3600);
        $m = intdiv($s % 3600, 60);

        return $d > 0 ? $d . 'd ' . $h . 'h' : ($h > 0 ? $h . 'h ' . $m . 'm' : max(1, $m) . 'm');
    }

    /** Escapes Discord markdown in names. */
    private static function md(string $text): string
    {
        return (string) preg_replace('/([\\\\*_~`|>#\[\]()])/', '\\\\$1', $text);
    }
}
