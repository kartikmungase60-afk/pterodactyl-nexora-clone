<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:cf3e4ad280
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Pterodactyl\Http\Controllers\Controller;
use Illuminate\Support\Facades\Cache;
use Pterodactyl\Models\Server;
use Pterodactyl\Nexora\EggGroups;
use Pterodactyl\Nexora\LiveStats;
use Pterodactyl\Nexora\LocationFlags;
use Pterodactyl\Nexora\NexoraSettings;
use Throwable;

/**
 * Admin -> Servers. Administrators only.
 *
 *   GET /nexora/api/admin/servers                    1.8.33: one page of the Nexora server table (search, filters,
 *                                                    sorting, paging) with the facets for the filters
 *   GET /nexora/api/admin/servers/live?ids=1,2,3     1.8.33: live state and usage of those servers (one request per node)
 *   GET /nexora/api/admin/servers/looks?ids=1,2,3    server id => { egg, look } (egg logos on the panel's own list)
 */
class AdminServersController extends Controller
{
    public function __construct(private NexoraSettings $settings) {}

    public function looks(Request $request): JsonResponse
    {
        abort_unless((bool) $request->user()?->root_admin, 403, 'Administrators only.');

        $ids = array_values(array_unique(array_filter(array_map('intval', explode(',', (string) $request->query('ids', ''))), static fn (int $i): bool => $i > 0)));
        $ids = array_slice($ids, 0, 200);
        if ($ids === []) {
            return new JsonResponse([]);
        }

        try {
            $groups = EggGroups::all();
        } catch (Throwable) {
            $groups = [];
        }
        $eggs = [];
        foreach (DB::table('eggs')->get(['id', 'name']) as $e) {
            $eggs[(int) $e->id] = ['name' => (string) $e->name, 'group' => (string) ($groups[(int) $e->id] ?? '')];
        }

        $out = [];
        foreach (DB::table('servers')->whereIn('id', $ids)->get(['id', 'egg_id', 'image']) as $s) {
            $egg = $eggs[(int) $s->egg_id] ?? ['name' => '', 'group' => ''];
            $out[(string) $s->id] = ['egg' => $egg['name'], 'look' => $this->settings->eggLook((int) $s->egg_id, $egg['name'], $egg['group'], (string) ($s->image ?? ''))];
        }

        return new JsonResponse($out);
    }

    /** Sort keys of the table => column. */
    private const array SORTS = [
        'id' => 's.id', 'name' => 's.name', 'owner' => 'u.username', 'node' => 'n.name', 'memory' => 's.memory',
        'disk' => 's.disk', 'cpu' => 's.cpu', 'created' => 's.created_at', 'egg' => 'e.name',
    ];

