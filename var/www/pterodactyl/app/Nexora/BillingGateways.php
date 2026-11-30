<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:084341a696
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Http\Client\PendingRequest;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Payments of the Billing Module.
 *
 *   Stripe   Checkout (card, Apple Pay, Google Pay...). Needs the secret key (sk_live_... / sk_test_...).
 *            The payment is confirmed when the user comes back (the session is read from Stripe), and
 *            by the optional webhook (checkout.session.completed) when the user closes the tab.
 *   Paddle   Paddle Billing (merchant of record: card, PayPal, Apple Pay, Google Pay; Paddle handles the tax).
 *            A transaction is created with the API key and paid in Paddle's overlay on /nexora/billing/paddle;
 *            confirmed when the user comes back and by the optional webhook (transaction.completed).
 *   PayPal   "api":   REST Checkout with Client ID + Secret; the order is captured when the user comes back.
 *            "email": classic PayPal payment to an e-mail address, confirmed by PayPal's IPN message.
 *   Tebex    Headless API (merchant of record: cards, PayPal, Paysafecard and local methods; Tebex handles the tax).
 *            A basket is created with the public token + private key, the invoice is added as a package of a
 *            "dynamic" category with the exact invoice amount, and the user pays on Tebex's checkout page.
 *            Confirmed when the user comes back (the basket is read from Tebex) and by the optional webhook
 *            (payment.completed).
 *
 * Every confirmation reads the payment from Stripe / PayPal itself and checks the invoice, the
 * amount and the currency, so a forged return link can not mark an invoice as paid.
 */
final class BillingGateways
{
    public function __construct(private BillingModule $bm) {}

    private function s(string $key, string $default = ''): string
    {
        return trim($this->bm->settings()->get($key, $default));
    }

    /** @return array<string, string> gateway => label */
    public function available(): array
    {
        $out = [];
        if ($this->stripeReady()) {
            $out['stripe'] = $this->stripeLabel();
        }
        if ($this->paypalMode() !== null) {
            $out['paypal'] = 'PayPal';
        }
        if ($this->paddleReady()) {
            $out['paddle'] = 'Paddle';
        }
        if ($this->tebexReady()) {
            $out['tebex'] = 'Tebex';
        }

        return $out;
    }

    /**
     * 1.8.24: payment methods Stripe can offer (Payment Element and Checkout). Apple Pay and Google Pay are wallets
     * of "card" and show up by themselves on supported devices (Apple Pay needs the domain registered at Stripe).
     *
     * @var array<string, string>
     */
    public const array STRIPE_METHODS = [
        'card' => 'Cards (Apple Pay, Google Pay)',
        'link' => 'Link',
        'paypal' => 'PayPal',
        'klarna' => 'Klarna',
        'ideal' => 'iDEAL | Wero',
        'bancontact' => 'Bancontact',
        'blik' => 'BLIK',
        'eps' => 'EPS',
        'p24' => 'Przelewy24',
        'sepa_debit' => 'SEPA Direct Debit',
        'revolut_pay' => 'Revolut Pay',
        'amazon_pay' => 'Amazon Pay',
        'twint' => 'TWINT',
        'mobilepay' => 'MobilePay',
        'multibanco' => 'Multibanco',
        'cashapp' => 'Cash App Pay',
        'affirm' => 'Affirm',
        'afterpay_clearpay' => 'Afterpay / Clearpay',
        'alipay' => 'Alipay',
    ];

    /** 1.8.24: the methods the admin picked, or null = every method switched on in the Stripe Dashboard (automatic). */
    public function stripeMethods(): ?array
    {
        if ($this->s('bm_stripe_methods', 'auto') !== 'custom') {
            return null;
        }
        $list = array_values(array_unique(array_intersect(array_map('trim', explode(',', $this->s('bm_stripe_method_list', 'card'))), array_keys(self::STRIPE_METHODS))));

        return $list === [] ? ['card'] : $list;
    }

    /**
     * What the checkout shows under "Stripe": the picked methods, or (automatic) the methods that are on in the
     * Stripe Dashboard (read from Stripe, kept for an hour). Empty when Stripe could not be asked.
     *
     * @return list<string>
     */
    public function stripeShownMethods(): array
    {
        $picked = $this->stripeMethods();
        if ($picked !== null) {
            return $picked;
        }
        if (! $this->stripeReady()) {
            return [];
        }
        $key = 'nexora:bm-stripe-methods:' . substr(hash('sha256', $this->stripeKey()), 0, 16);
        try {
            return \Illuminate\Support\Facades\Cache::remember($key, 3600, function (): array {
                $res = $this->stripe()->get('https://api.stripe.com/v1/payment_method_configurations', ['limit' => 20]);
                $json = $res->json();
                if (! $res->successful() || ! is_array($json['data'] ?? null)) {
                    return [];
                }
                $config = null;
                foreach ($json['data'] as $c) {
                    if (is_array($c) && ! empty($c['is_default']) && ! empty($c['active'])) {
                        $config = $c;
                        break;
                    }
                }
                $config ??= is_array($json['data'][0] ?? null) ? $json['data'][0] : null;
                if (! $config) {
                    return [];
                }
                $on = [];
                foreach (array_keys(self::STRIPE_METHODS) as $m) {
                    $entry = $config[$m] ?? null;
                    if (is_array($entry) && (($entry['display_preference']['value'] ?? '') === 'on') && ($entry['available'] ?? true) !== false) {
                        $on[] = $m;
                    }
                }

                return $on;
            });
        } catch (\Throwable) {
            return [];
        }
    }

    /** Name of the Stripe choice at checkout: the admin's own text, or made from the methods. */
    public function stripeLabel(): string
    {
        $own = mb_substr($this->s('bm_stripe_label'), 0, 60);
        if ($own !== '') {
            return $own;
        }
        $m = $this->stripeMethods();
        if ($m === ['card']) {
            return 'Credit / debit card';
        }

        return 'Card & more payment methods';
    }

    /** Payment Element layout in the panel: tabs (default) or accordion (better for many methods). */
    public function stripeLayout(): string
    {
        return $this->s('bm_stripe_layout', 'tabs') === 'accordion' ? 'accordion' : 'tabs';
    }

    /**
     * 1.8.24: registers the panel's domain for Apple Pay / Google Pay / Link at Stripe (Payment Method Domains).
     *
     * @return array{domain: string, apple_pay: string, google_pay: string, link: string, paypal: string}
     */
    public function stripeRegisterDomain(): array
    {
        if (! $this->stripeReady()) {
            throw new BillingException('Set up Stripe first (secret key) and save.');
        }
        $host = (string) parse_url((string) config('app.url'), PHP_URL_HOST);
        if ($host === '' || $host === 'localhost' || filter_var($host, FILTER_VALIDATE_IP)) {
            throw new BillingException('The panel URL (APP_URL) needs a real domain name for Apple Pay.');
        }
        $res = $this->stripe()->post('https://api.stripe.com/v1/payment_method_domains', ['domain_name' => $host, 'enabled' => 'true']);
        $json = $res->json();
        if (! $res->successful() || ! is_array($json)) {
            $msg = is_array($json) ? (string) ($json['error']['message'] ?? '') : '';
            // Registered already: read it instead.
            $list = $this->stripe()->get('https://api.stripe.com/v1/payment_method_domains', ['domain_name' => $host, 'limit' => 1])->json();
            $json = is_array($list['data'][0] ?? null) ? $list['data'][0] : null;
            if (! $json) {
                throw new BillingException('Stripe: ' . ($msg !== '' ? mb_substr($msg, 0, 200) : 'the domain could not be registered (HTTP ' . $res->status() . ').'));
            }
            if (isset($json['id'])) {
                $this->stripe()->post('https://api.stripe.com/v1/payment_method_domains/' . rawurlencode((string) $json['id']) . '/validate');
            }
        }
        $state = static fn (string $k): string => (string) ($json[$k]['status'] ?? 'unknown');

        return ['domain' => $host, 'apple_pay' => $state('apple_pay'), 'google_pay' => $state('google_pay'), 'link' => $state('link'), 'paypal' => $state('paypal')];
    }

