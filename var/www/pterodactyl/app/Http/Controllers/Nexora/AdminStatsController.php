<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:497519831f
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Pterodactyl\Http\Controllers\Controller;
use Throwable;

/**
 * Statistics for the admin Overview (/panel): totals, growth over the last 30 days,
 * node capacity and the most used eggs. Admins only, cached for a minute.
 *   GET /nexora/api/admin/stats
 */
class AdminStatsController extends Controller
{
    /** 1.8.48: the Admin Overview can show the last 7, 30 or 90 days. */
    private const array PERIODS = [7, 30, 90];

    public function index(Request $request): JsonResponse
    {
        abort_unless((bool) $request->user()?->root_admin, 403, 'Administrators only.');
        $days = (int) $request->query('days', '30');
        $days = in_array($days, self::PERIODS, true) ? $days : 30;
        $key = 'nexora:admin-stats:' . $days;
        if ($request->boolean('fresh')) {
            Cache::forget($key);
        }

        return new JsonResponse(Cache::remember($key, now()->addSeconds(60), fn (): array => $this->collect($days)));
    }

    /**
     * System Status (1.58.0): PHP, panel, database, cache / queue / cron / mail, storage and nodes, each with
     * what is wrong and how to fix it. Cached 30 seconds; ?fresh=1 checks again.
     *   GET /nexora/api/admin/system
     */
    public function system(Request $request): JsonResponse
    {
        abort_unless((bool) $request->user()?->root_admin, 403, 'Administrators only.');
        if ($request->boolean('fresh')) {
            Cache::forget('nexora:admin-system');
        }

        return new JsonResponse(Cache::remember('nexora:admin-system', now()->addSeconds(30), static fn (): array => (new \Pterodactyl\Nexora\SystemStatus())->report()));
    }

    /** @return array<string, mixed> */
    private function collect(int $period): array
    {
        $now = CarbonImmutable::now();
        $since = $now->subDays($period - 1)->startOfDay();
        $before = $since->subDays($period);

        $count = static function (string $table, ?callable $where = null): int {
            try {
                $q = DB::table($table);
                if ($where) {
                    $where($q);
                }

                return (int) $q->count();
            } catch (Throwable) {
                return 0;
            }
        };

        $users = $count('users');
        $servers = $count('servers');
        $statuses = [];
        try {
            foreach (DB::table('servers')->select('status', DB::raw('count(*) as c'))->groupBy('status')->get() as $row) {
                $statuses[(string) ($row->status ?? 'active')] = (int) $row->c;
            }
        } catch (Throwable) {
            $statuses = [];
        }

        // Growth: new users / servers per day, and the change against the 30 days before.
        $daily = fn (string $table): array => $this->perDay($table, $since);
        $newUsers = $daily('users');
        $newServers = $daily('servers');
        $prevUsers = $count('users', fn ($q) => $q->where('created_at', '>=', $before)->where('created_at', '<', $since));
        $prevServers = $count('servers', fn ($q) => $q->where('created_at', '>=', $before)->where('created_at', '<', $since));

        $days = [];
        for ($d = $since; $d <= $now; $d = $d->addDay()) {
            $key = $d->format('Y-m-d');
            $days[] = ['date' => $key, 'users' => $newUsers[$key] ?? 0, 'servers' => $newServers[$key] ?? 0];
        }

        return [
            'totals' => [
                'users' => $users,
                'admins' => $count('users', fn ($q) => $q->where('root_admin', true)),
                'servers' => $servers,
                'nodes' => $count('nodes'),
                'locations' => $count('locations'),
                'eggs' => $count('eggs'),
                'databases' => $count('databases'),
                'allocations' => $count('allocations'),
                'allocations_used' => $count('allocations', fn ($q) => $q->whereNotNull('server_id')),
            ],
            'status' => [
                'active' => $statuses['active'] ?? 0,
                'suspended' => $statuses['suspended'] ?? 0,
                'installing' => ($statuses['installing'] ?? 0) + ($statuses['restoring_backup'] ?? 0),
                'failed' => ($statuses['install_failed'] ?? 0) + ($statuses['reinstall_failed'] ?? 0),
            ],
            'growth' => [
                'days' => $days,
                'users' => array_sum($newUsers),
                'servers' => array_sum($newServers),
                'users_before' => $prevUsers,
                'servers_before' => $prevServers,
            ],
            'nodes' => $this->nodes(),
            'eggs' => $this->eggs($servers),
            'revenue' => $this->revenue($since, $before, $now),
            'period' => $period,
            'generated' => $now->toIso8601String(),
        ];
    }

    /** @return array<string, int> Y-m-d => count */
    private function perDay(string $table, CarbonImmutable $since): array
    {
        // Counted by the database (one row per day) instead of loading every created_at of the period.
        try {
            $out = [];
            $rows = DB::table($table)->where('created_at', '>=', $since)
                ->selectRaw('DATE(created_at) as d, COUNT(*) as c')->groupByRaw('DATE(created_at)')->get();
            foreach ($rows as $row) {
                $out[substr((string) $row->d, 0, 10)] = (int) $row->c;
            }

            return $out;
        } catch (Throwable) {
            return [];
        }
    }

