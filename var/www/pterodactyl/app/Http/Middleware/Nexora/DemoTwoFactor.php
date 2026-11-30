<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:adcc34d5fb
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Middleware\Nexora;

use Closure;
use Illuminate\Http\Request;
use Pterodactyl\Nexora\Demo;
use Pterodactyl\Http\Middleware\RequireTwoFactorAuthentication;
use Throwable;

/**
 * The panel's "require two-factor authentication" check, except for the demo account:
 * visitors can not set up 2FA on it (account changes are blocked), so with
 * "2FA required for all users" they would otherwise be stuck on the account page.
 * Bound in place of the panel's middleware from routes/nexora.php.
 *
 * 1.8.5: wraps the panel's middleware instead of extending it. As a subclass, any change of the panel's handle()
 * signature (Pterodactyl 2.0 beta) made PHP refuse to load this class, and every request that passes the 2FA check,
 * signing in included, ended in "500 Internal Server Error".
 */
class DemoTwoFactor
{
    public function handle(Request $request, Closure $next, mixed ...$args): mixed
    {
        try {
            if (Demo::enabled() && Demo::isDemoAccount($request->user())) {
                return $next($request);
            }
        } catch (Throwable) {
            // Fall through to the panel's check.
        }

        // build() makes the panel's own class (the container binding points here, so make() would loop).
        $panel = app()->build(RequireTwoFactorAuthentication::class);

        return $panel->handle($request, $next, ...$args);
    }
}
