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
use Illuminate\Http\Response as HttpResponse;
use Pterodactyl\Nexora\Captcha;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

/**
 * Nexora Captcha (1.67.0): in front of every page of the panel, the sign in pages and the website.
 *
 *   - blocked address (too many failed checks) -> "Access blocked" page / 403
 *   - script or automated browser (when "Block bots right away" is on) -> 403 right away
 *   - no valid pass (first visit, the time set by the admin is over, or too many requests per minute)
 *       page  -> the captcha page in place of the page; after the check the same address opens again
 *       API   -> 429 with "X-Nexora-Captcha: required"; the panel then reloads and shows the captcha
 *
 * Never touched: Wings (/api/remote), API keys, payment webhooks, the license check, the captcha's own routes.
 * Cost when it is on: 2 cache operations per request (one read, one counter).
 */
class NexoraCaptcha
{
    public function handle(Request $request, Closure $next): Response
    {
        try {
            $captcha = Captcha::make();
            if (! $captcha->enabled() || Captcha::excluded($request)) {
                return $next($request);
            }
        } catch (Throwable) {
            return $next($request);
        }

        if ($captcha->allowed($request)) {
            return $next($request);
        }

        $state = $captcha->state($request);
        if ($state['ban'] > time()) {
            return $this->blocked($request, $captcha, $state['ban']);
        }

        if ($captcha->on('captcha_block_bots', true) && $captcha->botReason($request) !== null) {
            return $this->script($request, $captcha);
        }

        $area = Captcha::area($request);
        if (! $captcha->on('captcha_' . $area, true)) {
            return $next($request);
        }
        // Search engines may read the website (only reached here when allowed, see botReason()).
        if ($area === 'website' && $captcha->isSearchEngine($request)) {
            return $next($request);
        }

        $user = null;
        try {
            $user = $request->user();
        } catch (Throwable) {
            $user = null;
        }
        if ($user !== null && $user->root_admin && ! $captcha->on('captcha_admins')) {
            return $next($request);
        }

        $captcha->count($request, $user !== null);

        // Signed in users: the timed check only when the admin wants it for everyone; too many requests always.
        $timed = $captcha->interval() > 0 && ($user === null || $captcha->get('captcha_who', 'everyone') === 'everyone');
        if (! $timed && $state['flag'] === 0) {
            return $next($request);
        }
        if ($captcha->passed($request, $state['flag'])) {
            return $next($request);
        }

        return $this->ask($request, $captcha);
    }

    private static function wantsPage(Request $request): bool
    {
        return in_array($request->getMethod(), ['GET', 'HEAD'], true)
            && ! $request->ajax()
            && ! $request->expectsJson()
            && str_contains(strtolower((string) $request->header('Accept', 'text/html')), 'text/html');
    }

    private function ask(Request $request, Captcha $captcha): Response
    {
        if (! self::wantsPage($request)) {
            $msg = 'Please confirm that you are human: reload the page.';

            return new JsonResponse([
                'errors' => [['code' => 'NexoraCaptchaRequired', 'status' => '429', 'detail' => $msg]],
                'message' => $msg,
            ], 429, ['X-Nexora-Captcha' => 'required', 'Cache-Control' => 'no-store']);
        }

        return $this->page($captcha->pageConfig($request, $captcha->challenge($request)), 403);
    }

    private function blocked(Request $request, Captcha $captcha, int $until): Response
    {
        if (! self::wantsPage($request)) {
            $msg = 'Access from your network is blocked for a while.';

            return new JsonResponse(['errors' => [['code' => 'NexoraCaptchaBlocked', 'status' => '403', 'detail' => $msg]], 'message' => $msg], 403,
                ['X-Nexora-Captcha' => 'blocked', 'Retry-After' => (string) max(60, $until - time()), 'Cache-Control' => 'no-store']);
        }

        return $this->page($captcha->pageConfig($request, null, 'blocked', $until), 403, ['Retry-After' => (string) max(60, $until - time())]);
    }

    private function script(Request $request, Captcha $captcha): Response
    {
        if (! self::wantsPage($request)) {
            return new JsonResponse(['errors' => [['code' => 'NexoraCaptchaBot', 'status' => '403', 'detail' => 'Automated access is not allowed.']], 'message' => 'Automated access is not allowed.'], 403,
                ['Cache-Control' => 'no-store']);
        }

        return $this->page($captcha->pageConfig($request, null, 'script'), 403);
    }

    /** @param array<string, string> $headers */
    private function page(array $config, int $status, array $headers = []): Response
    {
        $html = view('nexora.captcha', ['config' => $config])->render();

        return new HttpResponse($html, $status, $headers + [
            'Content-Type' => 'text/html; charset=UTF-8',
            'Cache-Control' => 'no-store, max-age=0',
            'X-Robots-Tag' => 'noindex, nofollow',
            'X-Nexora-Captcha' => $config['mode'] === 'check' ? 'required' : $config['mode'],
            'X-Frame-Options' => 'SAMEORIGIN',
        ]);
    }
}
