<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:5be9ddc33a
 */

declare(strict_types=1);

use Illuminate\Support\Facades\Route;
use Pterodactyl\Http\Controllers\Nexora\DemoController;
use Pterodactyl\Http\Controllers\Nexora\RegisterController;
use Pterodactyl\Http\Controllers\Nexora\SocialController;

/*
|--------------------------------------------------------------------------
| Nexora theme guest routes: sign up and social sign in
|--------------------------------------------------------------------------
| Included from routes/auth.php (prefix: /auth, middleware: guest).
*/

// Cloudflare Turnstile on POST /auth/login and /auth/register (does nothing unless enabled with keys).
foreach (['web', 'api'] as $nexoraGroup) {
    app('router')->pushMiddlewareToGroup($nexoraGroup, \Pterodactyl\Http\Middleware\Nexora\VerifyTurnstile::class);
}

app('router')->aliasMiddleware('nexora.once', \Pterodactyl\Http\Middleware\Nexora\OneAtATime::class);

Route::middleware(['throttle:authentication'])->group(function (): void {
    Route::post('/register', RegisterController::class)->middleware(['recaptcha', 'nexora.once']);
    // 1.8.27: "Confirm the E-mail First": who an e-mail link belongs to, and the password that creates the account.
    Route::post('/register/verify', [RegisterController::class, 'verifyInfo']);
    Route::post('/register/complete', [RegisterController::class, 'complete'])->middleware('nexora.once');
    // "Try the demo" (Admin → Users → Demo Account).
    Route::post('/demo', [DemoController::class, 'login'])->middleware('nexora.once');

    Route::get('/social/{provider}/redirect', [SocialController::class, 'redirect'])
        ->where('provider', \Pterodactyl\Nexora\SocialProviders::PATTERN);
    // 1.8.6: Sign in with Apple posts its answer back from appleid.apple.com (no CSRF token, no session cookie):
    // applePost() only keeps it for a minute and sends the browser on to the GET callback below, which checks it.
    Route::post('/social/apple/callback', [SocialController::class, 'applePost'])
        ->withoutMiddleware(['guest', \Pterodactyl\Http\Middleware\VerifyCsrfToken::class, \Illuminate\Foundation\Http\Middleware\VerifyCsrfToken::class, \Illuminate\Foundation\Http\Middleware\ValidateCsrfToken::class]);
    // Also used to connect an account from Account → Overview, so signed in users may reach it.
    Route::get('/social/{provider}/callback', [SocialController::class, 'callback'])
        ->where('provider', \Pterodactyl\Nexora\SocialProviders::PATTERN)
        ->withoutMiddleware('guest');
});
