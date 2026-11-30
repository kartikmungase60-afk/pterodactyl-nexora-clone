<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:ac0686aabf
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\ValidationException;
use Pterodactyl\Models\Egg;
use Pterodactyl\Models\Node;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;
use RuntimeException;
use Throwable;

/**
 * Free Servers addon (Theme Editor → Addons → Free Servers).
 *
 * Users create servers themselves (game → location → name). Every free server has a renew timer:
 * the user presses "Renew" every few hours. When the timer runs out the server is switched off
 * (1.64.0: really stopped - stop, then kill - and kept off until it is renewed; or suspended, as the
 * admin chooses). A server that is not renewed is deleted after a number of days. Reminder e-mails go
 * out before the timer runs out, when the server is switched off, once a day while it is off and
 * when it is deleted.
 *
 * 1.64.0: the "Player Activity" mode (stop when nobody is online) was removed, it was not reliable.
 *
 * The timer part runs once a minute from the panel's "schedule:run" cron (see routes/nexora.php).
 */
final class FreeServers
{
    public const string TABLE = 'nexora_free_servers';

    /** Most player checks (server state + ping) per scheduler run. */
    private const int CHECKS_PER_TICK = 25;

    /** Most e-mails per scheduler run, so one run never takes minutes. */
    private const int MAILS_PER_TICK = 40;

    private int $mails = 0;

    public function __construct(private NexoraSettings $settings) {}

    public static function make(): self
    {
        return new self(app(NexoraSettings::class));
    }

    /* ------------------------------------------------------------------ settings */

    public function enabled(): bool
    {
        return $this->settings->bool('free_servers');
    }

    /** Always the renew timer (1.64.0: the player activity mode was removed). */
    public function mode(): string
    {
        return 'renew';
    }

    /** What happens when the timer runs out: 'stop' (switched off, Renew starts it again) or 'suspend'. */
    public function expireAction(): string
    {
        return $this->settings->get('free_expire_action', 'stop') === 'suspend' ? 'suspend' : 'stop';
    }

    /** Start the server again right after a renew of a server that was switched off. */
    public function startAfterRenew(): bool
    {
        return $this->settings->get('free_renew_start', '1') === '1';
    }

    /** Is this free server switched off because its timer ran out (stop action)? */
    public static function isStopped(object $row): bool
    {
        return ($row->stopped_at ?? null) !== null;
    }

    public function resourceMode(): string
    {
        return $this->settings->get('free_resource_mode') === 'pool' ? 'pool' : 'fixed';
    }

    private function int(string $key, int $min, int $max, int $default): int
    {
        $raw = $this->settings->get($key, (string) $default);

        return max($min, min($max, is_numeric($raw) ? (int) $raw : $default));
    }

    /** How long one Renew keeps the server alive: hours + extra minutes (at least 1 minute, at most 7 days). */
    public function renewMinutes(): int
    {
        $total = $this->int('free_renew_hours', 0, 168, 2) * 60 + $this->int('free_renew_minutes', 0, 59, 0);

        return max(1, min(168 * 60, $total));
    }

    /**
     * How long the Renew button stays locked after a renew. Always shorter than the renew time,
     * otherwise the server could run out before it can be renewed again.
     */
    public function cooldownMinutes(): int
    {
        $wanted = $this->int('free_renew_cooldown', 1, 10080, 30);

        return max(1, min($wanted, $this->renewMinutes() - 1));
    }

    /** "2 hours 30 minutes", "45 minutes", "1 hour", "3 days". */
    public static function durationText(int $minutes): string
    {
        $minutes = max(1, $minutes);
        if ($minutes >= 2880 && $minutes % 1440 === 0) {
            return intdiv($minutes, 1440) . ' days';
        }
        $h = intdiv($minutes, 60);
        $m = $minutes % 60;
        $parts = [];
        if ($h > 0) {
            $parts[] = $h . ($h === 1 ? ' hour' : ' hours');
        }
        if ($m > 0) {
            $parts[] = $m . ($m === 1 ? ' minute' : ' minutes');
        }

        return implode(' ', $parts);
    }

    /** When Renew can be pressed again (renew timer, not suspended); null when it can be pressed now. */
    public function renewAvailableAt(object $row): ?CarbonImmutable
    {
        if ($row->suspended_at !== null || self::isStopped($row) || $row->renewed_at === null) {
            return null;
        }
        $at = CarbonImmutable::parse((string) $row->renewed_at)->addMinutes($this->cooldownMinutes());

        return $at->gt(now()) ? $at : null;
    }

    public function idleMinutes(): int
    {
        return $this->int('free_idle_minutes', 5, 240, 10);
    }

    /**
     * How players are counted in "players" mode:
     *   auto     ask the game (Minecraft, Bedrock, Steam A2S, FiveM); network traffic when it does not answer
     *   query    only ask the game; servers that do not answer keep running
     *   network  only network traffic (any game)
     */
    public function checkMode(): string
    {
        $mode = $this->settings->get('free_player_check', 'auto');

        return in_array($mode, ['auto', 'query', 'network'], true) ? $mode : 'auto';
    }

    /** Below this much traffic (KB per minute, in + out) nobody is connected. */
    public function idleTraffic(): int
    {
        return $this->int('free_idle_traffic', 4, 4096, 96);
    }

    /** 1.64.0: "suspend unused servers" belonged to the removed player activity mode. */
    public function unusedDays(): int
    {
        return 0;
    }

    public function deleteDays(): int
    {
        return $this->settings->bool('free_delete_enabled') ? $this->int('free_delete_days', 1, 90, 7) : 0;
    }

    public function maxServers(): int
    {
        return $this->int('free_max_servers', 1, 50, 1);
    }

    /** @return list<int> */
    public function eggIds(): array
    {
        return array_values(array_filter(array_map('intval', explode(',', $this->settings->get('free_eggs')))));
    }

    /** @return list<int> admin's choice; empty means every location */
    public function locationIds(): array
    {
        return array_values(array_filter(array_map('intval', explode(',', $this->settings->get('free_locations')))));
    }

    /** @return array{memory: int, cpu: int, disk: int} resources of one server in "fixed" mode */
    public function fixed(): array
    {
        return [
            'memory' => $this->int('free_memory', 128, 65536, 1024),
            'cpu' => $this->int('free_cpu', 10, 1600, 100),
            'disk' => $this->int('free_disk', 512, 512000, 5120),
        ];
    }

