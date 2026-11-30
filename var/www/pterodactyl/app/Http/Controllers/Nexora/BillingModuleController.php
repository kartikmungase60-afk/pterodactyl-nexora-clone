<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:eae4776c40
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Pterodactyl\Nexora\BillingException;
use Pterodactyl\Nexora\BillingModule;
use Pterodactyl\Nexora\BillingProfile;
use Pterodactyl\Nexora\BillingReferrals;
use Pterodactyl\Nexora\BillingWallet;
use Pterodactyl\Nexora\Demo;
use Pterodactyl\Nexora\InvoicePdf;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Models\User;
use Throwable;

/**
 * Billing Module addon, the user side (sidebar → Billing):
 *   /?billing=games      categories → plans → period + location → checkout
 *   /?billing=plans      My Plans (services)
 *   /?billing=invoices   Invoices, pay with Stripe / PayPal
 *   /?billing=dashboard  the customer's overview: services, balance (top-up), Customer PIN, shortcuts
 */
class BillingModuleController extends Controller
{
    public function __construct(private BillingModule $bm) {}

    private function enabled(): void
    {
        abort_unless($this->bm->enabled() && BillingModule::ready(), 404, 'The Billing Module is not enabled.');
        BillingWallet::ensureTables();
    }

    private function me(Request $request): User
    {
        /** @var User $user */
        $user = $request->user();

        return $user;
    }

    /**
     * Who pays: Tebex needs the customer's username and IP address for the basket (fraud checks).
     *
     * @return array{username: string, ip: string}
     */
    private function payer(Request $request): array
    {
        return ['username' => (string) $this->me($request)->username, 'ip' => (string) $request->ip()];
    }

    private function fail(string $message, int $status = 422): JsonResponse
    {
        return new JsonResponse(['errors' => [['code' => 'BillingException', 'status' => (string) $status, 'detail' => $message]], 'message' => $message], $status);
    }

    /**
     * The payment methods for the checkout, with a flag for the ones that are in test mode.
     *
     * @param array<string, string> $gateways
     * @return array<int, array<string, mixed>>
     */
    private function gatewayLogo(string $id): string
    {
        $own = trim((string) $this->bm->settings()->get('bm_logo_' . $id, ''));
        if ($own !== '' && preg_match('#^(/nexora/uploads/[A-Za-z0-9._-]+|https://[^\s"\'<>()]+)$#i', $own)) {
            return mb_substr($own, 0, 500);
        }

        return match ($id) {
            'stripe' => '/nexora/pay/stripe.webp',
            'paypal' => '/nexora/pay/paypal.webp',
            default => '',
        };
    }

    private function gatewayList(array $gateways, ?User $user = null): array
    {
        $gw = $this->bm->gateways();
        $modes = $gw->modes();
        $list = array_map(fn (string $k, string $v): array => [
            'id' => $k,
            'label' => $v,
            'test' => (bool) ($modes[$k] ?? false),
            // Card form inside the panel instead of a redirect to Stripe.
            'embedded' => $k === 'stripe' && $gw->stripeEmbedded(),
            // 1.8.24: the Stripe methods the customer can pick from (shown as small badges).
            'methods' => $k === 'stripe' ? $gw->stripeShownMethods() : [],
            // 1.8.25: the official logo shown at checkout (own upload, or the one that comes with the theme).
            'logo' => $this->gatewayLogo($k),
        ], array_keys($gateways), $gateways);
        // Demo checkout: only while no real payment method is set up. Nothing is charged or saved.
        if ($list === [] && $gw->demoEnabled()) {
            $list[] = ['id' => 'demo', 'label' => 'Card (Demo)', 'test' => true, 'embedded' => false, 'demo' => true];
        }
        // 1.68.0: the account balance (top-ups and referral rewards) pays invoices too.
        if ($user !== null && BillingWallet::payEnabled($this->bm) && ! Demo::isDemoAccount($user)) {
            $balance = BillingWallet::balance((int) $user->id);
            if ($balance > 0) {
                $list[] = ['id' => 'balance', 'label' => 'Account balance', 'test' => false, 'embedded' => false, 'balance' => $balance];
            }
        }

        return $list;
    }

