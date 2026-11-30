<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:9314f46359
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Nexora\Control;
use Pterodactyl\Nexora\Demo;
use Throwable;

/**
 * 1.8.3: the "Get Nexora" pop-up, switched on from /control (off by default).
 *   GET /nexora/api/promo   what the signed-in user should see, or {show: false}
 *
 * Audience "demo": only the demo account (Admin -> Users -> Demo Account), right after it signs in.
 * Audience "everyone": every signed-in user.
 */
class PromoController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        $user = $request->user();
        $promo = Control::promo();

        $show = false;
        if ($user !== null && $promo['enabled']) {
            try {
                $show = $promo['audience'] === 'everyone' || (Demo::enabled() && Demo::isDemoAccount($user));
            } catch (Throwable) {
                $show = false;
            }
        }
        if (! $show) {
            return new JsonResponse(['show' => false]);
        }

        return new JsonResponse([
            'show' => true,
            'version' => $promo['version'],
            // Changes with every sign in (the session id is renewed then), so the pop-up greets each new demo login.
            'session' => substr(hash('sha256', (string) $request->session()->getId()), 0, 12),
            'badge' => $promo['badge'],
            'title' => $promo['title'],
            'text' => $promo['text'],
            'button' => $promo['button'],
            'url' => $promo['url'],
            'image' => $promo['image'] !== '' ? $promo['image'] : null,
            'coupon' => $this->coupon($request, $promo),
        ]);
    }

    /**
     * 1.8.4: claim the discount coupon. The code is revealed only here, once per visitor, until the limit is reached.
     *   POST /nexora/api/promo/claim
     */
    public function claim(Request $request): JsonResponse
    {
        abort_unless($this->visible($request), 404);
        $result = Control::claim($this->who($request));

        return new JsonResponse($result, $result['ok'] ? 200 : 409);
    }

    private function visible(Request $request): bool
    {
        $user = $request->user();
        $promo = Control::promo();
        if ($user === null || ! $promo['enabled']) {
            return false;
        }
        try {
            return $promo['audience'] === 'everyone' || (Demo::enabled() && Demo::isDemoAccount($user));
        } catch (Throwable) {
            return false;
        }
    }

    /**
     * One claim per visitor. The demo account is shared by everyone, so the visitor is the address, not the user;
     * only a keyed hash of it is stored, never the address itself.
     */
    private function who(Request $request): string
    {
        return substr(hash_hmac('sha256', (string) $request->ip(), (string) config('app.key')), 0, 24);
    }

    /** @param array<string, mixed> $promo */
    private function coupon(Request $request, array $promo): ?array
    {
        if (! $promo['coupon_enabled']) {
            return null;
        }
        $limit = (int) $promo['coupon_limit'];
        $claimed = Control::hasClaimed($this->who($request));
        $left = $limit > 0 ? max(0, $limit - Control::claimCount()) : null;

        return [
            'percent' => (int) $promo['coupon_percent'],
            'note' => (string) $promo['coupon_note'],
            'limit' => $limit > 0 ? $limit : null,
            'left' => $left,
            'claimed' => $claimed,
            // Only for a visitor who already claimed it; everyone else gets it from the claim request.
            'code' => $claimed ? (string) $promo['coupon_code'] : null,
        ];
    }
}
