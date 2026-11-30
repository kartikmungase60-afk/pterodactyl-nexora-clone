<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. See LICENSE.txt.
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Nexora\BillingReferrals;
use Throwable;

/**
 * GET /r/<code> (1.68.0, public): a referral link. Remembers the code in the visitor's browser and opens sign up
 * (or the website, as set in the Billing Module). Signed in users and unknown codes simply go on.
 */
class ReferralController extends Controller
{
    public function visit(Request $request, string $code): RedirectResponse
    {
        try {
            if (! BillingReferrals::enabled()) {
                return redirect('/');
            }
            if ($request->user() !== null) {
                return redirect('/?billing=games');
            }
            $known = BillingReferrals::click($request, $code);
            $rules = BillingReferrals::rules();
            $target = $rules['landing'] === 'home' ? '/home' : '/auth/register';
            $response = redirect($target);
            if ($known !== null) {
                // Not for scripts: HttpOnly; Lax so it comes back when the visitor opens sign up from the link.
                $response->withCookie(cookie(BillingReferrals::COOKIE, $known, $rules['cookie'] * 1440, '/', null, $request->isSecure(), true, false, 'lax'));
            }

            return $response;
        } catch (Throwable) {
            return redirect('/');
        }
    }
}