    /** Everything the Games page needs. */
    public function catalog(Request $request): JsonResponse
    {
        $this->enabled();
        $gateways = $this->bm->gateways()->available();

        return new JsonResponse([
            'title' => $this->bm->title(),
            'intro' => mb_substr($this->bm->settings()->get('bm_intro'), 0, 300),
            'currency' => $this->bm->currency(),
            'terms' => preg_match('#^https?://#i', $this->bm->settings()->get('bm_terms_url')) ? $this->bm->settings()->get('bm_terms_url') : '',
            'gateways' => $this->gatewayList($gateways, $this->me($request)),
            'cycles' => array_map(fn (array $c): string => $c[0], BillingModule::CYCLES),
            'categories' => $this->bm->catalog(),
            'referral' => BillingReferrals::discountFor((int) $this->me($request)->id),
            'demo' => Demo::isDemoAccount($this->me($request)),
        ]);
    }

    public function locations(Request $request, int $plan): JsonResponse
    {
        $this->enabled();
        $row = DB::table(BillingModule::T_PLANS)->where('id', $plan)->where('visible', true)->first();
        abort_if($row === null, 404, 'This plan is not available.');

        return new JsonResponse(['locations' => $this->bm->locations($row)]);
    }

    public function quote(Request $request): JsonResponse
    {
        $this->enabled();
        $plan = DB::table(BillingModule::T_PLANS)->where('id', (int) $request->input('plan'))->where('visible', true)->first();
        abort_if($plan === null, 404, 'This plan is not available.');
        try {
            $sel = $this->bm->resolveOptions($plan, $request->input('options', []));
            $q = $this->bm->quote($plan, (string) $request->input('cycle', ''), (string) $request->input('coupon', ''), (int) $this->me($request)->id, $sel);
        } catch (BillingException $e) {
            return $this->fail($e->getMessage());
        }

        $eff = $q['effective'];

        return new JsonResponse([
            'base' => $q['base'],
            'addons' => $q['addons'],
            'lines' => $q['lines'],
            'effective' => ['memory' => (int) $eff->memory, 'disk' => (int) $eff->disk, 'cpu' => (int) $eff->cpu, 'backups' => (int) $eff->backups, 'databases' => (int) $eff->databases, 'egg' => (int) $eff->egg_id],
            'price' => $q['price'],
            'setup' => $q['setup'],
            'subtotal' => $q['subtotal'],
            'discount' => $q['discount'],
            'total' => $q['total'],
            'recurring' => $q['recurring'],
            'coupon' => $q['coupon'] ? ['code' => $q['coupon']->code, 'type' => $q['coupon']->type, 'value' => (int) $q['coupon']->value, 'recurring' => (bool) $q['coupon']->recurring] : null,
            'coupon_error' => $q['coupon_error'],
            'referral' => (int) ($q['referral'] ?? 0),
        ]);
    }

    public function order(Request $request): JsonResponse
    {
        $this->enabled();
        $user = $this->me($request);
        if (Demo::isDemoAccount($user)) {
            return $this->fail('The demo account can not order servers.', 403);
        }
        if (! \Pterodactyl\Nexora\Roles::can($user, 'billing.order')) {
            return $this->fail('Your role can not order servers. Contact the support team.', 403);
        }
        // 1.8.47: "Billing Address Before Ordering": the checkout asks for it and sends the order again.
        if (BillingProfile::requiredForOrders($this->bm->settings())) {
            $profile = BillingProfile::get((int) $user->id);
            if (! BillingProfile::complete($profile['address'], $profile['country'])) {
                return new JsonResponse([
                    'errors' => [['code' => 'BillingProfileRequired', 'status' => '422', 'detail' => 'Please add your billing address first.']],
                    'message' => 'Please add your billing address first.',
                    'profile_required' => true,
                ], 422);
            }
        }
        $data = $request->validate([
            'plan' => ['required', 'integer'],
            'cycle' => ['required', 'string', 'in:' . implode(',', array_keys(BillingModule::CYCLES))],
            'location' => ['required', 'integer'],
            'name' => ['required', 'string', 'min:2', 'max:40', 'regex:/^[\pL\pN][\pL\pN _.\'()&!-]*$/u'],
            'coupon' => ['nullable', 'string', 'max:40'],
            'options' => ['nullable', 'array'],
            'gateway' => ['nullable', 'string', 'in:stripe,paypal,paddle,tebex,balance'],
            'embedded' => ['nullable', 'boolean'],
        ]);
        try {
            $order = $this->bm->order($user, $data);
            $redirect = null;
            $embedded = ($data['gateway'] ?? '') === 'stripe' && (bool) ($data['embedded'] ?? false) && $this->bm->gateways()->stripeEmbedded();
            if ($embedded) {
                // The card form opens in the panel: the order stays open until it is paid there.
                return new JsonResponse($order + ['redirect' => null, 'embedded' => true]);
            }
            if ($order['total'] > 0 && ($data['gateway'] ?? '') === 'balance') {
                // Paid from the balance right away; when it is too low the order stays open on Invoices.
                $invoice = DB::table(BillingModule::T_INVOICES)->find($order['invoice']);
                try {
                    BillingWallet::payInvoice($this->bm, $invoice, (int) $user->id);
                } catch (BillingException $e) {
                    return new JsonResponse($order + ['redirect' => null, 'message' => $e->getMessage()]);
                }

                return new JsonResponse($order + ['redirect' => null, 'paid' => true]);
            }
            if ($order['total'] > 0 && ! empty($data['gateway'])) {
                $invoice = DB::table(BillingModule::T_INVOICES)->find($order['invoice']);
                try {
                    $redirect = $this->bm->gateways()->start($invoice, (string) $data['gateway'], (string) $user->email, $this->payer($request));
                } catch (BillingException $e) {
                    // The order stays; the user can pay it from Invoices.
                    return new JsonResponse($order + ['redirect' => null, 'message' => $e->getMessage()]);
                }
            }

            return new JsonResponse($order + ['redirect' => $redirect]);
        } catch (BillingException $e) {
            return $this->fail($e->getMessage());
        }
    }