    /** Stripe Test Mode: the test keys are used and nothing real is charged. */
    public function stripeTest(): bool
    {
        return $this->s('bm_stripe_test') === '1';
    }

    /** The secret key in use: the test key in test mode, the live key otherwise. */
    private function stripeKey(): string
    {
        return $this->stripeTest() ? $this->s('bm_stripe_test_client_secret') : $this->s('bm_stripe_client_secret');
    }

    public function stripeReady(): bool
    {
        $key = $this->stripeKey();
        if ($this->s('bm_stripe_enabled') !== '1' || ! (str_starts_with($key, 'sk_') || str_starts_with($key, 'rk_'))) {
            return false;
        }

        // Test mode only ever accepts a test key, so a live key can not be charged by mistake.
        return ! $this->stripeTest() || str_contains($key, '_test_');
    }

    /** The publishable key (pk_...) in use: test or live. Empty when none is entered. */
    public function stripePublishable(): string
    {
        $key = $this->stripeTest() ? $this->s('bm_stripe_test_publishable_key') : $this->s('bm_stripe_publishable_key');
        if (! str_starts_with($key, 'pk_') || preg_match('/^pk_[A-Za-z0-9_]{10,300}$/', $key) !== 1) {
            return '';
        }

        // Same safety as the secret key: test mode only takes a test key.
        return ! $this->stripeTest() || str_contains($key, '_test_') ? $key : '';
    }

    /** Card form inside the panel (Stripe Payment Element). Needs the secret and the publishable key. */
    public function stripeEmbedded(): bool
    {
        return $this->stripeReady() && $this->stripePublishable() !== '';
    }

    /**
     * Demo checkout: a look-alike payment window with nothing behind it. Only offered while no real
     * payment method is set up (once real API keys are entered it disappears by itself) and the owner
     * did not turn it off in Settings.
     */
    public function demoEnabled(): bool
    {
        return $this->s('bm_demo_payment', '1') !== '0' && $this->available() === [];
    }

    /** True when payments of this gateway are made in its test mode (Stripe test keys, Paddle / PayPal sandbox). */
    public function isTest(string $gateway): bool
    {
        return match ($gateway) {
            'stripe' => $this->stripeReady() && $this->stripeTest(),
            'paddle' => $this->paddleReady() && $this->paddleSandbox(),
            'paypal' => $this->paypalMode() !== null && $this->sandbox(),
            default => false,
        };
    }

    /** @return array<string, bool> gateway => is in test mode (only the gateways that are set up) */
    public function modes(): array
    {
        $out = [];
        foreach (array_keys($this->available()) as $gateway) {
            $out[$gateway] = $this->isTest($gateway);
        }

        return $out;
    }

    /** 'api', 'email' or null when PayPal is not usable. */
    public function paypalMode(): ?string
    {
        if ($this->s('bm_paypal_enabled') !== '1') {
            return null;
        }
        if ($this->s('bm_paypal_mode', 'api') === 'email') {
            return filter_var($this->s('bm_paypal_email'), FILTER_VALIDATE_EMAIL) ? 'email' : null;
        }

        return $this->s('bm_paypal_client_id') !== '' && $this->s('bm_paypal_client_secret') !== '' ? 'api' : null;
    }

    private function sandbox(): bool
    {
        return $this->s('bm_paypal_sandbox') === '1';
    }

    private function base(): string
    {
        return rtrim((string) config('app.url'), '/');
    }

    private function returnUrl(int $invoiceId, string $pay): string
    {
        return $this->base() . '/?billing=invoices&invoice=' . $invoiceId . '&pay=' . $pay;
    }

    private function http(): PendingRequest
    {
        return Http::timeout(20)->connectTimeout(8)->withHeaders(['User-Agent' => 'Nexora-Panel-Billing/1.0']);
    }

    /**
     * 1.79.0: amount for Stripe / Paddle in the currency's smallest unit. The invoice always keeps "cents" (x100), also for
     * HUF / JPY / TWD. JPY has no minor unit at Stripe and Paddle (1 = 1 yen), so it was charged 100 times the price
     * and the payment was then refused as "amount does not match". HUF and TWD stay x100 but must be whole units.
     */
    private static function minor(int $cents, string $currency): int
    {
        return match (strtoupper($currency)) {
            'JPY' => (int) round($cents / 100),
            'HUF', 'TWD' => (int) round($cents / 100) * 100,
            default => $cents,
        };
    }

    private static function decimal(int $cents, string $currency): string
    {
        return in_array($currency, BillingModule::ZERO_DECIMAL, true)
            ? (string) (int) round($cents / 100)
            : number_format($cents / 100, 2, '.', '');
    }

    /**
     * The page the user is sent to for paying the invoice.
     *
     * @param array{username?: string, ip?: string} $context who pays (Tebex needs the username and the IP address)
     */
    public function start(object $invoice, string $gateway, string $email, array $context = []): string
    {
        if ($invoice->status !== 'unpaid') {
            throw new BillingException('This invoice is not open anymore.');
        }
        if ((int) $invoice->total <= 0) {
            throw new BillingException('This invoice has nothing to pay.');
        }

        return match ($gateway) {
            'stripe' => $this->stripeStart($invoice, $email),
            'paddle' => $this->paddleStart($invoice),
            'paypal' => $this->paypalStart($invoice),
            'tebex' => $this->tebexStart($invoice, $context),
            default => throw new BillingException('Pick a payment method.'),
        };
    }

    /* ------------------------------------------------------------------ Stripe */

    private function stripe(): PendingRequest
    {
        return $this->http()->withToken($this->stripeKey())->asForm()->acceptJson();
    }

    private function stripeStart(object $invoice, string $email): string
    {
        if (! $this->stripeReady()) {
            throw new BillingException('Stripe payments are not set up.');
        }
        $number = BillingModule::invoiceNumber((int) $invoice->id);
        $params = [
            'mode' => 'payment',
            'success_url' => $this->returnUrl((int) $invoice->id, 'stripe') . '&session_id={CHECKOUT_SESSION_ID}',
            'cancel_url' => $this->returnUrl((int) $invoice->id, 'cancelled'),
            'client_reference_id' => 'nexora-bm-' . $invoice->id,
            'metadata' => ['nexora_invoice' => (string) $invoice->id],
            'payment_intent_data' => ['metadata' => ['nexora_invoice' => (string) $invoice->id], 'description' => $number],
            'line_items' => [[
                'quantity' => 1,
                'price_data' => [
                    'currency' => strtolower((string) $invoice->currency),
                    'unit_amount' => self::minor((int) $invoice->total, (string) $invoice->currency),
                    'product_data' => ['name' => mb_substr($number . ' – ' . ($invoice->description ?: 'Server'), 0, 250)],
                ],
            ]],
        ];
        if (filter_var($email, FILTER_VALIDATE_EMAIL)) {
            $params['customer_email'] = $email;
        }
        // 1.8.24: only the methods the admin picked; without a pick Stripe shows every method on in the Dashboard.
        if (($methods = $this->stripeMethods()) !== null) {
            $params['payment_method_types'] = $methods;
        }
        $res = $this->stripe()->post('https://api.stripe.com/v1/checkout/sessions', $params);
        $json = $res->json();
        if (! $res->successful() || ! is_array($json) || empty($json['url'])) {
            $msg = is_array($json) ? (string) ($json['error']['message'] ?? '') : '';
            Log::warning('Nexora billing: Stripe checkout failed', ['status' => $res->status(), 'error' => $msg]);
            throw new BillingException('Stripe: ' . ($msg !== '' ? mb_substr($msg, 0, 200) : 'the payment could not be started (HTTP ' . $res->status() . ').'));
        }
        DB::table(BillingModule::T_INVOICES)->where('id', $invoice->id)->update(['gateway' => 'stripe', 'gateway_ref' => (string) $json['id'], 'updated_at' => now()]);

        return (string) $json['url'];
    }

