<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:e9073ecce7
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;
use Throwable;

/**
 * Allocation pools (Admin → Nodes → Allocation Pools).
 *
 * A pool is a port range of a node that belongs to some eggs: "Minecraft 25565-25665",
 * "FiveM 30120-30220", "Rust 28015-28115"... A new server of one of those eggs gets a free port
 * from its pool, whether it is made by a billing module (auto deploy), the API, the admin area
 * or the Free Servers addon. Ports of a pool are kept for its eggs: other eggs get them last.
 *
 * Off switch and options: Theme Editor → Addons → Allocation Pools.
 */
final class AllocationPools
{
    public const string TABLE = 'nexora_allocation_pools';

    /** Ready-made port ranges per game (the "Add pool" presets on the Nodes page). */
    public const array GAMES = [
        'minecraft' => ['Minecraft Java', '25565-25665', '#65a30d', '/minecraft|paper|spigot|bukkit|purpur|folia|pufferfish|fabric|forge|quilt|vanilla|velocity|bungee|waterfall|mohist|arclight|magma|sponge|leaf/i'],
        'bedrock' => ['Minecraft Bedrock', '19132-19232', '#a3a3a3', '/bedrock|pocketmine|nukkit|geyser/i'],
        'fivem' => ['FiveM / RedM', '30120-30220', '#f97316', '/five\s*m|red\s*m|fxserver|cfx/i'],
        'rust' => ['Rust', '28015-28115', '#ce422b', '/\brust\b|oxide|carbon/i'],
        'ark' => ['ARK', '7777-7877', '#14b8a6', '/\bark\b|survival evolved|ascended/i'],
        'source' => ['Source / CS2 / GMod', '27015-27115', '#fbbf24', '/counter|cs2|csgo|garry|gmod|srcds|source/i'],
        'valheim' => ['Valheim', '2456-2556', '#fcd34d', '/valheim/i'],
        'palworld' => ['Palworld', '8211-8311', '#38bdf8', '/palworld/i'],
        'terraria' => ['Terraria', '7777-7877', '#4ade80', '/terraria|tshock|tmodloader/i'],
        'voice' => ['TeamSpeak / Voice', '9987-10087', '#60a5fa', '/teamspeak|ts3|mumble|voice/i'],
        'bots' => ['Bots & Apps', '3000-3100', '#818cf8', '/discord|bot|node|python|java|golang|bun|deno/i'],
    ];

    /** @var array<int, list<array<string, mixed>>> */
    private static array $cache = [];

    private static ?bool $ready = null;

    public static function enabled(): bool
    {
        try {
            if (self::$ready === null) {
                self::$ready = Schema::hasTable(self::TABLE);
            }

            return self::$ready && app(NexoraSettings::class)->get('pools_enabled', '1') === '1';
        } catch (Throwable) {
            return false;
        }
    }

    /** Also move servers whose allocation was picked by hand (admin area, API) into their pool. */
    public static function correctPicks(): bool
    {
        return app(NexoraSettings::class)->get('pools_enforce', '1') === '1';
    }

    /** Hooks the pools into the panel's server creation (CreatesServers). */
    public static function boot(): void
    {
        try {
            $contract = 'Pterodactyl\\Contracts\\Servers\\CreatesServers';
            if (! interface_exists($contract)) {
                return;
            }
            app()->extend($contract, static fn ($service) => $service instanceof PoolAwareServerCreator ? $service : new PoolAwareServerCreator($service));
        } catch (Throwable) {
            // older panel: no pools for created servers, Free Servers still use them
        }
    }

    public static function flush(): void
    {
        self::$cache = [];
    }

    /** @return list<array{id: int, node_id: int, name: string, color: string, game: string, eggs: list<int>, ports: string, ranges: list<array{0: int, 1: int}>, ip: string}> */
    public static function forNode(int $nodeId): array
    {
        if (isset(self::$cache[$nodeId])) {
            return self::$cache[$nodeId];
        }
        $out = [];
        try {
            foreach (DB::table(self::TABLE)->where('node_id', $nodeId)->orderBy('id')->get() as $row) {
                $out[] = self::shape($row);
            }
        } catch (Throwable) {
            $out = [];
        }

        return self::$cache[$nodeId] = $out;
    }

    /** @return array<string, mixed> */
    public static function shape(object $row): array
    {
        return [
            'id' => (int) $row->id,
            'node_id' => (int) $row->node_id,
            'name' => (string) $row->name,
            'color' => (string) ($row->color ?? ''),
            'game' => (string) ($row->game ?? ''),
            'eggs' => self::ids((string) $row->eggs),
            'ports' => (string) $row->ports,
            'ranges' => self::ranges((string) $row->ports),
            'ip' => (string) ($row->ip ?? ''),
        ];
    }

    /** Pools of a node that belong to an egg. @return list<array<string, mixed>> */
    public static function forEgg(int $nodeId, int $eggId): array
    {
        return array_values(array_filter(self::forNode($nodeId), static fn (array $p): bool => in_array($eggId, $p['eggs'], true)));
    }