    /** One page of the server table. */
    public function index(Request $request): JsonResponse
    {
        abort_unless((bool) $request->user()?->root_admin, 403, 'Administrators only.');

        $per = in_array((int) $request->query('per', 25), [10, 25, 50, 100], true) ? (int) $request->query('per', 25) : 25;
        $page = max(1, (int) $request->query('page', 1));
        $sort = (string) $request->query('sort', 'id');
        $column = self::SORTS[$sort] ?? 's.id';
        $dir = strtolower((string) $request->query('dir', 'desc')) === 'asc' ? 'asc' : 'desc';

        $query = DB::table('servers as s')
            ->leftJoin('users as u', 'u.id', '=', 's.owner_id')
            ->leftJoin('nodes as n', 'n.id', '=', 's.node_id')
            ->leftJoin('allocations as a', 'a.id', '=', 's.allocation_id')
            ->leftJoin('eggs as e', 'e.id', '=', 's.egg_id');

        $q = trim((string) $request->query('q', ''));
        if ($q !== '') {
            $like = '%' . str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], mb_substr($q, 0, 100)) . '%';
            $query->where(function ($w) use ($q, $like): void {
                $w->where('s.name', 'like', $like)
                    ->orWhere('s.uuidShort', 'like', $like)
                    ->orWhere('s.uuid', 'like', $like)
                    ->orWhere('s.external_id', 'like', $like)
                    ->orWhere('u.username', 'like', $like)
                    ->orWhere('u.email', 'like', $like)
                    ->orWhere('n.name', 'like', $like)
                    ->orWhere('e.name', 'like', $like)
                    ->orWhere('a.ip_alias', 'like', $like);
                if (preg_match('/^([0-9a-f.:]+?)(?::(\d{1,5}))?$/i', $q, $m) && (str_contains($q, '.') || str_contains($q, ':'))) {
                    $w->orWhere(function ($a) use ($m): void {
                        $a->where('a.ip', 'like', $m[1] . '%');
                        if (! empty($m[2])) {
                            $a->where('a.port', (int) $m[2]);
                        }
                    });
                }
                if (ctype_digit($q)) {
                    $w->orWhere('s.id', (int) $q)->orWhere('a.port', (int) $q);
                }
            });
        }
        if (($node = (int) $request->query('node', 0)) > 0) {
            $query->where('s.node_id', $node);
        }
        if (($egg = (int) $request->query('egg', 0)) > 0) {
            $query->where('s.egg_id', $egg);
        }
        if (($owner = (int) $request->query('owner', 0)) > 0) {
            $query->where('s.owner_id', $owner);
        }
        $status = (string) $request->query('status', '');
        match ($status) {
            'active' => $query->whereNull('s.status'),
            'suspended' => $query->where('s.status', 'suspended'),
            'installing' => $query->where('s.status', 'installing'),
            'failed' => $query->whereIn('s.status', ['install_failed', 'reinstall_failed']),
            default => null,
        };

        $total = (clone $query)->count('s.id');
        $pages = max(1, (int) ceil($total / $per));
        $page = min($page, $pages);

        $rows = $query
            ->orderBy($column, $dir)
            ->orderBy('s.id', $dir)
            ->forPage($page, $per)
            ->get([
                's.id', 's.uuid', 's.uuidShort', 's.name', 's.description', 's.status', 's.memory', 's.swap', 's.disk', 's.cpu',
                's.egg_id', 's.image', 's.node_id', 's.owner_id', 's.created_at', 's.external_id',
                'u.username', 'u.email', 'u.root_admin',
                'n.name as node_name', 'n.location_id', 'n.maintenance_mode',
                'a.ip', 'a.ip_alias', 'a.port',
                'e.name as egg_name',
            ]);

        $ids = $rows->pluck('id')->map(static fn ($v): int => (int) $v)->all();
        $transfers = $ids === [] ? [] : array_flip(array_map('intval', DB::table('server_transfers')->whereIn('server_id', $ids)
            ->whereNull('successful')->where('archived', false)->pluck('server_id')->all()));

        try {
            $groups = EggGroups::all();
        } catch (Throwable) {
            $groups = [];
        }
        $locations = $this->locations();
        $looks = [];
        $out = [];
        foreach ($rows as $r) {
            $eggId = (int) $r->egg_id;
            $lookKey = $eggId . '|' . (string) $r->image;
            $looks[$lookKey] ??= $this->settings->eggLook($eggId, (string) ($r->egg_name ?? ''), (string) ($groups[$eggId] ?? ''), (string) ($r->image ?? ''));
            $loc = $locations[(int) ($r->location_id ?? 0)] ?? ['short' => '', 'country' => '', 'flag' => ''];
            $out[] = [
                'id' => (int) $r->id,
                'uuid' => (string) $r->uuid,
                'identifier' => (string) $r->uuidShort,
                'name' => (string) $r->name,
                'description' => mb_substr((string) ($r->description ?? ''), 0, 140),
                'external_id' => $r->external_id !== null ? (string) $r->external_id : null,
                'status' => isset($transfers[(int) $r->id]) ? 'transferring' : (string) ($r->status ?? ''),
                'limits' => ['memory' => (int) $r->memory, 'swap' => (int) $r->swap, 'disk' => (int) $r->disk, 'cpu' => (int) $r->cpu],
                'owner' => ['id' => (int) $r->owner_id, 'username' => (string) ($r->username ?? ''), 'email' => (string) ($r->email ?? ''), 'admin' => (bool) ($r->root_admin ?? false)],
                'node' => ['id' => (int) $r->node_id, 'name' => (string) ($r->node_name ?? ''), 'maintenance' => (bool) ($r->maintenance_mode ?? false)] + $loc,
                'allocation' => $r->ip !== null ? ['ip' => (string) $r->ip, 'alias' => (string) ($r->ip_alias ?? ''), 'port' => (int) $r->port] : null,
                'egg' => ['id' => $eggId, 'name' => (string) ($r->egg_name ?? '')],
                'look' => $looks[$lookKey],
                'created' => $r->created_at !== null ? (string) $r->created_at : null,
            ];
        }

        return new JsonResponse([
            'servers' => $out,
            'page' => $page,
            'pages' => $pages,
            'per' => $per,
            'total' => $total,
            'facets' => $this->facets(),
        ]);
    }

    /** Live state and usage of the servers on the page (Wings is asked once per node, answers are shared for 8 s). */
    public function live(Request $request): JsonResponse
    {
        abort_unless((bool) $request->user()?->root_admin, 403, 'Administrators only.');

        $ids = array_values(array_unique(array_filter(array_map('intval', explode(',', (string) $request->query('ids', ''))), static fn (int $i): bool => $i > 0)));
        $ids = array_slice($ids, 0, 100);
        if ($ids === []) {
            return new JsonResponse(['servers' => new \stdClass()]);
        }
        $servers = Server::query()->without('allocation')->with('node')->whereIn('id', $ids)->get();
        try {
            $live = LiveStats::many($servers);
        } catch (Throwable) {
            $live = [];
        }
        $out = [];
        foreach ($servers as $server) {
            $stats = $live[$server->uuid] ?? null;
            $out[(string) $server->id] = $stats === null ? null : [
                'state' => (string) ($stats['state'] ?? 'offline'),
                'cpu' => round((float) ($stats['cpu'] ?? 0), 1),
                'memory' => (int) ($stats['memory'] ?? 0),
                'disk' => (int) ($stats['disk'] ?? 0),
                'uptime' => (int) ($stats['uptime'] ?? 0),
            ];
        }

        return new JsonResponse(['servers' => (object) $out]);
    }

    /** Nodes, eggs and owners for the filters, and the totals per status (cached for a minute). */
    private function facets(): array
    {
        return Cache::remember('nexora:admin-servers:facets', 60, static function (): array {
            $nodes = DB::table('nodes as n')->leftJoin('servers as s', 's.node_id', '=', 'n.id')
                ->groupBy('n.id', 'n.name')->orderBy('n.name')->get(['n.id', 'n.name', DB::raw('count(s.id) as servers')]);
            $eggs = DB::table('eggs as e')->join('servers as s', 's.egg_id', '=', 'e.id')
                ->groupBy('e.id', 'e.name')->orderBy('e.name')->get(['e.id', 'e.name', DB::raw('count(s.id) as servers')]);
            $status = DB::table('servers')->select('status', DB::raw('count(*) as c'))->groupBy('status')->pluck('c', 'status')->all();
            $count = static fn (array $keys): int => array_sum(array_map(static fn (string $k): int => (int) ($status[$k] ?? 0), $keys));

            return [
                'nodes' => $nodes->map(static fn ($n): array => ['id' => (int) $n->id, 'name' => (string) $n->name, 'servers' => (int) $n->servers])->all(),
                'eggs' => $eggs->map(static fn ($e): array => ['id' => (int) $e->id, 'name' => (string) $e->name, 'servers' => (int) $e->servers])->all(),
                'status' => [
                    'all' => (int) array_sum(array_map('intval', $status)),
                    'active' => (int) ($status[''] ?? 0),
                    'suspended' => $count(['suspended']),
                    'installing' => $count(['installing']),
                    'failed' => $count(['install_failed', 'reinstall_failed']),
                ],
            ];
        });
    }

    /** @return array<int, array{short: string, country: string, flag: string}> */
    private function locations(): array
    {
        try {
            $flags = LocationFlags::all();
            $out = [];
            foreach (DB::table('locations')->get(['id', 'short', 'long']) as $l) {
                $resolved = LocationFlags::resolve((int) $l->id, (string) $l->short, (string) ($l->long ?? ''), $flags);
                $out[(int) $l->id] = ['short' => (string) $l->short, 'country' => (string) $resolved['country'], 'flag' => (string) $resolved['flag']];
            }

            return $out;
        } catch (Throwable) {
            return [];
        }
    }
}
