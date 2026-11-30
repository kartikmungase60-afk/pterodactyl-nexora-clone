<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:60e611f726
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Nexora\BillingModule;
use Pterodactyl\Nexora\PlanWizard;
use Pterodactyl\Nexora\Website;

/**
 * 1.8.39 Billing Module -> Plan Wizard (Theme Editor -> Addons -> Billing Module).
 *   GET  /nexora/api/admin/billing/wizard   templates, eggs, nodes, categories, currency
 *   POST /nexora/api/admin/billing/wizard   creates the category (or uses one) and every plan in one transaction
 */
class PlanWizardController extends Controller
{
    public function __construct(private BillingModule $bm) {}

    private function admin(Request $request): void
    {
        abort_unless((bool) $request->user()?->root_admin, 403, 'Only administrators can manage billing.');
        abort_unless(BillingModule::ready(), 409, 'The billing tables are missing. Run "php artisan migrate --force" on the panel.');
        BillingModule::ensureColumns();
    }

    private function fail(string $message, int $status = 422): JsonResponse
    {
        return new JsonResponse(['errors' => [['code' => 'PlanWizard', 'status' => (string) $status, 'detail' => $message]], 'message' => $message], $status);
    }

    public function show(Request $request): JsonResponse
    {
        $this->admin($request);

        return new JsonResponse(PlanWizard::data($this->bm));
    }

    /** Only the columns this panel already has (design columns came with later migrations). */
    private function columns(string $table, array $values): array
    {
        return array_filter($values, fn (string $c): bool => Schema::hasColumn($table, $c), ARRAY_FILTER_USE_KEY);
    }

