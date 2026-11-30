<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:56f7655e4e
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Pterodactyl\Nexora\Billing;
use Pterodactyl\Nexora\BillingModule;
use Pterodactyl\Nexora\BillingNotLinked;
use Pterodactyl\Nexora\NexoraSettings;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;
use Throwable;

/**
 * Billing addon: the plan, status, next due date and unpaid invoices of the service a
 * server was created from, shown on the server Overview.
 *   GET  /nexora/api/servers/{server}/billing
 *   POST /nexora/api/servers/{server}/billing/link   (admins: link to a service id by hand)
 */
class BillingController extends Controller
{
    public function __construct(private NexoraSettings $settings) {}

    public function show(Request $request, string $server): JsonResponse
    {
        [$model, $user] = $this->resolve($request, $server);
        $admin = (bool) $user->root_admin;

        // Servers bought with the Billing Module (Theme Editor → Addons → Billing Module).
        $own = $this->moduleService($model);
        if ($own !== null) {
            return new JsonResponse($own + ['admin' => $admin, 'external_id' => $admin ? (string) ($model->external_id ?? '') : '']);
        }
        abort_unless($this->settings->bool('billing_enabled'), 404, 'This server has no billing plan.');

        $base = ['enabled' => true, 'admin' => $admin, 'provider' => $this->settings->get('billing_provider', 'paymenter'), 'name' => $this->providerName()];

        $override = $this->override($model);
        $billing = null;
        try {
            $billing = $this->client();
        } catch (Throwable $e) {
            return new JsonResponse($base + ['connected' => false, 'reason' => 'setup', 'message' => $admin ? $e->getMessage() : '', 'external_id' => $admin ? (string) $model->external_id : '']);
        }

        $ref = $override !== '' ? $override : $billing->serviceId((string) ($model->external_id ?? ''));
        if ($ref === '') {
            return new JsonResponse($base + [
                'connected' => false,
                'reason' => 'not_linked',
                'message' => $admin ? 'This server has no billing service id. Its External ID is ' . (($model->external_id ?? '') !== '' ? '"' . $model->external_id . '"' : 'empty') . '.' : '',
                'external_id' => $admin ? (string) ($model->external_id ?? '') : '',
            ]);
        }

        $owner = User::query()->find($model->owner_id);
        $key = 'nexora:billing:' . md5(json_encode([$this->settings->get('billing_provider'), $this->settings->get('billing_url'), $ref]));
        try {
            $data = Cache::remember($key, now()->addSeconds(max(30, (int) $this->settings->get('billing_cache', '120'))), fn (): array => $billing->lookup($ref, [
                'uuid' => (string) $model->uuid,
                'short' => (string) $model->uuidShort,
                'id' => (int) $model->id,
                'email' => (string) ($owner->email ?? ''),
            ]));
        } catch (BillingNotLinked $e) {
            return new JsonResponse($base + ['connected' => false, 'reason' => 'not_found', 'message' => $admin ? $e->getMessage() : '', 'external_id' => $admin ? (string) ($model->external_id ?? '') : '']);
        } catch (Throwable $e) {
            report($e);

            return new JsonResponse($base + ['connected' => false, 'reason' => 'error', 'message' => $admin ? mb_substr($e->getMessage(), 0, 300) : '', 'external_id' => $admin ? (string) ($model->external_id ?? '') : '']);
        }

        // A service of another customer must never be shown (wrong external id / reused ids).
        if ($this->settings->bool('billing_verify_email') && $override === '' && $data['email'] !== '' && $owner !== null
            && strcasecmp(trim((string) $data['email']), trim((string) $owner->email)) !== 0) {
            return new JsonResponse($base + [
                'connected' => false,
                'reason' => 'mismatch',
                'message' => $admin ? 'Service #' . $ref . ' belongs to another e-mail address than the server owner.' : '',
                'external_id' => $admin ? (string) ($model->external_id ?? '') : '',
            ]);
        }
        unset($data['email']);
        if (! $this->settings->bool('billing_show_invoices')) {
            $data['invoices'] = [];
        }

        return new JsonResponse($base + [
            'connected' => true,
            'linked_by' => $override !== '' ? 'admin' : 'external_id',
            'external_id' => $admin ? (string) ($model->external_id ?? '') : '',
            'service' => $data,
        ]);
    }

    public function link(Request $request, string $server): JsonResponse
    {
        abort_unless($this->settings->bool('billing_enabled'), 404, 'Billing is not enabled.');
        [$model, $user] = $this->resolve($request, $server);
        abort_unless($user->root_admin, 403, 'Only administrators can link servers to billing.');
        $service = trim((string) $request->input('service', ''));
        abort_unless($service === '' || preg_match('/^[A-Za-z0-9._:-]{1,64}$/', $service), 422, 'Enter a valid service id.');

        $table = DB::table('nexora_server_billing');
        if ($service === '') {
            $table->where('server_id', $model->id)->delete();
        } else {
            $table->updateOrInsert(['server_id' => $model->id], ['service' => $service, 'updated_at' => now(), 'created_at' => now()]);
        }

        return new JsonResponse(['service' => $service]);
    }