    /** Called when the user comes back from Stripe. */
    public function stripeVerify(object $invoice, string $sessionId): bool
    {
        if (! preg_match('/^cs_[A-Za-z0-9_]{8,250}$/', $sessionId) || ! $this->stripeReady()) {
            return false;
        }
        $res = $this->stripe()->get('https://api.stripe.com/v1/checkout/sessions/' . rawurlencode($sessionId));
        $session = $res->json();

        return $res->successful() && is_array($session) && $this->applyStripeSession($session, (int) $invoice->id);
    }

    /**
     * Card form in the panel: creates the PaymentIntent for the invoice. The card number never touches
     * this server, it goes from the browser straight to Stripe.
     *
     * @return array{client_secret: string, publishable_key: string, id: string, test: bool}
     */
    public function stripeIntent(object $invoice, string $email): array
    {
        if ($invoice->status !== 'unpaid') {
            throw new BillingException('This invoice is not open anymore.');
        }
        if (! $this->stripeEmbedded()) {
            throw new BillingException('The payment form is not set up. Add the Stripe publishable key (pk_...) in the Billing Module settings.');
        }
        $number = BillingModule::invoiceNumber((int) $invoice->id);
        $params = [
            'amount' => self::minor((int) $invoice->total, (string) $invoice->currency),
            'currency' => strtolower((string) $invoice->currency),
            'description' => $number,
            'metadata' => ['nexora_invoice' => (string) $invoice->id],
        ];
        if (filter_var($email, FILTER_VALIDATE_EMAIL)) {
            $params['receipt_email'] = $email;
        }
        // 1.8.24: automatic = every method switched on in the Stripe Dashboard (cards, wallets, PayPal, Klarna, iDEAL,
        // Bancontact, BLIK, EPS ...), shown when it fits the currency and the customer's country; or the admin's pick.
        if (($methods = $this->stripeMethods()) !== null) {
            $params['payment_method_types'] = $methods;
        } else {
            $params['automatic_payment_methods'] = ['enabled' => 'true'];
        }
        $res = $this->stripe()->post('https://api.stripe.com/v1/payment_intents', $params);
        $json = $res->json();
        if (! $res->successful() || ! is_array($json) || empty($json['client_secret'])) {
            $msg = is_array($json) ? (string) ($json['error']['message'] ?? '') : '';
            Log::warning('Nexora billing: Stripe payment intent failed', ['status' => $res->status(), 'error' => $msg]);
            throw new BillingException('Stripe: ' . ($msg !== '' ? mb_substr($msg, 0, 200) : 'the payment could not be started (HTTP ' . $res->status() . ').'));
        }
        DB::table(BillingModule::T_INVOICES)->where('id', $invoice->id)->update(['gateway' => 'stripe', 'gateway_ref' => (string) $json['id'], 'updated_at' => now()]);

        return ['client_secret' => (string) $json['client_secret'], 'publishable_key' => $this->stripePublishable(), 'id' => (string) $json['id'], 'test' => $this->stripeTest(), 'layout' => $this->stripeLayout()];
    }

    /** The card form finished (or the bank returned from 3-D Secure): read the PaymentIntent at Stripe and apply it. */
    public function stripeVerifyIntent(object $invoice, string $intentId): bool
    {
        if (! preg_match('/^pi_[A-Za-z0-9_]{8,250}$/', $intentId) || ! $this->stripeReady()) {
            return false;
        }
        $res = $this->stripe()->get('https://api.stripe.com/v1/payment_intents/' . rawurlencode($intentId));
        $intent = $res->json();

        return $res->successful() && is_array($intent) && $this->applyStripeIntent($intent, (int) $invoice->id);
    }

    /** @param array<string, mixed> $intent */
    private function applyStripeIntent(array $intent, ?int $expectInvoice = null): bool
    {
        $invoiceId = (int) ($intent['metadata']['nexora_invoice'] ?? 0);
        if ($invoiceId <= 0 || ($expectInvoice !== null && $invoiceId !== $expectInvoice) || ($intent['status'] ?? '') !== 'succeeded') {
            return false;
        }
        $invoice = DB::table(BillingModule::T_INVOICES)->find($invoiceId);
        if ($invoice === null) {
            return false;
        }
        if ((int) ($intent['amount_received'] ?? -1) < self::minor((int) $invoice->total, (string) $invoice->currency) || strtolower((string) ($intent['currency'] ?? '')) !== strtolower((string) $invoice->currency)) {
            Log::warning('Nexora billing: Stripe amount does not match invoice ' . $invoiceId);

            return false;
        }
        $this->bm->markPaid($invoiceId, 'stripe', (string) ($intent['id'] ?? 'stripe'));

        return DB::table(BillingModule::T_INVOICES)->where('id', $invoiceId)->value('status') === 'paid';
    }

    /** @param array<string, mixed> $session */
    private function applyStripeSession(array $session, ?int $expectInvoice = null): bool
    {
        $invoiceId = (int) ($session['metadata']['nexora_invoice'] ?? 0);
        if ($invoiceId <= 0 || ($expectInvoice !== null && $invoiceId !== $expectInvoice)) {
            return false;
        }
        if (($session['payment_status'] ?? '') !== 'paid') {
            return false;
        }
        $invoice = DB::table(BillingModule::T_INVOICES)->find($invoiceId);
        if ($invoice === null) {
            return false;
        }
        if ((int) ($session['amount_total'] ?? -1) < self::minor((int) $invoice->total, (string) $invoice->currency) || strtolower((string) ($session['currency'] ?? '')) !== strtolower((string) $invoice->currency)) {
            Log::warning('Nexora billing: Stripe amount does not match invoice ' . $invoiceId);

            return false;
        }
        $ref = (string) ($session['payment_intent'] ?? $session['id'] ?? '');
        $this->bm->markPaid($invoiceId, 'stripe', $ref !== '' ? $ref : 'stripe');

        return DB::table(BillingModule::T_INVOICES)->where('id', $invoiceId)->value('status') === 'paid';
    }

    /** POST /nexora/billing/webhook/stripe */
    public function stripeWebhook(string $payload, string $signature): bool
    {
        $secret = $this->stripeTest() ? $this->s('bm_stripe_test_webhook_client_secret') : $this->s('bm_stripe_webhook_client_secret');
        if ($secret === '' || ! $this->stripeReady()) {
            return false;
        }
        $parts = [];
        foreach (explode(',', $signature) as $item) {
            [$k, $v] = array_pad(explode('=', trim($item), 2), 2, '');
            $parts[$k][] = $v;
        }
        $t = (int) ($parts['t'][0] ?? 0);
        if ($t <= 0 || abs(time() - $t) > 600) {
            return false;
        }
        $expected = hash_hmac('sha256', $t . '.' . $payload, $secret);
        $ok = false;
        foreach ($parts['v1'] ?? [] as $sig) {
            $ok = $ok || hash_equals($expected, $sig);
        }
        if (! $ok) {
            return false;
        }
        $event = json_decode($payload, true);
        if (! is_array($event)) {
            return false;
        }
        if (in_array($event['type'] ?? '', ['checkout.session.completed', 'checkout.session.async_payment_succeeded'], true)) {
            $session = $event['data']['object'] ?? null;
            if (is_array($session)) {
                $this->applyStripeSession($session);
            }
        }
        if (($event['type'] ?? '') === 'payment_intent.succeeded') {
            $intent = $event['data']['object'] ?? null;
            if (is_array($intent)) {
                $this->applyStripeIntent($intent);
            }
        }

        return true;
    }

