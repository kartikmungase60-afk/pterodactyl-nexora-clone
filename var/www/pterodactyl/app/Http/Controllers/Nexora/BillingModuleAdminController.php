<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:8c63ba6f92
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Pterodactyl\Nexora\BillingException;
use Pterodactyl\Nexora\BillingModule;
use Pterodactyl\Nexora\BillingReferrals;
use Pterodactyl\Nexora\BillingWallet;
use Pterodactyl\Nexora\NexoraSchema;
use Pterodactyl\Nexora\NexoraSettings;
use Pterodactyl\Http\Controllers\Controller;
use Throwable;

/**
 * Billing Module addon, the admin side (Admin → Billing Module, /?billing=admin):
 * categories, plans, coupons, services, invoices, payment settings.
 */
class BillingModuleAdminController extends Controller
{
    public function __construct(private BillingModule $bm, private NexoraSettings $settings) {}

    private function admin(Request $request): void
    {
        abort_unless((bool) $request->user()?->root_admin, 403, 'Only administrators can manage billing.');
        abort_unless(BillingModule::ready(), 409, 'The billing tables are missing. Run "php artisan migrate --force" on the panel.');
        BillingModule::ensureColumns();
        BillingWallet::ensureTables();
    }

    private function fail(string $message, int $status = 422): JsonResponse
    {
        return new JsonResponse(['errors' => [['code' => 'BillingException', 'status' => (string) $status, 'detail' => $message]], 'message' => $message], $status);
    }

    /* ------------------------------------------------------------------ overview */

    public function index(Request $request): JsonResponse
    {
        $this->admin($request);
        $monthStart = CarbonImmutable::now()->startOfMonth();
        $hasTest = Schema::hasColumn(BillingModule::T_INVOICES, 'is_test');
        // Payments made in a test mode are listed, but they are not revenue.
        $paid = DB::table(BillingModule::T_INVOICES)->where('status', 'paid');
        if ($hasTest) {
            $paid->where('is_test', false);
        }
        $mrr = 0;
        foreach (DB::table(BillingModule::T_SERVICES)->whereIn('status', ['active', 'suspended'])->where('cancel_at_end', false)->get(['cycle', 'price']) as $s) {
            [, $months, $days] = BillingModule::CYCLES[$s->cycle] ?? ['', 1, 0];
            if ($s->cycle !== 'onetime') {
                $mrr += $months > 0 ? (int) round($s->price / $months) : (int) round($s->price * 30 / max(1, $days));
            }
        }

        $categories = DB::table(BillingModule::T_CATEGORIES)->orderBy('sort')->orderBy('name')->get();
        $planCounts = DB::table(BillingModule::T_PLANS)->selectRaw('category_id, COUNT(*) as c')->groupBy('category_id')->pluck('c', 'category_id');

        return new JsonResponse([
            'enabled' => $this->bm->enabled(),
            'currency' => $this->bm->currency(),
            'title' => $this->bm->title(),
            'stats' => [
                'revenue_month' => (int) (clone $paid)->where('paid_at', '>=', $monthStart)->sum('total'),
                'revenue_total' => (int) (clone $paid)->sum('total'),
                'mrr' => $mrr,
                'active' => DB::table(BillingModule::T_SERVICES)->where('status', 'active')->count(),
                'suspended' => DB::table(BillingModule::T_SERVICES)->where('status', 'suspended')->count(),
                'pending' => DB::table(BillingModule::T_SERVICES)->where('status', 'pending')->count(),
                'failed' => DB::table(BillingModule::T_SERVICES)->where('status', 'pending')->whereNotNull('provision_error')->count(),
                'unpaid' => DB::table(BillingModule::T_INVOICES)->where('status', 'unpaid')->count(),
                'unpaid_total' => (int) DB::table(BillingModule::T_INVOICES)->where('status', 'unpaid')->sum('total'),
                'test_payments' => $hasTest ? DB::table(BillingModule::T_INVOICES)->where('status', 'paid')->where('is_test', true)->count() : 0,
            ],
            'recent' => DB::table(BillingModule::T_INVOICES)->where('status', 'paid')->orderByDesc('paid_at')->limit(8)->get()
                ->map(fn ($i): array => $this->bm->formatInvoice($i, true))->all(),
            'categories' => $categories->map(fn ($c): array => $this->bm->formatCategory($c, (int) ($planCounts[$c->id] ?? 0)))->all(),
            'plans' => DB::table(BillingModule::T_PLANS)->orderBy('category_id')->orderBy('sort')->orderBy('id')->get()
                ->map(fn ($p): array => $this->bm->formatPlan($p, true))->all(),
            'coupons' => DB::table(BillingModule::T_COUPONS)->orderByDesc('id')->get()->map(fn ($c): array => $this->coupon($c))->all(),
            'options' => $this->options(),
            'gateways' => array_keys($this->bm->gateways()->available()),
            'test_gateways' => array_keys(array_filter($this->bm->gateways()->modes())),
            'cycles' => array_map(fn (array $c): string => $c[0], BillingModule::CYCLES),
            'currencies' => BillingModule::CURRENCIES,
        ]);
    }