    /** @return list<int> */
    public static function ids(string $csv): array
    {
        return array_values(array_unique(array_filter(array_map('intval', explode(',', $csv)), static fn (int $i): bool => $i > 0)));
    }

    /**
     * "25565-25665, 25700" → [[25565, 25665], [25700, 25700]]
     *
     * @return list<array{0: int, 1: int}>
     */
    public static function ranges(string $ports): array
    {
        $out = [];
        foreach (preg_split('/[\s,;]+/', trim($ports)) ?: [] as $part) {
            if (preg_match('/^(\d{1,5})(?:-(\d{1,5}))?$/', $part, $m)) {
                $a = (int) $m[1];
                $b = isset($m[2]) && $m[2] !== '' ? (int) $m[2] : $a;
                if ($a > $b) {
                    [$a, $b] = [$b, $a];
                }
                if ($a >= 1 && $b <= 65535) {
                    $out[] = [$a, $b];
                }
            }
        }

        return $out;
    }

    /** Clean, sorted "25565-25665,25700" or null when nothing valid. */
    public static function normalize(string $ports): ?string
    {
        $ranges = self::ranges($ports);
        if ($ranges === []) {
            return null;
        }
        usort($ranges, static fn (array $x, array $y): int => $x[0] <=> $y[0]);
        $parts = array_map(static fn (array $r): string => $r[0] === $r[1] ? (string) $r[0] : $r[0] . '-' . $r[1], $ranges);

        return mb_substr(implode(',', $parts), 0, 255);
    }

    /** @param list<array{0: int, 1: int}> $ranges */
    public static function inRanges(int $port, array $ranges): bool
    {
        foreach ($ranges as [$a, $b]) {
            if ($port >= $a && $port <= $b) {
                return true;
            }
        }

        return false;
    }

    /** @param list<array{0: int, 1: int}> $ranges */
    private static function whereRanges($query, array $ranges): void
    {
        $query->where(function ($q) use ($ranges): void {
            foreach ($ranges as [$a, $b]) {
                $q->orWhereBetween('port', [$a, $b]);
            }
        });
    }

    /**
     * A free allocation of a node for an egg: from the egg's pool when it has one, otherwise
     * a port that is in no pool (pool ports are kept for their eggs) and, last, any free port.
     */
    public static function freeAllocation(int $nodeId, int $eggId, ?string $preferIp = null, bool $anyFallback = true): ?object
    {
        $base = static fn () => DB::table('allocations')->where('node_id', $nodeId)->whereNull('server_id');

        if (self::enabled()) {
            foreach (self::forEgg($nodeId, $eggId) as $pool) {
                if ($pool['ranges'] === []) {
                    continue;
                }
                $q = $base();
                self::whereRanges($q, $pool['ranges']);
                if ($pool['ip'] !== '') {
                    $q->where('ip', $pool['ip']);
                }
                if ($preferIp !== null && $preferIp !== '') {
                    $q->orderByRaw('CASE WHEN ip = ? THEN 0 ELSE 1 END', [$preferIp]);
                }
                $hit = $q->orderBy('port')->first(['id', 'node_id', 'ip', 'port']);
                if ($hit !== null) {
                    return $hit;
                }
            }
            // No pool (or a full one): skip the ports other eggs' pools keep.
            $reserved = [];
            foreach (self::forNode($nodeId) as $pool) {
                if (! in_array($eggId, $pool['eggs'], true)) {
                    array_push($reserved, ...$pool['ranges']);
                }
            }
            if ($reserved !== []) {
                $q = $base();
                foreach ($reserved as [$a, $b]) {
                    $q->whereNotBetween('port', [$a, $b]);
                }
                $hit = $q->inRandomOrder()->first(['id', 'node_id', 'ip', 'port']);
                if ($hit !== null || ! $anyFallback) {
                    return $hit;
                }
            }
        }

        return $anyFallback ? $base()->inRandomOrder()->first(['id', 'node_id', 'ip', 'port']) : null;
    }