    /* ------------------------------------------------------------------ PayPal */

    private function paypalApi(): string
    {
        return $this->sandbox() ? 'https://api-m.sandbox.paypal.com' : 'https://api-m.paypal.com';
    }

    private function paypalToken(): string
    {
        $id = $this->s('bm_paypal_client_id');
        $key = 'nexora-bm-paypal-token-' . md5($id . ($this->sandbox() ? 's' : 'l'));
        $cached = Cache::get($key);
        if (is_string($cached) && $cached !== '') {
            return $cached;
        }
        $res = $this->http()->asForm()->withBasicAuth($id, $this->s('bm_paypal_client_secret'))
            ->post($this->paypalApi() . '/v1/oauth2/token', ['grant_type' => 'client_credentials']);
        $token = (string) ($res->json('access_token') ?? '');
        if (! $res->successful() || $token === '') {
            throw new BillingException('PayPal refused the Client ID / Secret' . ($this->sandbox() ? ' (sandbox)' : '') . '. Check them in the Billing Module settings.');
        }
        Cache::put($key, $token, max(60, (int) $res->json('expires_in', 3000) - 120));

        return $token;
    }

    private function paypal(): PendingRequest
    {
        return $this->http()->withToken($this->paypalToken())->acceptJson()->asJson();
    }

    private function paypalStart(object $invoice): string
    {
        $mode = $this->paypalMode();
        if ($mode === null) {
            throw new BillingException('PayPal is not set up.');
        }
        $currency = (string) $invoice->currency;
        $number = BillingModule::invoiceNumber((int) $invoice->id);
        $brand = $this->bm->settings()->get('site_name') ?: (string) config('app.name', 'Pterodactyl');

        if ($mode === 'email') {
            $paypal = $this->sandbox() ? 'https://www.sandbox.paypal.com/cgi-bin/webscr' : 'https://www.paypal.com/cgi-bin/webscr';
            DB::table(BillingModule::T_INVOICES)->where('id', $invoice->id)->update(['gateway' => 'paypal', 'updated_at' => now()]);

            return $paypal . '?' . http_build_query([
                'cmd' => '_xclick',
                'business' => $this->s('bm_paypal_email'),
                'item_name' => mb_substr($number . ' – ' . ($invoice->description ?: 'Server'), 0, 120),
                'item_number' => $number,
                'amount' => self::decimal((int) $invoice->total, $currency),
                'currency_code' => $currency,
                'custom' => (string) $invoice->id,
                'invoice' => $number . '-' . substr(md5((string) config('app.key') . $invoice->id), 0, 8),
                'no_shipping' => '1',
                'no_note' => '1',
                'charset' => 'utf-8',
                'return' => $this->returnUrl((int) $invoice->id, 'paypal-email'),
                'cancel_return' => $this->returnUrl((int) $invoice->id, 'cancelled'),
                'notify_url' => $this->base() . '/nexora/billing/ipn/paypal',
            ]);
        }

        $res = $this->paypal()->post($this->paypalApi() . '/v2/checkout/orders', [
            'intent' => 'CAPTURE',
            'purchase_units' => [[
                'reference_id' => $number,
                'custom_id' => (string) $invoice->id,
                'description' => mb_substr($number . ' – ' . ($invoice->description ?: 'Server'), 0, 127),
                'amount' => ['currency_code' => $currency, 'value' => self::decimal((int) $invoice->total, $currency)],
            ]],
            'application_context' => [
                'brand_name' => mb_substr($brand, 0, 127),
                'user_action' => 'PAY_NOW',
                'shipping_preference' => 'NO_SHIPPING',
                'return_url' => $this->returnUrl((int) $invoice->id, 'paypal'),
                'cancel_url' => $this->returnUrl((int) $invoice->id, 'cancelled'),
            ],
        ]);
        $json = $res->json();
        $approve = '';
        foreach ((array) ($json['links'] ?? []) as $link) {
            if (in_array($link['rel'] ?? '', ['approve', 'payer-action'], true)) {
                $approve = (string) $link['href'];
            }
        }
        if (! $res->successful() || $approve === '') {
            $msg = (string) ($json['details'][0]['description'] ?? $json['message'] ?? '');
            Log::warning('Nexora billing: PayPal order failed', ['status' => $res->status(), 'error' => $msg]);
            throw new BillingException('PayPal: ' . ($msg !== '' ? mb_substr($msg, 0, 200) : 'the payment could not be started (HTTP ' . $res->status() . ').'));
        }
        DB::table(BillingModule::T_INVOICES)->where('id', $invoice->id)->update(['gateway' => 'paypal', 'gateway_ref' => (string) $json['id'], 'updated_at' => now()]);

        return $approve;
    }

    /** Called when the user comes back from PayPal (REST): captures the order. */
    public function paypalCapture(object $invoice, string $orderId): bool
    {
        if (! preg_match('/^[A-Z0-9]{10,40}$/', $orderId) || $this->paypalMode() !== 'api') {
            return false;
        }
        $order = $this->paypal()->get($this->paypalApi() . '/v2/checkout/orders/' . $orderId)->json();
        if (! is_array($order) || (string) ($order['purchase_units'][0]['custom_id'] ?? '') !== (string) $invoice->id) {
            return false;
        }
        if (($order['status'] ?? '') === 'APPROVED') {
            $res = $this->paypal()->withBody('{}', 'application/json')->post($this->paypalApi() . '/v2/checkout/orders/' . $orderId . '/capture');
            $order = $res->json();
            if (! is_array($order)) {
                return false;
            }
            // Already captured (the page was reloaded): read it again.
            if (! $res->successful()) {
                $order = $this->paypal()->get($this->paypalApi() . '/v2/checkout/orders/' . $orderId)->json();
            }
        }
        if (! is_array($order) || ($order['status'] ?? '') !== 'COMPLETED') {
            return false;
        }
        $capture = $order['purchase_units'][0]['payments']['captures'][0] ?? null;
        if (! is_array($capture) || ($capture['status'] ?? '') !== 'COMPLETED') {
            return false;
        }
        $amount = $capture['amount'] ?? [];
        if (strtoupper((string) ($amount['currency_code'] ?? '')) !== strtoupper((string) $invoice->currency)
            || (int) round(((float) ($amount['value'] ?? 0)) * 100) < (int) $invoice->total - 1) {
            Log::warning('Nexora billing: PayPal amount does not match invoice ' . $invoice->id);

            return false;
        }
        $this->rememberPayer((int) $invoice->id, (string) ($order['payer']['email_address'] ?? ''));
        $this->bm->markPaid((int) $invoice->id, 'paypal', (string) ($capture['id'] ?? $orderId));

        return true;
    }