    /** Eggs (with variables and images), nodes and locations for the plan editor. @return array<string, mixed> */
    private function options(): array
    {
        $nests = [];
        try {
            $nests = DB::table('nests')->pluck('name', 'id')->all();
        } catch (Throwable) {
            // panels without nests
        }
        $vars = DB::table('egg_variables')->orderBy('id')->get(['egg_id', 'name', 'env_variable', 'default_value', 'description', 'rules'])->groupBy('egg_id');
        $eggs = [];
        foreach (DB::table('eggs')->orderBy('name')->get() as $egg) {
            $images = json_decode((string) ($egg->docker_images ?? ''), true);
            $eggs[] = [
                'id' => (int) $egg->id,
                'name' => (string) $egg->name,
                'group' => (string) ($nests[$egg->nest_id ?? 0] ?? ''),
                'look' => $this->bm->eggLook((int) $egg->id),
                'images' => is_array($images) ? array_values(array_filter($images, 'is_string')) : [],
                'image_labels' => is_array($images) ? array_keys(array_filter($images, 'is_string')) : [],
                'variables' => collect($vars->get($egg->id, []))->map(fn ($v): array => [
                    'name' => (string) $v->name,
                    'env' => (string) $v->env_variable,
                    'default' => (string) ($v->default_value ?? ''),
                    'description' => mb_substr((string) ($v->description ?? ''), 0, 200),
                    'rules' => is_array($v->rules) ? implode('|', $v->rules) : (string) ($v->rules ?? ''),
                ])->values()->all(),
            ];
        }
        $locations = DB::table('locations')->orderBy('short')->get(['id', 'short', 'long']);
        $nodes = DB::table('nodes')->orderBy('name')->get(['id', 'name', 'fqdn', 'location_id', 'memory', 'disk']);

        return [
            'eggs' => $eggs,
            'locations' => $locations->map(fn ($l): array => ['id' => (int) $l->id, 'short' => (string) $l->short, 'long' => (string) ($l->long ?? ''), 'country' => \Pterodactyl\Nexora\FreeServers::country((string) $l->short)])->all(),
            'nodes' => $nodes->map(fn ($n): array => ['id' => (int) $n->id, 'name' => (string) $n->name, 'fqdn' => (string) $n->fqdn, 'location_id' => (int) $n->location_id, 'memory' => (int) $n->memory, 'disk' => (int) $n->disk])->all(),
        ];
    }

    /* ------------------------------------------------------------------ categories */

    /**
     * The design columns were added by a later migration. Until `php artisan migrate` has run,
     * saving still works and these values are simply skipped.
     *
     * @param array<string, mixed> $values
     * @return array<string, mixed>
     */
    private function designColumns(string $table, array $values): array
    {
        return array_filter($values, fn (string $column): bool => Schema::hasColumn($table, $column), ARRAY_FILTER_USE_KEY);
    }

