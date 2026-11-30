<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:18f6d00eba
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Pterodactyl\Nexora\AllocationPools;
use Pterodactyl\Nexora\EggGroups;
use Pterodactyl\Nexora\NexoraSettings;
use Pterodactyl\Nexora\NodeSftp;
use Pterodactyl\Nexora\FreeServers;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Models\Node;
use Throwable;

/**
 * Admin → Nodes: the Nexora node overview (capacity, allocations, live status) and the
 * allocation pools of every node. Administrators only.
 *
 *   GET  /nexora/api/admin/nodes                         every node with its numbers and pools
 *   GET  /nexora/api/admin/nodes/{node}/status           Wings online / version / system (cached 30 s)
 *   GET  /nexora/api/admin/nodes/{node}/sftp             SFTP alias of one node (node settings page)
 *   POST /nexora/api/admin/nodes/{node}/sftp             save the SFTP alias
 *   GET  /nexora/api/admin/nodes/{node}/pools            pools of one node (node page)
 *   POST /nexora/api/admin/nodes/{node}/pools            create or change a pool
 *   POST /nexora/api/admin/nodes/{node}/pools/{id}/delete
 *   POST /nexora/api/admin/nodes/{node}/pools/{id}/fill  create the pool's missing allocations
 *   POST /nexora/api/admin/nodes/pools/settings          pools on / off, correct picked allocations
 */
class AdminNodesController extends Controller
{
    public function __construct(private NexoraSettings $settings) {}

    private function admin(Request $request): void
    {
        abort_unless((bool) $request->user()?->root_admin, 403, 'Administrators only.');
    }

    public function index(Request $request): JsonResponse
    {
        $this->admin($request);

        $servers = DB::table('servers')
            ->select('node_id', DB::raw('count(*) as servers'), DB::raw('sum(memory) as memory'), DB::raw('sum(disk) as disk'), DB::raw('sum(cpu) as cpu'),
                DB::raw("sum(case when status = 'suspended' then 1 else 0 end) as suspended"))
            ->groupBy('node_id')->get()->keyBy('node_id');
        $allocations = DB::table('allocations')
            ->select('node_id', DB::raw('count(*) as total'), DB::raw('sum(case when server_id is null then 0 else 1 end) as used'), DB::raw('count(distinct ip) as ips'))
            ->groupBy('node_id')->get()->keyBy('node_id');
        $locations = DB::table('locations')->get(['id', 'short', 'long'])->keyBy('id');
        $flags = \Pterodactyl\Nexora\LocationFlags::all();

        $aliases = NodeSftp::all();
        $nodes = [];
        foreach (DB::table('nodes')->orderBy('name')->get() as $n) {
            $s = $servers[$n->id] ?? null;
            $a = $allocations[$n->id] ?? null;
            $loc = $locations[$n->location_id] ?? null;
            $memOver = (int) ($n->memory_overallocate ?? 0);
            $diskOver = (int) ($n->disk_overallocate ?? 0);
            $pools = [];
            if ($this->poolsReady()) {
                $usage = AllocationPools::usage((int) $n->id);
                foreach (AllocationPools::forNode((int) $n->id) as $pool) {
                    $pools[] = $this->poolOut($pool, $usage[$pool['id']] ?? null);
                }
            }
            $nodes[] = [
                'id' => (int) $n->id,
                'uuid' => (string) ($n->uuid ?? ''),
                'name' => (string) $n->name,
                'description' => (string) ($n->description ?? ''),
                'fqdn' => (string) $n->fqdn,
                'sftp_alias' => $aliases[(int) $n->id] ?? '',
                'scheme' => (string) ($n->scheme ?? 'https'),
                'public' => (bool) ($n->public ?? true),
                'maintenance' => (bool) ($n->maintenance_mode ?? false),
                'location' => [
                    'short' => (string) ($loc->short ?? ''),
                    'long' => (string) ($loc->long ?? ''),
                    'country' => \Pterodactyl\Nexora\LocationFlags::resolve((int) ($loc->id ?? 0), (string) ($loc->short ?? ''), (string) ($loc->long ?? ''), $flags)['country'],
                    'flag' => \Pterodactyl\Nexora\LocationFlags::resolve((int) ($loc->id ?? 0), (string) ($loc->short ?? ''), (string) ($loc->long ?? ''), $flags)['flag'],
                ],
                'memory' => ['used' => (int) ($s->memory ?? 0), 'total' => (int) $n->memory, 'over' => $memOver, 'limit' => $memOver < 0 ? 0 : (int) round($n->memory * (1 + $memOver / 100))],
                'disk' => ['used' => (int) ($s->disk ?? 0), 'total' => (int) $n->disk, 'over' => $diskOver, 'limit' => $diskOver < 0 ? 0 : (int) round($n->disk * (1 + $diskOver / 100))],
                'cpu' => (int) ($s->cpu ?? 0),
                'servers' => (int) ($s->servers ?? 0),
                'suspended' => (int) ($s->suspended ?? 0),
                'allocations' => ['total' => (int) ($a->total ?? 0), 'used' => (int) ($a->used ?? 0), 'ips' => (int) ($a->ips ?? 0)],
                'pools' => $pools,
            ];
        }

        return new JsonResponse([
            'nodes' => $nodes,
            'eggs' => $this->eggs(),
            'games' => $this->games(),
            'settings' => [
                'enabled' => $this->settings->get('pools_enabled', '1') === '1',
                'enforce' => $this->settings->get('pools_enforce', '1') === '1',
                'ready' => $this->poolsReady(),
            ],
        ]);
    }

