<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:5eef9b1677
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Carbon\CarbonInterface;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Pterodactyl\Models\Node;
use Pterodactyl\Models\Server;
use Throwable;

/**
 * Server Watchdog (1.8.29, Theme Editor → Addons → Server Watchdog).
 *
 * Once a minute (Scheduler → nexora-watchdog) every node is asked for the state of all of its servers in one request.
 * For every watched server the watchdog keeps what it saw last and decides:
 *
 *   running  → uptime minute; a server that was down is "recovered"; a container that started over without anyone
 *              asking (uptime went back) "crashed and was started again by the node"; optional freeze check: the game
 *              query answered before and stays silent for N minutes → kill + start.
 *   offline  → nothing to do when a user, a schedule or an addon stopped it (the panel logs every power action, see
 *              powerEvents()); otherwise it crashed: event, notification, Discord, and (when allowed) a start, at most
 *              N per hour, with a growing pause between attempts.
 *
 * The same rows feed the uptime bars of the Watchdog page and the Public Status Page (StatusPageController).
 */
final class Watchdog
{
    public const string TABLE = 'nexora_watchdog';

    public const string UPTIME = 'nexora_watchdog_uptime';

    public const string EVENTS = 'nexora_watchdog_events';

    /** Events a server can post to Discord: key => label. */
    public const array DISCORD_EVENTS = [
        'crash' => 'Crashed',
        'freeze' => 'Froze (no answer)',
        'restart' => 'Restarted by the watchdog',
        'restart_failed' => 'Could not be started',
        'limit' => 'Too many crashes',
        'recovered' => 'Back online',
    ];

    /** Seconds a server must run before the freeze check starts (worlds load, mods start). */
    private const int FREEZE_GRACE = 300;

    /** Start attempts per outage before the watchdog gives up. */
    private const int MAX_ATTEMPTS = 3;

    /** Total time one tick may use; servers not reached are done the next minute. */
    private const float BUDGET = 48.0;

    /* ------------------------------------------------------------------ settings */

    private static function settings(): NexoraSettings
    {
        return app(NexoraSettings::class);
    }

    public static function enabled(): bool
    {
        return self::settings()->bool('watchdog_enabled');
    }

    /** Is a server of this egg watched? */
    public static function watches(int $eggId): bool
    {
        if (! self::enabled()) {
            return false;
        }
        $eggs = self::settings()->idList('watchdog_eggs');

        return $eggs === [] || in_array($eggId, $eggs, true);
    }

    /** May a server of this egg have a Public Status Page? */
    public static function statusFor(int $eggId): bool
    {
        if (! self::watches($eggId) || ! self::settings()->bool('status_pages')) {
            return false;
        }
        $eggs = self::settings()->idList('status_eggs');

        return $eggs === [] || in_array($eggId, $eggs, true);
    }

    public static function historyDays(): int
    {
        return max(7, min(90, (int) self::settings()->get('watchdog_history', '30')));
    }

    public static function maxRestarts(): int
    {
        return max(1, min(10, (int) self::settings()->get('watchdog_max_restarts', '3')));
    }

    public static function freezeAllowed(): bool
    {
        return self::settings()->get('watchdog_freeze', '1') === '1';
    }

    public static function discordAllowed(): bool
    {
        return self::settings()->get('watchdog_discord', '1') === '1';
    }

    /** The settings of a server (its row, or the defaults while it has none). */
    public static function row(int $serverId): object
    {
        try {
            $row = DB::table(self::TABLE)->where('server_id', $serverId)->first();
        } catch (Throwable) {
            $row = null;
        }

        return $row ?? self::blank($serverId);
    }

    private static function blank(int $serverId): object
    {
        return (object) [
            'server_id' => $serverId,
            'auto_restart' => self::settings()->get('watchdog_default_on', '1') === '1',
            'freeze_check' => false,
            'freeze_minutes' => 3,
            'max_restarts' => self::maxRestarts(),
            'notify_panel' => true,
            'discord_webhook' => null,
            'discord_events' => 'crash,freeze,restart_failed,limit,recovered',
            'discord_mention' => '',
            'status_page' => false,
            'status_slug' => null,
            'status_address' => true,
            'status_players' => true,
            'status_text' => '',
            'last_state' => '',
            'last_uptime' => 0,
            'want_running' => false,
            'last_running_at' => null,
            'down_since' => null,
            'down_reason' => '',
            'query_fails' => 0,
            'query_known' => false,
            'players' => null,
            'restart_attempts' => 0,
            'last_restart_at' => null,
            'checked_at' => null,
            'is_new' => true,
        ];
    }