    /** GET /profile: the customer's billing details (Client Area → Billing details, the checkout). */
    public function profile(Request $request): JsonResponse
    {
        $this->enabled();
        $user = $this->me($request);
        $p = BillingProfile::get((int) $user->id);

        return new JsonResponse([
            'country' => $p['country'],
            'address' => $p['address'],
            'complete' => BillingProfile::complete($p['address'], $p['country']),
            'required' => BillingProfile::requiredForOrders($this->bm->settings()),
            'company' => BillingProfile::companyFields($this->bm->settings()),
            'name' => trim(($user->name_first ?? '') . ' ' . ($user->name_last ?? '')),
        ]);
    }

    /** POST /profile: saves them. Street, city and postal code are required once anything is entered. */
    public function saveProfile(Request $request): JsonResponse
    {
        $this->enabled();
        $user = $this->me($request);
        if (Demo::isDemoAccount($user)) {
            return $this->fail('The demo account can not change billing details.', 403);
        }
        $data = $request->validate(BillingProfile::rules(true) + ['country' => ['required', 'string', 'size:2']], BillingProfile::messages() + ['country.required' => 'Please select your country.']);
        BillingProfile::save((int) $user->id, (string) $data['country'], $data);

        return $this->profile($request);
    }

    /**
     * Everything the Dashboard tab shows: the counters, the balance, the customer's details with the
     * Customer PIN, and the running services with the date until they are paid.
     */
    public function overview(Request $request): JsonResponse
    {
        $this->enabled();
        $user = $this->me($request);
        $customer = BillingWallet::customer((int) $user->id);
        $services = DB::table(BillingModule::T_SERVICES)->where('user_id', $user->id)
            ->whereIn('status', ['active', 'suspended', 'pending'])->orderByDesc('id')->limit(200)->get();
        $rank = ['suspended' => 0, 'active' => 1, 'pending' => 2];
        $services = $services->sortBy(fn ($s): int => $rank[$s->status] ?? 9)->values();

        $tickets = Schema::hasTable('nexora_tickets') ? (int) DB::table('nexora_tickets')->where('user_id', $user->id)->count() : 0;
        $openTickets = Schema::hasTable('nexora_tickets') ? (int) DB::table('nexora_tickets')->where('user_id', $user->id)->where('status', '!=', 'closed')->count() : 0;
        $invoices = DB::table(BillingModule::T_INVOICES)->where('user_id', $user->id);
        $limits = BillingWallet::limits($this->bm);
        $gateways = $this->bm->gateways()->available();

        return new JsonResponse([
            'title' => $this->bm->title(),
            'currency' => $this->bm->currency(),
            'terminate_days' => $this->bm->terminateDays(),
            'client' => [
                'name' => trim(($user->name_first ?? '') . ' ' . ($user->name_last ?? '')),
                'username' => (string) $user->username,
                'email' => (string) $user->email,
                'joined' => $user->created_at ? CarbonImmutable::parse((string) $user->created_at)->toIso8601String() : null,
                'pin' => (string) $customer->pin,
            ],
            'stats' => [
                'services' => $services->count(),
                'invoices' => (clone $invoices)->count(),
                'unpaid' => (clone $invoices)->where('status', 'unpaid')->count(),
                'tickets' => $tickets,
                'open_tickets' => $openTickets,
                'balance' => (int) $customer->balance,
            ],
            'topup' => [
                'enabled' => BillingWallet::topupEnabled($this->bm) && ! Demo::isDemoAccount($user),
                'min' => $limits['min'],
                'max' => $limits['max'],
                'presets' => $limits['presets'],
            ],
            'gateways' => $this->gatewayList($gateways, $user),
            'referrals' => BillingReferrals::enabled(),
            'services' => $services->map(fn ($s): array => $this->bm->formatService($s))->all(),
        ]);
    }