    public function saveCategory(Request $request): JsonResponse
    {
        $this->admin($request);
        $data = $request->validate([
            'id' => ['nullable', 'integer'],
            'name' => ['required', 'string', 'max:80'],
            'description' => ['nullable', 'string', 'max:500'],
            'image' => ['nullable', 'string', 'max:500'],
            'icon' => ['nullable', 'string', 'max:60', 'regex:/^[a-z0-9-]*$/'],
            'accent' => ['nullable', 'string', 'regex:/^(#[0-9a-fA-F]{6})?$/'],
            'tagline' => ['nullable', 'string', 'max:120'],
            'sort' => ['nullable', 'integer', 'min:0', 'max:100000'],
            'visible' => ['boolean'],
        ]);
        $row = [
            'name' => trim($data['name']),
            'description' => trim((string) ($data['description'] ?? '')),
            'image' => $this->cleanImage((string) ($data['image'] ?? '')),
            'icon' => (string) ($data['icon'] ?? ''),
            'sort' => (int) ($data['sort'] ?? 0),
            'visible' => (bool) ($data['visible'] ?? true),
            'updated_at' => now(),
        ] + $this->designColumns(BillingModule::T_CATEGORIES, [
            'accent' => strtolower((string) ($data['accent'] ?? '')),
            'tagline' => trim((string) ($data['tagline'] ?? '')),
        ]);
        if (! empty($data['id'])) {
            abort_unless(DB::table(BillingModule::T_CATEGORIES)->where('id', $data['id'])->exists(), 404, 'Category not found.');
            DB::table(BillingModule::T_CATEGORIES)->where('id', $data['id'])->update($row);
            $id = (int) $data['id'];
        } else {
            $id = (int) DB::table(BillingModule::T_CATEGORIES)->insertGetId($row + ['created_at' => now()]);
        }

        return new JsonResponse(['id' => $id]);
    }

    public function deleteCategory(Request $request, int $id): JsonResponse
    {
        $this->admin($request);
        if (DB::table(BillingModule::T_PLANS)->where('category_id', $id)->exists()) {
            return $this->fail('Move or delete the plans of this category first.');
        }
        DB::table(BillingModule::T_CATEGORIES)->where('id', $id)->delete();

        return new JsonResponse(['deleted' => true]);
    }

    /* ------------------------------------------------------------------ plans */