    /** SFTP alias of one node, for the field below the FQDN on the node's Settings page. */
    public function sftp(Request $request, int $node): JsonResponse
    {
        $this->admin($request);
        /** @var Node $model */
        $model = Node::query()->findOrFail($node);

        return new JsonResponse(['alias' => NodeSftp::alias((int) $model->id), 'fqdn' => (string) $model->fqdn]);
    }

    public function saveSftp(Request $request, int $node): JsonResponse
    {
        $this->admin($request);
        /** @var Node $model */
        $model = Node::query()->findOrFail($node);
        $data = $request->validate(['alias' => ['nullable', 'string', 'max:255']]);

        $alias = NodeSftp::clean((string) ($data['alias'] ?? ''));
        if ($alias === null) {
            return new JsonResponse(['message' => 'Enter a host name like sftp.example.com or an IP address (no spaces).'], 422);
        }
        try {
            NodeSftp::set((int) $model->id, $alias);
        } catch (Throwable) {
            return new JsonResponse(['message' => 'The SFTP alias could not be saved. Run "php artisan migrate" and try again.'], 503);
        }

        return new JsonResponse(['alias' => $alias]);
    }

    public function status(Request $request, int $node): JsonResponse
    {
        $this->admin($request);
        /** @var Node $model */
        $model = Node::query()->findOrFail($node);

        return new JsonResponse(Cache::remember('nexora:node-status:' . $model->id, now()->addSeconds(30), function () use ($model): array {
            $started = microtime(true);
            try {
                if (class_exists('Pterodactyl\\Facades\\Daemon')) {
                    $info = \Pterodactyl\Facades\Daemon::node($model)->systemInformation();
                } else {
                    $info = app('Pterodactyl\\Repositories\\Wings\\DaemonConfigurationRepository')->setNode($model)->getSystemInformation();
                }
                $info = is_array($info) ? $info : [];
                $system = is_array($info['system'] ?? null) ? $info['system'] : $info;

                return [
                    'online' => true,
                    'latency' => (int) round((microtime(true) - $started) * 1000),
                    'version' => (string) ($info['version'] ?? ''),
                    'os' => (string) ($system['os'] ?? $system['os_type'] ?? ''),
                    'kernel' => (string) ($system['kernel_version'] ?? ''),
                    'arch' => (string) ($system['architecture'] ?? ''),
                    'cpus' => (int) ($system['cpu_threads'] ?? $system['cpu_count'] ?? 0),
                    'memory' => (int) ($system['memory_bytes'] ?? 0),
                ];
            } catch (Throwable $e) {
                return ['online' => false, 'latency' => (int) round((microtime(true) - $started) * 1000), 'error' => mb_substr($e->getMessage(), 0, 160)];
            }
        }));
    }