    /**
     * GET /account: what Account → Overview shows in its "Balance" card: the balance, the top-up settings and the
     * payment methods the customer has paid with so far (Stripe card, PayPal, Paddle, Tebex).
     */
    public function account(Request $request): JsonResponse
    {
        $this->enabled();
        $user = $this->me($request);
        $customer = BillingWallet::customer((int) $user->id);
        $limits = BillingWallet::limits($this->bm);
        $gw = $this->bm->gateways();

        $rows = DB::table(BillingModule::T_INVOICES)
            ->where('user_id', $user->id)->where('status', 'paid')->whereIn('gateway', ['stripe', 'paypal', 'paddle', 'tebex'])
            ->orderByDesc('paid_at')->orderByDesc('id')->limit(12)->get();
        $methods = [];
        foreach ($rows as $i => $row) {
            $m = $gw->methodOf($row, $i < 4);
            // Test payments are only shown while that payment method is still in test mode.
            if ($m === null || ($m['test'] && ! $gw->isTest($m['gateway']))) {
                continue;
            }
            $id = $m['gateway'] . ':' . ($m['last4'] !== '' ? $m['brand'] . $m['last4'] : $m['type'] . $m['email']);
            if (isset($methods[$id])) {
                continue;
            }
            $methods[$id] = $m;
            if (count($methods) >= 4) {
                break;
            }
        }

        return new JsonResponse([
            'currency' => $this->bm->currency(),
            'balance' => (int) $customer->balance,
            'topup' => [
                'enabled' => BillingWallet::topupEnabled($this->bm) && ! Demo::isDemoAccount($user),
                'min' => $limits['min'],
                'max' => $limits['max'],
                'presets' => $limits['presets'],
            ],
            'gateways' => $this->gatewayList($gw->available()),
            'methods' => array_values($methods),
        ]);
    }

    /** POST /topup {amount}: an unpaid "balance top-up" invoice, paid like any other invoice. */
    public function topup(Request $request): JsonResponse
    {
        $this->enabled();
        $user = $this->me($request);
        if (Demo::isDemoAccount($user)) {
            return $this->fail('The demo account can not add balance.', 403);
        }
        $data = $request->validate(['amount' => ['required', 'integer', 'min:1', 'max:100000000']]);
        try {
            $invoice = BillingWallet::createTopup($this->bm, (int) $user->id, (int) $data['amount']);
        } catch (BillingException $e) {
            return $this->fail($e->getMessage());
        }

        return new JsonResponse(['invoice' => $this->bm->formatInvoice($invoice)]);
    }

    public function services(Request $request): JsonResponse
    {
        $this->enabled();
        $rows = DB::table(BillingModule::T_SERVICES)->where('user_id', $this->me($request)->id)
            ->where(fn ($q) => $q->whereIn('status', ['active', 'suspended', 'pending'])->orWhere('updated_at', '>=', now()->subDays(30)))
            ->orderByDesc('id')->limit(200)->get();
        $rank = ['suspended' => 0, 'active' => 1, 'pending' => 2, 'cancelled' => 3, 'terminated' => 4];
        $rows = $rows->sortBy(fn ($s): int => $rank[$s->status] ?? 9)->values();

        return new JsonResponse([
            'title' => $this->bm->title(),
            'currency' => $this->bm->currency(),
            'terminate_days' => $this->bm->terminateDays(),
            'services' => $rows->map(fn ($s): array => $this->bm->formatService($s))->all(),
        ]);
    }