    /**
     * Billing Module money for the Admin Overview: paid in the period and the one before, a daily series,
     * monthly recurring revenue of the active services and what is still unpaid. Null while billing is off.
     *
     * @return array<string, mixed>|null
     */
    private function revenue(CarbonImmutable $since, CarbonImmutable $before, CarbonImmutable $now): ?array
    {
        try {
            $settings = app(\Pterodactyl\Nexora\NexoraSettings::class);
            if (! $settings->bool('bm_enabled') || ! DB::getSchemaBuilder()->hasTable('nexora_bm_invoices')) {
                return null;
            }
            $currency = strtoupper((string) $settings->get('bm_currency', 'EUR')) ?: 'EUR';
            $test = DB::getSchemaBuilder()->hasColumn('nexora_bm_invoices', 'is_test');
            $paid = static function () use ($currency, $test) {
                $q = DB::table('nexora_bm_invoices')->where('status', 'paid')->where('currency', $currency)->whereNotNull('paid_at');

                return $test ? $q->where('is_test', false) : $q;
            };

            $series = [];
            foreach ($paid()->where('paid_at', '>=', $since)->selectRaw('DATE(paid_at) as d, SUM(total) as t')->groupByRaw('DATE(paid_at)')->get() as $row) {
                $series[substr((string) $row->d, 0, 10)] = (int) $row->t;
            }
            $days = [];
            for ($d = $since; $d <= $now; $d = $d->addDay()) {
                $days[] = (int) ($series[$d->format('Y-m-d')] ?? 0);
            }

            // Recurring price of every active service, brought to one month.
            $perMonth = ['weekly' => 52 / 12, 'monthly' => 1, 'quarterly' => 1 / 3, 'semiannually' => 1 / 6, 'annually' => 1 / 12];
            $mrr = 0.0;
            foreach (DB::table('nexora_bm_services')->where('status', 'active')->select('cycle', DB::raw('SUM(price) as p'), DB::raw('COUNT(*) as c'))->groupBy('cycle')->get() as $row) {
                $mrr += (int) $row->p * ($perMonth[(string) $row->cycle] ?? 0);
            }
            $unpaid = DB::table('nexora_bm_invoices')->where('status', 'unpaid')->where('currency', $currency);
            if ($test) {
                $unpaid->where('is_test', false);
            }
            $unpaidRow = $unpaid->selectRaw('COUNT(*) as c, COALESCE(SUM(total), 0) as t')->first();

            return [
                'currency' => $currency,
                'paid' => array_sum($days),
                'paid_before' => (int) $paid()->where('paid_at', '>=', $before)->where('paid_at', '<', $since)->sum('total'),
                'days' => $days,
                'mrr' => (int) round($mrr),
                'unpaid' => (int) ($unpaidRow->c ?? 0),
                'unpaid_total' => (int) ($unpaidRow->t ?? 0),
                'services' => (int) DB::table('nexora_bm_services')->where('status', 'active')->count(),
            ];
        } catch (Throwable) {
            return null;
        }
    }

    /** @return list<array<string, mixed>> */
    private function nodes(): array
    {
        try {
            $used = DB::table('servers')
                ->select('node_id', DB::raw('count(*) as servers'), DB::raw('sum(memory) as memory'), DB::raw('sum(disk) as disk'))
                ->groupBy('node_id')->get()->keyBy('node_id');
            $locations = DB::table('locations')->pluck('short', 'id');

            return DB::table('nodes')->orderBy('name')->limit(50)->get()->map(function ($n) use ($used, $locations): array {
                $u = $used[$n->id] ?? null;
                $memTotal = (int) $n->memory * (1 + max(0, (int) ($n->memory_overallocate ?? 0)) / 100);
                $diskTotal = (int) $n->disk * (1 + max(0, (int) ($n->disk_overallocate ?? 0)) / 100);

                return [
                    'id' => (int) $n->id,
                    'name' => (string) $n->name,
                    'location' => (string) ($locations[$n->location_id] ?? ''),
                    'servers' => (int) ($u->servers ?? 0),
                    'memory' => (int) ($u->memory ?? 0),
                    'memory_total' => (int) round($memTotal),
                    'disk' => (int) ($u->disk ?? 0),
                    'disk_total' => (int) round($diskTotal),
                    'maintenance' => (bool) ($n->maintenance_mode ?? false),
                ];
            })->all();
        } catch (Throwable) {
            return [];
        }
    }

    /** @return list<array{name: string, servers: int}> top eggs by servers, the rest as "Other" */
    private function eggs(int $total): array
    {
        try {
            $rows = DB::table('servers')
                ->join('eggs', 'eggs.id', '=', 'servers.egg_id')
                ->select('eggs.name', DB::raw('count(*) as c'))
                ->groupBy('eggs.name')->orderByDesc('c')->get();
        } catch (Throwable) {
            return [];
        }
        $out = [];
        $shown = 0;
        foreach ($rows as $i => $row) {
            if ($i < 6) {
                $out[] = ['name' => (string) $row->name, 'servers' => (int) $row->c];
                $shown += (int) $row->c;
            }
        }
        if ($total - $shown > 0 && count($rows) > 6) {
            $out[] = ['name' => 'Other', 'servers' => $total - $shown];
        }

        return $out;
    }
}