    /** Writes columns of a server's row (creates the row on the first write). */
    public static function put(int $serverId, array $columns, ?bool $exists = null): void
    {
        $columns['updated_at'] = now();
        $exists ??= DB::table(self::TABLE)->where('server_id', $serverId)->exists();
        if ($exists) {
            DB::table(self::TABLE)->where('server_id', $serverId)->update($columns);

            return;
        }
        $blank = (array) self::blank($serverId);
        unset($blank['is_new']);
        DB::table(self::TABLE)->insert(array_merge($blank, $columns, ['created_at' => now()]));
    }

    public static function webhook(object $row): string
    {
        $raw = (string) ($row->discord_webhook ?? '');
        if ($raw === '') {
            return '';
        }
        try {
            return Crypt::decryptString($raw);
        } catch (Throwable) {
            return '';
        }
    }

    /** Only Discord's own webhook addresses are accepted (nothing else is ever called). */
    public static function validWebhook(string $url): bool
    {
        return (bool) preg_match('#^https://(?:(?:canary|ptb)\.)?discord(?:app)?\.com/api/webhooks/\d{5,25}/[A-Za-z0-9_-]{20,140}$#', $url);
    }

    public static function validMention(string $mention): bool
    {
        return $mention === '' || $mention === '@here' || $mention === '@everyone' || (bool) preg_match('/^<@[&!]?\d{5,25}>$/', $mention);
    }

    /* ------------------------------------------------------------------ the minute tick */

    public static function tick(): void
    {
        if (! self::enabled()) {
            return;
        }
        $started = microtime(true);
        $now = now();

        try {
            $with = ['node', 'allocation'];
            if (method_exists(Server::class, 'transfer')) {
                $with[] = 'transfer';
            }
            $query = Server::query()->with($with);
            $eggs = self::settings()->idList('watchdog_eggs');
            if ($eggs !== []) {
                $query->whereIn('egg_id', $eggs);
            }
            $servers = $query->orderBy('node_id')->orderBy('id')->limit(5000)->get();
        } catch (Throwable $e) {
            Log::warning('Nexora watchdog: could not load the servers: ' . $e->getMessage());

            return;
        }
        if ($servers->isEmpty()) {
            self::cleanup($now);

            return;
        }

        $ids = $servers->pluck('id')->map(static fn ($id): int => (int) $id)->all();
        $rows = [];
        foreach (array_chunk($ids, 500) as $chunk) {
            foreach (DB::table(self::TABLE)->whereIn('server_id', $chunk)->get() as $r) {
                $rows[(int) $r->server_id] = $r;
            }
        }
        $since = $now->copy()->subMinutes(3);
        $power = self::powerEvents($ids, $since);

        foreach ($servers->groupBy('node_id') as $nodeServers) {
            /** @var Server $first */
            $first = $nodeServers->first();
            $states = $first->node instanceof Node ? self::nodeStates($first->node) : null;

            foreach ($nodeServers as $server) {
                if (microtime(true) - $started > self::BUDGET) {
                    break 2;
                }
                try {
                    $reading = match (true) {
                        $states === null => ['state' => 'unknown', 'uptime' => 0, 'suspended' => false],
                        $states === false => self::serverState($server),
                        default => $states[$server->uuid] ?? ['state' => 'offline', 'uptime' => 0, 'suspended' => false],
                    };
                    self::process($server, $rows[(int) $server->id] ?? self::blank((int) $server->id), $reading, $power[(int) $server->id] ?? [], $now);
                } catch (Throwable $e) {
                    Log::info('Nexora watchdog: ' . $server->uuidShort . ': ' . $e->getMessage());
                }
            }
        }

        self::cleanup($now);
    }