    // ------------------------------------------------------------------ helpers

    /** @return array{0: Server, 1: User} */
    private function resolve(Request $request, string $identifier): array
    {
        abort_unless($this->settings->bool('billing_enabled') || $this->settings->bool('bm_enabled'), 404, 'Billing is not enabled.');
        /** @var User $user */
        $user = $request->user();
        /** @var Server|null $server */
        $server = Server::query()->where('uuidShort', $identifier)->orWhere('uuid', $identifier)->first();
        abort_if($server === null, 404, 'Server not found.');

        $owner = (int) $server->owner_id === (int) $user->id;
        if (! $owner && ! $user->root_admin) {
            $permissions = DashboardController::permissionsFor((int) $user->id, (int) $server->id);
            abort_if($permissions === null, 404, 'Server not found.');
            abort_unless($this->settings->bool('billing_subusers'), 403, 'Only the owner of the server can see its billing.');
        }

        return [$server, $user];
    }

    /**
     * The Billing Module service of a server, in the format of the Billing card, or null.
     *
     * @return array<string, mixed>|null
     */
    private function moduleService(Server $server): ?array
    {
        if (! $this->settings->bool('bm_enabled') || ! BillingModule::ready()) {
            return null;
        }
        $s = DB::table(BillingModule::T_SERVICES)->where('server_id', $server->id)->whereIn('status', ['active', 'suspended', 'pending'])->orderByDesc('id')->first();
        if ($s === null) {
            return null;
        }
        $bm = BillingModule::make();
        $info = $bm->formatService($s);
        $invoices = DB::table(BillingModule::T_INVOICES)->where('service_id', $s->id)->where('status', 'unpaid')->orderBy('id')->limit(5)->get();
        $currency = $bm->currency();
        $zero = in_array($currency, BillingModule::ZERO_DECIMAL, true);

        return [
            'enabled' => true,
            'provider' => 'nexora',
            'name' => $bm->title(),
            'connected' => true,
            'linked_by' => 'external_id',
            'service' => [
                'provider' => 'nexora',
                'service_id' => (string) $s->id,
                'plan' => (string) ($info['plan']['name'] ?? $s->name),
                'group' => (string) $info['category'],
                'status' => $s->status === 'active' && $invoices->isNotEmpty() && $s->next_due_at && now()->gt($s->next_due_at) ? 'overdue' : (string) $s->status,
                'price' => $s->cycle === 'onetime' ? null : round((int) $s->price / 100, $zero ? 0 : 2),
                'currency' => $currency,
                'cycle' => BillingModule::cycleLabel((string) $s->cycle),
                'next_due' => (string) ($info['next_due_at'] ?? ''),
                'created' => (string) ($info['created_at'] ?? ''),
                'manage_url' => '/?billing=plans',
                'upgrade_url' => '',
                'pay_url' => $invoices->isNotEmpty() ? '/?billing=invoices&invoice=' . $invoices->first()->id : '',
                'invoices' => $invoices->map(fn ($i): array => [
                    'id' => (string) $i->id,
                    'number' => BillingModule::invoiceNumber((int) $i->id),
                    'status' => 'unpaid',
                    'total' => round((int) $i->total / 100, 2),
                    'currency' => (string) $i->currency,
                    'due' => $i->due_at ? \Carbon\CarbonImmutable::parse((string) $i->due_at)->toIso8601String() : '',
                    'url' => '/?billing=invoices&invoice=' . $i->id,
                ])->all(),
                'unpaid' => $invoices->count(),
            ],
        ];
    }

    private function client(): Billing
    {
        return new Billing(
            $this->settings->get('billing_provider', 'paymenter'),
            $this->settings->get('billing_url'),
            $this->settings->get('billing_identifier'),
            $this->settings->get('billing_client_secret'),
            $this->settings->get('billing_custom_url'),
        );
    }

    private function override(Server $server): string
    {
        try {
            return (string) (DB::table('nexora_server_billing')->where('server_id', $server->id)->value('service') ?? '');
        } catch (Throwable) {
            return '';
        }
    }

    private function providerName(): string
    {
        $name = trim($this->settings->get('billing_name'));
        if ($name !== '') {
            return mb_substr($name, 0, 40);
        }

        return match ($this->settings->get('billing_provider', 'paymenter')) {
            'whmcs' => 'WHMCS',
            'blesta' => 'Blesta',
            'custom' => 'Billing',
            default => 'Paymenter',
        };
    }
}