    public function savePlan(Request $request): JsonResponse
    {
        $this->admin($request);
        $data = $request->validate([
            'id' => ['nullable', 'integer'],
            'category_id' => ['required', 'integer'],
            'name' => ['required', 'string', 'max:80'],
            'description' => ['nullable', 'string', 'max:1000'],
            'image' => ['nullable', 'string', 'max:500'],
            'logo' => ['nullable', 'string', 'max:500'],
            'badge' => ['nullable', 'string', 'max:30'],
            'subtitle' => ['nullable', 'string', 'max:120'],
            'accent' => ['nullable', 'string', 'regex:/^(#[0-9a-fA-F]{6})?$/'],
            'button' => ['nullable', 'string', 'max:30'],
            'highlight' => ['nullable', 'boolean'],
            'features' => ['nullable', 'string', 'max:3000'],
            'prices' => ['required', 'array'],
            'setup_fee' => ['nullable', 'integer', 'min:0', 'max:100000000'],
            'memory' => ['required', 'integer', 'min:64', 'max:4194304'],
            'swap' => ['nullable', 'integer', 'min:-1', 'max:4194304'],
            'disk' => ['required', 'integer', 'min:0', 'max:104857600'],
            'cpu' => ['required', 'integer', 'min:0', 'max:100000'],
            'io' => ['nullable', 'integer', 'min:10', 'max:1000'],
            'databases' => ['nullable', 'integer', 'min:0', 'max:100'],
            'backups' => ['nullable', 'integer', 'min:0', 'max:100'],
            'allocations' => ['nullable', 'integer', 'min:0', 'max:100'],
            'egg_id' => ['required', 'integer'],
            'docker_image' => ['nullable', 'string', 'max:300'],
            'environment' => ['nullable', 'array'],
            'nodes' => ['nullable', 'array'],
            'nodes.*' => ['integer'],
            'stock' => ['nullable', 'integer', 'min:0', 'max:100000'],
            'sort' => ['nullable', 'integer', 'min:0', 'max:100000'],
            'visible' => ['boolean'],
            'addons' => ['nullable', 'array'],
        ]);
        if (! DB::table(BillingModule::T_CATEGORIES)->where('id', $data['category_id'])->exists()) {
            return $this->fail('Pick a category.');
        }
        if (! DB::table('eggs')->where('id', $data['egg_id'])->exists()) {
            return $this->fail('Pick an egg.');
        }
        $prices = BillingModule::prices($data['prices']);
        if ($prices === []) {
            return $this->fail('Give the plan at least one price (billing period).');
        }
        $env = [];
        $allowed = DB::table('egg_variables')->where('egg_id', $data['egg_id'])->pluck('env_variable')->all();
        foreach ((array) ($data['environment'] ?? []) as $k => $v) {
            if (in_array((string) $k, $allowed, true) && is_scalar($v)) {
                $env[(string) $k] = mb_substr((string) $v, 0, 1000);
            }
        }
        $nodes = array_values(array_intersect(array_map('intval', (array) ($data['nodes'] ?? [])), DB::table('nodes')->pluck('id')->map(fn ($v): int => (int) $v)->all()));

        $row = [
            'category_id' => (int) $data['category_id'],
            'name' => trim($data['name']),
            'description' => trim((string) ($data['description'] ?? '')),
            'image' => $this->cleanImage((string) ($data['image'] ?? '')),
            'badge' => trim((string) ($data['badge'] ?? '')),
            'features' => trim((string) ($data['features'] ?? '')),
            'prices' => json_encode($prices),
            'setup_fee' => (int) ($data['setup_fee'] ?? 0),
            'memory' => (int) $data['memory'],
            'swap' => (int) ($data['swap'] ?? 0),
            'disk' => (int) $data['disk'],
            'cpu' => (int) $data['cpu'],
            'io' => (int) ($data['io'] ?? 500),
            'databases' => (int) ($data['databases'] ?? 0),
            'backups' => (int) ($data['backups'] ?? 0),
            'allocations' => (int) ($data['allocations'] ?? 0),
            'egg_id' => (int) $data['egg_id'],
            'docker_image' => trim((string) ($data['docker_image'] ?? '')),
            'environment' => json_encode((object) $env),
            'nodes' => implode(',', $nodes),
            'stock' => (int) ($data['stock'] ?? 0),
            'sort' => (int) ($data['sort'] ?? 0),
            'visible' => (bool) ($data['visible'] ?? true),
            'updated_at' => now(),
        ] + $this->designColumns(BillingModule::T_PLANS, [
            'subtitle' => trim((string) ($data['subtitle'] ?? '')),
            'accent' => strtolower((string) ($data['accent'] ?? '')),
            'button' => trim((string) ($data['button'] ?? '')),
            'highlight' => (bool) ($data['highlight'] ?? false),
            'logo' => $this->cleanImage((string) ($data['logo'] ?? '')),
            'addons' => $this->cleanAddons((array) ($data['addons'] ?? [])),
        ]);
        if (! empty($data['id'])) {
            DB::table(BillingModule::T_PLANS)->where('id', $data['id'])->update($row);
            $id = (int) $data['id'];
        } else {
            $id = (int) DB::table(BillingModule::T_PLANS)->insertGetId($row + ['created_at' => now()]);
        }

        return new JsonResponse(['id' => $id]);
    }

    /** Add-on settings as JSON; only eggs that exist can be offered as server software. */
    private function cleanAddons(array $raw): string
    {
        $cfg = BillingModule::addons($raw);
        $cfg['software']['eggs'] = array_values(array_map('intval', DB::table('eggs')->whereIn('id', $cfg['software']['eggs'])->pluck('id')->all()));
        if ($cfg['software']['eggs'] === []) {
            $cfg['software']['enabled'] = false;
        }

        return (string) json_encode($cfg);
    }

    public function deletePlan(Request $request, int $id): JsonResponse
    {
        $this->admin($request);
        if (DB::table(BillingModule::T_SERVICES)->where('plan_id', $id)->whereIn('status', ['active', 'suspended', 'pending'])->exists()) {
            return $this->fail('Customers still have this plan. Hide it instead, so nobody can order it anymore.');
        }
        DB::table(BillingModule::T_PLANS)->where('id', $id)->delete();

        return new JsonResponse(['deleted' => true]);
    }

    /* ------------------------------------------------------------------ coupons */

    /** @return array<string, mixed> */
    private function coupon(object $c): array
    {
        return [
            'id' => (int) $c->id,
            'code' => (string) $c->code,
            'type' => (string) $c->type,
            'value' => (int) $c->value,
            'recurring' => (bool) $c->recurring,
            'max_uses' => (int) $c->max_uses,
            'uses' => (int) $c->uses,
            'once_per_user' => (bool) $c->once_per_user,
            'plans' => BillingModule::idList((string) $c->plans),
            'expires_at' => $c->expires_at ? CarbonImmutable::parse((string) $c->expires_at)->toDateString() : null,
            'active' => (bool) $c->active,
        ];
    }

