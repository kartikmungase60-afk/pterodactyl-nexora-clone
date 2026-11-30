<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:fe28803a36
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Middleware\Nexora;

use Closure;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Router;
use Pterodactyl\Http\Controllers\Nexora\WebsiteController;
use Pterodactyl\Nexora\CustomRoutes;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

/**
 * 1.8.33 Custom Routes (Theme Editor → Addons → Custom Routes). Pushed onto the "web" group from routes/nexora.php,
 * before HomeRedirect. Only page loads (GET, not JSON) are touched:
 *
 *   /                  the website (when it is on), or the dashboard right after signing in, for "/?tickets=..."
 *                      and the like, and for signed in users when "Signed In Users Open the Dashboard" is on
 *   /home              → /            (the website moved; /home/<page> stays)
 *   /auth/login        → /login       (the old address; the panel's own POST /auth/login is not touched)
 *   /auth/register     → /register
 *   /login, /register  signed in users go to the dashboard
 *
 * /dashboard, /login and /register themselves are served by the panel's catch-all page route; the router inside
 * the page maps them to its own paths (nexora/routes/history.ts).
 */
class NexoraRoutes
{
    public function handle(Request $request, Closure $next): Response
    {
        if (! $request->isMethod('GET') || $request->expectsJson() || $request->ajax()) {
            return $next($request);
        }
        try {
            $c = CustomRoutes::config();
            if (! $c['enabled']) {
                return $next($request);
            }
            $path = '/' . trim($request->path(), '/');
            $user = $request->user();

            if ($path === '/') {
                return $this->root($request, $next, $c, $user !== null);
            }

            if ($c['old'] && $path === '/home' && $request->getQueryString() === null && CustomRoutes::homeAtRoot()) {
                return new RedirectResponse('/', 301);
            }

            if ($user !== null && ($path === $c['login'] || $path === $c['register']) && $c['login'] !== '/auth/login') {
                return new RedirectResponse(CustomRoutes::withQuery($c['dashboard'], $request));
            }

            if ($c['old'] && $path === '/auth/login' && $c['login'] !== '/auth/login') {
                return new RedirectResponse(CustomRoutes::withQuery($c['login'], $request));
            }
            if ($c['old'] && $path === '/auth/register' && $c['register'] !== '/auth/register') {
                return new RedirectResponse(CustomRoutes::withQuery($c['register'], $request));
            }
        } catch (Throwable) {
            // never block the panel
        }

        return $next($request);
    }

    /** @param  array{enabled: bool, dashboard: string, login: string, register: string, home_root: bool, signed_in: bool, old: bool}  $c */
    private function root(Request $request, Closure $next, array $c, bool $signedIn): Response
    {
        if ($c['dashboard'] === '/') {
            return $next($request);
        }
        $toDashboard = CustomRoutes::dashboardQuery($request)
            || ($signedIn && (CustomRoutes::justSignedIn($request) || CustomRoutes::fromAuthPage($request) || $c['signed_in']));
        if ($toDashboard) {
            return new RedirectResponse(CustomRoutes::withQuery($c['dashboard'], $request));
        }
        if (! CustomRoutes::homeAtRoot()) {
            // No website: "/" keeps the dashboard, under its own address.
            return new RedirectResponse(CustomRoutes::withQuery($c['dashboard'], $request));
        }

        // The website itself, on "/".
        $result = app()->call([app(WebsiteController::class), 'home'], ['request' => $request]);

        return Router::toResponse($request, $result);
    }
}