    /**
     * All servers of a node with one request (Wings GET /api/servers).
     * null = the node did not answer (nothing is known), false = an answer without server ids (ask per server).
     *
     * @return array<string, array{state: string, uptime: int, suspended: bool}>|null|false
     */
    public static function nodeStates(Node $node): array|null|false
    {
        $key = 'nexora:wd:node:' . $node->id;
        if (Cache::get($key) === 'down') {
            return null;
        }
        try {
            $base = method_exists($node, 'getConnectionAddress')
                ? $node->getConnectionAddress()
                : sprintf('%s://%s:%s', $node->scheme ?? 'https', $node->fqdn, $node->daemonListen ?? $node->daemon_listen ?? 8080);
            $token = method_exists($node, 'getDecryptedKey') ? $node->getDecryptedKey() : decrypt($node->daemon_token);
            $json = Http::baseUrl(rtrim((string) $base, '/'))->withToken((string) $token)->acceptJson()->timeout(8)
                ->withOptions(['verify' => app()->environment('production')])
                ->get('/api/servers')->throw()->json();
        } catch (Throwable) {
            Cache::put($key, 'down', now()->addSeconds(50));

            return null;
        }
        if (! is_array($json)) {
            return false;
        }
        $out = [];
        foreach ($json as $item) {
            $uuid = (string) ($item['configuration']['uuid'] ?? $item['uuid'] ?? '');
            if ($uuid === '') {
                continue;
            }
            $out[$uuid] = [
                'state' => (string) ($item['state'] ?? 'offline'),
                'uptime' => (int) ($item['utilization']['uptime'] ?? 0),
                'suspended' => (bool) ($item['is_suspended'] ?? false),
            ];
        }

        // An answer without any uuid (other Wings version): ask per server instead.
        return $out === [] && $json !== [] ? false : $out;
    }

    /** One server, when the node list is not available. @return array{state: string, uptime: int, suspended: bool} */
    private static function serverState(Server $server): array
    {
        try {
            $contract = 'Pterodactyl\\Contracts\\Servers\\ReadsServerState';
            if (interface_exists($contract) && app()->bound($contract)) {
                $s = app($contract)->read($server);

                return ['state' => (string) $s->state, 'uptime' => (int) $s->uptime, 'suspended' => (bool) $s->isSuspended];
            }
            $repo = 'Pterodactyl\\Repositories\\Wings\\DaemonServerRepository';
            if (class_exists($repo)) {
                $d = app($repo)->setServer($server)->getDetails();

                return ['state' => (string) ($d['state'] ?? 'offline'), 'uptime' => (int) ($d['utilization']['uptime'] ?? 0), 'suspended' => (bool) ($d['is_suspended'] ?? false)];
            }
        } catch (Throwable) {
        }

        return ['state' => 'unknown', 'uptime' => 0, 'suspended' => false];
    }

    /**
     * Power actions of the last minutes per server, newest first: the panel logs every start / stop / restart / kill
     * (users, API keys, schedules and the addons, which all use the panel's power service), plus "stop" typed in the console.
     *
     * @param  list<int>  $ids
     * @return array<int, list<array{0: string, 1: int}>> server id => [['stop', unix time], ['start', unix time], ...]
     */
    private static function powerEvents(array $ids, CarbonInterface $since): array
    {
        $out = [];
        try {
            $morph = (new Server())->getMorphClass();
            foreach (array_chunk($ids, 500) as $chunk) {
                $rows = DB::table('activity_logs as l')
                    ->join('activity_log_subjects as s', 's.activity_log_id', '=', 'l.id')
                    ->where('s.subject_type', $morph)
                    ->whereIn('s.subject_id', $chunk)
                    ->where('l.timestamp', '>=', $since)
                    ->where(static function ($q): void {
                        $q->where('l.event', 'like', 'server:power.%')->orWhere('l.event', 'server:console.command');
                    })
                    ->orderByDesc('l.timestamp')
                    ->limit(2000)
                    ->get(['s.subject_id', 'l.event', 'l.properties', 'l.timestamp']);
                foreach ($rows as $r) {
                    $event = (string) $r->event;
                    $at = Carbon::parse($r->timestamp)->getTimestamp();
                    if ($event === 'server:console.command') {
                        $props = json_decode((string) $r->properties, true);
                        $command = strtolower(trim((string) ($props['command'] ?? '')));
                        if (! in_array(strtok($command, ' '), ['stop', 'end', 'quit', 'exit', 'shutdown', 'restart', 'reboot'], true)) {
                            continue;
                        }
                        $out[(int) $r->subject_id][] = [in_array(strtok($command, ' '), ['restart', 'reboot'], true) ? 'restart' : 'stop', $at];

                        continue;
                    }
                    $out[(int) $r->subject_id][] = [substr($event, strlen('server:power.')), $at];
                }
            }
        } catch (Throwable) {
            // without the log every offline server would look intentional: nothing is restarted this minute
            return array_fill_keys($ids, [['unknown', PHP_INT_MAX]]);
        }

        return $out;
    }

