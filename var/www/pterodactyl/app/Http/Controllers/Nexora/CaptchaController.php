<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. See LICENSE.txt.
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Nexora\Captcha;

/**
 * Nexora Captcha (1.67.0), public on purpose (the visitor is not signed in yet):
 *   POST /nexora-captcha/verify        the tick (+ proof of work and how the visitor got there), or the picture answer
 *   GET  /nexora-captcha/image/{id}    the picture of the picture step
 *   GET  /nexora-captcha/preview       the page for the Theme Editor preview (admins)
 */
class CaptchaController extends Controller
{
    /**
     * 1.8.27: a new check for the "I am not a robot" box of the Sign In / Sign Up form.
     * 1.8.30: also for the captcha page, which used to reload the whole page (and could loop) when a check expired.
     */
    public function challenge(Request $request): JsonResponse
    {
        $captcha = Captcha::make();
        abort_unless($captcha->signinEnabled() || $captcha->enabled(), 404);
        $state = $captcha->state($request);
        if ($state['ban'] > time()) {
            return $this->answer(['result' => 'blocked', 'minutes' => max(1, (int) ceil(($state['ban'] - time()) / 60))], 403);
        }

        return $this->answer(['result' => 'ready'] + $captcha->challenge($request));
    }

    public function verify(Request $request): JsonResponse
    {
        $captcha = Captcha::make();
        $form = $request->input('for') === 'form';
        abort_unless($form ? $captcha->signinEnabled() : $captcha->enabled(), 404);
        $state = $captcha->state($request);
        if ($state['ban'] > time()) {
            return $this->answer(['result' => 'blocked', 'minutes' => max(1, (int) ceil(($state['ban'] - time()) / 60))], 403);
        }

        $id = (string) $request->input('id', '');
        $c = $captcha->load($id);
        if ($c === null || ! Captcha::sameVisitor($c, $request)) {
            // Expired (10 minutes) or from another browser: start again. 1.8.30: the exact IP address is no longer
            // compared (it changes between IPv4 / IPv6, Cloudflare edges and mobile networks); see Captcha::bindKey().
            return $this->answer(['result' => 'expired']);
        }

        // Picture step.
        if ($request->has('tiles')) {
            if (! is_array($c['image'])) {
                return $this->answer(['result' => 'expired']);
            }
            $tiles = array_values(array_unique(array_map('intval', array_filter((array) $request->input('tiles', []), 'is_numeric'))));
            sort($tiles);
            if ($tiles === $c['image']['answer']) {
                return $this->pass($request, $captcha, $id);
            }
            $captcha->fail($request);
            if ((int) $c['images'] >= 4) {
                $captcha->forget($id);

                return $this->answer(['result' => 'expired']);
            }
            $img = $captcha->newImage($c);
            $captcha->store($id, $c);

            return $this->answer(['result' => 'wrong'] + $this->imageData($id, $img));
        }

        // A new picture on request (at most 4 per check).
        if ($request->boolean('another')) {
            if (! is_array($c['image']) || (int) $c['images'] >= 4) {
                return $this->answer(['result' => 'expired']);
            }
            $img = $captcha->newImage($c);
            $captcha->store($id, $c);

            return $this->answer(['result' => 'image'] + $this->imageData($id, $img));
        }

        // The tick.
        if (is_array($c['image'])) {
            return $this->answer(['result' => 'image'] + $this->imageData($id, ['target' => $c['image']['target']]));
        }
        $nonce = (string) $request->input('nonce', '');
        if (! Captcha::powOk((string) $c['salt'], $nonce, (int) $c['bits'])) {
            $captcha->fail($request);
            $captcha->forget($id);

            return $this->answer(['result' => 'bot'], 422);
        }
        $signals = $request->input('s', []);
        $verdict = $captcha->judge($c, is_array($signals) ? $signals : [], (string) $request->input('website', ''));
        if ($verdict === 'bot') {
            $captcha->fail($request);
            $captcha->forget($id);

            return $this->answer(['result' => 'bot'], 422);
        }
        if ($verdict === 'unsure') {
            $img = $captcha->newImage($c);
            $captcha->store($id, $c);

            return $this->answer(['result' => 'image'] + $this->imageData($id, $img));
        }

        return $this->pass($request, $captcha, $id);
    }

    public function image(Request $request, string $id): Response
    {
        $captcha = Captcha::make();
        $c = $captcha->load($id);
        abort_if($c === null || ! is_array($c['image']) || ! Captcha::sameVisitor($c, $request), 404);
        [$body, $type] = Captcha::render($c['image']);

        return new Response($body, 200, [
            'Content-Type' => $type,
            'Cache-Control' => 'no-store, max-age=0',
            'X-Content-Type-Options' => 'nosniff',
            'Content-Security-Policy' => "default-src 'none'; style-src 'unsafe-inline'",
        ]);
    }

    /** The page with the saved look, for the Theme Editor (it then sends the unsaved values itself). */
    public function preview(Request $request): Response
    {
        abort_unless((bool) $request->user()?->root_admin, 403);
        $captcha = Captcha::make();
        $config = $captcha->pageConfig($request, ['id' => 'preview', 'salt' => 'preview', 'bits' => 1], 'preview');

        return new Response(view('nexora.captcha', ['config' => $config])->render(), 200, ['Cache-Control' => 'no-store', 'X-Frame-Options' => 'SAMEORIGIN']);
    }

    private function pass(Request $request, Captcha $captcha, string $id): JsonResponse
    {
        $captcha->forget($id);
        // 1.8.27: the box in the sign in form gets a one-time token for the login request instead of the cookie.
        if ($request->input('for') === 'form') {
            return $this->answer(['result' => 'ok', 'token' => Captcha::issueFormToken($request)]);
        }
        $secure = $request->isSecure();
        $value = $captcha->passValue($request);

        return $this->answer(['result' => 'ok'])->withCookie(cookie(Captcha::COOKIE, $value, $captcha->passMinutes(), '/', null, $secure, true, false, 'lax'));
    }

    /** @param array{target: string} $img */
    private function imageData(string $id, array $img): array
    {
        return ['target' => $img['target'], 'image' => '/nexora-captcha/image/' . $id . '?r=' . bin2hex(random_bytes(4))];
    }

    private function answer(array $data, int $status = 200): JsonResponse
    {
        return new JsonResponse($data, $status, ['Cache-Control' => 'no-store']);
    }
}