    public function pools(Request $request, int $node): JsonResponse
    {
        $this->admin($request);
        /** @var Node $model */
        $model = Node::query()->findOrFail($node);
        abort_unless($this->poolsReady(), 409, 'Run the Nexora update first (the pools table is missing).');
        AllocationPools::flush();
        $usage = AllocationPools::usage((int) $model->id);
        $pools = array_map(fn (array $p): array => $this->poolOut($p, $usage[$p['id']] ?? null), AllocationPools::forNode((int) $model->id));

        // Servers of the node whose main port is outside the pool of their egg.
        $outside = 0;
        foreach (DB::table('servers as s')->join('allocations as a', 'a.id', '=', 's.allocation_id')->where('s.node_id', $model->id)->get(['s.egg_id', 'a.port', 'a.ip']) as $row) {
            $eggPools = AllocationPools::forEgg((int) $model->id, (int) $row->egg_id);
            if ($eggPools === []) {
                continue;
            }
            $inside = false;
            foreach ($eggPools as $p) {
                if (AllocationPools::inRanges((int) $row->port, $p['ranges']) && ($p['ip'] === '' || $p['ip'] === (string) $row->ip)) {
                    $inside = true;
                    break;
                }
            }
            $outside += $inside ? 0 : 1;
        }

        return new JsonResponse([
            'node' => ['id' => (int) $model->id, 'name' => (string) $model->name],
            'pools' => $pools,
            'ips' => DB::table('allocations')->where('node_id', $model->id)->distinct()->orderBy('ip')->pluck('ip')->map(fn ($ip): string => (string) $ip)->values()->all(),
            'eggs' => $this->eggs(),
            'games' => $this->games(),
            'outside' => $outside,
            'settings' => [
                'enabled' => $this->settings->get('pools_enabled', '1') === '1',
                'enforce' => $this->settings->get('pools_enforce', '1') === '1',
            ],
        ]);
    }

    public function savePool(Request $request, int $node): JsonResponse
    {
        $this->admin($request);
        abort_unless($this->poolsReady(), 409, 'Run the Nexora update first (the pools table is missing).');
        /** @var Node $model */
        $model = Node::query()->findOrFail($node);
        $data = $request->validate([
            'id' => ['nullable', 'integer'],
            'name' => ['required', 'string', 'max:60'],
            'color' => ['nullable', 'string', 'regex:/^#[0-9a-fA-F]{6}$/'],
            'game' => ['nullable', 'string', 'max:32'],
            'eggs' => ['present', 'array', 'max:200'],
            'eggs.*' => ['integer', 'min:1'],
            'ports' => ['required', 'string', 'max:255'],
            'ip' => ['nullable', 'string', 'max:64'],
        ]);
        $ports = AllocationPools::normalize($data['ports']);
        abort_if($ports === null, 422, 'Enter ports like 25565-25665 or 25565,25570.');
        $size = 0;
        foreach (AllocationPools::ranges($ports) as [$a, $b]) {
            abort_if($a <= 1024, 422, 'Ports must be above 1024.');
            $size += $b - $a + 1;
        }
        abort_if($size > 5000, 422, 'A pool can have at most 5000 ports.');

        // Pools of one node must not overlap (on the same IP): a port belongs to one game.
        foreach (AllocationPools::forNode((int) $model->id) as $other) {
            if (isset($data['id']) && (int) $data['id'] === $other['id']) {
                continue;
            }
            if ($other['ip'] !== '' && ($data['ip'] ?? '') !== '' && $other['ip'] !== $data['ip']) {
                continue;
            }
            foreach (AllocationPools::ranges($ports) as [$a, $b]) {
                foreach ($other['ranges'] as [$c, $d]) {
                    abort_if($a <= $d && $c <= $b, 422, "These ports overlap with the pool \"{$other['name']}\" ({$other['ports']}).");
                }
            }
        }

        $eggs = array_values(array_unique(array_map('intval', $data['eggs'])));
        $row = [
            'node_id' => (int) $model->id,
            'name' => trim($data['name']),
            'color' => isset($data['color']) ? strtolower($data['color']) : null,
            'game' => isset($data['game']) && array_key_exists($data['game'], AllocationPools::GAMES) ? $data['game'] : null,
            'eggs' => implode(',', $eggs),
            'ports' => $ports,
            'ip' => ($data['ip'] ?? '') !== '' ? $data['ip'] : null,
            'updated_at' => now(),
        ];
        if (! empty($data['id'])) {
            $exists = DB::table(AllocationPools::TABLE)->where('id', (int) $data['id'])->where('node_id', $model->id)->exists();
            abort_unless($exists, 404, 'Pool not found.');
            DB::table(AllocationPools::TABLE)->where('id', (int) $data['id'])->update($row);
            $id = (int) $data['id'];
        } else {
            $id = (int) DB::table(AllocationPools::TABLE)->insertGetId($row + ['created_at' => now()]);
        }
        AllocationPools::flush();

        return new JsonResponse(['id' => $id, 'ports' => $ports]);
    }

