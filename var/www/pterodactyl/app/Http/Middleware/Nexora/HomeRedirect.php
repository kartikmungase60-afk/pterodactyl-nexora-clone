<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:48c9135c21
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Middleware\Nexora;

use Closure;
use Illuminate\Http\Request;
use Pterodactyl\Nexora\NexoraSettings;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

/**
 * All-in-One Website (Theme Editor → Addons): a visitor that is not signed in and opens the
 * panel's address ("/") lands on the website (/home). Signed in users get the dashboard as
 * always, and can open /home any time. Pushed onto the "web" group from routes/nexora.php.
 */
class HomeRedirect
{
    public function handle(Request $request, Closure $next): Response
    {
        if ($request->isMethod('GET') && $request->path() === '/' && ! $request->expectsJson()) {
            try {
                $s = app(NexoraSettings::class);
                if ($s->bool('home_enabled') && $s->bool('bm_enabled') && $s->get('home_guest_redirect', '1') === '1' && $request->user() === null) {
                    return redirect('/home');
                }
            } catch (Throwable) {
                // never block the panel
            }
        }

        return $next($request);
    }
}
