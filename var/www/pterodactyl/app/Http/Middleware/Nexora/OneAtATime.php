<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. See LICENSE.txt.
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Middleware\Nexora;

use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

/**
 * 1.66.2: "nexora.once" on the routes that create, buy or spend something (order, free server, renew, ticket,
 * snapshot, reinstall, egg switch, transfer...).
 *
 * While one request of a user is working on an action, the same action of the same user (same route, same
 * server / invoice / ticket) is refused with 429 instead of running a second time. Double clicks, refresh +
 * click, two tabs or a script firing the request in parallel therefore give exactly one result, and limits such
 * as "max. 2 free servers" or "max. 3 open tickets" can not be passed by sending requests at the same moment.
 *
 * The lock is atomic in the panel's cache (Redis, database or file) and is released as soon as the request is
 * answered; the time limit is only a safety net if PHP stops in the middle. Guests are keyed by IP address.
 * Usage: ->middleware('nexora.once') or ->middleware('nexora.once:300') for actions that take longer.
 */
class OneAtATime
{
    public function handle(Request $request, Closure $next, string $seconds = '120'): Response
    {
        if (in_array($request->getMethod(), ['GET', 'HEAD', 'OPTIONS'], true)) {
            return $next($request);
        }

        $route = $request->route();
        $who = $request->user()?->getAuthIdentifier();
        $key = 'nexora:once:' . sha1(implode('|', [
            $who !== null ? 'u' . $who : 'ip' . $request->ip(),
            $route?->uri() ?? $request->path(),
            json_encode($route?->parameters() ?? []),
        ]));

        try {
            $lock = Cache::lock($key, max(5, min(900, (int) $seconds)));
            $got = $lock->get();
        } catch (Throwable $e) {
            // A cache that can not lock must never take the panel down: work as before.
            report($e);

            return $next($request);
        }

        if (! $got) {
            $message = 'This is already in progress. Please wait a moment.';

            return new JsonResponse([
                'errors' => [['code' => 'TooManyRequestsHttpException', 'status' => '429', 'detail' => $message]],
                'message' => $message,
            ], 429, ['Retry-After' => '3']);
        }

        try {
            return $next($request);
        } finally {
            try {
                $lock->release();
            } catch (Throwable) {
                // expires on its own
            }
        }
    }
}