    /** POST /nexora/billing/ipn/paypal (PayPal "email" mode). */
    public function paypalIpn(string $raw): bool
    {
        if ($this->paypalMode() !== 'email' || $raw === '') {
            return false;
        }
        $verify = $this->http()->withBody('cmd=_notify-validate&' . $raw, 'application/x-www-form-urlencoded')
            ->post($this->sandbox() ? 'https://ipnpb.sandbox.paypal.com/cgi-bin/webscr' : 'https://ipnpb.paypal.com/cgi-bin/webscr');
        if (trim($verify->body()) !== 'VERIFIED') {
            Log::info('Nexora billing: PayPal IPN not verified');

            return false;
        }
        parse_str($raw, $data);
        if (($data['payment_status'] ?? '') !== 'Completed') {
            return true;
        }
        $email = strtolower($this->s('bm_paypal_email'));
        if (strtolower((string) ($data['receiver_email'] ?? '')) !== $email && strtolower((string) ($data['business'] ?? '')) !== $email) {
            Log::warning('Nexora billing: PayPal IPN for another receiver');

            return false;
        }
        $invoice = DB::table(BillingModule::T_INVOICES)->find((int) ($data['custom'] ?? 0));
        if ($invoice === null) {
            return false;
        }
        if (strtoupper((string) ($data['mc_currency'] ?? '')) !== strtoupper((string) $invoice->currency)
            || (int) round(((float) ($data['mc_gross'] ?? 0)) * 100) < (int) $invoice->total - 1) {
            Log::warning('Nexora billing: PayPal IPN amount does not match invoice ' . $invoice->id);

            return false;
        }
        $txn = (string) ($data['txn_id'] ?? '');
        if ($txn !== '' && DB::table(BillingModule::T_INVOICES)->where('gateway_ref', $txn)->where('id', '!=', $invoice->id)->exists()) {
            return true; // the same payment was already used for another invoice
        }
        $this->rememberPayer((int) $invoice->id, (string) ($data['payer_email'] ?? ''));
        $this->bm->markPaid((int) $invoice->id, 'paypal', $txn !== '' ? $txn : 'paypal-ipn');

        return true;
    }

    /* ------------------------------------------------------------------ Paddle */

    public function paddleReady(): bool
    {
        return $this->s('bm_paddle_enabled') === '1'
            && $this->s('bm_paddle_client_secret') !== ''
            && preg_match('/^(live|test)_[A-Za-z0-9]+$/', $this->s('bm_paddle_token')) === 1;
    }

    public function paddleSandbox(): bool
    {
        return $this->s('bm_paddle_sandbox') === '1';
    }

    /** The client-side token for Paddle.js (not a secret). */
    public function paddleToken(): string
    {
        return $this->s('bm_paddle_token');
    }

    private function paddleApi(): string
    {
        return $this->paddleSandbox() ? 'https://sandbox-api.paddle.com' : 'https://api.paddle.com';
    }

    private function paddle(): PendingRequest
    {
        return $this->http()->withToken($this->s('bm_paddle_client_secret'))->acceptJson()->asJson();
    }

    private function paddleStart(object $invoice): string
    {
        if (! $this->paddleReady()) {
            throw new BillingException('Paddle is not set up.');
        }
        $number = BillingModule::invoiceNumber((int) $invoice->id);
        $res = $this->paddle()->post($this->paddleApi() . '/transactions', [
            'items' => [[
                'quantity' => 1,
                'price' => [
                    'description' => $number,
                    'name' => mb_substr($invoice->description ?: 'Server', 0, 150),
                    'unit_price' => ['amount' => (string) self::minor((int) $invoice->total, (string) $invoice->currency), 'currency_code' => strtoupper((string) $invoice->currency)],
                    'product' => ['name' => mb_substr(($invoice->description ?: 'Game server') . ' (' . $number . ')', 0, 200), 'tax_category' => 'standard'],
                ],
            ]],
            'custom_data' => ['nexora_invoice' => (string) $invoice->id],
            'checkout' => ['url' => $this->base() . '/nexora/billing/paddle'],
        ]);
        $json = $res->json();
        $url = (string) ($json['data']['checkout']['url'] ?? '');
        $id = (string) ($json['data']['id'] ?? '');
        if (! $res->successful() || $url === '' || $id === '') {
            $msg = (string) ($json['error']['detail'] ?? '');
            Log::warning('Nexora billing: Paddle transaction failed', ['status' => $res->status(), 'error' => $msg]);
            throw new BillingException('Paddle: ' . ($msg !== '' ? mb_substr($msg, 0, 200) : 'the payment could not be started (HTTP ' . $res->status() . ').'));
        }
        DB::table(BillingModule::T_INVOICES)->where('id', $invoice->id)->update(['gateway' => 'paddle', 'gateway_ref' => $id, 'updated_at' => now()]);

        return $url;
    }

    /** Reads a Paddle transaction and applies it when it is paid. */
    public function paddleVerify(?object $invoice, string $txn): bool
    {
        if (! preg_match('/^txn_[a-z0-9]{10,60}$/i', $txn) || ! $this->paddleReady()) {
            return false;
        }
        $data = $this->paddle()->get($this->paddleApi() . '/transactions/' . $txn)->json('data');
        if (! is_array($data) || ! in_array($data['status'] ?? '', ['paid', 'completed'], true)) {
            return false;
        }
        $invoiceId = (int) ($data['custom_data']['nexora_invoice'] ?? 0);
        if ($invoiceId <= 0 || ($invoice !== null && $invoiceId !== (int) $invoice->id)) {
            return false;
        }
        $invoice = DB::table(BillingModule::T_INVOICES)->find($invoiceId);
        if ($invoice === null) {
            return false;
        }
        $total = (int) ($data['details']['totals']['total'] ?? $data['details']['totals']['grand_total'] ?? 0);
        if (strtoupper((string) ($data['currency_code'] ?? '')) !== strtoupper((string) $invoice->currency) || $total < self::minor((int) $invoice->total, (string) $invoice->currency) - 1) {
            Log::warning('Nexora billing: Paddle amount does not match invoice ' . $invoiceId);

            return false;
        }
        $this->bm->markPaid($invoiceId, 'paddle', $txn);

        return true;
    }

    /** POST /nexora/billing/webhook/paddle */
    public function paddleWebhook(string $payload, string $signature): bool
    {
        $secret = $this->s('bm_paddle_webhook_client_secret');
        if ($secret === '' || ! $this->paddleReady()) {
            return false;
        }
        $parts = [];
        foreach (explode(';', $signature) as $item) {
            [$k, $v] = array_pad(explode('=', trim($item), 2), 2, '');
            $parts[$k][] = $v;
        }
        $ts = (int) ($parts['ts'][0] ?? 0);
        if ($ts <= 0 || abs(time() - $ts) > 600) {
            return false;
        }
        $expected = hash_hmac('sha256', $ts . ':' . $payload, $secret);
        $ok = false;
        foreach ($parts['h1'] ?? [] as $h) {
            $ok = $ok || hash_equals($expected, $h);
        }
        if (! $ok) {
            return false;
        }
        $event = json_decode($payload, true);
        if (is_array($event) && in_array($event['event_type'] ?? '', ['transaction.completed', 'transaction.paid'], true)) {
            $this->paddleVerify(null, (string) ($event['data']['id'] ?? ''));
        }

        return true;
    }

    /* ------------------------------------------------------------------ Tebex (Headless API) */

    private const TEBEX_API = 'https://headless.tebex.io/api';

    public function tebexReady(): bool
    {
        return $this->s('bm_tebex_enabled') === '1'
            && preg_match('/^[A-Za-z0-9]{2,12}-[A-Za-z0-9]{8,120}$/', $this->tebexToken()) === 1
            && $this->s('bm_tebex_private_client_secret') !== ''
            && $this->tebexCategory() > 0;
    }

    /** The webstore's public token (the "Public Token" of the Tebex API keys page, e.g. t66x-7cd928b1e9…). */
    private function tebexToken(): string
    {
        return $this->s('bm_tebex_public_token');
    }

    /** The ID of the Tebex category of the type "dynamic" the invoices are added to. */
    private function tebexCategory(): int
    {
        return max(0, (int) preg_replace('/\D/', '', $this->s('bm_tebex_category')));
    }

    private function tebexAccount(): string
    {
        return self::TEBEX_API . '/accounts/' . rawurlencode($this->tebexToken());
    }

    /** Basic auth: username = public token, password = private key (never leaves this server). */
    private function tebex(): PendingRequest
    {
        return $this->http()->withBasicAuth($this->tebexToken(), $this->s('bm_tebex_private_client_secret'))->acceptJson()->asJson();
    }