    /** @return array{memory: int, cpu: int, disk: int} the whole pool of one user in "pool" mode */
    public function pool(): array
    {
        return [
            'memory' => $this->int('free_pool_memory', 256, 131072, 4096),
            'cpu' => $this->int('free_pool_cpu', 25, 3200, 200),
            'disk' => $this->int('free_pool_disk', 1024, 1024000, 20480),
        ];
    }

    /** @return array{memory: int, cpu: int, disk: int} smallest server in "pool" mode */
    public function minimum(): array
    {
        $pool = $this->pool();

        return [
            'memory' => min($pool['memory'], $this->int('free_min_memory', 128, 65536, 512)),
            'cpu' => min($pool['cpu'], $this->int('free_min_cpu', 5, 1600, 25)),
            'disk' => min($pool['disk'], $this->int('free_min_disk', 256, 512000, 1024)),
        ];
    }

    /* ------------------------------------------------------------------ user side */

    /** Resources the user's free servers use now. @return array{memory: int, cpu: int, disk: int, servers: int} */
    public function usage(int $userId): array
    {
        $row = DB::table(self::TABLE)->where('user_id', $userId)
            ->selectRaw('COUNT(*) as c, COALESCE(SUM(memory),0) as m, COALESCE(SUM(cpu),0) as p, COALESCE(SUM(disk),0) as d')
            ->first();

        return ['servers' => (int) ($row->c ?? 0), 'memory' => (int) ($row->m ?? 0), 'cpu' => (int) ($row->p ?? 0), 'disk' => (int) ($row->d ?? 0)];
    }

    /**
     * Games the user can pick, with the same look as the server cards.
     *
     * @return list<array<string, mixed>>
     */
    public function eggs(): array
    {
        $ids = $this->eggIds();
        if ($ids === []) {
            return [];
        }
        $groups = [];
        try {
            $groups = EggGroups::all();
        } catch (Throwable) {
            $groups = [];
        }
        $out = [];
        foreach (DB::table('eggs')->whereIn('id', $ids)->orderBy('name')->get(['id', 'name', 'description']) as $egg) {
            $look = $this->settings->eggLook((int) $egg->id, (string) $egg->name, (string) ($groups[(int) $egg->id] ?? ''));
            $out[] = [
                'id' => (int) $egg->id,
                'name' => (string) $egg->name,
                'description' => mb_substr(trim(strip_tags((string) ($egg->description ?? ''))), 0, 160),
                'group' => (string) ($groups[(int) $egg->id] ?? ''),
                ...$look,
            ];
        }

        return $out;
    }

    /**
     * Locations the user can pick. "available" is false when no node there has room (or a free
     * port) for the smallest server the user could make.
     *
     * @return list<array{id: int, short: string, long: string, country: string, available: bool}>
     */
    public function locations(?array $need = null): array
    {
        $need ??= $this->resourceMode() === 'pool' ? $this->minimum() : $this->fixed();
        $query = DB::table('locations')->orderBy('short');
        $ids = $this->locationIds();
        if ($ids !== []) {
            $query->whereIn('id', $ids);
        }
        $out = [];
        foreach ($query->get(['id', 'short', 'long']) as $loc) {
            $nodes = DB::table('nodes')->where('location_id', $loc->id)->count();
            if ($nodes === 0 && $ids === []) {
                continue; // locations without nodes are only listed when the admin picked them
            }
            $out[] = [
                'id' => (int) $loc->id,
                'short' => (string) $loc->short,
                'long' => (string) ($loc->long ?? ''),
                'country' => self::country((string) $loc->short),
                'available' => $this->pickAllocation((int) $loc->id, $need['memory'], $need['disk'], null) !== null,
            ];
        }

        return $out;
    }

    public static function country(string $short): string
    {
        if (preg_match('/^([a-z]{2})(?:$|[^a-z])/i', $short, $m)) {
            $c = strtolower($m[1]);

            return $c === 'uk' ? 'gb' : $c;
        }

        return '';
    }

    /**
     * A free port on a node of the location that still has room for the server.
     * The emptiest node (most free memory) is used first.
     */
    public function pickAllocation(int $locationId, int $memory, int $disk, ?Egg $egg): ?object
    {
        try {
            $nodes = Node::query()->where('location_id', $locationId)->get();
        } catch (Throwable) {
            return null;
        }
        $candidates = [];
        foreach ($nodes as $node) {
            if ((bool) ($node->maintenance_mode ?? false)) {
                continue;
            }
            if ($egg !== null && method_exists($node, 'acceptsEgg')) {
                try {
                    if (! $node->acceptsEgg($egg)) {
                        continue;
                    }
                } catch (Throwable) {
                    // tags unknown on this panel version: every node accepts every egg
                }
            }
            $used = DB::table('servers')->where('node_id', $node->id)
                ->selectRaw('COALESCE(SUM(memory),0) as m, COALESCE(SUM(disk),0) as d')->first();
            $memOver = (int) ($node->memory_overallocate ?? 0);
            $diskOver = (int) ($node->disk_overallocate ?? 0);
            $memFree = $memOver < 0 ? PHP_INT_MAX : (int) floor($node->memory * (1 + $memOver / 100)) - (int) $used->m;
            $diskFree = $diskOver < 0 ? PHP_INT_MAX : (int) floor($node->disk * (1 + $diskOver / 100)) - (int) $used->d;
            if ($memFree < $memory || $diskFree < $disk) {
                continue;
            }
            $candidates[] = [$memFree, (int) $node->id];
        }
        usort($candidates, static fn (array $a, array $b): int => $b[0] <=> $a[0]);
        foreach ($candidates as [, $nodeId]) {
            // Allocation pools (Admin → Nodes): the port range of the game first, other pools' ports last.
            $allocation = $egg !== null
                ? AllocationPools::freeAllocation($nodeId, (int) $egg->id)
                : DB::table('allocations')->where('node_id', $nodeId)->whereNull('server_id')->inRandomOrder()->first(['id', 'node_id']);
            if ($allocation !== null) {
                return $allocation;
            }
        }

        return null;
    }