    /**
     * @param  array{state: string, uptime: int, suspended: bool}  $reading
     * @param  list<array{0: string, 1: int}>  $power  power actions of the last minutes, newest first
     */
    private static function process(Server $server, object $row, array $reading, array $power, CarbonInterface $now): void
    {
        $sid = (int) $server->id;
        $exists = ! isset($row->is_new);
        $state = $reading['state'];
        $update = ['checked_at' => $now];
        $minute = 'idle';
        $players = null;

        if ($state === 'unknown') {
            // node not reachable: nothing is known, nothing is counted
            self::put($sid, $update, $exists);

            return;
        }

        if (ServerStatus::busy($server) || $reading['suspended'] || ($server->transfer ?? null) !== null) {
            self::put($sid, $update + ['last_state' => 'busy', 'want_running' => false, 'down_since' => null, 'down_reason' => '', 'restart_attempts' => 0, 'query_fails' => 0], $exists);
            self::count($sid, $now, 'idle', null);

            return;
        }

        // Only what happened since the previous check (a little earlier, so nothing falls between two checks).
        // The kill / start the watchdog sent itself (logged by the panel like any power action) are not a user's intent.
        $from = $row->checked_at !== null ? Carbon::parse($row->checked_at)->getTimestamp() - 15 : $now->getTimestamp() - 180;
        $own = (int) Cache::get('nexora:wd:own:' . $sid, 0);
        $power = array_values(array_map(static fn (array $p): string => $p[0], array_filter(
            $power,
            static fn (array $p): bool => $p[1] >= $from && ! ($own > 0 && in_array($p[0], ['kill', 'start'], true) && abs($p[1] - $own) <= 20),
        )));
        $intentStop = (bool) array_intersect($power, ['stop', 'kill', 'unknown']);
        $intentRestart = in_array('restart', $power, true) || in_array('start', $power, true);
        $wasDown = $row->down_since !== null;

        if ($state === 'running') {
            $minute = 'up';
            // The container started over although nobody asked: it crashed and Wings' own crash detection started it.
            if (! $wasDown && ($row->last_state ?? '') === 'running' && (bool) $row->want_running && $reading['uptime'] > 0
                && $reading['uptime'] + 5_000 < (int) $row->last_uptime && ! $intentRestart && ! $intentStop) {
                self::event($server, $row, 'crash', 'Crashed and was started again by the node.');
            }
            if ($wasDown) {
                $seconds = max(0, $now->getTimestamp() - Carbon::parse($row->down_since)->getTimestamp());
                self::event($server, $row, 'recovered', 'Online again after ' . self::duration($seconds) . '.', $seconds);
            }
            $update += ['want_running' => true, 'last_running_at' => $now, 'down_since' => null, 'down_reason' => '', 'restart_attempts' => 0];

            // Freeze check + players (Public Status Page), only when wanted.
            $freeze = self::freezeAllowed() && (bool) $row->freeze_check;
            $needPlayers = (bool) $row->status_page && self::statusFor((int) $server->egg_id);
            if ($freeze || $needPlayers) {
                $check = GameQuery::check($server, self::kindOf($server));
                $players = $check['players'];
                $fails = $check['answered'] ? 0 : (int) $row->query_fails + 1;
                $update += ['players' => $players, 'query_known' => $check['known'] || (bool) $row->query_known, 'query_fails' => min(250, $fails)];
                if ($freeze && $check['known'] && ! $check['answered'] && $reading['uptime'] >= self::FREEZE_GRACE * 1000
                    && $fails >= max(2, min(15, (int) $row->freeze_minutes))) {
                    $update['query_fails'] = 0;
                    $restarted = false;
                    if (Cache::add('nexora:wd:freeze:' . $sid, 1, now()->addMinutes(20))) {
                        self::event($server, $row, 'freeze', 'Running, but the game did not answer for ' . $fails . ' minutes.');
                        $restarted = self::underLimit($server, $row) && self::restart($server, $row, 1, true);
                    }
                    if ($restarted) {
                        $update = array_merge($update, ['down_since' => $now, 'down_reason' => 'freeze', 'restart_attempts' => 1, 'last_restart_at' => $now]);
                        $minute = 'down';
                    }
                }
            }
        } elseif ($state === 'starting') {
            $minute = $wasDown ? 'down' : 'idle';
            $update['want_running'] = true;
        } elseif ($state === 'stopping') {
            $minute = $wasDown ? 'down' : 'idle';
            if (! $wasDown) {
                $update['want_running'] = false;
            }
        } elseif ($intentStop) {
            // stopped or killed by a user, a schedule or an addon (also while it was down: the user takes over)
            $update += ['want_running' => false, 'down_since' => null, 'down_reason' => '', 'restart_attempts' => 0];
        } elseif (! (bool) $row->want_running) {
            // offline and supposed to be offline
        } elseif ($intentRestart && ! $wasDown) {
            // a restart in progress (stopping → offline → starting): look again next minute
        } else {
            $minute = 'down';
            if (! $wasDown) {
                $update += ['down_since' => $now, 'down_reason' => 'crash', 'restart_attempts' => 0];
                $row->restart_attempts = 0;
                $row->down_since = $now;
                self::event($server, $row, 'crash', 'The server went offline by itself (it was not stopped by a user, a schedule or an addon).');
            }
            $update = array_merge($update, self::recover($server, $row, $now));
        }

        $update['last_state'] = $state;
        $update['last_uptime'] = max(0, $reading['uptime']);
        self::put($sid, $update, $exists);
        self::count($sid, $now, $minute, $players);
    }

