<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:dc217c80b0
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\ValidationException;
use Pterodactyl\Models\Egg;
use Pterodactyl\Models\Node;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;
use RuntimeException;
use Throwable;

/**
 * Billing Module addon (Theme Editor → Addons → Billing Module, managed on Admin → Billing Module).
 *
 * Users buy game servers on the panel itself:
 *   Billing → Games      categories (games) → plans → billing period + location → checkout
 *   Billing → My Plans   what they bought, next due date, renew, cancel
 *   Billing → Invoices   every invoice, pay with card (Stripe) or PayPal
 *   Billing → Dashboard  the customer's own overview: services, balance (top-up), Customer PIN, shortcuts
 *
 * Paying the first invoice creates the server (egg, resources and nodes of the plan). Renewal
 * invoices are made a few days before the due date; an unpaid service is suspended after the due
 * date (plus the grace days) and deleted after more days. The timed part runs once a minute from
 * the panel's "schedule:run" cron (see Scheduler).
 */
final class BillingModule
{
    public const string T_CATEGORIES = 'nexora_bm_categories';
    public const string T_PLANS = 'nexora_bm_plans';
    public const string T_COUPONS = 'nexora_bm_coupons';
    public const string T_SERVICES = 'nexora_bm_services';
    public const string T_INVOICES = 'nexora_bm_invoices';

    /** Billing periods: label, months, extra days. */
    public const array CYCLES = [
        'weekly' => ['Weekly', 0, 7],
        'monthly' => ['Monthly', 1, 0],
        'quarterly' => ['Quarterly', 3, 0],
        'semiannually' => ['Every 6 months', 6, 0],
        'annually' => ['Yearly', 12, 0],
        'onetime' => ['One time', 0, 0],
    ];

    public const array CURRENCIES = ['EUR', 'USD', 'GBP', 'CHF', 'PLN', 'CZK', 'HUF', 'RON', 'BGN', 'SEK', 'NOK', 'DKK', 'CAD', 'AUD', 'NZD', 'BRL', 'TRY', 'INR', 'RSD', 'BAM', 'MKD'];

    /** Currencies without cents. */
    public const array ZERO_DECIMAL = ['HUF', 'JPY', 'TWD'];

    private const int MAILS_PER_TICK = 40;

    private int $mails = 0;

    public function __construct(private NexoraSettings $settings) {}

    public static function make(): self
    {
        self::ensureColumns();
        BillingWallet::ensureTables();

        return new self(app(NexoraSettings::class));
    }

    /* ------------------------------------------------------------------ settings */

    public function enabled(): bool
    {
        return $this->settings->bool('bm_enabled');
    }

    public function settings(): NexoraSettings
    {
        return $this->settings;
    }

    public function currency(): string
    {
        $c = strtoupper($this->settings->get('bm_currency', 'EUR'));

        return in_array($c, self::CURRENCIES, true) ? $c : 'EUR';
    }

    public function title(): string
    {
        $t = trim($this->settings->get('bm_title'));

        return $t !== '' ? mb_substr($t, 0, 40) : 'Billing';
    }

    private function int(string $key, int $min, int $max, int $default): int
    {
        $raw = $this->settings->get($key, (string) $default);

        return max($min, min($max, is_numeric($raw) ? (int) $raw : $default));
    }

    public function invoiceDays(): int
    {
        return $this->int('bm_invoice_days', 1, 30, 7);
    }

    public function graceDays(): int
    {
        return $this->int('bm_grace_days', 0, 30, 1);
    }

    public function terminateDays(): int
    {
        return $this->int('bm_terminate_days', 1, 90, 7);
    }

    public function unpaidHours(): int
    {
        return $this->int('bm_unpaid_hours', 1, 720, 48);
    }

    public function maxServices(): int
    {
        return $this->int('bm_max_services', 0, 500, 0);
    }

    public static function ready(): bool
    {
        try {
            return Schema::hasTable(self::T_INVOICES);
        } catch (Throwable) {
            return false;
        }
    }

    /**
     * Adds the columns of later updates (plan logo, test payments) when the migration has not run yet,
     * so saving a plan logo works right after copying the files. Safe to call on every request.
     */
    public static function ensureColumns(): void
    {
        static $done = false;
        if ($done) {
            return;
        }
        $done = true;
        try {
            if (Schema::hasTable(self::T_PLANS) && ! Schema::hasColumn(self::T_PLANS, 'logo')) {
                Schema::table(self::T_PLANS, function ($table): void {
                    $table->string('logo', 500)->default('');
                });
            }
            if (Schema::hasTable(self::T_PLANS) && ! Schema::hasColumn(self::T_PLANS, 'addons')) {
                Schema::table(self::T_PLANS, function ($table): void {
                    $table->text('addons')->nullable();
                });
            }
            if (Schema::hasTable(self::T_SERVICES) && ! Schema::hasColumn(self::T_SERVICES, 'options')) {
                Schema::table(self::T_SERVICES, function ($table): void {
                    $table->text('options')->nullable();
                });
            }
            if (Schema::hasTable(self::T_INVOICES) && ! Schema::hasColumn(self::T_INVOICES, 'is_test')) {
                Schema::table(self::T_INVOICES, function ($table): void {
                    $table->boolean('is_test')->default(false);
                });
            }
        } catch (Throwable $e) {
            Log::warning('Nexora billing: could not add the new columns, run "php artisan migrate --force"', ['error' => $e->getMessage()]);
        }
    }

    /* ------------------------------------------------------------------ helpers */

    public static function cycleLabel(string $cycle): string
    {
        return self::CYCLES[$cycle][0] ?? ucfirst($cycle);
    }

    /** The due date one billing period after $from (null for one time payments). */
    public static function addCycle(CarbonImmutable $from, string $cycle): ?CarbonImmutable
    {
        if ($cycle === 'onetime' || ! isset(self::CYCLES[$cycle])) {
            return null;
        }
        [, $months, $days] = self::CYCLES[$cycle];

        return $from->addMonthsNoOverflow($months)->addDays($days);
    }

    /** @return list<int> */
    public static function idList(string $raw): array
    {
        return array_values(array_unique(array_filter(array_map('intval', explode(',', $raw)), fn (int $v): bool => $v > 0)));
    }

    /** @return array<string, int> cycle => cents */
    public static function prices(mixed $raw): array
    {
        $data = is_array($raw) ? $raw : json_decode((string) $raw, true);
        $out = [];
        foreach (array_keys(self::CYCLES) as $cycle) {
            if (is_array($data) && isset($data[$cycle]) && is_numeric($data[$cycle]) && (int) $data[$cycle] >= 0) {
                $out[$cycle] = (int) $data[$cycle];
            }
        }

        return $out;
    }

    /* ------------------------------------------------------------------ add-ons (extras of a plan) */

    /** What the add-on prices (given per month) are multiplied with for a billing period. */
    public const array ADDON_FACTOR = ['weekly' => 0.25, 'monthly' => 1, 'quarterly' => 3, 'semiannually' => 6, 'annually' => 12, 'onetime' => 12];

    /**
     * The add-on settings of a plan, cleaned. Prices are cents per MONTH (per step / per piece).
     *
     * @return array{software: array{enabled: bool, eggs: list<int>}, cpu: array{enabled: bool, boost_cpu: int, boost_price: int}, memory: array{enabled: bool, step: int, max: int, price: int}, disk: array{enabled: bool, step: int, max: int, price: int}, backups: array{enabled: bool, max: int, price: int}, databases: array{enabled: bool, max: int, price: int}}
     */
    public static function addons(mixed $raw): array
    {
        $d = is_array($raw) ? $raw : (json_decode((string) $raw, true) ?: []);
        $num = static fn (mixed $v, int $min, int $max, int $def): int => is_numeric($v) ? max($min, min($max, (int) $v)) : $def;
        $on = static fn (string $k): bool => (bool) ($d[$k]['enabled'] ?? false);
        $eggs = array_values(array_unique(array_filter(array_map('intval', (array) ($d['software']['eggs'] ?? [])), static fn (int $v): bool => $v > 0)));
        $price = static fn (string $k): int => $num($d[$k]['price'] ?? 0, 0, 100000000, 0);

        return [
            'software' => ['enabled' => $on('software') && $eggs !== [], 'eggs' => $eggs],
            'cpu' => ['enabled' => $on('cpu'), 'boost_cpu' => $num($d['cpu']['boost_cpu'] ?? 200, 0, 100000, 200), 'boost_price' => $num($d['cpu']['boost_price'] ?? 0, 0, 100000000, 0)],
            'memory' => ['enabled' => $on('memory'), 'step' => $num($d['memory']['step'] ?? 1024, 64, 1048576, 1024), 'max' => $num($d['memory']['max'] ?? 8192, 0, 4194304, 8192), 'price' => $price('memory')],
            'disk' => ['enabled' => $on('disk'), 'step' => $num($d['disk']['step'] ?? 5120, 64, 10485760, 5120), 'max' => $num($d['disk']['max'] ?? 51200, 0, 104857600, 51200), 'price' => $price('disk')],
            'backups' => ['enabled' => $on('backups'), 'max' => $num($d['backups']['max'] ?? 5, 0, 100, 5), 'price' => $price('backups')],
            'databases' => ['enabled' => $on('databases'), 'max' => $num($d['databases']['max'] ?? 5, 0, 100, 5), 'price' => $price('databases')],
        ];
    }