    /**
     * Creates a free server for the user.
     *
     * @param  array{egg: int, location: int, name: string, memory?: int|null, cpu?: int|null, disk?: int|null}  $data
     */
    public function create(User $user, array $data): Server
    {
        $lock = Cache::lock('nexora-free-create-' . $user->id, 60);
        if (! $lock->get()) {
            throw new FreeServerException('Your server is already being created. Please wait a moment.');
        }

        try {
            if (! in_array((int) $data['egg'], $this->eggIds(), true)) {
                throw new FreeServerException('This game is not available for free servers.');
            }
            $locations = $this->locationIds();
            if ($locations !== [] && ! in_array((int) $data['location'], $locations, true)) {
                throw new FreeServerException('This location is not available for free servers.');
            }
            if (! DB::table('locations')->where('id', (int) $data['location'])->exists()) {
                throw new FreeServerException('This location does not exist.');
            }

            $usage = $this->usage((int) $user->id);
            if ($usage['servers'] >= $this->maxServers()) {
                throw new FreeServerException('You already have ' . $usage['servers'] . ' free server' . ($usage['servers'] === 1 ? '' : 's') . '. Delete one to create another.');
            }

            $res = $this->resourcesFor($data, $usage);

            /** @var Egg $egg */
            $egg = Egg::query()->findOrFail((int) $data['egg']);
            $allocation = $this->pickAllocation((int) $data['location'], $res['memory'], $res['disk'], $egg);
            if ($allocation === null) {
                throw new FreeServerException('This location is full right now. Pick another location or try again later.');
            }

            $images = is_array($egg->docker_images) ? array_values(array_filter($egg->docker_images, 'is_string')) : [];
            $image = $images[0] ?? '';
            if ($image === '') {
                throw new FreeServerException('This game has no Docker image set up. Please tell an administrator.');
            }
            $environment = [];
            foreach (DB::table('egg_variables')->where('egg_id', $egg->id)->get(['env_variable', 'default_value']) as $var) {
                $environment[(string) $var->env_variable] = (string) ($var->default_value ?? '');
            }

            $input = [
                'name' => trim($data['name']),
                'description' => 'Free server',
                'owner_id' => (int) $user->id,
                'egg_id' => (int) $egg->id,
                'image' => $image,
                'startup' => (string) $egg->startup,
                'environment' => $environment,
                'memory' => $res['memory'],
                'swap' => 0,
                'disk' => $res['disk'],
                'io' => 500,
                'cpu' => $res['cpu'],
                'database_limit' => $this->int('free_databases', 0, 20, 0),
                'allocation_limit' => $this->int('free_allocations', 0, 20, 0),
                'backup_limit' => $this->int('free_backups', 0, 20, 0),
                'allocation_id' => (int) $allocation->id,
                'start_on_completion' => true,
                'oom_disabled' => true,
            ];

            $server = $this->createServer($input, $egg);
            GameQuery::forget((int) $server->id);
            $now = now();
            DB::table(self::TABLE)->updateOrInsert(['server_id' => $server->id], [
                'user_id' => (int) $user->id,
                'egg_id' => (int) $egg->id,
                'location_id' => (int) $data['location'],
                'memory' => $res['memory'],
                'cpu' => $res['cpu'],
                'disk' => $res['disk'],
                'expires_at' => $this->mode() === 'renew' ? $now->copy()->addMinutes($this->renewMinutes()) : null,
                'renewed_at' => $now,
                'last_player_at' => $now,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
            $this->activity('server:free.create', $server, ['egg' => $egg->name]);

            return $server;
        } finally {
            $lock->release();
        }
    }

    /**
     * @param  array<string, mixed>  $data
     * @param  array{memory: int, cpu: int, disk: int, servers: int}  $usage
     * @return array{memory: int, cpu: int, disk: int}
     */
    private function resourcesFor(array $data, array $usage): array
    {
        if ($this->resourceMode() === 'fixed') {
            return $this->fixed();
        }
        $pool = $this->pool();
        $min = $this->minimum();
        $out = [];
        $names = ['memory' => 'memory', 'cpu' => 'CPU', 'disk' => 'disk'];
        foreach (['memory', 'cpu', 'disk'] as $k) {
            $left = $pool[$k] - $usage[$k];
            $want = isset($data[$k]) && $data[$k] !== null ? (int) $data[$k] : $min[$k];
            if ($left < $min[$k]) {
                throw new FreeServerException('Your free ' . $names[$k] . ' is used up. Delete or shrink a free server first.');
            }
            if ($want < $min[$k] || $want > $left) {
                throw new FreeServerException('Pick between ' . $min[$k] . ' and ' . $left . ' for ' . $names[$k] . '.');
            }
            $out[$k] = $want;
        }

        return $out;
    }

    /** @param array<string, mixed> $input */
    private function createServer(array $input, Egg $egg): Server
    {
        try {
            $contract = \Pterodactyl\Contracts\Servers\CreatesServers::class;
            if (interface_exists($contract) && app()->bound($contract)) {
                return app($contract)->create($input);
            }
            $service = \Pterodactyl\Services\Servers\ServerCreationService::class;
            if (class_exists($service)) {
                return app($service)->handle($input + ['nest_id' => (int) ($egg->nest_id ?? 0)]);
            }
        } catch (ValidationException $e) {
            $first = collect($e->errors())->flatten()->first();
            throw new FreeServerException('The server could not be created: ' . ($first ?: 'invalid settings') . ' Please tell an administrator.');
        } catch (FreeServerException $e) {
            throw $e;
        } catch (Throwable $e) {
            Log::error('Nexora free server: create failed', [
                'class' => get_class($e),
                'error' => $e->getMessage(),
                'at' => basename($e->getFile()) . ':' . $e->getLine(),
            ]);
            if ($e instanceof \Pterodactyl\Exceptions\DisplayException) {
                $msg = $e->getMessage();
            } elseif ($e instanceof \Pterodactyl\Exceptions\Http\Connection\DaemonConnectionException) {
                $msg = 'The node could not be reached. Please try again in a few minutes.';
            } else {
                // Not a connection problem: show the real reason so the admin can fix it.
                $msg = 'Server creation failed (' . class_basename($e) . '): ' . \Illuminate\Support\Str::limit($e->getMessage(), 200);
            }
            throw new FreeServerException($msg);
        }

        throw new FreeServerException('This panel version can not create servers from the theme.');
    }

    /** The row of a free server, or null. */
    public function row(int $serverId): ?object
    {
        return DB::table(self::TABLE)->where('server_id', $serverId)->first();
    }

    /** May this user press Renew (owner, admin, or a subuser who can start the server)? */
    public function canRenew(User $user, Server $server): bool
    {
        if ($user->root_admin || (int) $server->owner_id === (int) $user->id) {
            return true;
        }
        $raw = DB::table('subusers')->where('user_id', $user->id)->where('server_id', $server->id)->value('permissions');
        $perms = is_array($raw) ? $raw : json_decode((string) $raw, true);

        return is_array($perms) && (in_array('control.start', $perms, true) || in_array('*', $perms, true));
    }

    /**
     * Renews a free server. With the renew timer the button has a cooldown: after a renew it can
     * not be pressed again until the cooldown is over (administrators are not limited).
     */
    public function renew(Server $server, bool $force = false): void
    {
        $lock = Cache::lock('nexora-free-renew-' . $server->id, 15);
        if (! $lock->get()) {
            throw new FreeServerException('Your server is being renewed. Please wait a moment.');
        }

        try {
            $row = $this->row((int) $server->id);
            if ($row === null) {
                throw new FreeServerException('This is not a free server.');
            }
            $wasOff = self::isStopped($row) || $row->suspended_at !== null;
            if (! $force) {
                $wait = $this->renewAvailableAt($row);
                if ($wait !== null) {
                    $seconds = max(1, (int) ceil(now()->diffInSeconds($wait, true)));
                    $text = $seconds >= 60 ? self::durationText((int) ceil($seconds / 60)) : $seconds . ' seconds';

                    throw new FreeServerException('You can renew again in ' . $text . '.');
                }
            }
            if ($row->suspended_at !== null && \Pterodactyl\Nexora\ServerStatus::of($server) === 'suspended') {
                $this->suspension($server, 'unsuspend');
            }
            $now = now();
            DB::table(self::TABLE)->where('id', $row->id)->update($this->existingColumns([
                'expires_at' => $now->copy()->addMinutes($this->renewMinutes()),
                'renewed_at' => $now,
                'reminded_at' => null,
                'last_player_at' => $now,
                'idle_since' => null,
                'suspended_at' => null,
                'suspend_reason' => null,
                'stopped_at' => null,
                'delete_at' => null,
                'deletion_notified_at' => null,
                'updated_at' => $now,
            ]));
            $this->activity('server:free.renew', $server);
            // 1.64.0: a server that was switched off starts again right away (Theme Editor option).
            if ($wasOff && $this->startAfterRenew()) {
                $this->power($server, 'start');
            }
        } finally {
            $lock->release();
        }
    }

    public function delete(Server $server): void
    {
        $this->deleteServer($server, false);
        DB::table(self::TABLE)->where('server_id', $server->id)->delete();
    }

    /**
     * Everything the panel shows about a free server (renew timer, idle timer, deletion).
     *
     * @return array<string, mixed>
     */
    public function info(object $row, ?bool $canRenew = null): array
    {
        $iso = static fn ($v): ?string => $v ? CarbonImmutable::parse((string) $v)->toIso8601String() : null;
        $mode = $this->mode();
        $suspended = $row->suspended_at !== null;
        $stopped = ! $suspended && self::isStopped($row);

        return [
            'mode' => $mode,
            'now' => now()->toIso8601String(),
            'expires_at' => $mode === 'renew' ? $iso($row->expires_at) : null,
            'renew_minutes' => $this->renewMinutes(),
            'cooldown_minutes' => $this->cooldownMinutes(),
            // When Renew can be pressed again; null = now (or not a renew-timer server).
            'renew_at' => $iso($this->renewAvailableAt($row)),
            'remind_minutes' => $this->int('free_remind_minutes', 5, 240, 30),
            'idle_since' => null,
            'idle_minutes' => $this->idleMinutes(),
            'players' => $row->players !== null ? (int) $row->players : null,
            // How the players were counted last time (minecraft, source, bedrock, fivem, network, none).
            'check' => '',
            'suspended' => $suspended,
            // 1.64.0: switched off because the timer ran out; Renew starts it again.
            'stopped' => $stopped,
            'stopped_at' => $stopped ? $iso($row->stopped_at) : null,
            'expire_action' => $this->expireAction(),
            'start_after_renew' => $this->startAfterRenew(),
            'reason' => $suspended ? (string) ($row->suspend_reason ?? 'expired') : ($stopped ? 'expired' : null),
            'delete_at' => $suspended || $stopped ? $iso($row->delete_at) : null,
            'can_renew' => $canRenew ?? true,
            'resources' => ['memory' => (int) $row->memory, 'cpu' => (int) $row->cpu, 'disk' => (int) $row->disk],
            // 1.8.32 Hibernation: on for this server, hibernating right now (null = not known yet)
            'hibernation' => (new FreeHibernation($this->settings))->infoFor((int) $row->server_id, $this->eggOf((int) $row->server_id)),
        ];
    }

    /** Egg of a free server (all free servers read with one query). */
    private function eggOf(int $serverId): int
    {
        static $eggs = null;
        if ($eggs === null) {
            try {
                $eggs = DB::table(self::TABLE . ' as f')->join('servers as s', 's.id', '=', 'f.server_id')->pluck('s.egg_id', 'f.server_id')->map(fn ($v) => (int) $v)->all();
            } catch (Throwable) {
                $eggs = [];
            }
        }
        if (! isset($eggs[$serverId])) {
            $eggs[$serverId] = (int) DB::table('servers')->where('id', $serverId)->value('egg_id');
        }

        return $eggs[$serverId];
    }

    /* ------------------------------------------------------------------ scheduler */

    /** Runs once a minute (schedule:run). Never throws. */
    public static function tick(): void
    {
        try {
            $self = self::make();
            if (! $self->enabled()) {
                return;
            }
            if (! \Illuminate\Support\Facades\Schema::hasTable(self::TABLE)) {
                return;
            }
            $self->run();
            Cache::put('nexora:free-tick-at', now()->toDateTimeString(), 86400);
        } catch (Throwable $e) {
            Log::warning('Nexora free servers: scheduler run failed', ['error' => $e->getMessage()]);
        }
    }

    private function run(): void
    {
        // Rows of servers that were deleted some other way (admin area, API).
        DB::table(self::TABLE)->whereNotIn('server_id', DB::table('servers')->select('id'))->delete();

        $now = now();
        $checks = 0;
        // Power checks of switched off servers stop after ~40 seconds; the rest come first next minute.
        $deadline = microtime(true) + 40;

        $rows = DB::table(self::TABLE . ' as f')
            ->join('servers as s', 's.id', '=', 'f.server_id')
            ->select('f.*', 's.status as server_status')
            ->orderBy('f.checked_at')
            ->get();

        foreach ($rows as $row) {
            try {
                // Unsuspended by an administrator: start a fresh timer.
                if ($row->suspended_at !== null && $row->server_status !== 'suspended') {
                    DB::table(self::TABLE)->where('id', $row->id)->update([
                        'suspended_at' => null, 'suspend_reason' => null, 'delete_at' => null, 'deletion_notified_at' => null,
                        'expires_at' => $now->copy()->addMinutes($this->renewMinutes()),
                        'renewed_at' => $now, 'reminded_at' => null, 'last_player_at' => $now, 'idle_since' => null, 'updated_at' => $now,
                    ]);

                    continue;
                }
                // Suspended by an administrator (not by this addon): leave it alone.
                if ($row->suspended_at === null && $row->server_status === 'suspended') {
                    continue;
                }

                if ($row->suspended_at !== null) {
                    $this->handleSuspended($row, $now);

                    continue;
                }
                if (in_array($row->server_status, ['installing', 'install_failed', 'restoring_backup'], true)) {
                    continue;
                }

                if (self::isStopped($row)) {
                    // Switched off: keep it off (someone may start it from the console) and count down to deletion.
                    if ($checks < self::CHECKS_PER_TICK && microtime(true) < $deadline) {
                        $checks++;
                        $this->handleStopped($row, $now);
                    }

                    continue;
                }

                $this->handleRenew($row, $now);
            } catch (Throwable $e) {
                Log::warning('Nexora free servers: server ' . $row->server_id . ' failed', ['error' => $e->getMessage()]);
            }
        }
    }

    private function handleRenew(object $row, \Illuminate\Support\Carbon $now): void
    {
        if ($row->expires_at === null) {
            // The admin switched from "players" to "renew": give everyone a full timer.
            DB::table(self::TABLE)->where('id', $row->id)->update(['expires_at' => $now->copy()->addMinutes($this->renewMinutes()), 'updated_at' => $now]);

            return;
        }
        $expires = CarbonImmutable::parse((string) $row->expires_at);
        if ($expires->lte($now)) {
            if ($this->expireAction() === 'suspend') {
                $this->suspendRow($row, 'expired', $now);
            } else {
                $this->stopRow($row, $now);
            }

            return;
        }
        $remind = $this->int('free_remind_minutes', 5, 240, 30);
        if ($row->reminded_at === null && $expires->lte($now->copy()->addMinutes($remind)) && $this->mailOn('free_email_expiring')) {
            DB::table(self::TABLE)->where('id', $row->id)->update(['reminded_at' => $now, 'updated_at' => $now]);
            $minutes = max(1, (int) ceil($now->diffInSeconds($expires, true) / 60));
            $this->mail($row, 'expiring', ['minutes' => $minutes]);
        }
    }


    /**
     * Is anyone on the server? idle: true = nobody, false = in use, null = could not tell.
     *
     * @return array{idle: bool|null, players: int|null, method: string, target: string}
     */
    public function activityOf(Server $server, object $row, ?int $net, \Illuminate\Support\Carbon|CarbonImmutable $now): array
    {
        $mode = $this->checkMode();
        if ($mode !== 'network') {
            $query = GameQuery::players($server, $this->kindOf($server));
            if ($query['players'] !== null) {
                return ['idle' => $query['players'] === 0, 'players' => $query['players'], 'method' => $query['method'], 'target' => $query['target']];
            }
            if ($mode === 'query') {
                return ['idle' => null, 'players' => null, 'method' => 'none', 'target' => ''];
            }
        }

        // Network traffic: a connected player keeps sending and receiving data all the time,
        // an empty server only answers a few server list requests.
        $unknown = ['idle' => null, 'players' => null, 'method' => 'network', 'target' => ''];
        $prev = isset($row->net_bytes) && $row->net_bytes !== null ? (int) $row->net_bytes : null;
        $prevAt = isset($row->net_at) && $row->net_at !== null ? CarbonImmutable::parse((string) $row->net_at) : null;
        if ($net === null) {
            return ['idle' => null, 'players' => null, 'method' => 'none', 'target' => ''];
        }
        if ($prev === null || $prevAt === null || $net < $prev) {
            return $unknown; // first reading, or the counter started again (restart)
        }
        $minutes = $prevAt->diffInSeconds($now, true) / 60;
        if ($minutes < 0.4 || $minutes > 15) {
            return $unknown;
        }
        $kbPerMinute = ($net - $prev) / 1024 / $minutes;

        return ['idle' => $kbPerMinute < $this->idleTraffic(), 'players' => null, 'method' => 'network', 'target' => (string) round($kbPerMinute) . ' KB/min'];
    }

    /** The built-in "kind" of the server's egg (paper, rust, fivem...), as the admin set it in Theme Editor → Eggs. */
    public function kindOf(Server $server): string
    {
        try {
            $egg = DB::table('eggs')->where('id', $server->egg_id)->first(['id', 'name']);
            $look = $this->settings->eggLook((int) $server->egg_id, (string) ($egg->name ?? ''), EggGroups::for((int) $server->egg_id), (string) ($server->image ?? ''));

            return (string) ($look['kind']['id'] ?? 'server');
        } catch (Throwable) {
            return 'server';
        }
    }

    /** @param array<string, mixed> $update */
    private function existingColumns(array $update): array
    {
        static $columns = null;
        if ($columns === null) {
            try {
                $columns = array_flip(\Illuminate\Support\Facades\Schema::getColumnListing(self::TABLE));
            } catch (Throwable) {
                $columns = [];
            }
        }

        return $columns === [] ? $update : array_intersect_key($update, $columns);
    }

    /**
     * Live power state and network counter (rx + tx bytes since the container started).
     *
     * @return array{state: string, net: int|null}
     */
    public function reading(Server $server): array
    {
        try {
            $contract = 'Pterodactyl\\Contracts\\Servers\\ReadsServerState';
            if (interface_exists($contract) && app()->bound($contract)) {
                $s = app($contract)->read($server);

                return ['state' => (string) $s->state, 'net' => (int) $s->networkRxBytes + (int) $s->networkTxBytes];
            }
            $repo = 'Pterodactyl\\Repositories\\Wings\\DaemonServerRepository';
            if (class_exists($repo)) {
                $details = app($repo)->setServer($server)->getDetails();
                $network = $details['utilization']['network'] ?? null;

                return [
                    'state' => (string) ($details['state'] ?? ''),
                    'net' => is_array($network) ? (int) ($network['rx_bytes'] ?? 0) + (int) ($network['tx_bytes'] ?? 0) : null,
                ];
            }
        } catch (Throwable) {
            return ['state' => '', 'net' => null];
        }

        return ['state' => '', 'net' => null];
    }

    /**
     * Everything the scheduler would see for one server, without changing anything
     * (php artisan nexora:free-servers --check=<server>).
     *
     * @return array<string, mixed>
     */
    public function diagnose(Server $server): array
    {
        $row = $this->row((int) $server->id);
        $reading = $this->reading($server);
        $iso = static fn ($v): ?string => $v ? CarbonImmutable::parse((string) $v)->toDateTimeString() : null;

        return [
            'free_server' => $row !== null,
            'state' => $reading['state'] === '' ? 'unknown (node not reachable)' : $reading['state'],
            'expire_action' => $this->expireAction(),
            'renew_minutes' => $this->renewMinutes(),
            'expires_at' => $row ? $iso($row->expires_at) : null,
            'stopped_at' => $row ? $iso($row->stopped_at ?? null) : null,
            'suspended_at' => $row ? $iso($row->suspended_at) : null,
            'delete_at' => $row ? $iso($row->delete_at) : null,
            'migrated' => array_key_exists('stopped_at', $this->existingColumns(['stopped_at' => 1])),
            'last_tick' => Cache::get('nexora:free-tick-at'),
        ];
    }


    private function handleSuspended(object $row, \Illuminate\Support\Carbon $now): void
    {
        $this->countdown($row, $now, (string) $row->suspended_at);
    }

    /** Deletion countdown of a server that is switched off or suspended (since $offSince). */
    private function countdown(object $row, \Illuminate\Support\Carbon $now, string $offSince): void
    {
        $days = $this->deleteDays();
        if ($days === 0) {
            return;
        }
        $deleteAt = $row->delete_at !== null
            ? CarbonImmutable::parse((string) $row->delete_at)
            : CarbonImmutable::parse($offSince)->addDays($days);
        if ($row->delete_at === null) {
            DB::table(self::TABLE)->where('id', $row->id)->update(['delete_at' => $deleteAt, 'updated_at' => $now]);
        }

        if ($deleteAt->lte($now)) {
            $server = Server::query()->find($row->server_id);
            $name = $server?->name ?? 'your server';
            if ($server !== null) {
                $this->deleteServer($server, true);
            }
            DB::table(self::TABLE)->where('id', $row->id)->delete();
            if ($this->mailOn('free_email_deleted')) {
                $this->mail($row, 'deleted', ['name' => $name]);
            }

            return;
        }

        $last = $row->deletion_notified_at ?? $offSince;
        if ($this->mailOn('free_email_daily') && CarbonImmutable::parse((string) $last)->lte($now->copy()->subDay())) {
            DB::table(self::TABLE)->where('id', $row->id)->update(['deletion_notified_at' => $now, 'updated_at' => $now]);
            $this->mail($row, 'daily', ['delete_at' => $deleteAt]);
        }
    }

    /**
     * 1.64.0: the timer ran out - switch the server off. "stop" first (the game saves its world), the next
     * scheduler run kills it when it is still running, and it is kept off until it is renewed.
     */
    private function stopRow(object $row, \Illuminate\Support\Carbon $now): void
    {
        $server = Server::query()->with('node')->find($row->server_id);
        if ($server === null) {
            return;
        }
        $this->power($server, 'stop');
        $days = $this->deleteDays();
        $deleteAt = $days > 0 ? $now->copy()->addDays($days) : null;
        $update = $this->existingColumns([
            'stopped_at' => $now, 'delete_at' => $deleteAt, 'deletion_notified_at' => $now, 'idle_since' => null, 'checked_at' => $now, 'updated_at' => $now,
        ]);
        if (! array_key_exists('stopped_at', $update)) {
            // Database not migrated yet (php artisan migrate): fall back to the suspension, which also stops it.
            $this->suspendRow($row, 'expired', $now);

            return;
        }
        DB::table(self::TABLE)->where('id', $row->id)->update($update);
        $this->activity('server:free.stop', $server, ['reason' => 'expired']);
        if ($this->mailOn('free_email_suspended')) {
            $this->mail($row, 'stopped', ['delete_at' => $deleteAt]);
        }
    }

    /** A switched off free server: kill it when somebody started it again, deletion countdown and daily e-mail. */
    private function handleStopped(object $row, \Illuminate\Support\Carbon $now): void
    {
        $server = Server::query()->with('node')->find($row->server_id);
        if ($server === null) {
            return;
        }
        $state = $this->reading($server)['state'];
        if (in_array($state, ['running', 'starting', 'stopping'], true)) {
            $since = CarbonImmutable::parse((string) $row->stopped_at);
            // Right after the timer ran out it got a "stop"; still running a minute later (or started again
            // from the console): kill.
            $this->power($server, $since->lte($now->copy()->subSeconds(50)) ? 'kill' : 'stop');
        }
        DB::table(self::TABLE)->where('id', $row->id)->update($this->existingColumns(['checked_at' => $now, 'updated_at' => $now]));
        $this->countdown($row, $now, (string) $row->stopped_at);
    }

    private function suspendRow(object $row, string $reason, \Illuminate\Support\Carbon $now): void
    {
        $server = Server::query()->with('node')->find($row->server_id);
        if ($server === null) {
            return;
        }
        // 1.64.0: off first, so it is really off even when the panel's suspension fails.
        $this->power($server, 'kill');
        try {
            $this->suspension($server, 'suspend');
        } catch (Throwable $e) {
            if (! array_key_exists('stopped_at', $this->existingColumns(['stopped_at' => 1]))) {
                throw $e; // not migrated yet: nothing else to fall back to
            }
            Log::warning('Nexora free servers: suspending ' . $server->uuidShort . ' failed, keeping it switched off instead', ['error' => $e->getMessage()]);
            $this->stopRow($row, $now);

            return;
        }
        $days = $this->deleteDays();
        $deleteAt = $days > 0 ? $now->copy()->addDays($days) : null;
        DB::table(self::TABLE)->where('id', $row->id)->update([
            'suspended_at' => $now, 'suspend_reason' => $reason, 'delete_at' => $deleteAt,
            'deletion_notified_at' => $now, 'idle_since' => null, 'updated_at' => $now,
        ]);
        $this->activity('server:free.suspend', $server, ['reason' => $reason]);
        if ($this->mailOn('free_email_suspended')) {
            $this->mail($row, 'suspended', ['reason' => $reason, 'delete_at' => $deleteAt]);
        }
    }

    /* ------------------------------------------------------------------ panel actions */

    private function suspension(Server $server, string $action): void
    {
        $contract = 'Pterodactyl\\Contracts\\Servers\\TogglesServerSuspension';
        if (interface_exists($contract) && app()->bound($contract)) {
            app($contract)->toggle($server, $action);

            return;
        }
        $service = 'Pterodactyl\\Services\\Servers\\SuspensionService';
        if (class_exists($service)) {
            app($service)->toggle($server, $action);

            return;
        }
        throw new RuntimeException('this panel version has no suspension service');
    }

    private function deleteServer(Server $server, bool $force): void
    {
        $contract = 'Pterodactyl\\Contracts\\Servers\\DeletesServers';
        if (interface_exists($contract) && app()->bound($contract)) {
            $service = app($contract);
            ($force ? $service->withForce() : $service)->delete($server);

            return;
        }
        $service = 'Pterodactyl\\Services\\Servers\\ServerDeletionService';
        if (class_exists($service)) {
            $s = app($service);
            ($force ? $s->withForce() : $s)->handle($server);

            return;
        }
        throw new RuntimeException('this panel version has no server deletion service');
    }

    /**
     * Start / stop / kill. The panel's own power service first; when it is missing or fails, straight to the
     * node (Wings) - 1.64.0, so an expired server really goes off.
     */
    private function power(Server $server, string $signal): bool
    {
        try {
            $contract = 'Pterodactyl\\Contracts\\Servers\\SendsServerPower';
            if (interface_exists($contract) && app()->bound($contract)) {
                app($contract)->send($server, $signal);

                return true;
            }
            $repo = 'Pterodactyl\\Repositories\\Wings\\DaemonPowerRepository';
            if (class_exists($repo)) {
                app($repo)->setServer($server)->send($signal);

                return true;
            }
        } catch (Throwable $e) {
            Log::info('Nexora free servers: power ' . $signal . ' failed for ' . $server->uuidShort . ', trying the node directly', ['error' => $e->getMessage()]);
        }
        try {
            (new WingsFiles($server))->power($signal);

            return true;
        } catch (Throwable $e) {
            Log::warning('Nexora free servers: could not ' . $signal . ' ' . $server->uuidShort, ['error' => $e->getMessage()]);

            return false;
        }
    }

    /** @param array<string, mixed> $props */
    private function activity(string $event, Server $server, array $props = []): void
    {
        try {
            if (class_exists('Pterodactyl\\Facades\\Activity')) {
                \Pterodactyl\Facades\Activity::event($event)->subject($server)->property(['nexora' => 'free-servers'] + $props)->log();
            }
        } catch (Throwable) {
            // activity is best effort
        }
    }

    /* ------------------------------------------------------------------ e-mails */

    /**
     * 1.56.0: in-panel notifications are always sent, so this no longer stops the caller; it only
     * remembers which e-mail switch decides whether the e-mail goes out too (checked in mail()).
     */
    private function mailOn(string $key): bool
    {
        $this->mailKey = $key;

        return true;
    }

    /** Whether the e-mail of the last mailOn() goes out too (the addon's e-mail switches). */
    private function mailAllowed(): bool
    {
        $key = $this->mailKey ?? '';
        $this->mailKey = null;

        return $this->settings->bool('free_emails') && $this->settings->bool($key);
    }

    private ?string $mailKey = null;

    /** @param array<string, mixed> $ctx */
    private function mail(object $row, string $type, array $ctx = []): void
    {
        $sendMail = $this->mailAllowed();
        try {
            $user = DB::table('users')->where('id', $row->user_id)->first(['email', 'username', 'name_first']);
            if ($user === null) {
                return;
            }
            $serverName = (string) ($ctx['name'] ?? DB::table('servers')->where('id', $row->server_id)->value('name') ?? 'your server');
            // 1.56.0: the same message in the panel (bell), whether or not the e-mail is switched on.
            Notifications::fromTemplate((int) $row->user_id, 'free_' . $type, $this->templateVars($type, $serverName, $user, $ctx),
                in_array($type, ['suspended', 'stopped'], true) ? Notifications::serverGroup((int) ($row->server_id ?? 0), 'suspend') : null);

            if (! $sendMail || $this->mails >= self::MAILS_PER_TICK || ! filter_var((string) $user->email, FILTER_VALIDATE_EMAIL)) {
                return;
            }
            // Admin -> Mail Templates: the branded template (or nothing, when that e-mail is switched off there).
            $custom = MailTemplates::compose('free_' . $type, $this->templateVars($type, $serverName, $user, $ctx));
            if (is_array($custom) && isset($custom['skip'])) {
                return;
            }
            if (is_array($custom)) {
                $this->mails++;
                MailTemplates::send((string) $user->email, $custom);

                return;
            }
            [$subject, $html] = $this->compose($type, $serverName, (string) ($user->name_first ?: $user->username), $ctx);
            $this->mails++;
            Mail::html($html, static function ($message) use ($user, $subject): void {
                $message->to((string) $user->email)->subject($subject);
            });
        } catch (Throwable $e) {
            Log::info('Nexora free servers: e-mail "' . $type . '" failed', ['error' => $e->getMessage()]);
        }
    }

    /**
     * Values for the Mail Templates of Free Servers.
     *
     * @param  array<string, mixed>  $ctx
     * @return array<string, string>
     */
    private function templateVars(string $type, string $server, object $user, array $ctx): array
    {
        $base = rtrim((string) config('app.url'), '/');
        $when = static function (mixed $at): string {
            if (! $at) {
                return 'soon';
            }
            $days = (int) ceil(max(0, now()->diffInSeconds(CarbonImmutable::parse((string) $at), false)) / 86400);

            return $days <= 1 ? 'within 1 day' : "in {$days} days";
        };

        return [
            'name' => (string) ($user->name_first ?: $user->username),
            'username' => (string) $user->username,
            'email' => (string) $user->email,
            'server' => $server,
            'minutes' => (string) (int) ($ctx['minutes'] ?? 30),
            'duration' => self::durationText($this->renewMinutes()),
            'delete_in' => $when($ctx['delete_at'] ?? null),
            'reason' => ($ctx['reason'] ?? '') === 'unused' ? 'nobody played on it for ' . $this->unusedDays() . ' days' : 'it was not renewed in time',
            'button_url' => $base . ($type === 'deleted' ? '/?free=new' : '/?free=1'),
        ];
    }

    /**
     * @param  array<string, mixed>  $ctx
     * @return array{0: string, 1: string}
     */
    private function compose(string $type, string $server, string $name, array $ctx): array
    {
        $brand = $this->settings->get('site_name') ?: (string) config('app.name', 'Pterodactyl');
        $url = rtrim((string) config('app.url'), '/') . '/?free=1';
        $duration = self::durationText($this->renewMinutes());
        $when = static function (mixed $at): string {
            if (! $at) {
                return '';
            }
            $c = CarbonImmutable::parse((string) $at);
            $days = (int) ceil(max(0, now()->diffInSeconds($c, false)) / 86400);

            return $days <= 1 ? 'within 1 day' : "in {$days} days";
        };
        $e = static fn (string $s): string => htmlspecialchars($s, ENT_QUOTES, 'UTF-8');

        switch ($type) {
            case 'expiring':
                $min = (int) ($ctx['minutes'] ?? 30);
                $subject = "Renew {$server} in the next {$min} minutes";
                $title = 'Your free server needs a renew';
                $body = "Your free server <b>{$e($server)}</b> runs out in about <b>{$min} minutes</b>. Press <b>Renew</b> on the panel to keep it running for another {$duration}. If it is not renewed it will be switched off.";
                $button = 'Renew now';
                $tone = '#f59e0b';
                break;
            case 'suspended':
                $del = $when($ctx['delete_at'] ?? null);
                $subject = "{$server} was suspended";
                $title = 'Your free server was suspended';
                $why = ($ctx['reason'] ?? '') === 'unused'
                    ? 'nobody played on it for ' . $this->unusedDays() . ' days'
                    : 'it was not renewed in time';
                $body = "Your free server <b>{$e($server)}</b> was suspended because {$why}. "
                    . ($del !== '' ? "It will be <b>deleted {$del}</b> together with all its files unless you renew it. " : '')
                    . 'Press <b>Renew</b> on the panel to bring it back right away.';
                $button = 'Renew my server';
                $tone = '#ef4444';
                break;
            case 'stopped':
                $del = $when($ctx['delete_at'] ?? null);
                $subject = "{$server} was switched off";
                $title = 'Your free server was switched off';
                $body = "Your free server <b>{$e($server)}</b> was switched off because it was not renewed in time. "
                    . ($del !== '' ? "It will be <b>deleted {$del}</b> together with all its files unless you renew it. " : '')
                    . 'Press <b>Renew</b> on the panel to start it again right away.';
                $button = 'Renew my server';
                $tone = '#ef4444';
                break;
            case 'daily':
                $del = $when($ctx['delete_at'] ?? null);
                $subject = "{$server} will be deleted {$del}";
                $title = 'Your free server will be deleted';
                $body = "Your free server <b>{$e($server)}</b> was not renewed and will be <b>deleted {$del}</b>, with all of its files. Renew it on the panel to keep it.";
                $button = 'Renew my server';
                $tone = '#ef4444';
                break;
            default: // deleted
                $subject = "{$server} was deleted";
                $title = 'Your free server was deleted';
                $body = "Your free server <b>{$e($server)}</b> was not renewed and has been deleted. You can create a new free server on the panel at any time.";
                $button = 'Create a new server';
                $tone = '#64748b';
                $url = rtrim((string) config('app.url'), '/') . '/?free=new';
        }

        $html = '<!doctype html><html><body style="margin:0;padding:0;background:#0b0b10;font-family:Segoe UI,Roboto,Helvetica,Arial,sans-serif">'
            . '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0b0b10;padding:32px 12px"><tr><td align="center">'
            . '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background:#14141b;border:1px solid #26262f;border-radius:16px;overflow:hidden">'
            . '<tr><td style="height:4px;background:' . $tone . '"></td></tr>'
            . '<tr><td style="padding:28px 30px 8px;color:#9a9aa8;font-size:13px;font-weight:600;letter-spacing:.04em;text-transform:uppercase">' . $e($brand) . '</td></tr>'
            . '<tr><td style="padding:0 30px;color:#f4f4f6;font-size:21px;font-weight:700;line-height:1.35">' . $e($title) . '</td></tr>'
            . '<tr><td style="padding:14px 30px 0;color:#c9c9d3;font-size:15px;line-height:1.6">Hi ' . $e($name) . ',<br><br>' . $body . '</td></tr>'
            . '<tr><td style="padding:26px 30px 30px"><a href="' . $e($url) . '" style="display:inline-block;padding:12px 22px;border-radius:10px;background:' . $tone . ';color:#ffffff;font-size:14px;font-weight:700;text-decoration:none">' . $e($button) . '</a></td></tr>'
            . '<tr><td style="padding:16px 30px;border-top:1px solid #26262f;color:#6f6f7d;font-size:12px">You get this e-mail because you have a free server on ' . $e($brand) . '.</td></tr>'
            . '</table></td></tr></table></body></html>';

        return [$subject, $html];
    }
}