    /**
     * Starts a crashed server again: a pause of 0, 2 and 4 minutes before the attempts, at most MAX_ATTEMPTS per
     * outage and the hourly limit. restart_attempts above MAX_ATTEMPTS = given up and already reported.
     */
    private static function recover(Server $server, object $row, CarbonInterface $now): array
    {
        if (! (bool) $row->auto_restart) {
            return [];
        }
        $attempts = (int) $row->restart_attempts;
        $last = $row->last_restart_at !== null ? $now->getTimestamp() - Carbon::parse($row->last_restart_at)->getTimestamp() : PHP_INT_MAX;
        if ($attempts > self::MAX_ATTEMPTS) {
            return [];
        }
        if ($attempts === self::MAX_ATTEMPTS) {
            if ($last < 150) {
                return [];
            }
            self::event($server, $row, 'restart_failed', 'Still offline after ' . self::MAX_ATTEMPTS . ' start attempts. The watchdog stops trying; check the console for the cause.');

            return ['restart_attempts' => self::MAX_ATTEMPTS + 1];
        }
        if ($attempts > 0 && $last < $attempts * 120 - 15) {
            return [];
        }
        if (! self::underLimit($server, $row)) {
            return ['restart_attempts' => self::MAX_ATTEMPTS + 1];
        }
        if (! self::restart($server, $row, $attempts + 1, false)) {
            self::event($server, $row, 'restart_failed', 'The node did not accept the start command.');

            return ['restart_attempts' => self::MAX_ATTEMPTS + 1, 'last_restart_at' => $now];
        }

        return ['restart_attempts' => $attempts + 1, 'last_restart_at' => $now];
    }

    /** Fewer watchdog restarts in the last hour than allowed? Reports "limit" once when not. */
    private static function underLimit(Server $server, object $row): bool
    {
        $max = min(self::maxRestarts(), max(1, (int) $row->max_restarts));
        $count = DB::table(self::EVENTS)->where('server_id', $server->id)->where('type', 'restart')->where('created_at', '>=', now()->subHour())->count();
        if ($count < $max) {
            return true;
        }
        if (Cache::add('nexora:wd:limit:' . $server->id, 1, now()->addHour())) {
            self::event($server, $row, 'limit', 'Restarted ' . $count . ' times in the last hour. The watchdog leaves it off now; check the console for the cause.');
        }

        return false;
    }

