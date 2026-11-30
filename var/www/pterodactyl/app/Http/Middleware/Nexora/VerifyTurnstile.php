<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:57b0d65789
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Middleware\Nexora;

use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Pterodactyl\Nexora\NexoraSettings;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

/**
 * Cloudflare Turnstile on sign in and sign up (Theme Editor → Sign In / Sign Up).
 * Pushed onto the "web" middleware group from routes/nexora-auth.php; it only acts on
 * POST /auth/login and POST /auth/register, and only when Turnstile is enabled with keys.
 */
class VerifyTurnstile
{
    private const array PATHS = ['auth/login', 'auth/register', 'api/auth/login', 'api/auth/register'];

    public function __construct(private NexoraSettings $settings) {}

    public function handle(Request $request, Closure $next): Response
    {
        // 1.8.27: the panel's own Google reCAPTCHA only runs while it is switched on in Theme Editor -> Addons ->
        // Google reCAPTCHA (off by default: the Nexora check in the form replaces it). Set before the page is
        // rendered and before the panel's "recaptcha" route middleware runs, so both follow it.
        if (! $this->settings->bool('google_recaptcha')) {
            config(['recaptcha.enabled' => false]);
        }

        if (! $request->isMethod('POST') || ! in_array(trim($request->path(), '/'), self::PATHS, true)) {
            return $next($request);
        }

        // 1.8.27: the Nexora "I am not a robot" box in the form (Addons -> Sign In Captcha, on by default).
        if ($this->settings->formCaptcha()) {
            $token = (string) $request->input('nx-captcha-token', '');
            if ($token === '' || ! \Pterodactyl\Nexora\Captcha::useFormToken($request, $token)) {
                return $this->fail('Please confirm that you are not a robot.');
            }
        }

        if (! $this->settings->turnstileReady()) {
            return $next($request);
        }

        $token = (string) $request->input('cf-turnstile-response', '');
        if ($token === '' || strlen($token) > 2048) {
            return $this->fail('Please complete the captcha.');
        }

        try {
            $result = Http::asForm()->timeout(8)->connectTimeout(5)->post('https://challenges.cloudflare.com/turnstile/v0/siteverify', [
                'secret' => $this->settings->get('turnstile_client_secret'),
                'response' => $token,
                'remoteip' => $request->ip(),
            ])->json();
        } catch (Throwable $e) {
            // Cloudflare unreachable: do not lock everyone out of the panel.
            Log::warning('Nexora: Turnstile verification skipped, Cloudflare could not be reached: ' . $e->getMessage());

            return $next($request);
        }

        if (! is_array($result) || ($result['success'] ?? false) !== true) {
            return $this->fail('Captcha verification failed, please try again.');
        }

        return $next($request);
    }

    private function fail(string $message): JsonResponse
    {
        return new JsonResponse([
            'errors' => [['code' => 'TurnstileFailed', 'status' => '422', 'detail' => $message]],
            'message' => $message,
        ], 422);
    }
}