    public function saveCoupon(Request $request): JsonResponse
    {
        $this->admin($request);
        $data = $request->validate([
            'id' => ['nullable', 'integer'],
            'code' => ['required', 'string', 'min:2', 'max:40', 'regex:/^[A-Za-z0-9_-]+$/'],
            'type' => ['required', 'in:percent,fixed'],
            'value' => ['required', 'integer', 'min:1', 'max:100000000'],
            'recurring' => ['boolean'],
            'max_uses' => ['nullable', 'integer', 'min:0', 'max:1000000'],
            'once_per_user' => ['boolean'],
            'plans' => ['nullable', 'array'],
            'plans.*' => ['integer'],
            'expires_at' => ['nullable', 'date'],
            'active' => ['boolean'],
        ]);
        if ($data['type'] === 'percent' && $data['value'] > 100) {
            return $this->fail('A percent coupon can be at most 100%.');
        }
        $code = strtoupper($data['code']);
        $clash = DB::table(BillingModule::T_COUPONS)->where('code', $code)->when(! empty($data['id']), fn ($q) => $q->where('id', '!=', $data['id']))->exists();
        if ($clash) {
            return $this->fail('A coupon with this code already exists.');
        }
        $row = [
            'code' => $code,
            'type' => $data['type'],
            'value' => (int) $data['value'],
            'recurring' => (bool) ($data['recurring'] ?? false),
            'max_uses' => (int) ($data['max_uses'] ?? 0),
            'once_per_user' => (bool) ($data['once_per_user'] ?? true),
            'plans' => implode(',', array_map('intval', (array) ($data['plans'] ?? []))),
            'expires_at' => ! empty($data['expires_at']) ? CarbonImmutable::parse($data['expires_at'])->endOfDay() : null,
            'active' => (bool) ($data['active'] ?? true),
            'updated_at' => now(),
        ];
        if (! empty($data['id'])) {
            DB::table(BillingModule::T_COUPONS)->where('id', $data['id'])->update($row);
            $id = (int) $data['id'];
        } else {
            $id = (int) DB::table(BillingModule::T_COUPONS)->insertGetId($row + ['created_at' => now()]);
        }

        return new JsonResponse(['id' => $id]);
    }

    public function deleteCoupon(Request $request, int $id): JsonResponse
    {
        $this->admin($request);
        DB::table(BillingModule::T_COUPONS)->where('id', $id)->delete();

        return new JsonResponse(['deleted' => true]);
    }

    /* ------------------------------------------------------------------ services & invoices */

    public function services(Request $request): JsonResponse
    {
        $this->admin($request);
        $q = DB::table(BillingModule::T_SERVICES . ' as s')->leftJoin('users as u', 'u.id', '=', 's.user_id')->select('s.*');
        $status = (string) $request->query('status', '');
        if ($status === 'failed') {
            $q->where('s.status', 'pending')->whereNotNull('s.provision_error');
        } elseif ($status !== '' && $status !== 'all') {
            $q->where('s.status', $status);
        }
        $search = trim((string) $request->query('q', ''));
        if ($search !== '') {
            $q->where(function ($w) use ($search): void {
                $w->where('s.name', 'like', '%' . $search . '%')->orWhere('u.email', 'like', '%' . $search . '%')->orWhere('u.username', 'like', '%' . $search . '%');
                if (ctype_digit($search)) {
                    $w->orWhere('s.id', (int) $search);
                }
            });
        }
        $page = max(1, (int) $request->query('page', 1));
        $total = (clone $q)->count();
        $rows = $q->orderByDesc('s.id')->forPage($page, 25)->get();

        return new JsonResponse([
            'total' => $total,
            'pages' => max(1, (int) ceil($total / 25)),
            'services' => $rows->map(fn ($s): array => $this->bm->formatService($s, true))->all(),
        ]);
    }

