<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:c95613c784
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Pterodactyl\Nexora\BillingModule;
use Pterodactyl\Http\Controllers\Controller;
use Throwable;

/**
 * Billing Module: messages from the payment providers (no session, no CSRF token).
 *   POST /nexora/billing/webhook/stripe   Stripe webhook (checkout.session.completed), signed with the webhook secret
 *   POST /nexora/billing/ipn/paypal       PayPal IPN (e-mail mode), verified with PayPal
 *   POST /nexora/billing/webhook/paddle   Paddle webhook (transaction.completed), signed with the webhook secret
 *   GET  /nexora/billing/paddle           the Paddle checkout page (set it as the default payment link in Paddle)
 *   POST /nexora/billing/webhook/tebex    Tebex webhook (payment.completed, validation.webhook), signed with the webhook secret
 * Both only confirm payments after reading them back from Stripe / PayPal.
 */
class BillingWebhookController extends Controller
{
    public function stripe(Request $request): Response
    {
        $bm = BillingModule::make();
        if (! $bm->enabled() || ! BillingModule::ready()) {
            return new Response('disabled', 404);
        }
        try {
            $ok = $bm->gateways()->stripeWebhook($request->getContent(), (string) $request->header('Stripe-Signature', ''));
        } catch (Throwable $e) {
            report($e);

            return new Response('error', 500);
        }

        return new Response($ok ? 'ok' : 'invalid', $ok ? 200 : 400);
    }

    public function paddle(Request $request): Response
    {
        $bm = BillingModule::make();
        if (! $bm->enabled() || ! BillingModule::ready()) {
            return new Response('disabled', 404);
        }
        try {
            $ok = $bm->gateways()->paddleWebhook($request->getContent(), (string) $request->header('Paddle-Signature', ''));
        } catch (Throwable $e) {
            report($e);

            return new Response('error', 500);
        }

        return new Response($ok ? 'ok' : 'invalid', $ok ? 200 : 400);
    }

    /** The page Paddle sends the user to (default payment link): opens Paddle's checkout for ?_ptxn=. */
    public function paddleCheckout(Request $request): \Illuminate\View\View|\Illuminate\Http\RedirectResponse
    {
        $bm = BillingModule::make();
        if (! $bm->enabled() || ! BillingModule::ready() || ! $bm->gateways()->paddleReady()) {
            return redirect('/?billing=invoices');
        }
        $txn = (string) $request->query('_ptxn', '');
        $invoice = preg_match('/^txn_[a-z0-9]{10,60}$/i', $txn)
            ? \Illuminate\Support\Facades\DB::table(BillingModule::T_INVOICES)->where('gateway_ref', $txn)->first(['id'])
            : null;
        $back = $invoice ? '/?billing=invoices&invoice=' . $invoice->id : '/?billing=invoices';
        $s = $bm->settings();

        return view('nexora.paddle', [
            'token' => $bm->gateways()->paddleToken(),
            'sandbox' => $bm->gateways()->paddleSandbox(),
            'success' => $back . '&pay=paddle&txn=' . rawurlencode($txn),
            'cancel' => $back . ($invoice ? '&pay=cancelled' : ''),
            'name' => $s->get('site_name') ?: (string) config('app.name', 'Pterodactyl'),
            'css' => \Pterodactyl\Nexora\NexoraCss::build($s->all()),
            'mode' => $s->get('default_mode', 'dark') === 'light' ? 'light' : 'dark',
        ]);
    }

    public function tebex(Request $request): \Symfony\Component\HttpFoundation\Response
    {
        $bm = BillingModule::make();
        if (! $bm->enabled() || ! BillingModule::ready()) {
            return new Response('disabled', 404);
        }
        try {
            $out = $bm->gateways()->tebexWebhook($request->getContent(), (string) $request->header('X-Signature', ''));
        } catch (Throwable $e) {
            report($e);

            return new Response('error', 500);
        }

        // The validation event needs a JSON answer with its id.
        return is_array($out['body'])
            ? new \Illuminate\Http\JsonResponse($out['body'], $out['status'])
            : new Response($out['body'], $out['status']);
    }

    public function paypal(Request $request): Response
    {
        $bm = BillingModule::make();
        if (! $bm->enabled() || ! BillingModule::ready()) {
            return new Response('disabled', 404);
        }
        try {
            $bm->gateways()->paypalIpn($request->getContent());
        } catch (Throwable $e) {
            report($e);

            return new Response('error', 500);
        }

        // PayPal only needs a 200; anything else makes it retry for days.
        return new Response('ok', 200);
    }
}