    private function service(Request $request, int $id): object
    {
        $s = DB::table(BillingModule::T_SERVICES)->where('id', $id)->where('user_id', $this->me($request)->id)->first();
        abort_if($s === null, 404, 'Service not found.');

        return $s;
    }

    /** "Renew now": the invoice for the next period. */
    public function renew(Request $request, int $id): JsonResponse
    {
        $this->enabled();
        $s = $this->service($request, $id);
        if ($s->cancel_at_end) {
            return $this->fail('This service is cancelled. Undo the cancellation first.');
        }
        $invoice = $this->bm->renewalInvoice($s);
        if ($invoice === null) {
            return $this->fail('This service can not be renewed.');
        }

        return new JsonResponse(['invoice' => (int) $invoice->id, 'status' => $invoice->status]);
    }

    public function cancel(Request $request, int $id): JsonResponse
    {
        $this->enabled();
        $s = $this->service($request, $id);
        $undo = (bool) $request->boolean('undo');
        if (! in_array($s->status, ['active', 'suspended'], true)) {
            return $this->fail('This service can not be cancelled.');
        }
        if ($s->cycle === 'onetime' && ! $undo) {
            return $this->fail('One time services do not renew, there is nothing to cancel.');
        }
        DB::table(BillingModule::T_SERVICES)->where('id', $s->id)->update(['cancel_at_end' => ! $undo, 'updated_at' => now()]);
        if (! $undo) {
            foreach (DB::table(BillingModule::T_INVOICES)->where('service_id', $s->id)->where('type', 'renewal')->where('status', 'unpaid')->get() as $inv) {
                $this->bm->cancelInvoice($inv, 'Service cancelled');
            }
        }

        return new JsonResponse(['cancel_at_end' => ! $undo]);
    }

    public function invoices(Request $request): JsonResponse
    {
        $this->enabled();
        $rows = DB::table(BillingModule::T_INVOICES)->where('user_id', $this->me($request)->id)->orderByDesc('id')->limit(300)->get();
        $gateways = $this->bm->gateways()->available();

        return new JsonResponse([
            'title' => $this->bm->title(),
            'currency' => $this->bm->currency(),
            'gateways' => $this->gatewayList($gateways, $this->me($request)),
            'invoices' => $rows->map(fn ($i): array => $this->bm->formatInvoice($i))->all(),
        ]);
    }

    private function invoice(Request $request, int $id): object
    {
        $i = DB::table(BillingModule::T_INVOICES)->where('id', $id)->where('user_id', $this->me($request)->id)->first();
        abort_if($i === null, 404, 'Invoice not found.');

        return $i;
    }

    /** Everything an invoice page (and the PDF) shows. @return array<string, mixed> */
    private function invoiceData(Request $request, object $i): array
    {
        $service = $i->service_id ? DB::table(BillingModule::T_SERVICES)->find($i->service_id) : null;
        $user = $this->me($request);

        return [
            'invoice' => $this->bm->formatInvoice($i),
            'service' => $service ? $this->bm->formatService($service) : null,
            'billed_to' => ['name' => trim(($user->name_first ?? '') . ' ' . ($user->name_last ?? '')), 'username' => (string) $user->username, 'email' => (string) $user->email, 'address' => BillingProfile::lines((int) ($i->user_id ?? $user->id))],
            'company' => [
                'name' => $this->bm->settings()->get('site_name') ?: (string) config('app.name', 'Pterodactyl'),
                'details' => mb_substr($this->bm->settings()->get('bm_company'), 0, 600),
            ],
        ];
    }

    public function showInvoice(Request $request, int $id): JsonResponse
    {
        $this->enabled();

        return new JsonResponse($this->invoiceData($request, $this->invoice($request, $id)));
    }