    /** start (a frozen server: kill first). The panel's power service logs it like any power action. */
    private static function restart(Server $server, object $row, int $attempt, bool $kill): bool
    {
        $send = static function (string $signal) use ($server): void {
            $contract = 'Pterodactyl\\Contracts\\Servers\\SendsServerPower';
            if (interface_exists($contract) && app()->bound($contract)) {
                app($contract)->send($server, $signal);

                return;
            }
            $repo = 'Pterodactyl\\Repositories\\Wings\\DaemonPowerRepository';
            if (class_exists($repo)) {
                app($repo)->setServer($server)->send($signal);

                return;
            }
            (new WingsFiles($server))->power($signal);
        };
        Cache::put('nexora:wd:own:' . $server->id, now()->getTimestamp(), now()->addMinutes(10));
        try {
            if ($kill) {
                $send('kill');
                usleep(1_500_000);
            }
            $send('start');
        } catch (Throwable $e) {
            Log::info('Nexora watchdog: could not start ' . $server->uuidShort . ': ' . $e->getMessage());

            return false;
        }
        self::event($server, $row, 'restart', $kill ? 'Killed the frozen server and started it again.' : 'Started again (attempt ' . $attempt . ' of ' . self::MAX_ATTEMPTS . ').');

        return true;
    }

    /** Adds one minute to the hour bucket of a server. */
    private static function count(int $serverId, CarbonInterface $now, string $minute, ?int $players): void
    {
        if (! in_array($minute, ['up', 'down', 'idle'], true)) {
            return;
        }
        $hour = $now->copy()->startOfHour();
        $row = DB::table(self::UPTIME)->where('server_id', $serverId)->where('hour', $hour)->first();
        if ($row === null) {
            try {
                DB::table(self::UPTIME)->insert(['server_id' => $serverId, 'hour' => $hour, 'up' => 0, 'down' => 0, 'idle' => 0, 'players_max' => 0, $minute => 1] + ($players !== null ? ['players_max' => max(0, $players)] : []));

                return;
            } catch (Throwable) {
                $row = DB::table(self::UPTIME)->where('server_id', $serverId)->where('hour', $hour)->first();
                if ($row === null) {
                    return;
                }
            }
        }
        $update = [$minute => min(60, (int) $row->{$minute} + 1)];
        if ($players !== null && $players > (int) $row->players_max) {
            $update['players_max'] = $players;
        }
        DB::table(self::UPTIME)->where('server_id', $serverId)->where('hour', $hour)->update($update);
    }

    /** Old uptime, events and shared logs are removed once an hour. */
    private static function cleanup(CarbonInterface $now): void
    {
        if (! Cache::add('nexora:wd:cleanup', 1, now()->addHour())) {
            return;
        }
        try {
            $cut = $now->copy()->subDays(self::historyDays());
            DB::table(self::UPTIME)->where('hour', '<', $cut)->delete();
            DB::table(self::EVENTS)->where('created_at', '<', $cut)->delete();
            DB::table(LogDoctor::TABLE)->where('expires_at', '<', $now)->delete();
            // rows of deleted servers
            DB::table(self::TABLE)->whereNotIn('server_id', DB::table('servers')->select('id'))->delete();
        } catch (Throwable $e) {
            Log::info('Nexora watchdog: cleanup failed: ' . $e->getMessage());
        }
    }

    /* ------------------------------------------------------------------ events and alerts */

    private const array EVENT_LOOK = [
        // icon, tone (panel), colour (Discord), title
        'crash' => ['triangle-exclamation', 'danger', 0xEF4444, '{server} crashed'],
        'freeze' => ['snowflake', 'warning', 0xF59E0B, '{server} froze'],
        'restart' => ['rotate-right', 'accent', 0x3B82F6, '{server} was restarted by the watchdog'],
        'restart_failed' => ['circle-xmark', 'danger', 0xDC2626, '{server} could not be started'],
        'limit' => ['hand', 'warning', 0xF97316, '{server} keeps crashing'],
        'recovered' => ['circle-check', 'success', 0x22C55E, '{server} is back online'],
        'test' => ['bell', 'accent', 0x8B5CF6, 'Test alert from {server}'],
    ];