    public function deletePool(Request $request, int $node, int $pool): JsonResponse
    {
        $this->admin($request);
        DB::table(AllocationPools::TABLE)->where('id', $pool)->where('node_id', $node)->delete();
        AllocationPools::flush();

        return new JsonResponse(['deleted' => true]);
    }

    public function fillPool(Request $request, int $node, int $pool): JsonResponse
    {
        $this->admin($request);
        $data = $request->validate([
            'ip' => ['required', 'string', 'max:64'],
            'alias' => ['nullable', 'string', 'max:255'],
        ]);
        $found = null;
        foreach (AllocationPools::forNode($node) as $p) {
            if ($p['id'] === $pool) {
                $found = $p;
            }
        }
        abort_if($found === null, 404, 'Pool not found.');
        $ip = $found['ip'] !== '' ? $found['ip'] : trim($data['ip']);
        abort_unless((bool) filter_var($ip, FILTER_VALIDATE_IP), 422, 'Pick an IP address of the node.');

        try {
            $count = AllocationPools::fill($found, $ip, ($data['alias'] ?? '') !== '' ? $data['alias'] : null);
        } catch (\Pterodactyl\Exceptions\DisplayException $e) {
            abort(422, $e->getMessage());
        } catch (Throwable $e) {
            report($e);
            abort(500, 'The allocations could not be created: ' . mb_substr($e->getMessage(), 0, 160));
        }

        return new JsonResponse(['ports' => $count]);
    }

    public function saveSettings(Request $request): JsonResponse
    {
        $this->admin($request);
        $data = $request->validate(['enabled' => ['sometimes', 'boolean'], 'enforce' => ['sometimes', 'boolean']]);
        $values = [];
        if (array_key_exists('enabled', $data)) {
            $values['pools_enabled'] = $data['enabled'] ? '1' : '0';
        }
        if (array_key_exists('enforce', $data)) {
            $values['pools_enforce'] = $data['enforce'] ? '1' : '0';
        }
        $this->settings->save($values);

        return new JsonResponse(['saved' => true]);
    }

    // ------------------------------------------------------------------ helpers

    private function poolsReady(): bool
    {
        try {
            return Schema::hasTable(AllocationPools::TABLE);
        } catch (Throwable) {
            return false;
        }
    }

    /**
     * @param  array<string, mixed>  $pool
     * @param  array<string, int>|null  $usage
     * @return array<string, mixed>
     */
    private function poolOut(array $pool, ?array $usage): array
    {
        return [
            'id' => $pool['id'],
            'name' => $pool['name'],
            'color' => $pool['color'],
            'game' => $pool['game'],
            'eggs' => $pool['eggs'],
            'ports' => $pool['ports'],
            'ip' => $pool['ip'],
            'usage' => $usage ?? ['total' => 0, 'used' => 0, 'free' => 0, 'missing' => 0],
        ];
    }

    /** @return list<array{id: int, name: string, group: string, kind: string}> */
    private function eggs(): array
    {
        try {
            $groups = EggGroups::all();
        } catch (Throwable) {
            $groups = [];
        }
        $out = [];
        foreach (DB::table('eggs')->orderBy('name')->get(['id', 'name']) as $egg) {
            $group = (string) ($groups[(int) $egg->id] ?? '');
            $out[] = [
                'id' => (int) $egg->id,
                'name' => (string) $egg->name,
                'group' => $group,
                'kind' => (string) ($this->settings->eggLook((int) $egg->id, (string) $egg->name, $group)['kind']['id'] ?? 'server'),
            ];
        }

        return $out;
    }

    /** @return list<array{id: string, name: string, ports: string, color: string, match: string}> */
    private function games(): array
    {
        $out = [];
        foreach (AllocationPools::GAMES as $id => [$name, $ports, $color, $pattern]) {
            $out[] = ['id' => $id, 'name' => $name, 'ports' => $ports, 'color' => $color, 'match' => substr($pattern, 1, (int) strrpos($pattern, '/') - 1)];
        }

        return $out;
    }
}