    /** @param \Illuminate\Http\Client\Response $res */
    private static function tebexError($res): string
    {
        $json = $res->json();
        $msg = is_array($json) ? (string) ($json['detail'] ?? $json['message'] ?? $json['title'] ?? $json['error_message'] ?? '') : '';

        return $msg !== '' ? mb_substr(strip_tags($msg), 0, 200) : 'HTTP ' . $res->status();
    }

    /** Tebex amounts are floats in the main unit ("12.5"); the invoice keeps cents. */
    private static function tebexCents(mixed $amount, string $currency): int
    {
        $value = (float) (is_array($amount) ? ($amount['amount'] ?? 0) : $amount);

        return (int) round($value * 100);
    }

    private static function cleanIp(string $ip): string
    {
        return filter_var($ip, FILTER_VALIDATE_IP) ? $ip : '';
    }

    /** @param array{username?: string, ip?: string} $context */
    private function tebexStart(object $invoice, array $context): string
    {
        if (! $this->tebexReady()) {
            throw new BillingException('Tebex is not set up.');
        }
        $invoiceId = (int) $invoice->id;
        $currency = strtoupper((string) $invoice->currency);
        $number = BillingModule::invoiceNumber($invoiceId);
        $username = mb_substr(trim((string) ($context['username'] ?? '')), 0, 64) ?: 'customer-' . (int) $invoice->user_id;

        // 1. The basket. "custom" comes back with the basket and in the webhooks.
        $body = [
            'complete_url' => $this->returnUrl($invoiceId, 'tebex'),
            'cancel_url' => $this->returnUrl($invoiceId, 'cancelled'),
            'complete_auto_redirect' => true,
            'custom' => ['nexora_invoice' => (string) $invoiceId],
        ];
        $ip = self::cleanIp((string) ($context['ip'] ?? ''));
        if ($ip !== '') {
            $body['ip_address'] = $ip;
        }
        $res = $this->tebex()->post($this->tebexAccount() . '/baskets', $body);
        $basket = $res->json('data');
        $ident = is_array($basket) ? (string) ($basket['ident'] ?? '') : '';
        if (! $res->successful() || $ident === '') {
            Log::warning('Nexora billing: Tebex basket failed', ['status' => $res->status(), 'error' => self::tebexError($res)]);
            throw new BillingException('Tebex: the payment could not be started (' . self::tebexError($res) . ').');
        }
        $storeCurrency = strtoupper((string) ($basket['currency'] ?? ''));
        if ($storeCurrency !== '' && $storeCurrency !== $currency) {
            throw new BillingException('Tebex: the webstore uses ' . $storeCurrency . ' but this invoice is in ' . $currency . '. Set the same currency in Tebex and in the Billing Module.');
        }

        // 2. The invoice as a dynamic package with the exact amount.
        $slug = 'nexora-invoice-' . $invoiceId . '-' . substr(md5((string) config('app.key') . $invoiceId . microtime()), 0, 6);
        $name = mb_substr($number . ' – ' . ($invoice->description ?: 'Server'), 0, 120);
        $res = $this->tebex()->put($this->tebexAccount() . '/baskets/' . rawurlencode($ident) . '/dynamic-packages', [
            'basket_id' => $ident,
            'username' => $username,
            'category_id' => $this->tebexCategory(),
            'packages' => [[
                'name' => $name,
                'slug' => $slug,
                'price' => round(((int) $invoice->total) / 100, 2),
                'description' => $number,
                'custom' => ['nexora_invoice' => (string) $invoiceId],
            ]],
        ]);
        if (! $res->successful()) {
            Log::warning('Nexora billing: Tebex dynamic package failed', ['status' => $res->status(), 'error' => self::tebexError($res)]);
            throw new BillingException('Tebex: the invoice could not be added (' . self::tebexError($res) . '). Check that the Category ID belongs to a category of the type "Dynamic".');
        }
        $packageId = self::tebexFindPackage($res->json(), $slug, $name);
        if ($packageId === '') {
            // Not in the answer: read the dynamic category of this basket.
            $cat = $this->tebex()->get($this->tebexAccount() . '/categories/' . $this->tebexCategory(), ['includePackages' => 1, 'basketIdent' => $ident]);
            $packageId = $cat->successful() ? self::tebexFindPackage($cat->json(), $slug, $name) : '';
        }
        if ($packageId === '') {
            throw new BillingException('Tebex: the invoice package was created but could not be found in the basket. Check the Category ID.');
        }

        // 3. Into the basket. Tebex documents this endpoint both with and without the account path.
        $added = null;
        foreach ([self::TEBEX_API . '/baskets/' . rawurlencode($ident) . '/packages', $this->tebexAccount() . '/baskets/' . rawurlencode($ident) . '/packages'] as $url) {
            $added = $this->tebex()->post($url, ['package_id' => $packageId, 'quantity' => 1, 'dynamic' => true]);
            if ($added->status() !== 404) {
                break;
            }
        }
        if ($added === null || ! $added->successful()) {
            Log::warning('Nexora billing: Tebex add package failed', ['status' => $added?->status(), 'error' => $added ? self::tebexError($added) : '']);
            throw new BillingException('Tebex: the invoice could not be added to the basket (' . ($added ? self::tebexError($added) : 'no answer') . ').');
        }

        // 4. The checkout link of the basket.
        $checkout = (string) ($added->json('data.links.checkout') ?? '');
        if ($checkout === '') {
            $checkout = (string) ($this->tebex()->get($this->tebexAccount() . '/baskets/' . rawurlencode($ident))->json('data.links.checkout') ?? '');
        }
        if (! preg_match('#^https://[^\s"\'<>]+$#i', $checkout)) {
            throw new BillingException('Tebex did not return a checkout link. Please try again.');
        }
        DB::table(BillingModule::T_INVOICES)->where('id', $invoiceId)->update(['gateway' => 'tebex', 'gateway_ref' => mb_substr($ident, 0, 191), 'updated_at' => now()]);

        return $checkout;
    }

    /**
     * Finds the ident (or id) of the package with this slug / name anywhere in a Tebex answer.
     *
     * @param mixed $json
     */
    private static function tebexFindPackage($json, string $slug, string $name): string
    {
        if (! is_array($json)) {
            return '';
        }
        $isPackage = isset($json['slug']) || (isset($json['name']) && (isset($json['ident']) || isset($json['id'])));
        if ($isPackage && (($json['slug'] ?? null) === $slug || (! isset($json['slug']) && ($json['name'] ?? null) === $name))) {
            $id = $json['ident'] ?? $json['id'] ?? '';
            if (is_scalar($id) && (string) $id !== '') {
                return (string) $id;
            }
        }
        foreach ($json as $value) {
            if (is_array($value)) {
                $found = self::tebexFindPackage($value, $slug, $name);
                if ($found !== '') {
                    return $found;
                }
            }
        }

        return '';
    }

    /** Called when the user comes back from Tebex: reads the basket at Tebex and applies it when it is paid. */
    public function tebexVerify(object $invoice): bool
    {
        $ident = (string) ($invoice->gateway_ref ?? '');
        if (($invoice->gateway ?? '') !== 'tebex' || ! preg_match('/^[A-Za-z0-9-]{6,120}$/', $ident) || ! $this->tebexReady()) {
            return false;
        }
        $res = $this->tebex()->get($this->tebexAccount() . '/baskets/' . rawurlencode($ident));
        $basket = $res->json('data');
        if (! $res->successful() || ! is_array($basket) || ($basket['complete'] ?? false) !== true) {
            return false;
        }
        if ((string) ($basket['custom']['nexora_invoice'] ?? '') !== (string) $invoice->id) {
            return false;
        }
        // The packages before tax: the sales tax is added by Tebex on top.
        $paid = (int) round(((float) ($basket['base_price'] ?? $basket['total_price'] ?? 0)) * 100);
        if (strtoupper((string) ($basket['currency'] ?? '')) !== strtoupper((string) $invoice->currency) || $paid < (int) $invoice->total - 1) {
            Log::warning('Nexora billing: Tebex amount does not match invoice ' . $invoice->id);

            return false;
        }
        $this->bm->markPaid((int) $invoice->id, 'tebex', $ident);

        return DB::table(BillingModule::T_INVOICES)->where('id', $invoice->id)->value('status') === 'paid';
    }