    public static function event(Server $server, object $row, string $type, string $message, ?int $duration = null): void
    {
        try {
            DB::table(self::EVENTS)->insert([
                'server_id' => (int) $server->id,
                'type' => $type,
                'message' => mb_substr($message, 0, 300),
                'duration' => $duration,
                'created_at' => now(),
            ]);
        } catch (Throwable) {
        }
        // "restart" right after "crash" is part of the same story: only the panel timeline shows it, Discord gets it when picked.
        [$icon, $tone, , $title] = self::EVENT_LOOK[$type] ?? self::EVENT_LOOK['crash'];
        $title = str_replace('{server}', (string) $server->name, $title);
        if ((bool) ($row->notify_panel ?? true) && in_array($type, ['crash', 'freeze', 'restart_failed', 'limit', 'recovered'], true)) {
            Notifications::push((int) $server->owner_id, 'watchdog_' . $type, $title, $message, '/server/' . $server->uuidShort . '/watchdog', $icon, $tone, 'server:' . $server->uuidShort . ':watchdog:' . $type);
        }
        if (self::discordAllowed()) {
            $events = array_filter(explode(',', (string) ($row->discord_events ?? '')));
            $url = self::webhook($row);
            if ($url !== '' && in_array($type, $events, true)) {
                self::discord($url, $server, $type, $message, (string) ($row->discord_mention ?? ''), $duration);
            }
        }
        // 1.8.30 Discord Bot addon: a direct message to the owner / subusers who linked Discord and want alerts.
        DiscordBot::alert($server, $type, $message, $duration);
    }

    /** Posts one alert to a Discord webhook. Returns an error text, '' when it worked. */
    public static function discord(string $url, Server $server, string $type, string $message, string $mention = '', ?int $duration = null): string
    {
        if (! self::validWebhook($url)) {
            return 'That is not a Discord webhook address.';
        }
        [, , $color, $title] = self::EVENT_LOOK[$type] ?? self::EVENT_LOOK['crash'];
        $brand = MailTemplates::brandName();
        $fields = [['name' => 'Server', 'value' => mb_substr((string) $server->name, 0, 100), 'inline' => true]];
        try {
            $kind = EggKinds::describe(self::kindOf($server));
            $fields[] = ['name' => 'Game', 'value' => $kind['label'], 'inline' => true];
        } catch (Throwable) {
        }
        if ($duration !== null) {
            $fields[] = ['name' => 'Downtime', 'value' => self::duration($duration), 'inline' => true];
        }
        $panel = rtrim((string) config('app.url'), '/');
        $payload = [
            'username' => mb_substr($brand !== '' ? $brand . ' Watchdog' : 'Server Watchdog', 0, 80),
            'content' => self::validMention($mention) && $mention !== '' && $type !== 'recovered' ? $mention : null,
            'allowed_mentions' => ['parse' => ['everyone', 'roles', 'users']],
            'embeds' => [[
                'title' => mb_substr(str_replace('{server}', (string) $server->name, $title), 0, 250),
                'description' => mb_substr($message, 0, 1000),
                'url' => $panel !== '' ? $panel . '/server/' . $server->uuidShort . '/watchdog' : null,
                'color' => $color,
                'fields' => $fields,
                'footer' => ['text' => $brand !== '' ? $brand : 'Server Watchdog'],
                'timestamp' => now()->toIso8601String(),
            ]],
        ];
        try {
            $response = Http::timeout(5)->acceptJson()->post($url, array_filter($payload, static fn ($v) => $v !== null));
            if ($response->successful()) {
                return '';
            }

            return $response->status() === 404 ? 'Discord says this webhook does not exist (deleted?).' : 'Discord answered with error ' . $response->status() . '.';
        } catch (Throwable) {
            return 'Discord could not be reached.';
        }
    }

    /** 99.95% / 100% / – (no data). */
    public static function percent(?float $value): string
    {
        if ($value === null) {
            return '–';
        }
        if ($value >= 99.995) {
            return '100%';
        }
        $text = number_format($value, 2, '.', '');

        return rtrim(rtrim($text, '0'), '.') . '%';
    }

    public static function duration(int $seconds): string
    {
        if ($seconds < 60) {
            return max(1, $seconds) . ' s';
        }
        if ($seconds < 3600) {
            return intdiv($seconds, 60) . ' min';
        }
        if ($seconds < 86400) {
            $m = intdiv($seconds % 3600, 60);

            return intdiv($seconds, 3600) . ' h' . ($m ? ' ' . $m . ' min' : '');
        }

        return intdiv($seconds, 86400) . ' d ' . intdiv($seconds % 86400, 3600) . ' h';
    }