    /**
     * The choice of a customer, checked against the add-ons of the plan. Wrong values are corrected
     * (amounts are limited to the maximum); a software that is not offered is an error.
     *
     * @return array{egg: int, cpu: string, memory: int, disk: int, backups: int, databases: int}
     */
    public function resolveOptions(object $plan, mixed $raw): array
    {
        $cfg = self::addons($plan->addons ?? null);
        $in = is_array($raw) ? $raw : [];
        $sel = ['egg' => (int) $plan->egg_id, 'cpu' => 'standard', 'memory' => 0, 'disk' => 0, 'backups' => 0, 'databases' => 0];

        if ($cfg['software']['enabled']) {
            $allowed = DB::table('eggs')->whereIn('id', $cfg['software']['eggs'])->pluck('id')->map(fn ($v): int => (int) $v)->all();
            if ($allowed === []) {
                throw new BillingException('No server software is available for this plan right now.');
            }
            $default = in_array((int) $plan->egg_id, $allowed, true) ? (int) $plan->egg_id : $allowed[0];
            $egg = (int) ($in['egg'] ?? 0);
            if ($egg > 0 && ! in_array($egg, $allowed, true)) {
                throw new BillingException('This server software is not available for the plan.');
            }
            $sel['egg'] = $egg > 0 ? $egg : $default;
        }
        if ($cfg['cpu']['enabled'] && ($in['cpu'] ?? '') === 'boost') {
            $sel['cpu'] = 'boost';
        }
        foreach (['memory', 'disk'] as $k) {
            if ($cfg[$k]['enabled']) {
                $sel[$k] = max(0, min(intdiv($cfg[$k]['max'], $cfg[$k]['step']), (int) ($in[$k] ?? 0)));
            }
        }
        foreach (['backups', 'databases'] as $k) {
            if ($cfg[$k]['enabled']) {
                $sel[$k] = max(0, min($cfg[$k]['max'], (int) ($in[$k] ?? 0)));
            }
        }

        return $sel;
    }

    /**
     * Add-on lines and their price for a billing period.
     *
     * @param  array<string, mixed>  $sel
     * @return array{total: int, lines: list<array{key: string, label: string, price: int}>}
     */
    public static function addonLines(object $plan, array $sel, string $cycle): array
    {
        $cfg = self::addons($plan->addons ?? null);
        $factor = self::ADDON_FACTOR[$cycle] ?? 1;
        $lines = [];
        $add = static function (string $key, string $label, int $monthly) use (&$lines, $factor): void {
            $lines[] = ['key' => $key, 'label' => $label, 'price' => (int) round($monthly * $factor)];
        };
        $mb = static fn (int $mb): string => $mb % 1024 === 0 ? ($mb / 1024) . ' GB' : $mb . ' MB';
        if (($sel['cpu'] ?? 'standard') === 'boost' && $cfg['cpu']['enabled']) {
            $add('cpu', 'CPU Boost (' . ($cfg['cpu']['boost_cpu'] > 0 ? rtrim(rtrim(number_format($cfg['cpu']['boost_cpu'] / 100, 2, '.', ''), '0'), '.') . ' vCore' : 'unlimited') . ')', $cfg['cpu']['boost_price']);
        }
        foreach (['memory' => 'RAM', 'disk' => 'Storage'] as $k => $name) {
            $n = (int) ($sel[$k] ?? 0);
            if ($n > 0 && $cfg[$k]['enabled']) {
                $add($k, '+' . $mb($n * $cfg[$k]['step']) . ' ' . $name, $n * $cfg[$k]['price']);
            }
        }
        foreach (['backups' => 'Backup slot', 'databases' => 'Database'] as $k => $name) {
            $n = (int) ($sel[$k] ?? 0);
            if ($n > 0 && $cfg[$k]['enabled']) {
                $add($k, '+' . $n . ' ' . $name . ($n === 1 ? '' : 's'), $n * $cfg[$k]['price']);
            }
        }

        return ['total' => array_sum(array_column($lines, 'price')), 'lines' => $lines];
    }

    /**
     * The plan with the resources of the choice (plan + extras, boosted CPU, chosen egg).
     *
     * @param  array<string, mixed>  $sel
     */
    public static function effectivePlan(object $plan, array $sel): object
    {
        $cfg = self::addons($plan->addons ?? null);
        $eff = clone $plan;
        if ($cfg['software']['enabled'] && (int) ($sel['egg'] ?? 0) > 0) {
            $eff->egg_id = (int) $sel['egg'];
        }
        if ($cfg['cpu']['enabled'] && ($sel['cpu'] ?? '') === 'boost') {
            $eff->cpu = $cfg['cpu']['boost_cpu'];
        }
        foreach (['memory', 'disk'] as $k) {
            if ($cfg[$k]['enabled']) {
                $eff->$k = (int) $plan->$k + max(0, (int) ($sel[$k] ?? 0)) * $cfg[$k]['step'];
            }
        }
        foreach (['backups', 'databases'] as $k) {
            if ($cfg[$k]['enabled']) {
                $eff->$k = (int) $plan->$k + max(0, (int) ($sel[$k] ?? 0));
            }
        }

        return $eff;
    }

    /** Short texts of what a service has on top of its plan (shown in My Plans). @return list<string> */
    public function extrasOf(object $service, ?object $plan): array
    {
        if ($plan === null || empty($service->options)) {
            return [];
        }
        $sel = json_decode((string) $service->options, true);
        if (! is_array($sel)) {
            return [];
        }
        $out = [];
        $cfg = self::addons($plan->addons ?? null);
        if ($cfg['software']['enabled'] && (int) ($sel['egg'] ?? 0) > 0) {
            $name = DB::table('eggs')->where('id', (int) $sel['egg'])->value('name');
            if ($name) {
                $out[] = (string) $name;
            }
        }

        return [...$out, ...array_column(self::addonLines($plan, $sel, 'monthly')['lines'], 'label')];
    }

    public function money(int $cents, ?string $currency = null): string
    {
        $currency ??= $this->currency();

        return number_format($cents / 100, in_array($currency, self::ZERO_DECIMAL, true) ? 0 : 2, '.', ',') . ' ' . $currency;
    }

    private static function iso(mixed $v): ?string
    {
        return $v ? CarbonImmutable::parse((string) $v)->toIso8601String() : null;
    }

    public static function invoiceNumber(int $id): string
    {
        return 'INV-' . str_pad((string) $id, 6, '0', STR_PAD_LEFT);
    }

    /* ------------------------------------------------------------------ catalog */

    /** @return array<string, mixed> */
    public function formatCategory(object $c, int $plans = 0): array
    {
        return [
            'id' => (int) $c->id,
            'name' => (string) $c->name,
            'description' => (string) $c->description,
            'image' => (string) $c->image,
            'icon' => (string) $c->icon,
            'accent' => (string) ($c->accent ?? ''),
            'tagline' => (string) ($c->tagline ?? ''),
            'sort' => (int) $c->sort,
            'visible' => (bool) $c->visible,
            'plans' => $plans,
        ];
    }