    public function serviceAction(Request $request, int $id): JsonResponse
    {
        $this->admin($request);
        $s = DB::table(BillingModule::T_SERVICES)->find($id);
        abort_if($s === null, 404, 'Service not found.');
        $action = (string) $request->input('action');
        try {
            switch ($action) {
                case 'suspend':
                    $this->bm->suspend($s, true);
                    break;
                case 'unsuspend':
                    $this->bm->unsuspend($s);
                    break;
                case 'terminate':
                    $this->bm->terminate($s, 'terminated');
                    break;
                case 'provision':
                    DB::table(BillingModule::T_SERVICES)->where('id', $id)->update(['provision_tries' => 0]);
                    if (! $this->bm->provision($id)) {
                        $err = DB::table(BillingModule::T_SERVICES)->where('id', $id)->value('provision_error');

                        return $this->fail((string) ($err ?: 'The server could not be created.'));
                    }
                    break;
                case 'due':
                    $date = CarbonImmutable::parse((string) $request->input('date'));
                    DB::table(BillingModule::T_SERVICES)->where('id', $id)->update(['next_due_at' => $date->setTime(12, 0), 'updated_at' => now()]);
                    break;
                case 'cancel':
                    DB::table(BillingModule::T_SERVICES)->where('id', $id)->update(['cancel_at_end' => ! $s->cancel_at_end, 'updated_at' => now()]);
                    break;
                case 'invoice':
                    $invoice = $this->bm->renewalInvoice($s);
                    if ($invoice === null) {
                        return $this->fail('No renewal invoice can be made for this service.');
                    }
                    break;
                default:
                    return $this->fail('Unknown action.');
            }
        } catch (BillingException $e) {
            return $this->fail($e->getMessage());
        } catch (Throwable $e) {
            report($e);

            return $this->fail('The action failed: ' . mb_substr($e->getMessage(), 0, 200), 500);
        }

        return new JsonResponse(['service' => $this->bm->formatService(DB::table(BillingModule::T_SERVICES)->find($id), true)]);
    }

    public function invoices(Request $request): JsonResponse
    {
        $this->admin($request);
        $q = DB::table(BillingModule::T_INVOICES . ' as i')->leftJoin('users as u', 'u.id', '=', 'i.user_id')->select('i.*');
        $status = (string) $request->query('status', '');
        if ($status !== '' && $status !== 'all') {
            $q->where('i.status', $status);
        }
        $search = trim((string) $request->query('q', ''));
        if ($search !== '') {
            $q->where(function ($w) use ($search): void {
                $w->where('i.description', 'like', '%' . $search . '%')->orWhere('u.email', 'like', '%' . $search . '%')->orWhere('u.username', 'like', '%' . $search . '%')
                    ->orWhere('i.gateway_ref', $search);
                $num = ltrim(preg_replace('/^INV-?/i', '', $search) ?? '', '0');
                if ($num !== '' && ctype_digit($num)) {
                    $w->orWhere('i.id', (int) $num);
                }
            });
        }
        $page = max(1, (int) $request->query('page', 1));
        $total = (clone $q)->count();
        $rows = $q->orderByDesc('i.id')->forPage($page, 25)->get();

        return new JsonResponse([
            'total' => $total,
            'pages' => max(1, (int) ceil($total / 25)),
            'invoices' => $rows->map(fn ($i): array => $this->bm->formatInvoice($i, true))->all(),
        ]);
    }

    public function invoiceAction(Request $request, int $id): JsonResponse
    {
        $this->admin($request);
        $i = DB::table(BillingModule::T_INVOICES)->find($id);
        abort_if($i === null, 404, 'Invoice not found.');
        $action = (string) $request->input('action');
        $note = mb_substr(trim((string) $request->input('note', '')), 0, 200);
        if ($action === 'paid') {
            if ($i->status !== 'unpaid') {
                return $this->fail('Only unpaid invoices can be marked as paid.');
            }
            $this->bm->markPaid($id, 'manual', 'admin-' . $request->user()->id, $note !== '' ? $note : 'Marked as paid by an administrator');
        } elseif ($action === 'cancel') {
            if ($i->status !== 'unpaid') {
                return $this->fail('Only unpaid invoices can be cancelled.');
            }
            $this->bm->cancelInvoice($i, $note !== '' ? $note : 'Cancelled by an administrator');
        } elseif ($action === 'refunded') {
            if ($i->status !== 'paid') {
                return $this->fail('Only paid invoices can be marked as refunded.');
            }
            DB::table(BillingModule::T_INVOICES)->where('id', $id)->update(['status' => 'refunded', 'note' => $note !== '' ? $note : 'Refunded', 'updated_at' => now()]);
            $this->afterUnpaid($i);
            if ($i->type === 'topup') {
                BillingWallet::revertTopup($i);
            }
        } elseif ($action === 'status') {
            $error = $this->changeStatus($i, (string) $request->input('status'), $note, (int) $request->user()->id);
            if ($error !== null) {
                return $this->fail($error);
            }
        } else {
            return $this->fail('Unknown action.');
        }

        return new JsonResponse(['invoice' => $this->bm->formatInvoice(DB::table(BillingModule::T_INVOICES)->find($id), true)]);
    }