    /**
     * Before a server is created: the allocation of its pool. Returns the (maybe changed) input
     * and deployment, and what changed (for the log).
     *
     * @param  array<string, mixed>  $input
     * @return array{0: array<string, mixed>, 1: mixed, 2: string}
     */
    public static function adjust(array $input, mixed $deployment): array
    {
        if (! self::enabled()) {
            return [$input, $deployment, ''];
        }
        $eggId = (int) ($input['egg_id'] ?? 0);
        if ($eggId <= 0) {
            return [$input, $deployment, ''];
        }

        // Auto deploy (billing modules, API "deploy"): limit the ports to the egg's pools.
        if ($deployment !== null) {
            if (! method_exists($deployment, 'getPorts') || $deployment->getPorts() !== []) {
                return [$input, $deployment, '']; // the caller asked for its own ports
            }
            $ports = [];
            foreach (DB::table(self::TABLE)->get(['eggs', 'ports']) as $row) {
                if (in_array($eggId, self::ids((string) $row->eggs), true)) {
                    foreach (self::ranges((string) $row->ports) as [$a, $b]) {
                        $ports[] = $a === $b ? (string) $a : $a . '-' . $b;
                    }
                }
            }
            if ($ports === []) {
                return [$input, $deployment, ''];
            }
            $pooled = clone $deployment;
            $pooled->setPorts(array_values(array_unique($ports)));

            return [$input, $pooled, 'deploy'];
        }

        // A picked allocation: move it into the pool of the egg on the same node.
        if (! self::correctPicks()) {
            return [$input, $deployment, ''];
        }
        $allocationId = (int) ($input['allocation_id'] ?? 0);
        $current = $allocationId > 0 ? DB::table('allocations')->where('id', $allocationId)->first(['id', 'node_id', 'ip', 'port', 'server_id']) : null;
        if ($current === null) {
            return [$input, $deployment, ''];
        }
        $pools = self::forEgg((int) $current->node_id, $eggId);
        if ($pools === []) {
            return [$input, $deployment, ''];
        }
        foreach ($pools as $pool) {
            if (self::inRanges((int) $current->port, $pool['ranges']) && ($pool['ip'] === '' || $pool['ip'] === (string) $current->ip)) {
                return [$input, $deployment, '']; // already inside its pool
            }
        }
        $additional = array_map('intval', (array) ($input['allocation_additional'] ?? []));
        $better = self::freeAllocation((int) $current->node_id, $eggId, (string) $current->ip, false);
        if ($better === null || in_array((int) $better->id, $additional, true) || ! self::inAnyPool((int) $better->port, (string) $better->ip, $pools)) {
            return [$input, $deployment, ''];
        }
        $input['allocation_id'] = (int) $better->id;

        return [$input, $deployment, 'picked ' . $current->ip . ':' . $current->port . ' → ' . $better->ip . ':' . $better->port];
    }

    /** @param list<array<string, mixed>> $pools */
    private static function inAnyPool(int $port, string $ip, array $pools): bool
    {
        foreach ($pools as $pool) {
            if (self::inRanges($port, $pool['ranges']) && ($pool['ip'] === '' || $pool['ip'] === $ip)) {
                return true;
            }
        }

        return false;
    }

    /**
     * Allocation numbers of each pool of a node.
     *
     * @return array<int, array{total: int, used: int, free: int, missing: int}>
     */
    public static function usage(int $nodeId): array
    {
        $out = [];
        foreach (self::forNode($nodeId) as $pool) {
            $size = 0;
            foreach ($pool['ranges'] as [$a, $b]) {
                $size += $b - $a + 1;
            }
            $q = DB::table('allocations')->where('node_id', $nodeId);
            self::whereRanges($q, $pool['ranges']);
            if ($pool['ip'] !== '') {
                $q->where('ip', $pool['ip']);
            }
            $row = $q->selectRaw('COUNT(*) as total, SUM(CASE WHEN server_id IS NULL THEN 0 ELSE 1 END) as used')->first();
            $total = (int) ($row->total ?? 0);
            $used = (int) ($row->used ?? 0);
            $ips = $pool['ip'] !== '' ? 1 : max(1, (int) DB::table('allocations')->where('node_id', $nodeId)->distinct()->count('ip'));
            $out[$pool['id']] = ['total' => $total, 'used' => $used, 'free' => $total - $used, 'missing' => max(0, $size * $ips - $total)];
        }

        return $out;
    }

    /**
     * Creates the allocations of a pool that do not exist yet (on one IP).
     *
     * @return int number of ports in the pool on that IP afterwards
     */
    public static function fill(array $pool, string $ip, ?string $alias = null): int
    {
        $node = \Pterodactyl\Models\Node::query()->findOrFail($pool['node_id']);
        $ports = array_map(static fn (array $r): string => $r[0] === $r[1] ? (string) $r[0] : $r[0] . '-' . $r[1], $pool['ranges']);
        $contract = 'Pterodactyl\\Contracts\\Allocations\\CreatesAllocations';
        if (interface_exists($contract) && app()->bound($contract)) {
            app($contract)->create($node, ['allocation_ip' => $ip, 'allocation_ports' => $ports, 'allocation_alias' => $alias]);
        } else {
            $rows = [];
            foreach ($pool['ranges'] as [$a, $b]) {
                for ($p = $a; $p <= $b; $p++) {
                    $rows[] = ['node_id' => $node->id, 'ip' => $ip, 'port' => $p, 'ip_alias' => $alias, 'server_id' => null];
                }
            }
            foreach (array_chunk($rows, 500) as $chunk) {
                DB::table('allocations')->insertOrIgnore($chunk);
            }
        }
        $q = DB::table('allocations')->where('node_id', $node->id)->where('ip', $ip);
        self::whereRanges($q, $pool['ranges']);

        return $q->count();
    }

    public static function log(string $message): void
    {
        try {
            Log::info('Nexora allocation pools: ' . $message);
        } catch (Throwable) {
        }
    }
}