    /**
     * POST /nexora/billing/webhook/tebex. Signed with the webhook secret:
     * X-Signature = HMAC-SHA256(SHA256(raw body), secret).
     *
     * @return array{status: int, body: array<string, mixed>|string}
     */
    public function tebexWebhook(string $payload, string $signature): array
    {
        $secret = $this->s('bm_tebex_webhook_client_secret');
        if ($secret === '' || ! $this->tebexReady()) {
            return ['status' => 404, 'body' => 'disabled'];
        }
        if ($signature === '' || ! hash_equals(hash_hmac('sha256', hash('sha256', $payload), $secret), strtolower(trim($signature)))) {
            return ['status' => 403, 'body' => 'invalid signature'];
        }
        $event = json_decode($payload, true);
        if (! is_array($event)) {
            return ['status' => 400, 'body' => 'invalid'];
        }
        // Tebex checks the endpoint with this event: it has to answer with the same id.
        if (($event['type'] ?? '') === 'validation.webhook') {
            return ['status' => 200, 'body' => ['id' => (string) ($event['id'] ?? '')]];
        }
        if (($event['type'] ?? '') !== 'payment.completed' || ! is_array($event['subject'] ?? null)) {
            return ['status' => 200, 'body' => 'ignored'];
        }
        $subject = $event['subject'];
        $invoiceId = (int) self::tebexInvoiceRef($subject);
        $invoice = $invoiceId > 0 ? DB::table(BillingModule::T_INVOICES)->find($invoiceId) : null;
        if ($invoice === null || ! in_array($invoice->status, ['unpaid', 'cancelled'], true)) {
            return ['status' => 200, 'body' => 'ok'];
        }
        // First the basket at Tebex (same check as the return page).
        if (($invoice->gateway ?? '') === 'tebex' && $this->tebexVerify($invoice)) {
            return ['status' => 200, 'body' => 'ok'];
        }
        // The basket is not marked complete yet: the signed message itself is the proof.
        $status = (int) ($subject['status']['id'] ?? 0);
        $price = is_array($subject['price_paid'] ?? null) ? $subject['price_paid'] : ($subject['price'] ?? []);
        if ($status !== 1 || strtoupper((string) ($price['currency'] ?? '')) !== strtoupper((string) $invoice->currency)
            || self::tebexCents($price, (string) $invoice->currency) < (int) $invoice->total - 1) {
            Log::warning('Nexora billing: Tebex webhook does not match invoice ' . $invoiceId);

            return ['status' => 200, 'body' => 'ok'];
        }
        $txn = mb_substr(preg_replace('/[^A-Za-z0-9_-]/', '', (string) ($subject['transaction_id'] ?? '')), 0, 120);
        if ($txn !== '' && DB::table(BillingModule::T_INVOICES)->where('gateway_ref', $txn)->where('id', '!=', $invoiceId)->exists()) {
            return ['status' => 200, 'body' => 'ok']; // the same payment was already used for another invoice
        }
        $this->bm->markPaid($invoiceId, 'tebex', $txn !== '' ? $txn : 'tebex');

        return ['status' => 200, 'body' => 'ok'];
    }

    /**
     * The invoice id in a Tebex payment: in the basket's "custom" data or in the package's "custom" data.
     *
     * @param array<mixed> $data
     */
    private static function tebexInvoiceRef(array $data): string
    {
        if (isset($data['nexora_invoice']) && is_scalar($data['nexora_invoice']) && ctype_digit((string) $data['nexora_invoice'])) {
            return (string) $data['nexora_invoice'];
        }
        foreach ($data as $value) {
            if (is_array($value)) {
                $found = self::tebexInvoiceRef($value);
                if ($found !== '') {
                    return $found;
                }
            }
        }

        return '';
    }

    /** "Test connection": the webstore, its currency and the dynamic category. */
    private function tebexTest(): string
    {
        if (! $this->tebexReady()) {
            return 'Tebex needs the public token, the private key and the ID of a "Dynamic" category.';
        }
        try {
            $res = $this->tebex()->get($this->tebexAccount());
            if (! $res->successful()) {
                return 'Tebex refused the public token / private key (' . self::tebexError($res) . ').';
            }
            $currency = strtoupper((string) ($res->json('data.currency') ?? ''));
            if ($currency !== '' && $currency !== $this->bm->currency()) {
                return 'The Tebex webstore uses ' . $currency . ', the Billing Module uses ' . $this->bm->currency() . '. Set the same currency in both.';
            }
            $cat = $this->tebex()->get($this->tebexAccount() . '/categories/' . $this->tebexCategory());
            if (! $cat->successful()) {
                return 'Tebex: category ' . $this->tebexCategory() . ' was not found (' . self::tebexError($cat) . '). Create a category of the type "Dynamic" and enter its ID.';
            }
            $type = strtolower((string) ($cat->json('data.type') ?? ''));
            if ($type !== '' && $type !== 'dynamic') {
                return 'Tebex: category ' . $this->tebexCategory() . ' is of the type "' . $type . '". It has to be a "Dynamic" category.';
            }

            return 'ok';
        } catch (Throwable $e) {
            return 'Tebex could not be reached: ' . mb_substr($e->getMessage(), 0, 120);
        }
    }

    /* ------------------------------------------------------------------ Payment methods (Account → Balance) */

    /** Remembers (masked) which PayPal account paid an invoice, so Account → Balance can show it. Nothing sensitive is kept. */
    private function rememberPayer(int $invoiceId, string $email): void
    {
        if (! filter_var($email, FILTER_VALIDATE_EMAIL)) {
            return;
        }
        try {
            Cache::forever('nexora:bm:payer:' . $invoiceId, self::maskEmail($email));
        } catch (Throwable) {
            // Only a nice-to-have.
        }
    }

    /** name@example.com → n***@example.com */
    private static function maskEmail(string $email): string
    {
        [$user, $domain] = array_pad(explode('@', $email, 2), 2, '');

        return mb_substr($user, 0, 1) . '***@' . $domain;
    }

    /**
     * How a paid invoice was paid: the "payment method" shown on Account → Balance. The panel keeps no card data:
     * Stripe (and Paddle) are asked for the card of that payment once and the answer is cached; for PayPal only
     * "PayPal was used" is known (plus the masked PayPal e-mail when it was seen at the payment).
     *
     * @return array{gateway: string, type: string, brand: string, last4: string, exp_month: int, exp_year: int, wallet: string, email: string, test: bool, used_at: string|null}|null
     */
    public function methodOf(object $invoice, bool $lookup = true): ?array
    {
        $gateway = (string) ($invoice->gateway ?? '');
        if (! in_array($gateway, ['stripe', 'paypal', 'paddle', 'tebex'], true)) {
            return null;
        }
        $test = (bool) ($invoice->is_test ?? false);
        $out = [
            'gateway' => $gateway,
            'type' => $gateway === 'paypal' ? 'paypal' : 'other',
            'brand' => '',
            'last4' => '',
            'exp_month' => 0,
            'exp_year' => 0,
            'wallet' => '',
            'email' => '',
            'test' => $test,
            'used_at' => ! empty($invoice->paid_at) ? \Carbon\CarbonImmutable::parse((string) $invoice->paid_at)->toIso8601String() : null,
        ];
        if ($gateway === 'paypal') {
            $email = Cache::get('nexora:bm:payer:' . $invoice->id);
            $out['email'] = is_string($email) ? $email : '';

            return $out;
        }
        if ($gateway === 'tebex') {
            // Tebex does not tell which card / method was used: only "Tebex".
            return $out;
        }
        $details = $gateway === 'stripe'
            ? $this->stripeMethod((string) $invoice->gateway_ref, $test, $lookup)
            : $this->paddleMethod((string) $invoice->gateway_ref, $test, $lookup);

        return array_merge($out, $details);
    }