    public function create(Request $request): JsonResponse
    {
        $this->admin($request);
        $data = $request->validate([
            'category' => ['required', 'array'],
            'category.id' => ['nullable', 'integer'],
            'category.name' => ['nullable', 'string', 'max:80'],
            'category.description' => ['nullable', 'string', 'max:500'],
            'category.tagline' => ['nullable', 'string', 'max:120'],
            'category.icon' => ['nullable', 'string', 'max:60', 'regex:/^[a-z0-9-]*$/'],
            'category.accent' => ['nullable', 'string', 'regex:/^(#[0-9a-fA-F]{6})?$/'],
            'egg_id' => ['required', 'integer'],
            'nodes' => ['nullable', 'array'],
            'nodes.*' => ['integer'],
            'replace' => ['nullable', 'boolean'],
            'plans' => ['required', 'array', 'min:1', 'max:12'],
            'plans.*.name' => ['required', 'string', 'max:80'],
            'plans.*.subtitle' => ['nullable', 'string', 'max:120'],
            'plans.*.description' => ['nullable', 'string', 'max:1000'],
            'plans.*.badge' => ['nullable', 'string', 'max:30'],
            'plans.*.button' => ['nullable', 'string', 'max:30'],
            'plans.*.highlight' => ['nullable', 'boolean'],
            'plans.*.features' => ['nullable', 'array', 'max:12'],
            'plans.*.features.*' => ['string', 'max:120'],
            'plans.*.prices' => ['required', 'array'],
            'plans.*.memory' => ['required', 'integer', 'min:128', 'max:4194304'],
            'plans.*.disk' => ['required', 'integer', 'min:256', 'max:104857600'],
            'plans.*.cpu' => ['required', 'integer', 'min:0', 'max:100000'],
            'plans.*.swap' => ['nullable', 'integer', 'min:-1', 'max:4194304'],
            'plans.*.io' => ['nullable', 'integer', 'min:10', 'max:1000'],
            'plans.*.databases' => ['nullable', 'integer', 'min:0', 'max:100'],
            'plans.*.backups' => ['nullable', 'integer', 'min:0', 'max:100'],
            'plans.*.allocations' => ['nullable', 'integer', 'min:0', 'max:100'],
            'plans.*.environment' => ['nullable', 'array'],
            'plans.*.addons' => ['nullable', 'array'],
            'coupon' => ['nullable', 'array'],
            'coupon.code' => ['nullable', 'string', 'max:40', 'regex:/^[A-Za-z0-9_-]*$/'],
            'coupon.percent' => ['nullable', 'integer', 'min:1', 'max:90'],
            'coupon.days' => ['nullable', 'integer', 'min:1', 'max:365'],
        ]);

        if (! DB::table('eggs')->where('id', $data['egg_id'])->exists()) {
            return $this->fail('Pick an egg for the plans.');
        }
        $catId = (int) ($data['category']['id'] ?? 0);
        if ($catId > 0 && ! DB::table(BillingModule::T_CATEGORIES)->where('id', $catId)->exists()) {
            return $this->fail('That category does not exist anymore.');
        }
        if ($catId === 0 && trim((string) ($data['category']['name'] ?? '')) === '') {
            return $this->fail('Give the new category a name.');
        }
        $allowedEnv = DB::table('egg_variables')->where('egg_id', $data['egg_id'])->pluck('env_variable')->all();
        $nodes = array_values(array_intersect(array_map('intval', (array) ($data['nodes'] ?? [])), DB::table('nodes')->pluck('id')->map(fn ($v): int => (int) $v)->all()));
        $eggIds = DB::table('eggs')->pluck('id')->map(fn ($v): int => (int) $v)->all();

        $rows = [];
        foreach ($data['plans'] as $i => $p) {
            $prices = BillingModule::prices($p['prices']);
            if ($prices === []) {
                return $this->fail('Plan "' . $p['name'] . '" has no price.');
            }
            $env = [];
            foreach ((array) ($p['environment'] ?? []) as $k => $v) {
                if (in_array((string) $k, $allowedEnv, true) && is_scalar($v)) {
                    $env[(string) $k] = mb_substr((string) $v, 0, 1000);
                }
            }
            $addons = BillingModule::addons((array) ($p['addons'] ?? []));
            $addons['software']['eggs'] = array_values(array_intersect($addons['software']['eggs'], $eggIds));
            if ($addons['software']['eggs'] === []) {
                $addons['software']['enabled'] = false;
            }
            $features = array_values(array_filter(array_map(fn ($f): string => trim(strip_tags((string) $f)), (array) ($p['features'] ?? []))));
            $rows[] = [
                'name' => trim(strip_tags($p['name'])),
                'description' => trim(strip_tags((string) ($p['description'] ?? ''))),
                'image' => '',
                'badge' => trim(strip_tags((string) ($p['badge'] ?? ''))),
                'features' => implode("\n", $features),
                'prices' => json_encode($prices),
                'setup_fee' => 0,
                'memory' => (int) $p['memory'],
                'swap' => (int) ($p['swap'] ?? 0),
                'disk' => (int) $p['disk'],
                'cpu' => (int) $p['cpu'],
                'io' => (int) ($p['io'] ?? 500),
                'databases' => (int) ($p['databases'] ?? 0),
                'backups' => (int) ($p['backups'] ?? 0),
                'allocations' => (int) ($p['allocations'] ?? 0),
                'egg_id' => (int) $data['egg_id'],
                'docker_image' => '',
                'environment' => json_encode((object) $env),
                'nodes' => implode(',', $nodes),
                'stock' => 0,
                'sort' => ($i + 1) * 10,
                'visible' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ] + $this->columns(BillingModule::T_PLANS, [
                'subtitle' => trim(strip_tags((string) ($p['subtitle'] ?? ''))),
                'button' => trim(strip_tags((string) ($p['button'] ?? ''))),
                'highlight' => (bool) ($p['highlight'] ?? false),
                'accent' => '',
                'logo' => '',
                'addons' => json_encode($addons),
            ]);
        }

        $result = DB::transaction(function () use ($data, $catId, $rows): array {
            if ($catId === 0) {
                $c = $data['category'];
                $catId = (int) DB::table(BillingModule::T_CATEGORIES)->insertGetId([
                    'name' => trim(strip_tags((string) $c['name'])),
                    'description' => trim(strip_tags((string) ($c['description'] ?? ''))),
                    'image' => '',
                    'icon' => (string) ($c['icon'] ?? ''),
                    'sort' => (int) DB::table(BillingModule::T_CATEGORIES)->max('sort') + 10,
                    'visible' => true,
                    'created_at' => now(),
                    'updated_at' => now(),
                ] + $this->columns(BillingModule::T_CATEGORIES, [
                    'accent' => strtolower((string) ($c['accent'] ?? '')),
                    'tagline' => trim(strip_tags((string) ($c['tagline'] ?? ''))),
                ]));
            } elseif (! empty($data['replace'])) {
                // Plans with customers are kept (hidden), so their services keep working.
                foreach (DB::table(BillingModule::T_PLANS)->where('category_id', $catId)->get(['id']) as $old) {
                    $used = DB::table(BillingModule::T_SERVICES)->where('plan_id', $old->id)->exists();
                    $used ? DB::table(BillingModule::T_PLANS)->where('id', $old->id)->update(['visible' => false, 'updated_at' => now()])
                        : DB::table(BillingModule::T_PLANS)->where('id', $old->id)->delete();
                }
            }
            $ids = [];
            foreach ($rows as $row) {
                $ids[] = (int) DB::table(BillingModule::T_PLANS)->insertGetId(['category_id' => $catId] + $row);
            }
            $coupon = null;
            $code = strtoupper(trim((string) ($data['coupon']['code'] ?? '')));
            if ($code !== '' && ! DB::table(BillingModule::T_COUPONS)->where('code', $code)->exists()) {
                DB::table(BillingModule::T_COUPONS)->insert([
                    'code' => $code, 'type' => 'percent', 'value' => (int) ($data['coupon']['percent'] ?? 20), 'recurring' => false,
                    'max_uses' => 0, 'uses' => 0, 'once_per_user' => true, 'plans' => implode(',', $ids),
                    'expires_at' => CarbonImmutable::now()->addDays((int) ($data['coupon']['days'] ?? 30)), 'active' => true,
                    'created_at' => now(), 'updated_at' => now(),
                ]);
                $coupon = $code;
            }

            return ['category' => $catId, 'plans' => $ids, 'coupon' => $coupon];
        });
        Website::flushCache();

        return new JsonResponse($result + ['created' => count($result['plans'])]);
    }
}