    /**
     * Admin sets any status on any invoice. Returns an error text or null.
     *
     *   → paid       (from unpaid / cancelled) like a real payment: a new order creates its server, a renewal moves the
     *                due date and unsuspends the service. From refunded it only re-marks the invoice.
     *   → cancelled  (from unpaid) cancels the order too; from paid / refunded it only changes the invoice.
     *   → unpaid     (from cancelled / paid / refunded) re-opens the invoice. The paid time is cleared. A server that
     *                already exists is NOT touched: an overdue unpaid renewal is suspended / deleted by the scheduler.
     *   → refunded   (from paid) only marks the invoice.
     */
    private function changeStatus(object $i, string $to, string $note, int $adminId): ?string
    {
        $from = (string) $i->status;
        if (! in_array($to, ['unpaid', 'paid', 'cancelled', 'refunded'], true)) {
            return 'Unknown status.';
        }
        if ($from === $to) {
            return 'The invoice already has this status.';
        }
        $id = (int) $i->id;
        $table = BillingModule::T_INVOICES;

        if ($to === 'paid') {
            if ($from === 'refunded') {
                DB::table($table)->where('id', $id)->update(['status' => 'paid', 'note' => $note !== '' ? $note : 'Set to paid by an administrator', 'updated_at' => now()]);
                if ($i->type === 'topup') {
                    BillingWallet::applyTopup($i);
                }

                return null;
            }
            if ($from === 'cancelled') {
                // markPaid() only takes unpaid invoices: re-open first.
                DB::table($table)->where('id', $id)->update(['status' => 'unpaid', 'updated_at' => now()]);
            }
            if (! $this->bm->markPaid($id, 'manual', 'admin-' . $adminId, $note !== '' ? $note : 'Marked as paid by an administrator')) {
                return 'Could not mark the invoice as paid.';
            }

            return null;
        }

        if ($to === 'cancelled') {
            if ($from === 'unpaid') {
                $this->bm->cancelInvoice($i, $note !== '' ? $note : 'Cancelled by an administrator');
            } else {
                DB::table($table)->where('id', $id)->update(['status' => 'cancelled', 'note' => $note !== '' ? $note : 'Cancelled by an administrator', 'updated_at' => now()]);
                if ($i->type === 'topup' && $from === 'paid') {
                    BillingWallet::revertTopup($i);
                }
                if ($from === 'paid') {
                    $this->afterUnpaid($i);
                }
            }

            return null;
        }

        if ($to === 'refunded') {
            if ($from !== 'paid') {
                return 'Only paid invoices can be marked as refunded.';
            }
            DB::table($table)->where('id', $id)->update(['status' => 'refunded', 'note' => $note !== '' ? $note : 'Refunded', 'updated_at' => now()]);
            // A refunded balance top-up leaves the customer's balance again.
            if ($i->type === 'topup') {
                BillingWallet::revertTopup($i);
            }
            $this->afterUnpaid($i);

            return null;
        }

        // → unpaid
        DB::table($table)->where('id', $id)->update([
            'status' => 'unpaid',
            'paid_at' => null,
            'note' => $note !== '' ? $note : 'Re-opened by an administrator',
            'reminded' => false,
            'updated_at' => now(),
        ]);
        if ($i->type === 'topup' && $from === 'paid') {
            BillingWallet::revertTopup($i);
        }
        if ($from === 'paid') {
            $this->afterUnpaid($i);
        }
        // A first invoice whose order was cancelled: the order comes back (no server yet).
        if ($from === 'cancelled' && $i->type === 'new' && $i->service_id) {
            DB::table(BillingModule::T_SERVICES)->where('id', $i->service_id)->where('status', 'cancelled')->whereNull('server_id')
                ->update(['status' => 'pending', 'updated_at' => now()]);
        }

        return null;
    }