    /** @return array<string, mixed> */
    public function formatPlan(object $p, bool $admin = false): array
    {
        $prices = self::prices($p->prices);
        $out = [
            'id' => (int) $p->id,
            'category_id' => (int) $p->category_id,
            'name' => (string) $p->name,
            'description' => (string) $p->description,
            'image' => (string) $p->image,
            'logo' => (string) ($p->logo ?? ''),
            'badge' => (string) $p->badge,
            'subtitle' => (string) ($p->subtitle ?? ''),
            'accent' => (string) ($p->accent ?? ''),
            'button' => (string) ($p->button ?? ''),
            'highlight' => (bool) ($p->highlight ?? false),
            'features' => array_values(array_filter(array_map('trim', preg_split('/\r?\n/', (string) ($p->features ?? '')) ?: []))),
            'prices' => $prices,
            'setup_fee' => (int) $p->setup_fee,
            'memory' => (int) $p->memory,
            'swap' => (int) $p->swap,
            'disk' => (int) $p->disk,
            'cpu' => (int) $p->cpu,
            'databases' => (int) $p->databases,
            'backups' => (int) $p->backups,
            'allocations' => (int) $p->allocations,
            'visible' => (bool) $p->visible,
            'sort' => (int) $p->sort,
            'stock' => (int) $p->stock,
            'sold_out' => $this->soldOut($p),
            // The look of the egg (logo, image, built-in background) is also needed in the admin, for the covers and the live preview.
            'egg' => $this->eggLook((int) $p->egg_id),
            'addons' => $this->formatAddons($p),
        ];
        if ($admin) {
            $out += [
                'io' => (int) $p->io,
                'egg_id' => (int) $p->egg_id,
                'docker_image' => (string) $p->docker_image,
                'environment' => json_decode((string) ($p->environment ?? ''), true) ?: (object) [],
                'nodes' => self::idList((string) $p->nodes),
                'features_text' => (string) ($p->features ?? ''),
                'active' => (int) DB::table(self::T_SERVICES)->where('plan_id', $p->id)->whereIn('status', ['active', 'suspended', 'pending'])->count(),
            ];
        }

        return $out;
    }

    /** Logo / image / kind of an egg, like the dashboard cards. @return array<string, mixed> */
    public function eggLook(int $eggId): array
    {
        static $cache = [];
        if (isset($cache[$eggId])) {
            return $cache[$eggId];
        }
        try {
            $egg = DB::table('eggs')->where('id', $eggId)->first(['id', 'name']);
            if ($egg === null) {
                return $cache[$eggId] = ['name' => '', 'image' => '', 'logo' => ''];
            }
            $look = $this->settings->eggLook((int) $egg->id, (string) $egg->name, EggGroups::for((int) $egg->id));

            return $cache[$eggId] = ['name' => (string) $egg->name, ...$look];
        } catch (Throwable) {
            return $cache[$eggId] = ['name' => '', 'image' => '', 'logo' => ''];
        }
    }

    public function soldOut(object $plan): bool
    {
        if ((int) $plan->stock <= 0) {
            return false;
        }

        return DB::table(self::T_SERVICES)->where('plan_id', $plan->id)->whereIn('status', ['active', 'suspended', 'pending'])->count() >= (int) $plan->stock;
    }

    /** What users see on Billing → Games. @return array<string, mixed> */
    public function catalog(): array
    {
        $categories = DB::table(self::T_CATEGORIES)->where('visible', true)->orderBy('sort')->orderBy('name')->get();
        $plans = DB::table(self::T_PLANS)->where('visible', true)->orderBy('sort')->orderBy('id')->get()->groupBy('category_id');
        $out = [];
        foreach ($categories as $c) {
            $list = [];
            foreach ($plans->get($c->id, collect()) as $p) {
                if (self::prices($p->prices) !== []) {
                    $list[] = $this->formatPlan($p);
                }
            }
            $cat = $this->formatCategory($c, count($list));
            $cat['from'] = $list === [] ? null : min(array_map(fn (array $p): int => $this->monthlyFrom($p['prices']), $list));
            $cat['items'] = $list;
            $out[] = $cat;
        }

        return $out;
    }

    /** Lowest price per month of a plan (for "from 4.00 EUR / month"). */
    private function monthlyFrom(array $prices): int
    {
        $best = PHP_INT_MAX;
        foreach ($prices as $cycle => $cents) {
            [, $months, $days] = self::CYCLES[$cycle];
            $per = $cycle === 'onetime' ? $cents : ($months > 0 ? (int) round($cents / $months) : (int) round($cents * 30 / max(1, $days)));
            $best = min($best, $per);
        }

        return $best === PHP_INT_MAX ? 0 : $best;
    }

    /* ------------------------------------------------------------------ locations / nodes */

    /** @return list<int> node ids of the plan (every node when the admin picked none) */
    public function planNodes(object $plan): array
    {
        $ids = self::idList((string) $plan->nodes);

        return $ids !== [] ? $ids : DB::table('nodes')->pluck('id')->map(fn ($v): int => (int) $v)->all();
    }

    /** @return list<array{id: int, short: string, long: string, country: string, available: bool}> */
    public function locations(object $plan): array
    {
        $nodes = DB::table('nodes')->whereIn('id', $this->planNodes($plan))->get(['id', 'location_id']);
        $byLocation = [];
        foreach ($nodes as $n) {
            $byLocation[(int) $n->location_id][] = (int) $n->id;
        }
        if ($byLocation === []) {
            return [];
        }
        $out = [];
        foreach (DB::table('locations')->whereIn('id', array_keys($byLocation))->orderBy('short')->get(['id', 'short', 'long']) as $loc) {
            $out[] = [
                'id' => (int) $loc->id,
                'short' => (string) $loc->short,
                'long' => (string) ($loc->long ?? ''),
                'country' => FreeServers::country((string) $loc->short),
                'available' => $this->pickAllocation($plan, (int) $loc->id, null) !== null,
            ];
        }

        return $out;
    }