    public static function kindOf(Server $server): string
    {
        static $memo = [];
        $key = (int) $server->egg_id . '|' . (string) ($server->image ?? '');
        if (isset($memo[$key])) {
            return $memo[$key];
        }
        try {
            $egg = DB::table('eggs')->where('id', $server->egg_id)->first(['id', 'name']);
            $look = self::settings()->eggLook((int) $server->egg_id, (string) ($egg->name ?? ''), EggGroups::for((int) $server->egg_id), (string) ($server->image ?? ''));

            return $memo[$key] = (string) ($look['kind']['id'] ?? 'server');
        } catch (Throwable) {
            return $memo[$key] = 'server';
        }
    }

    /* ------------------------------------------------------------------ history for the pages */

    /**
     * Uptime of a server: 24 hourly bars, 30 daily bars and the percentages.
     *
     * @return array<string, mixed>
     */
    public static function history(int $serverId): array
    {
        $now = now();
        $from = $now->copy()->startOfHour()->subDays(30);
        $rows = DB::table(self::UPTIME)->where('server_id', $serverId)->where('hour', '>=', $from)->orderBy('hour')->get();
        $byHour = [];
        foreach ($rows as $r) {
            $byHour[Carbon::parse($r->hour)->format('Y-m-d H')] = $r;
        }

        $hours = [];
        for ($i = 23; $i >= 0; $i--) {
            $h = $now->copy()->startOfHour()->subHours($i);
            $r = $byHour[$h->format('Y-m-d H')] ?? null;
            $hours[] = self::bar($h->toIso8601String(), $r ? [(int) $r->up, (int) $r->down, (int) $r->idle, (int) $r->players_max] : [0, 0, 0, 0]);
        }

        $days = [];
        for ($i = 29; $i >= 0; $i--) {
            $d = $now->copy()->startOfDay()->subDays($i);
            $sum = [0, 0, 0, 0];
            foreach ($byHour as $key => $r) {
                if (str_starts_with($key, $d->format('Y-m-d'))) {
                    $sum = [$sum[0] + (int) $r->up, $sum[1] + (int) $r->down, $sum[2] + (int) $r->idle, max($sum[3], (int) $r->players_max)];
                }
            }
            $days[] = self::bar($d->toIso8601String(), $sum);
        }

        $pct = static function (array $bars): ?float {
            $up = array_sum(array_column($bars, 'up'));
            $down = array_sum(array_column($bars, 'down'));

            return $up + $down > 0 ? round($up / ($up + $down) * 100, 2) : null;
        };

        return ['hours' => $hours, 'days' => $days, 'uptime24h' => $pct($hours), 'uptime30d' => $pct($days), 'uptime7d' => $pct(array_slice($days, -7))];
    }

    /** @param array{0: int, 1: int, 2: int, 3: int} $v up, down, idle, players */
    private static function bar(string $at, array $v): array
    {
        [$up, $down, $idle, $players] = $v;
        $tracked = $up + $down;
        $status = $up + $down + $idle === 0 ? 'none' : ($tracked === 0 ? 'idle' : ($down === 0 ? 'up' : ($down / $tracked > .5 ? 'down' : 'partial')));

        return ['at' => $at, 'up' => $up, 'down' => $down, 'idle' => $idle, 'players' => $players, 'status' => $status];
    }

    /** @return list<array<string, mixed>> */
    public static function events(int $serverId, int $limit = 50): array
    {
        return DB::table(self::EVENTS)->where('server_id', $serverId)->orderByDesc('created_at')->orderByDesc('id')->limit($limit)->get()
            ->map(static fn (object $e): array => [
                'id' => (int) $e->id,
                'type' => (string) $e->type,
                'message' => (string) $e->message,
                'duration' => $e->duration !== null ? (int) $e->duration : null,
                'at' => Carbon::parse($e->created_at)->toIso8601String(),
            ])->all();
    }

    /** "online", "offline", "starting", "stopping", "down" (crashed / frozen), "suspended" or "unknown". */
    public static function publicState(object $row): string
    {
        if (($row->down_since ?? null) !== null) {
            return 'down';
        }
        $state = (string) ($row->last_state ?? '');
        if ($row->checked_at === null || Carbon::parse($row->checked_at)->lt(now()->subMinutes(5))) {
            return 'unknown';
        }

        return match ($state) {
            'running' => 'online',
            'starting' => 'starting',
            'stopping' => 'stopping',
            'busy' => 'suspended',
            'offline' => 'offline',
            default => 'unknown',
        };
    }
}