    /**
     * 1.68.0: a paid invoice is not paid anymore (refunded, cancelled, re-opened): money paid from the balance
     * goes back onto it, and the referral reward of the invoice is cancelled (or taken back).
     */
    private function afterUnpaid(object $i): void
    {
        BillingWallet::revertBalancePayment($i);
        BillingReferrals::reverse($i);
    }

    /** Admin -> Billing Module -> Referrals. */
    public function referrals(Request $request): JsonResponse
    {
        $this->admin($request);
        abort_unless(BillingReferrals::ensureTables() && BillingWallet::ensureTables(), 503, 'The referral tables could not be created. Run "php artisan migrate --force".');

        return new JsonResponse(BillingReferrals::adminOverview() + ['enabled' => BillingReferrals::enabled(), 'currency' => $this->bm->currency()]);
    }

    public function cancelReward(Request $request, int $id): JsonResponse
    {
        $this->admin($request);
        if (! BillingReferrals::cancelReward($id)) {
            return $this->fail('This reward is already cancelled.');
        }

        return new JsonResponse(['cancelled' => true]);
    }

    /* ------------------------------------------------------------------ settings */

    /** @return array<string, array<string, mixed>> */
    private function fields(): array
    {
        // 1.8.47: the billing address switches of the sign up form are set here too (Billing → Settings → Customer details).
        return array_filter(NexoraSchema::fields(), fn (string $k): bool => str_starts_with($k, 'bm_') || $k === 'register_address' || $k === 'register_company', ARRAY_FILTER_USE_KEY);
    }

    public function settings(Request $request): JsonResponse
    {
        $this->admin($request);
        $values = [];
        foreach ($this->fields() as $key => $field) {
            $v = $this->settings->get($key, (string) ($field['default'] ?? ''));
            $values[$key] = str_ends_with($key, '_client_secret') && $v !== '' ? NexoraSettings::MASK : $v;
        }

        $gw = BillingModule::make()->gateways();

        return new JsonResponse([
            'values' => $values,
            // 1.8.24: every Stripe payment method the admin can pick, and the ones on in the Stripe Dashboard.
            'stripe_methods' => \Pterodactyl\Nexora\BillingGateways::STRIPE_METHODS,
            'stripe_dashboard' => $gw->stripeMethods() === null ? $gw->stripeShownMethods() : null,
            'webhooks' => [
                'stripe' => rtrim((string) config('app.url'), '/') . '/nexora/billing/webhook/stripe',
                'paypal' => rtrim((string) config('app.url'), '/') . '/nexora/billing/ipn/paypal',
                'paddle' => rtrim((string) config('app.url'), '/') . '/nexora/billing/webhook/paddle',
                'paddle_checkout' => rtrim((string) config('app.url'), '/') . '/nexora/billing/paddle',
                'tebex' => rtrim((string) config('app.url'), '/') . '/nexora/billing/webhook/tebex',
            ],
        ]);
    }

    public function saveSettings(Request $request): JsonResponse
    {
        $this->admin($request);
        $values = array_intersect_key((array) $request->input('values', []), $this->fields());
        $this->settings->save($values);

        return new JsonResponse(['saved' => true, 'gateways' => array_keys(BillingModule::make()->gateways()->available())]);
    }

    /** 1.8.24: registers the panel's domain at Stripe for Apple Pay / Google Pay / Link. */
    public function stripeDomain(Request $request): JsonResponse
    {
        $this->admin($request);
        try {
            return new JsonResponse(BillingModule::make()->gateways()->stripeRegisterDomain());
        } catch (\Pterodactyl\Nexora\BillingException $e) {
            return new JsonResponse(['message' => $e->getMessage()], 422);
        }
    }

    public function test(Request $request): JsonResponse
    {
        $this->admin($request);

        return new JsonResponse(['results' => BillingModule::make()->gateways()->test()]);
    }

    /* ------------------------------------------------------------------ helpers */

    private function cleanImage(string $url): string
    {
        $url = trim($url);
        if ($url === '' || preg_match('#^/nexora/uploads/[A-Za-z0-9._-]+$#', $url) || preg_match('#^https?://[^\s"\'<>()]+$#i', $url)) {
            return mb_substr($url, 0, 500);
        }

        return '';
    }
}