    /** A free port on one of the plan's nodes in the location with room for the plan. */
    public function pickAllocation(object $plan, int $locationId, ?Egg $egg): ?object
    {
        try {
            $nodes = Node::query()->where('location_id', $locationId)->whereIn('id', $this->planNodes($plan))->get();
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
                    // tags unknown on this panel version
                }
            }
            $used = DB::table('servers')->where('node_id', $node->id)->selectRaw('COALESCE(SUM(memory),0) as m, COALESCE(SUM(disk),0) as d')->first();
            $memOver = (int) ($node->memory_overallocate ?? 0);
            $diskOver = (int) ($node->disk_overallocate ?? 0);
            $memFree = $memOver < 0 ? PHP_INT_MAX : (int) floor($node->memory * (1 + $memOver / 100)) - (int) $used->m;
            $diskFree = $diskOver < 0 ? PHP_INT_MAX : (int) floor($node->disk * (1 + $diskOver / 100)) - (int) $used->d;
            if ($memFree < (int) $plan->memory || $diskFree < (int) $plan->disk) {
                continue;
            }
            $candidates[] = [$memFree, (int) $node->id];
        }
        usort($candidates, static fn (array $a, array $b): int => $b[0] <=> $a[0]);
        foreach ($candidates as [, $nodeId]) {
            $allocation = AllocationPools::freeAllocation($nodeId, (int) $plan->egg_id);
            if ($allocation !== null) {
                return $allocation;
            }
        }

        return null;
    }

    /* ------------------------------------------------------------------ coupons & prices */

    /**
     * The coupon for a plan, or an error message.
     *
     * @return array{0: object|null, 1: string}
     */
    public function coupon(string $code, object $plan, ?int $userId): array
    {
        $code = strtoupper(trim($code));
        if ($code === '') {
            return [null, ''];
        }
        $c = DB::table(self::T_COUPONS)->where('code', $code)->first();
        if ($c === null || ! $c->active) {
            return [null, 'This coupon code does not exist.'];
        }
        if ($c->expires_at !== null && CarbonImmutable::parse((string) $c->expires_at)->isPast()) {
            return [null, 'This coupon has expired.'];
        }
        // 1.66.2: open (unpaid) orders with the coupon count too, so a 1-use coupon can not go into many orders at once.
        $reserved = (int) $c->max_uses > 0 ? DB::table(self::T_INVOICES)->where('coupon', $c->code)->where('type', 'new')->where('status', 'unpaid')->count() : 0;
        if ((int) $c->max_uses > 0 && (int) $c->uses + $reserved >= (int) $c->max_uses) {
            return [null, 'This coupon has been used up.'];
        }
        $plans = self::idList((string) $c->plans);
        if ($plans !== [] && ! in_array((int) $plan->id, $plans, true)) {
            return [null, 'This coupon is not valid for this plan.'];
        }
        if ($userId !== null && $c->once_per_user && DB::table(self::T_INVOICES)->where('user_id', $userId)->where('coupon', $c->code)->where('type', 'new')->whereIn('status', ['paid', 'unpaid'])->exists()) {
            return [null, 'You already used this coupon.'];
        }

        return [$c, ''];
    }

    public static function discountOf(?object $coupon, int $amount): int
    {
        if ($coupon === null || $amount <= 0) {
            return 0;
        }
        $off = $coupon->type === 'fixed' ? (int) $coupon->value : (int) round($amount * min(100, (int) $coupon->value) / 100);

        return max(0, min($amount, $off));
    }

    /**
     * Price of an order.
     *
     * @return array{price: int, setup: int, subtotal: int, discount: int, total: int, recurring: int, coupon: object|null, coupon_error: string}
     */
    /** Add-ons of a plan for the checkout / admin: settings + the offered eggs with their look. @return array<string, mixed> */
    public function formatAddons(object $p): array
    {
        $cfg = self::addons($p->addons ?? null);
        $eggs = [];
        foreach ($cfg['software']['eggs'] as $id) {
            $look = $this->eggLook($id);
            if ($look['name'] !== '') {
                $eggs[] = ['id' => $id, 'name' => $look['name'], 'look' => $look];
            }
        }
        $ids = array_column($eggs, 'id');
        $cfg['software'] = [
            'enabled' => $cfg['software']['enabled'] && $eggs !== [],
            'egg_ids' => $cfg['software']['eggs'],
            'eggs' => $eggs,
            'default' => in_array((int) $p->egg_id, $ids, true) ? (int) $p->egg_id : ($ids[0] ?? (int) $p->egg_id),
        ];

        return $cfg;
    }

    /** @param  array<string, mixed>  $sel  see resolveOptions() */
    public function quote(object $plan, string $cycle, string $couponCode, ?int $userId, array $sel = []): array
    {
        $prices = self::prices($plan->prices);
        if (! isset($prices[$cycle])) {
            throw new BillingException('This billing period is not available for the plan.');
        }
        $extras = self::addonLines($plan, $sel, $cycle);
        $base = $prices[$cycle];
        $price = $base + $extras['total'];
        $setup = (int) $plan->setup_fee;
        [$coupon, $error] = $this->coupon($couponCode, $plan, $userId);
        $subtotal = $price + $setup;
        $discount = self::discountOf($coupon, $subtotal);
        $recurring = $cycle === 'onetime' ? 0 : $price - ($coupon !== null && $coupon->recurring ? self::discountOf($coupon, $price) : 0);
        // 1.68.0: a customer who signed up with a referral link gets the referral discount on the first order
        // (when it is bigger than a coupon's; the two do not add up).
        $referral = BillingReferrals::discountFor($userId);
        $refDiscount = $referral > 0 ? (int) floor($subtotal * $referral / 100) : 0;
        if ($refDiscount > $discount) {
            $discount = $refDiscount;
            $coupon = null;
        } else {
            $referral = 0;
        }

        return [
            'base' => $base,
            'addons' => $extras['total'],
            'lines' => $extras['lines'],
            'effective' => self::effectivePlan($plan, $sel),
            'price' => $price,
            'setup' => $setup,
            'subtotal' => $subtotal,
            'discount' => $discount,
            'total' => $subtotal - $discount,
            'recurring' => max(0, $recurring),
            'coupon' => $coupon,
            'coupon_error' => $coupon === null && $referral > 0 ? '' : $error,
            'referral' => $referral,
        ];
    }

    /* ------------------------------------------------------------------ orders */

    /**
     * Places an order: a pending service and its first invoice. A free order (total 0) is paid
     * and the server created right away.
     *
     * @param  array{plan: int, cycle: string, location: int, name: string, coupon?: string}  $data
     * @return array{service: int, invoice: int, total: int}
     */
    public function order(User $user, array $data): array
    {
        $lock = Cache::lock('nexora-bm-order-' . $user->id, 30);
        if (! $lock->get()) {
            throw new BillingException('Your order is already being placed. Please wait a moment.');
        }

        // 1.66.2: two customers using the last use of a coupon at the same moment: one after the other.
        $couponLock = null;
        $code = strtoupper(trim((string) ($data['coupon'] ?? '')));
        if ($code !== '') {
            $couponLock = Cache::lock('nexora-bm-coupon-' . md5($code), 30);
            try {
                $couponLock->block(10);
            } catch (Throwable) {
                $lock->release();
                throw new BillingException('Many orders are being placed right now. Please try again in a moment.');
            }
        }

        try {
            $plan = DB::table(self::T_PLANS)->where('id', (int) $data['plan'])->where('visible', true)->first();
            if ($plan === null || ! DB::table(self::T_CATEGORIES)->where('id', $plan->category_id)->where('visible', true)->exists()) {
                throw new BillingException('This plan is not available.');
            }
            if ($this->soldOut($plan)) {
                throw new BillingException('This plan is sold out right now.');
            }
            $max = $this->maxServices();
            if ($max > 0 && DB::table(self::T_SERVICES)->where('user_id', $user->id)->whereIn('status', ['active', 'suspended', 'pending'])->count() >= $max) {
                throw new BillingException('You reached the limit of ' . $max . ' services. Cancel one to order another.');
            }
            // Only a few unpaid orders at a time.
            if (DB::table(self::T_SERVICES)->where('user_id', $user->id)->where('status', 'pending')->whereNull('server_id')->count() >= 3) {
                throw new BillingException('You have 3 unpaid orders. Pay or cancel them on Invoices first.');
            }
            $locations = collect($this->locations($plan))->keyBy('id');
            $loc = $locations->get((int) $data['location']);
            if ($loc === null) {
                throw new BillingException('This location is not available for the plan.');
            }
            if (! $loc['available']) {
                throw new BillingException('This location is full right now. Pick another location.');
            }

            $sel = $this->resolveOptions($plan, $data['options'] ?? []);
            if ($this->pickAllocation(self::effectivePlan($plan, $sel), (int) $data['location'], null) === null) {
                throw new BillingException('This location has no room for the chosen resources. Pick another location or fewer extras.');
            }
            $q = $this->quote($plan, $data['cycle'], (string) ($data['coupon'] ?? ''), (int) $user->id, $sel);
            if ($q['coupon_error'] !== '') {
                throw new BillingException($q['coupon_error']);
            }
            if ($q['total'] > 0 && $this->gateways()->available() === []) {
                throw new BillingException('No payment method is set up yet. Please contact an administrator.');
            }

            $now = now();
            [$serviceId, $invoiceId] = DB::transaction(function () use ($user, $plan, $data, $q, $now, $sel): array {
                $serviceId = (int) DB::table(self::T_SERVICES)->insertGetId([
                    'user_id' => (int) $user->id,
                    'plan_id' => (int) $plan->id,
                    'location_id' => (int) $data['location'],
                    'name' => mb_substr(trim($data['name']), 0, 60),
                    'status' => 'pending',
                    'cycle' => $data['cycle'],
                    'price' => $q['recurring'],
                    'coupon_id' => $q['coupon']?->id,
                    'options' => json_encode($sel),
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
                $invoiceId = (int) DB::table(self::T_INVOICES)->insertGetId([
                    'user_id' => (int) $user->id,
                    'service_id' => $serviceId,
                    'type' => 'new',
                    'status' => 'unpaid',
                    'description' => mb_substr($plan->name . ' (' . self::cycleLabel($data['cycle']) . ')' . ($q['lines'] !== [] ? ' + ' . implode(', ', array_column($q['lines'], 'label')) : '') . ($q['setup'] > 0 ? ' + setup fee' : ''), 0, 255),
                    'subtotal' => $q['subtotal'],
                    'discount' => $q['discount'],
                    'total' => $q['total'],
                    'currency' => $this->currency(),
                    'coupon' => $q['coupon']?->code,
                    'cycle' => $data['cycle'],
                    'due_at' => $now,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);

                return [$serviceId, $invoiceId];
            });

            if ($q['total'] === 0) {
                $this->markPaid($invoiceId, 'free', 'free-' . $invoiceId);
            }

            return ['service' => $serviceId, 'invoice' => $invoiceId, 'total' => $q['total']];
        } finally {
            $couponLock?->release();
            $lock->release();
        }
    }

    public function gateways(): BillingGateways
    {
        return new BillingGateways($this);
    }

    /**
     * Marks an invoice as paid (once, even when the webhook and the return page arrive at the
     * same time) and applies it: the first invoice creates the server, a renewal moves the due
     * date and unsuspends the service.
     */
    public function markPaid(int $invoiceId, string $gateway, string $ref, ?string $note = null): bool
    {
        $now = now();
        // A payment confirmed by Stripe / PayPal / Tebex also counts when the order was cancelled meanwhile
        // (the user paid after the "cancel unpaid orders" time): the money is there, so is the server.
        $statuses = in_array($gateway, ['stripe', 'paypal', 'tebex'], true) ? ['unpaid', 'cancelled'] : ['unpaid'];
        $test = Schema::hasColumn(self::T_INVOICES, 'is_test') ? $this->gateways()->isTest($gateway) : null;
        $changed = DB::table(self::T_INVOICES)->where('id', $invoiceId)->whereIn('status', $statuses)->update(array_filter([
            'status' => 'paid',
            'is_test' => $test,
            'paid_at' => $now,
            'gateway' => mb_substr($gateway, 0, 20),
            'gateway_ref' => mb_substr($ref, 0, 191),
            'note' => $note !== null ? mb_substr($note, 0, 255) : null,
            'updated_at' => $now,
        ], fn ($v): bool => $v !== null));
        if ($changed === 0) {
            return false;
        }
        $invoice = DB::table(self::T_INVOICES)->find($invoiceId);
        if ($invoice->coupon) {
            DB::table(self::T_COUPONS)->where('code', $invoice->coupon)->increment('uses');
        }
        if ($this->mailOn('bm_email_paid') && (int) $invoice->total > 0) {
            $this->mail((int) $invoice->user_id, 'paid', ['invoice' => $invoice]);
        }

        // 1.68.0: the referrer of this customer gets a reward (pending first, see BillingReferrals).
        BillingReferrals::onPaid($invoice);

        // Balance top-up: the money goes onto the customer's balance, there is no server behind it.
        if ($invoice->type === 'topup') {
            BillingWallet::applyTopup($invoice);

            return true;
        }

        $service = $invoice->service_id ? DB::table(self::T_SERVICES)->find($invoice->service_id) : null;
        if ($service === null) {
            return true;
        }

        if ($invoice->type === 'new') {
            $start = CarbonImmutable::now();
            DB::table(self::T_SERVICES)->where('id', $service->id)->update([
                'next_due_at' => self::addCycle($start, (string) $service->cycle),
                'status' => $service->status === 'cancelled' && $service->server_id === null ? 'pending' : $service->status,
                'updated_at' => $now,
            ]);
            $this->provision((int) $service->id);
        } else {
            $base = $service->next_due_at ? CarbonImmutable::parse((string) $service->next_due_at) : CarbonImmutable::now();
            DB::table(self::T_SERVICES)->where('id', $service->id)->update([
                'next_due_at' => self::addCycle($base, (string) ($invoice->cycle ?: $service->cycle)),
                'updated_at' => $now,
            ]);
            if ($service->status === 'suspended') {
                $this->unsuspend($service);
            }
        }

        return true;
    }

    /** Creates the server of a paid service. Never throws: errors are kept on the service. */
    public function provision(int $serviceId): bool
    {
        $lock = Cache::lock('nexora-bm-provision-' . $serviceId, 120);
        if (! $lock->get()) {
            return false;
        }
        try {
            $service = DB::table(self::T_SERVICES)->find($serviceId);
            if ($service === null || $service->server_id !== null || in_array($service->status, ['cancelled', 'terminated'], true)) {
                return false;
            }
            DB::table(self::T_SERVICES)->where('id', $serviceId)->update(['provision_tries' => (int) $service->provision_tries + 1, 'provision_at' => now()]);
            try {
                $server = $this->createServerFor($service);
            } catch (Throwable $e) {
                $msg = $e instanceof BillingException ? $e->getMessage() : 'Server creation failed: ' . mb_substr($e->getMessage(), 0, 300);
                Log::warning('Nexora billing: provisioning of service ' . $serviceId . ' failed', ['error' => $e->getMessage()]);
                DB::table(self::T_SERVICES)->where('id', $serviceId)->update(['provision_error' => mb_substr($msg, 0, 500), 'updated_at' => now()]);

                return false;
            }
            DB::table(self::T_SERVICES)->where('id', $serviceId)->update([
                'server_id' => (int) $server->id,
                'status' => 'active',
                'provision_error' => null,
                'updated_at' => now(),
            ]);
            try {
                DB::table('servers')->where('id', $server->id)->update(['external_id' => 'nexora-bm-' . $serviceId]);
            } catch (Throwable) {
                // external id is only informative
            }
            $this->activity('server:billing.create', $server, ['service' => $serviceId]);
            if ($this->mailOn('bm_email_ready')) {
                $this->mail((int) $service->user_id, 'ready', ['server' => $server, 'service' => $service]);
            }

            return true;
        } finally {
            $lock->release();
        }
    }

    private function createServerFor(object $service): Server
    {
        $base = DB::table(self::T_PLANS)->find($service->plan_id);
        if ($base === null) {
            throw new BillingException('The plan of this service was deleted.');
        }
        // What the customer chose (software, CPU priority, extra memory / storage / backups / databases).
        $sel = json_decode((string) ($service->options ?? ''), true);
        $plan = self::effectivePlan($base, is_array($sel) ? $sel : []);
        $sameEgg = (int) $plan->egg_id === (int) $base->egg_id;
        /** @var Egg|null $egg */
        $egg = Egg::query()->find((int) $plan->egg_id);
        if ($egg === null) {
            throw new BillingException('The egg of the plan does not exist anymore.');
        }
        $allocation = $this->pickAllocation($plan, (int) $service->location_id, $egg);
        if ($allocation === null) {
            throw new BillingException('No node in this location has room or a free port for the plan.');
        }
        $images = is_array($egg->docker_images) ? array_values(array_filter($egg->docker_images, 'is_string')) : [];
        $image = $sameEgg && trim((string) $base->docker_image) !== '' && in_array($base->docker_image, $images, true) ? (string) $base->docker_image : ($images[0] ?? '');
        if ($image === '') {
            throw new BillingException('The egg has no Docker image.');
        }
        $overrides = $sameEgg ? json_decode((string) ($base->environment ?? ''), true) : null;
        $environment = [];
        foreach (DB::table('egg_variables')->where('egg_id', $egg->id)->get(['env_variable', 'default_value']) as $var) {
            $key = (string) $var->env_variable;
            $environment[$key] = is_array($overrides) && array_key_exists($key, $overrides) ? (string) $overrides[$key] : (string) ($var->default_value ?? '');
        }

        $user = DB::table('users')->where('id', $service->user_id)->first(['id']);
        if ($user === null) {
            throw new BillingException('The user of this service does not exist anymore.');
        }

        $input = [
            'name' => $service->name !== '' ? (string) $service->name : (string) $plan->name,
            'description' => 'Plan: ' . $plan->name,
            'owner_id' => (int) $service->user_id,
            'egg_id' => (int) $egg->id,
            'image' => $image,
            'startup' => (string) $egg->startup,
            'environment' => $environment,
            'memory' => (int) $plan->memory,
            'swap' => (int) $plan->swap,
            'disk' => (int) $plan->disk,
            'io' => max(10, (int) $plan->io),
            'cpu' => (int) $plan->cpu,
            'database_limit' => (int) $plan->databases,
            'allocation_limit' => (int) $plan->allocations,
            'backup_limit' => (int) $plan->backups,
            'allocation_id' => (int) $allocation->id,
            'start_on_completion' => true,
            'oom_disabled' => true,
        ];

        try {
            $contract = \Pterodactyl\Contracts\Servers\CreatesServers::class;
            if (interface_exists($contract) && app()->bound($contract)) {
                return app($contract)->create($input);
            }
            $class = \Pterodactyl\Services\Servers\ServerCreationService::class;
            if (class_exists($class)) {
                return app($class)->handle($input + ['nest_id' => (int) ($egg->nest_id ?? 0)]);
            }
        } catch (ValidationException $e) {
            throw new BillingException('The server could not be created: ' . (collect($e->errors())->flatten()->first() ?: 'invalid settings'));
        } catch (\Pterodactyl\Exceptions\Http\Connection\DaemonConnectionException) {
            throw new BillingException('The node could not be reached. The server is created as soon as it is back.');
        }

        throw new BillingException('This panel version can not create servers from the theme.');
    }

    /* ------------------------------------------------------------------ user actions */

    /** A renewal invoice for the next period (or the open one). */
    public function renewalInvoice(object $service, bool $create = true): ?object
    {
        $open = DB::table(self::T_INVOICES)->where('service_id', $service->id)->where('type', 'renewal')->where('status', 'unpaid')->orderByDesc('id')->first();
        if ($open !== null || ! $create) {
            return $open;
        }
        // 1.66.2: "Renew" clicked many times (or the cron at the same moment) makes one invoice, not several;
        // a free renewal can not be added twice to the paid-until date.
        $lock = Cache::lock('nexora-bm-renewal-' . $service->id, 30);
        try {
            $lock->block(8);
        } catch (Throwable) {
            return DB::table(self::T_INVOICES)->where('service_id', $service->id)->where('type', 'renewal')->where('status', 'unpaid')->orderByDesc('id')->first();
        }
        try {
            return $this->createRenewalInvoice($service);
        } finally {
            $lock->release();
        }
    }

    private function createRenewalInvoice(object $service): ?object
    {
        $open = DB::table(self::T_INVOICES)->where('service_id', $service->id)->where('type', 'renewal')->where('status', 'unpaid')->orderByDesc('id')->first();
        if ($open !== null) {
            return $open;
        }
        $service = DB::table(self::T_SERVICES)->find($service->id) ?? $service;
        // A free renewal that was just paid by the other click: nothing more to do in this period.
        if ((int) $service->price === 0 && DB::table(self::T_INVOICES)->where('service_id', $service->id)->where('type', 'renewal')->where('status', 'paid')->where('paid_at', '>=', now()->subMinutes(2))->exists()) {
            return DB::table(self::T_INVOICES)->where('service_id', $service->id)->where('type', 'renewal')->orderByDesc('id')->first();
        }
        if ((string) $service->cycle === 'onetime' || ! in_array($service->status, ['active', 'suspended'], true)) {
            return null;
        }
        $plan = DB::table(self::T_PLANS)->find($service->plan_id);
        $now = now();
        $id = (int) DB::table(self::T_INVOICES)->insertGetId([
            'user_id' => (int) $service->user_id,
            'service_id' => (int) $service->id,
            'type' => 'renewal',
            'status' => 'unpaid',
            'description' => mb_substr('Renewal: ' . ($plan->name ?? 'Plan') . ' – ' . $service->name . ' (' . self::cycleLabel((string) $service->cycle) . ')', 0, 255),
            'subtotal' => (int) $service->price,
            'discount' => 0,
            'total' => (int) $service->price,
            'currency' => $this->currency(),
            'cycle' => (string) $service->cycle,
            'due_at' => $service->next_due_at ?? $now,
            'created_at' => $now,
            'updated_at' => $now,
        ]);
        $invoice = DB::table(self::T_INVOICES)->find($id);
        if ((int) $invoice->total === 0) {
            $this->markPaid($id, 'free', 'free-' . $id);

            return DB::table(self::T_INVOICES)->find($id);
        }
        if ($this->mailOn('bm_email_invoice')) {
            $this->mail((int) $service->user_id, 'invoice', ['invoice' => $invoice, 'service' => $service]);
        }

        return $invoice;
    }

    public function cancelInvoice(object $invoice, string $note = 'Cancelled'): void
    {
        $changed = DB::table(self::T_INVOICES)->where('id', $invoice->id)->where('status', 'unpaid')->update(['status' => 'cancelled', 'note' => $note, 'updated_at' => now()]);
        // 1.66.2: paid at the same moment (payment page + "Cancel" clicked together): the paid order stays.
        if ($changed > 0 && $invoice->type === 'new' && $invoice->service_id) {
            DB::table(self::T_SERVICES)->where('id', $invoice->service_id)->where('status', 'pending')->whereNull('server_id')
                ->update(['status' => 'cancelled', 'updated_at' => now()]);
        }
    }

    /* ------------------------------------------------------------------ formatting */

    /** @return array<string, mixed> */
    public function formatService(object $s, bool $admin = false): array
    {
        static $plans = [];
        static $servers = [];
        $plan = $plans[$s->plan_id] ??= DB::table(self::T_PLANS)->find($s->plan_id);
        $server = $s->server_id ? ($servers[$s->server_id] ??= DB::table('servers')->where('id', $s->server_id)->first(['id', 'uuidShort', 'uuid', 'name', 'status'])) : null;
        $loc = $s->location_id ? DB::table('locations')->where('id', $s->location_id)->first(['short', 'long']) : null;
        $category = $plan ? DB::table(self::T_CATEGORIES)->where('id', $plan->category_id)->value('name') : null;
        $open = DB::table(self::T_INVOICES)->where('service_id', $s->id)->where('status', 'unpaid')->orderBy('id')->first(['id', 'total']);

        $out = [
            'id' => (int) $s->id,
            'name' => (string) $s->name,
            'status' => (string) $s->status,
            'cycle' => (string) $s->cycle,
            'cycle_label' => self::cycleLabel((string) $s->cycle),
            'price' => (int) $s->price,
            'currency' => $this->currency(),
            'next_due_at' => self::iso($s->next_due_at),
            'cancel_at_end' => (bool) $s->cancel_at_end,
            'suspended_at' => self::iso($s->suspended_at),
            'delete_at' => $s->status === 'suspended' && $s->suspended_at ? CarbonImmutable::parse((string) $s->suspended_at)->addDays($this->terminateDays())->toIso8601String() : null,
            'created_at' => self::iso($s->created_at),
            'plan' => $plan ? [
                'id' => (int) $plan->id,
                'name' => (string) $plan->name,
                'image' => (string) $plan->image,
                'logo' => (string) ($plan->logo ?? ''),
                'memory' => (int) $plan->memory,
                'cpu' => (int) $plan->cpu,
                'disk' => (int) $plan->disk,
                'egg' => $this->eggLook((int) $plan->egg_id),
            ] : null,
            'extras' => $this->extrasOf($s, $plan),
            'category' => (string) ($category ?? ''),
            'server' => $server ? ['id' => (string) $server->uuidShort, 'name' => (string) $server->name, 'status' => ServerStatus::of($server) ?: null] : null,
            'location' => $loc ? ['short' => (string) $loc->short, 'long' => (string) ($loc->long ?? ''), 'country' => FreeServers::country((string) $loc->short)] : null,
            'unpaid_invoice' => $open ? ['id' => (int) $open->id, 'total' => (int) $open->total] : null,
            'provisioning' => $s->status === 'pending' && $s->server_id === null && $open === null,
            'provision_error' => $admin ? $s->provision_error : ($s->provision_error ? 'Your server is being set up. If this takes long, please contact support.' : null),
        ];
        if ($admin) {
            $user = DB::table('users')->where('id', $s->user_id)->first(['id', 'username', 'email']);
            $out['user'] = $user ? ['id' => (int) $user->id, 'username' => (string) $user->username, 'email' => (string) $user->email] : null;
            $out['provision_tries'] = (int) $s->provision_tries;
        }

        return $out;
    }

    /** @return array<string, mixed> */
    public function formatInvoice(object $i, bool $admin = false): array
    {
        $out = [
            'id' => (int) $i->id,
            'number' => self::invoiceNumber((int) $i->id),
            'type' => (string) $i->type,
            'status' => (string) $i->status,
            'description' => (string) $i->description,
            'subtotal' => (int) $i->subtotal,
            'discount' => (int) $i->discount,
            'total' => (int) $i->total,
            'currency' => (string) $i->currency,
            'coupon' => $i->coupon,
            'cycle' => $i->cycle,
            'gateway' => $i->gateway,
            'service_id' => $i->service_id ? (int) $i->service_id : null,
            'due_at' => self::iso($i->due_at),
            'paid_at' => self::iso($i->paid_at),
            'created_at' => self::iso($i->created_at),
            'note' => $i->note,
            'test' => (bool) ($i->is_test ?? false),
        ];
        if ($admin) {
            $user = DB::table('users')->where('id', $i->user_id)->first(['id', 'username', 'email']);
            $out['user'] = $user ? ['id' => (int) $user->id, 'username' => (string) $user->username, 'email' => (string) $user->email] : null;
            $out['gateway_ref'] = $i->gateway_ref;
        }

        return $out;
    }

    /* ------------------------------------------------------------------ scheduler */

    /** Runs once a minute (schedule:run). Never throws. */
    public static function tick(): void
    {
        try {
            $self = self::make();
            if (! $self->enabled() || ! self::ready()) {
                return;
            }
            $self->run();
        } catch (Throwable $e) {
            Log::warning('Nexora billing: scheduler run failed', ['error' => $e->getMessage()]);
        }
    }

    private function run(): void
    {
        $now = CarbonImmutable::now();

        // Servers deleted some other way (admin area, API): the service ends.
        DB::table(self::T_SERVICES)->whereNotNull('server_id')->whereIn('status', ['active', 'suspended'])
            ->whereNotIn('server_id', DB::table('servers')->select('id'))
            ->update(['status' => 'terminated', 'terminated_at' => $now, 'updated_at' => $now]);

        // Unpaid orders that were never paid.
        foreach (DB::table(self::T_INVOICES)->where('type', 'new')->where('status', 'unpaid')->where('created_at', '<=', $now->subHours($this->unpaidHours()))->limit(100)->get() as $inv) {
            $this->cancelInvoice($inv, 'Not paid in time');
        }

        // Unpaid balance top-ups are cancelled after the same time.
        foreach (DB::table(self::T_INVOICES)->where('type', 'topup')->where('status', 'unpaid')->where('created_at', '<=', $now->subHours($this->unpaidHours()))->limit(100)->get() as $inv) {
            $this->cancelInvoice($inv, 'Not paid in time');
        }

        // Referral rewards whose waiting time is over go onto the referrers' balances.
        BillingReferrals::release();

        // Paid, but the server could not be created yet: try again every 10 minutes (6 times).
        foreach (DB::table(self::T_SERVICES)->where('status', 'pending')->whereNull('server_id')->whereNotNull('provision_error')
            ->where('provision_tries', '<', 6)->where('provision_at', '<=', $now->subMinutes(10))->limit(5)->get() as $s) {
            $this->provision((int) $s->id);
        }

        $services = DB::table(self::T_SERVICES)->whereIn('status', ['active', 'suspended'])->whereNotNull('next_due_at')->orderBy('next_due_at')->get();
        foreach ($services as $s) {
            try {
                $due = CarbonImmutable::parse((string) $s->next_due_at);

                // Cancelled by the user: ends on the due date.
                if ($s->cancel_at_end) {
                    if ($due->lte($now)) {
                        $this->terminate($s, 'cancelled');
                    }

                    continue;
                }

                // Suspended by an administrator by hand: leave it alone.
                if ($s->status === 'active' && $this->serverStatus($s) === 'suspended') {
                    continue;
                }

                if ($s->status === 'suspended') {
                    // Unsuspended by an admin in the panel: the service is active again.
                    if ($this->serverStatus($s) !== 'suspended' && $this->serverStatus($s) !== null) {
                        DB::table(self::T_SERVICES)->where('id', $s->id)->update(['status' => 'active', 'suspended_at' => null, 'updated_at' => $now]);

                        continue;
                    }
                    if ($s->suspended_at && CarbonImmutable::parse((string) $s->suspended_at)->addDays($this->terminateDays())->lte($now)) {
                        $this->terminate($s, 'terminated');
                    }

                    continue;
                }

                // Renewal invoice a few days before the due date.
                if ($due->subDays($this->invoiceDays())->lte($now)) {
                    $invoice = $this->renewalInvoice($s);
                    if ($invoice !== null && $invoice->status === 'unpaid' && ! $invoice->reminded && $due->subDay()->lte($now) && $due->gt($now) && $this->mailOn('bm_email_invoice')) {
                        DB::table(self::T_INVOICES)->where('id', $invoice->id)->update(['reminded' => true]);
                        $this->mail((int) $s->user_id, 'reminder', ['invoice' => $invoice, 'service' => $s]);
                    }
                }

                // Overdue: suspend after the grace days.
                if ($due->addDays($this->graceDays())->lte($now) && $this->renewalInvoice($s, false) !== null) {
                    $this->suspend($s);
                }
            } catch (Throwable $e) {
                Log::warning('Nexora billing: service ' . $s->id . ' failed', ['error' => $e->getMessage()]);
            }
        }
    }

    private function serverStatus(object $s): ?string
    {
        if (! $s->server_id) {
            return null;
        }
        $row = DB::table('servers')->where('id', $s->server_id)->first(['status']);

        return $row === null ? null : (string) ($row->status ?? 'active');
    }

    /* ------------------------------------------------------------------ panel actions */

    public function suspend(object $s, bool $byAdmin = false): void
    {
        $server = $s->server_id ? Server::query()->find($s->server_id) : null;
        if ($server !== null && \Pterodactyl\Nexora\ServerStatus::of($server) !== 'suspended') {
            $this->toggleSuspension($server, 'suspend');
        }
        DB::table(self::T_SERVICES)->where('id', $s->id)->update(['status' => 'suspended', 'suspended_at' => now(), 'updated_at' => now()]);
        if ($server !== null) {
            $this->activity('server:billing.suspend', $server, ['service' => (int) $s->id, 'by' => $byAdmin ? 'admin' : 'unpaid']);
        }
        if (! $byAdmin && $this->mailOn('bm_email_suspended')) {
            $this->mail((int) $s->user_id, 'suspended', ['service' => $s]);
        }
    }

    public function unsuspend(object $s): void
    {
        $server = $s->server_id ? Server::query()->find($s->server_id) : null;
        if ($server !== null && \Pterodactyl\Nexora\ServerStatus::of($server) === 'suspended') {
            $this->toggleSuspension($server, 'unsuspend');
        }
        DB::table(self::T_SERVICES)->where('id', $s->id)->update(['status' => $s->server_id ? 'active' : 'pending', 'suspended_at' => null, 'updated_at' => now()]);
    }

    /** Deletes the server and ends the service. */
    public function terminate(object $s, string $status = 'terminated'): void
    {
        $server = $s->server_id ? Server::query()->find($s->server_id) : null;
        if ($server !== null) {
            $this->deleteServer($server);
        }
        DB::table(self::T_SERVICES)->where('id', $s->id)->update(['status' => $status, 'terminated_at' => now(), 'updated_at' => now()]);
        foreach (DB::table(self::T_INVOICES)->where('service_id', $s->id)->where('status', 'unpaid')->get() as $inv) {
            DB::table(self::T_INVOICES)->where('id', $inv->id)->update(['status' => 'cancelled', 'note' => 'Service ended', 'updated_at' => now()]);
        }
        if ($this->mailOn('bm_email_terminated')) {
            $this->mail((int) $s->user_id, 'terminated', ['service' => $s, 'cancelled' => $status === 'cancelled']);
        }
    }

    private function toggleSuspension(Server $server, string $action): void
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

    private function deleteServer(Server $server): void
    {
        $contract = 'Pterodactyl\\Contracts\\Servers\\DeletesServers';
        if (interface_exists($contract) && app()->bound($contract)) {
            app($contract)->withForce()->delete($server);

            return;
        }
        $service = 'Pterodactyl\\Services\\Servers\\ServerDeletionService';
        if (class_exists($service)) {
            app($service)->withForce()->handle($server);

            return;
        }
        throw new RuntimeException('this panel version has no server deletion service');
    }

    /** @param array<string, mixed> $props */
    private function activity(string $event, Server $server, array $props = []): void
    {
        try {
            if (class_exists('Pterodactyl\\Facades\\Activity')) {
                \Pterodactyl\Facades\Activity::event($event)->subject($server)->property(['nexora' => 'billing'] + $props)->log();
            }
        } catch (Throwable) {
            // best effort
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

        return $this->settings->bool('bm_emails') && $this->settings->get($key, '1') === '1';
    }

    private ?string $mailKey = null;

    /** @param array<string, mixed> $ctx */
    private function mail(int $userId, string $type, array $ctx = []): void
    {
        $sendMail = $this->mailAllowed();
        try {
            $user = DB::table('users')->where('id', $userId)->first(['email', 'username', 'name_first']);
            if ($user === null) {
                return;
            }
            // 1.56.0: the same message in the panel (bell), whether or not the e-mail is switched on.
            $service = $ctx['service'] ?? null;
            $serverId = $service !== null ? (int) ($service->server_id ?? 0) : (isset($ctx['server']) ? (int) ($ctx['server']->id ?? 0) : 0);
            $group = match ($type) {
                'suspended' => Notifications::serverGroup($serverId, 'suspend'),
                'ready' => Notifications::serverGroup($serverId, 'created'),
                default => null,
            };
            Notifications::fromTemplate($userId, 'billing_' . $type, $this->templateVars($type, $user, $ctx), $group);

            if (! $sendMail || $this->mails >= self::MAILS_PER_TICK || ! filter_var((string) $user->email, FILTER_VALIDATE_EMAIL)) {
                return;
            }
            // Admin -> Mail Templates: the branded template (or nothing, when that e-mail is switched off there).
            $custom = MailTemplates::compose('billing_' . $type, $this->templateVars($type, $user, $ctx));
            if (is_array($custom) && isset($custom['skip'])) {
                return;
            }
            if (is_array($custom)) {
                $this->mails++;
                MailTemplates::send((string) $user->email, $custom);

                return;
            }
            [$subject, $html] = $this->compose($type, (string) ($user->name_first ?: $user->username), $ctx);
            $this->mails++;
            Mail::html($html, static function ($message) use ($user, $subject): void {
                $message->to((string) $user->email)->subject($subject);
            });
        } catch (Throwable $e) {
            Log::info('Nexora billing: e-mail "' . $type . '" failed', ['error' => $e->getMessage()]);
        }
    }

    /**
     * Values for the Mail Templates of the Billing Module.
     *
     * @param  array<string, mixed>  $ctx
     * @return array<string, string>
     */
    private function templateVars(string $type, object $user, array $ctx): array
    {
        $base = rtrim((string) config('app.url'), '/');
        $inv = $ctx['invoice'] ?? null;
        $service = $ctx['service'] ?? null;
        $vars = [
            'name' => (string) ($user->name_first ?: $user->username),
            'username' => (string) $user->username,
            'email' => (string) $user->email,
            'service' => $service ? (string) $service->name : '',
        ];
        if ($inv) {
            $vars += [
                'invoice' => self::invoiceNumber((int) $inv->id),
                'amount' => $this->money((int) $inv->total, (string) $inv->currency),
                'due_date' => $inv->due_at ? CarbonImmutable::parse((string) $inv->due_at)->format('M j, Y') : '',
                'description' => (string) ($inv->description ?? ''),
                'button_url' => $base . '/?billing=invoices&invoice=' . (int) $inv->id,
            ];
        }
        switch ($type) {
            case 'ready':
                $server = $ctx['server'];
                $vars['server'] = (string) $server->name;
                $vars['server_url'] = $base . '/server/' . $server->uuidShort;
                $vars['button_url'] = $vars['server_url'];
                break;
            case 'suspended':
                $vars['days'] = (string) $this->terminateDays();
                $vars['button_url'] = $base . '/?billing=invoices';
                break;
            case 'terminated':
                $vars['reason'] = ($ctx['cancelled'] ?? false) ? 'was cancelled and has ended, its server was deleted' : 'was not paid and has been deleted';
                $vars['button_url'] = $base . '/?billing=games';
                break;
        }

        return $vars;
    }

    /**
     * @param  array<string, mixed>  $ctx
     * @return array{0: string, 1: string}
     */
    private function compose(string $type, string $name, array $ctx): array
    {
        $brand = $this->settings->get('site_name') ?: (string) config('app.name', 'Pterodactyl');
        $base = rtrim((string) config('app.url'), '/');
        $e = static fn (string $s): string => htmlspecialchars($s, ENT_QUOTES, 'UTF-8');
        $inv = $ctx['invoice'] ?? null;
        $service = $ctx['service'] ?? null;
        $sname = $service ? (string) $service->name : '';
        $amount = $inv ? $this->money((int) $inv->total, (string) $inv->currency) : '';
        $number = $inv ? self::invoiceNumber((int) $inv->id) : '';
        $date = static fn ($v): string => $v ? CarbonImmutable::parse((string) $v)->format('M j, Y') : '';

        switch ($type) {
            case 'invoice':
            case 'reminder':
                $subject = ($type === 'reminder' ? 'Reminder: ' : '') . "Invoice {$number} – {$amount}";
                $title = $type === 'reminder' ? 'Your invoice is due tomorrow' : 'New invoice for ' . $sname;
                $body = "Invoice <b>{$e($number)}</b> for <b>{$e($sname)}</b> over <b>{$e($amount)}</b> is due on <b>{$e($date($inv->due_at))}</b>. Pay it on the panel with card or PayPal to keep your server running.";
                $button = 'Pay invoice';
                $url = $base . '/?billing=invoices&invoice=' . (int) $inv->id;
                $tone = '#f59e0b';
                break;
            case 'paid':
                $subject = "Payment received – {$number}";
                $title = 'Thank you for your payment';
                $body = "We received <b>{$e($amount)}</b> for invoice <b>{$e($number)}</b> ({$e((string) $inv->description)}).";
                $button = 'View invoice';
                $url = $base . '/?billing=invoices&invoice=' . (int) $inv->id;
                $tone = '#22c55e';
                break;
            case 'ready':
                $server = $ctx['server'];
                $subject = "{$server->name} is ready";
                $title = 'Your server is being installed';
                $body = "Your server <b>{$e((string) $server->name)}</b> was created and is installing now. It starts on its own when it is ready.";
                $button = 'Open server';
                $url = $base . '/server/' . $server->uuidShort;
                $tone = '#22c55e';
                break;
            case 'suspended':
                $subject = "{$sname} was suspended";
                $title = 'Your server was suspended';
                $body = "<b>{$e($sname)}</b> was suspended because its invoice was not paid. It will be <b>deleted in " . $this->terminateDays() . ' days</b> with all its files unless the invoice is paid. Paying unsuspends it right away.';
                $button = 'Pay now';
                $url = $base . '/?billing=invoices';
                $tone = '#ef4444';
                break;
            default: // terminated
                $subject = "{$sname} was deleted";
                $title = ($ctx['cancelled'] ?? false) ? 'Your service ended' : 'Your server was deleted';
                $body = ($ctx['cancelled'] ?? false)
                    ? "<b>{$e($sname)}</b> was cancelled and has ended. Its server was deleted."
                    : "<b>{$e($sname)}</b> was not paid and has been deleted. You can order a new server at any time.";
                $button = 'Order a server';
                $url = $base . '/?billing=games';
                $tone = '#64748b';
        }

        $html = '<!doctype html><html><body style="margin:0;padding:0;background:#0b0b10;font-family:Segoe UI,Roboto,Helvetica,Arial,sans-serif">'
            . '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0b0b10;padding:32px 12px"><tr><td align="center">'
            . '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background:#14141b;border:1px solid #26262f;border-radius:16px;overflow:hidden">'
            . '<tr><td style="height:4px;background:' . $tone . '"></td></tr>'
            . '<tr><td style="padding:28px 30px 8px;color:#9a9aa8;font-size:13px;font-weight:600;letter-spacing:.04em;text-transform:uppercase">' . $e($brand) . '</td></tr>'
            . '<tr><td style="padding:0 30px;color:#f4f4f6;font-size:21px;font-weight:700;line-height:1.35">' . $e($title) . '</td></tr>'
            . '<tr><td style="padding:14px 30px 0;color:#c9c9d3;font-size:15px;line-height:1.6">Hi ' . $e($name) . ',<br><br>' . $body . '</td></tr>'
            . '<tr><td style="padding:26px 30px 30px"><a href="' . $e($url) . '" style="display:inline-block;padding:12px 22px;border-radius:10px;background:' . $tone . ';color:#ffffff;font-size:14px;font-weight:700;text-decoration:none">' . $e($button) . '</a></td></tr>'
            . '<tr><td style="padding:16px 30px;border-top:1px solid #26262f;color:#6f6f7d;font-size:12px">You get this e-mail because you have an account on ' . $e($brand) . '.</td></tr>'
            . '</table></td></tr></table></body></html>';

        return [$subject, $html];
    }
}