    /** GET /invoices/{id}/pdf: the invoice as a PDF download (own invoices only). */
    public function invoicePdf(Request $request, int $id): Response
    {
        $this->enabled();
        $i = $this->invoice($request, $id);
        $pdf = InvoicePdf::render($this->invoiceData($request, $i), $this->bm);

        return new Response($pdf, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="' . BillingModule::invoiceNumber((int) $i->id) . '.pdf"',
            'Content-Length' => (string) strlen($pdf),
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function pay(Request $request, int $id): JsonResponse
    {
        $this->enabled();
        $i = $this->invoice($request, $id);
        $gateway = (string) $request->input('gateway', '');
        if ($gateway === 'balance') {
            if (! BillingWallet::payEnabled($this->bm) || Demo::isDemoAccount($this->me($request))) {
                return $this->fail('Paying with the balance is turned off.');
            }
            try {
                BillingWallet::payInvoice($this->bm, $i, (int) $this->me($request)->id);
            } catch (BillingException $e) {
                return $this->fail($e->getMessage());
            }

            return new JsonResponse(['redirect' => null, 'paid' => true, 'invoice' => $this->bm->formatInvoice(DB::table(BillingModule::T_INVOICES)->find($i->id))]);
        }
        try {
            return new JsonResponse(['redirect' => $this->bm->gateways()->start($i, $gateway, (string) $this->me($request)->email, $this->payer($request))]);
        } catch (BillingException $e) {
            return $this->fail($e->getMessage());
        } catch (Throwable $e) {
            report($e);

            return $this->fail('The payment could not be started. Please try again.', 502);
        }
    }

    /** POST /invoices/{id}/stripe-intent: starts the card form inside the panel. */
    public function stripeIntent(Request $request, int $id): JsonResponse
    {
        $this->enabled();
        $i = $this->invoice($request, $id);
        try {
            return new JsonResponse($this->bm->gateways()->stripeIntent($i, (string) $this->me($request)->email));
        } catch (BillingException $e) {
            return $this->fail($e->getMessage());
        } catch (Throwable $e) {
            report($e);

            return $this->fail('The payment could not be started. Please try again.', 502);
        }
    }

    /** The user came back from Stripe / PayPal: read the payment there and apply it. */
    public function verify(Request $request, int $id): JsonResponse
    {
        $this->enabled();
        $i = $this->invoice($request, $id);
        if (in_array($i->status, ['unpaid', 'cancelled'], true)) {
            try {
                $gw = $this->bm->gateways();
                match ((string) $request->input('pay')) {
                    'stripe' => $request->filled('payment_intent')
                        ? $gw->stripeVerifyIntent($i, (string) $request->input('payment_intent', ''))
                        : $gw->stripeVerify($i, (string) $request->input('session_id', '')),
                    'paypal' => $gw->paypalCapture($i, (string) $request->input('token', '')),
                    'paddle' => $gw->paddleVerify($i, (string) $request->input('txn', '')),
                    'tebex' => $gw->tebexVerify($i),
                    default => false,
                };
            } catch (BillingException $e) {
                return $this->fail($e->getMessage());
            } catch (Throwable $e) {
                report($e);

                return $this->fail('The payment could not be checked right now. If you paid, it shows up here in a few minutes.', 502);
            }
            $i = DB::table(BillingModule::T_INVOICES)->find($i->id);
        }

        return new JsonResponse(['invoice' => $this->bm->formatInvoice($i)]);
    }

    /** GET /referrals: Billing -> Referrals (link, code, numbers, the people who signed up, rewards). */
    public function referrals(Request $request): JsonResponse
    {
        $this->enabled();
        abort_unless(BillingReferrals::enabled(), 404, 'Referrals are not enabled.');
        $user = $this->me($request);
        abort_if(Demo::isDemoAccount($user), 403, 'The demo account can not invite people.');

        return new JsonResponse(BillingReferrals::overview((int) $user->id) + ['currency' => $this->bm->currency()]);
    }

    /** POST /referrals/code {code}: the user picks their own code (the link changes, old links stop working). */
    public function referralCode(Request $request): JsonResponse
    {
        $this->enabled();
        abort_unless(BillingReferrals::enabled(), 404, 'Referrals are not enabled.');
        $user = $this->me($request);
        abort_if(Demo::isDemoAccount($user), 403, 'The demo account can not invite people.');
        $error = BillingReferrals::setCode((int) $user->id, (string) $request->input('code', ''));
        if ($error !== null) {
            return $this->fail($error);
        }
        $code = BillingReferrals::code((int) $user->id);

        return new JsonResponse(['code' => $code, 'link' => BillingReferrals::link($code)]);
    }

    /** Cancels an unpaid order (the first invoice of a service that was never paid). */
    public function cancelInvoice(Request $request, int $id): JsonResponse
    {
        $this->enabled();
        $i = $this->invoice($request, $id);
        if ($i->status !== 'unpaid' || ! in_array($i->type, ['new', 'topup'], true)) {
            return $this->fail('Only unpaid orders and balance top-ups can be cancelled.');
        }
        $this->bm->cancelInvoice($i, 'Cancelled by the customer');

        return new JsonResponse(['cancelled' => true]);
    }
}