    /**
     * The payment method of a Stripe payment (card brand, last 4 digits, expiry) read from the PaymentIntent.
     *
     * @return array<string, mixed>
     */
    private function stripeMethod(string $ref, bool $test, bool $lookup): array
    {
        if (preg_match('/^pi_[A-Za-z0-9_]{8,250}$/', $ref) !== 1) {
            return [];
        }
        $key = 'nexora:bm:pm:stripe:' . $ref;
        $cached = Cache::get($key);
        if (is_array($cached)) {
            return $cached;
        }
        // Keys of the other mode (test / live) can not read this payment.
        if (! $lookup || ! $this->stripeReady() || $test !== $this->stripeTest()) {
            return [];
        }
        try {
            $res = $this->stripe()->get('https://api.stripe.com/v1/payment_intents/' . rawurlencode($ref), ['expand' => ['payment_method']]);
            $pm = $res->successful() ? ($res->json('payment_method') ?? null) : null;
            if (! is_array($pm)) {
                return [];
            }
            $type = preg_replace('/[^a-z0-9_]/', '', strtolower((string) ($pm['type'] ?? ''))) ?: 'other';
            $out = ['type' => $type];
            if ($type === 'card' && is_array($pm['card'] ?? null)) {
                $card = $pm['card'];
                $out += [
                    'brand' => preg_replace('/[^a-z_]/', '', strtolower((string) ($card['brand'] ?? ''))) ?: '',
                    'last4' => preg_match('/^\d{4}$/', (string) ($card['last4'] ?? '')) === 1 ? (string) $card['last4'] : '',
                    'exp_month' => max(0, min(12, (int) ($card['exp_month'] ?? 0))),
                    'exp_year' => max(0, min(9999, (int) ($card['exp_year'] ?? 0))),
                    'wallet' => preg_replace('/[^a-z_]/', '', strtolower((string) ($card['wallet']['type'] ?? ''))) ?: '',
                ];
            }
            Cache::put($key, $out, now()->addYear());

            return $out;
        } catch (Throwable $e) {
            Log::info('Nexora billing: could not read the Stripe payment method', ['error' => mb_substr($e->getMessage(), 0, 120)]);

            return [];
        }
    }

    /**
     * The payment method of a Paddle transaction (card brand, last 4 digits, expiry) when Paddle tells it.
     *
     * @return array<string, mixed>
     */
    private function paddleMethod(string $ref, bool $test, bool $lookup): array
    {
        if (preg_match('/^txn_[a-z0-9]{10,60}$/i', $ref) !== 1) {
            return [];
        }
        $key = 'nexora:bm:pm:paddle:' . $ref;
        $cached = Cache::get($key);
        if (is_array($cached)) {
            return $cached;
        }
        if (! $lookup || ! $this->paddleReady() || $test !== $this->paddleSandbox()) {
            return [];
        }
        try {
            $data = $this->paddle()->get($this->paddleApi() . '/transactions/' . $ref)->json('data');
            $payments = is_array($data) ? (array) ($data['payments'] ?? []) : [];
            $payment = null;
            foreach ($payments as $p) {
                if (is_array($p) && ($p['status'] ?? '') === 'captured') {
                    $payment = $p;
                    break;
                }
            }
            $payment ??= is_array($payments[0] ?? null) ? $payments[0] : null;
            $method = is_array($payment) ? ($payment['method_details'] ?? null) : null;
            if (! is_array($method)) {
                return [];
            }
            $type = preg_replace('/[^a-z0-9_]/', '', strtolower((string) ($method['type'] ?? ''))) ?: 'other';
            $out = ['type' => $type];
            if ($type === 'card' && is_array($method['card'] ?? null)) {
                $card = $method['card'];
                $out += [
                    'brand' => preg_replace('/[^a-z_]/', '', strtolower((string) ($card['type'] ?? ''))) ?: '',
                    'last4' => preg_match('/^\d{4}$/', (string) ($card['last4'] ?? '')) === 1 ? (string) $card['last4'] : '',
                    'exp_month' => max(0, min(12, (int) ($card['expiry_month'] ?? 0))),
                    'exp_year' => max(0, min(9999, (int) ($card['expiry_year'] ?? 0))),
                ];
            }
            Cache::put($key, $out, now()->addYear());

            return $out;
        } catch (Throwable $e) {
            Log::info('Nexora billing: could not read the Paddle payment method', ['error' => mb_substr($e->getMessage(), 0, 120)]);

            return [];
        }
    }

    /** Checks the keys from the admin page ("Test connection"). @return array<string, string> */
    public function test(): array
    {
        $out = [];
        if ($this->s('bm_stripe_enabled') === '1') {
            try {
                if (! $this->stripeReady()) {
                    throw new BillingException($this->stripeTest() ? 'Stripe Test Mode needs a test secret key (sk_test_...).' : 'Stripe needs a secret key (sk_live_...).');
                }
                $res = $this->stripe()->get('https://api.stripe.com/v1/balance');
                $out['stripe'] = $res->successful()
                    ? 'ok' . ($this->stripeTest() ? ' (test mode)' : '')
                    : 'Stripe refused the ' . ($this->stripeTest() ? 'test ' : '') . 'secret key (HTTP ' . $res->status() . ').' . ($this->stripeTest() && ! $this->stripeReady() ? ' Test mode needs a key that starts with sk_test_.' : '');
            } catch (BillingException $e) {
                $out['stripe'] = $e->getMessage();
            } catch (Throwable $e) {
                $out['stripe'] = 'Stripe could not be reached: ' . mb_substr($e->getMessage(), 0, 120);
            }
        }
        if ($this->s('bm_paddle_enabled') === '1') {
            if (! $this->paddleReady()) {
                $out['paddle'] = 'Paddle needs the API key and the client-side token (live_… or test_…).';
            } else {
                try {
                    $res = $this->paddle()->get($this->paddleApi() . '/event-types');
                    $out['paddle'] = $res->successful() ? 'ok' : 'Paddle refused the API key (HTTP ' . $res->status() . ').' . ($this->paddleSandbox() ? ' Sandbox keys only work with Sandbox on, live keys with it off.' : '');
                } catch (Throwable $e) {
                    $out['paddle'] = 'Paddle could not be reached: ' . mb_substr($e->getMessage(), 0, 120);
                }
            }
        }
        if ($this->s('bm_tebex_enabled') === '1') {
            $out['tebex'] = $this->tebexTest();
        }
        if ($this->s('bm_paypal_enabled') === '1') {
            $mode = $this->paypalMode();
            if ($mode === 'email') {
                $out['paypal'] = 'ok';
            } elseif ($mode === 'api') {
                try {
                    Cache::forget('nexora-bm-paypal-token-' . md5($this->s('bm_paypal_client_id') . ($this->sandbox() ? 's' : 'l')));
                    $this->paypalToken();
                    $out['paypal'] = 'ok';
                } catch (Throwable $e) {
                    $out['paypal'] = $e->getMessage();
                }
            } else {
                $out['paypal'] = 'PayPal is missing its e-mail address or Client ID / Secret.';
            }
        }

        return $out;
    }
}
