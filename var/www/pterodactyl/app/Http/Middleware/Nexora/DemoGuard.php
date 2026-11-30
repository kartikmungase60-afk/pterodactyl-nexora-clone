<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:3c13b934e2
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Middleware\Nexora;

use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Pterodactyl\Nexora\Demo;
use Pterodactyl\Nexora\DemoTheme;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

/**
 * Demo account guard (Admin → Users → Demo Account). Pushed onto the "web" and "api"
 * middleware groups from routes/nexora.php; it does nothing for every other account.
 *
 *  - the demo account can never change its own account (email, password, 2FA, API keys,
 *    SSH keys, profile picture, name, connected accounts);
 *  - actions that can not be undone by the reset are blocked, whatever the permissions;
 *  - server pages follow the subuser permissions the admin picked for the demo;
 *  - when the reset period is over, the reset runs after the response is sent;
 *  - when the demo is switched off, the open demo sessions are signed out.
 */
class DemoGuard
{
    /** Blocked for every method (they change something even with GET). */
    private const array ALWAYS = [
        'api/client/account/two-factor*',
        'nexora/social/*',
        'nexora/gdrive/*',
        'auth/social/*',
    ];

    /** Blocked for POST / PUT / PATCH / DELETE. */
    private const array WRITES = [
        'api/client/account*',
        'nexora/api/account*',
        'api/client/servers/*/users*',
        'api/client/servers/*/settings/reinstall',
        'api/client/servers/*/settings/docker-image',
        'api/client/servers/*/backups/*/restore',
        'api/client/servers/*/backups/*/lock',
        'api/client/servers/*/files/pull',
        'api/client/servers/*/databases/*/rotate-password',
        'nexora/api/servers/*/software/install',
        'nexora/api/servers/*/egg-switch/switch',
        'nexora/api/servers/*/transfer/*',
        'nexora/api/servers/*/software/step',
        'nexora/api/servers/*/world/install',
        'nexora/api/servers/*/world/step',
        'nexora/api/servers/*/fivem/update',
        'nexora/api/servers/*/rust/wipe',
        'nexora/api/servers/*/rust/framework',
        'nexora/api/servers/*/rust/wipes',
        'nexora/api/servers/*/rust/wipes/*',
        'nexora/api/servers/*/rust/players/bridge',
        'nexora/api/servers/*/rust/players/*/action',
        'nexora/api/servers/*/fivem/game-build',
        'nexora/api/servers/*/fivem/txadmin',
        'nexora/api/servers/*/fivem/cache',
        'nexora/api/servers/*/dayz/save',
        'nexora/api/servers/*/dayz/keys',
        'nexora/api/servers/*/billing/link',
        'nexora/api/servers/*/gdrive/*',
        'nexora/api/servers/*/minecraft/players/*/delete',
        // Not undone by the reset: DNS records in Cloudflare, tickets, invoices / orders, virtual machines.
        'nexora/api/servers/*/subdomains*',
        'nexora/api/tickets*',
        'nexora/api/billing/*',
        'nexora/api/free/*',
        'nexora/api/proxmox/*',
        'nexora/api/forum/*',
        'nexora/api/save', 'nexora/api/css', 'nexora/api/reset', 'nexora/api/upload',
        'nexora/api/admin*',
        'api/admin*',
        'api/application*',
    ];

    /** Answers with an address the browser connects to: never masked (1.8.33 Hide IP addresses). */
    private const array RAW_ADDRESS = [
        'api/client/servers/*/websocket',
        'api/client/servers/*/files/download',
        'api/client/servers/*/files/upload',
        'api/client/servers/*/backups/*/download',
    ];

    public function handle(Request $request, Closure $next): Response
    {
        try {
            $user = $request->user();
            if (! Demo::isDemoAccount($user)) {
                return $next($request);
            }
        } catch (Throwable) {
            return $next($request);
        }

        $path = trim($request->path(), '/');

        // Switched off: open demo sessions end (sign out is always allowed).
        if (! Demo::enabled()) {
            if ($path === 'auth/logout') {
                return $next($request);
            }
            try {
                Auth::guard('web')->logout();
                $request->session()->invalidate();
                $request->session()->regenerateToken();
            } catch (Throwable) {
                // API request without a session.
            }

            return $request->expectsJson() || str_starts_with($path, 'api/')
                ? $this->deny('The demo has ended.', 401)
                : redirect('/auth/login');
        }

        $write = ! in_array($request->method(), ['GET', 'HEAD', 'OPTIONS'], true);
        // Theme Editor for the demo account (Admin → Users → Demo Account): the editor itself
        // decides what may be changed (DemoTheme); uploads stay blocked.
        $editor = $write && $request->is('nexora/api/save', 'nexora/api/css', 'nexora/api/reset') && DemoTheme::editorAllowed($user);
        // The Demo VPS (1.59.0) is a simulation in the visitor's session: its buttons are allowed, real machines stay blocked.
        $demoVps = $write && $request->is('nexora/api/proxmox/servers/' . \Pterodactyl\Nexora\DemoVps::ID . '/*');
        if ($request->is(...self::ALWAYS) || ($write && ! $editor && ! $demoVps && $request->is(...self::WRITES))) {
            return $this->deny(
                str_contains($path, 'account') || str_contains($path, 'social')
                    ? 'This is a demo account: account settings can not be changed.'
                    : 'This action is disabled in the demo.'
            );
        }

        // 1.8.33: a downloaded file (logs, server.properties...) would show the addresses unmasked.
        if (Demo::hidesIps($user) && $request->is('api/client/servers/*/files/download', 'api/client/servers/*/backups/*/download')) {
            return $this->deny('Downloads are disabled in the demo.');
        }

        if (Demo::isDue()) {
            app()->terminating(static function (): void {
                try {
                    Demo::resetIfDue();
                } catch (Throwable) {
                    // Logged inside the reset; the next request tries again.
                }
            });
        }

        $response = $next($request);

        // 1.8.33: Hide IP addresses (Admin → Users → Demo Account): every answer the pages read is masked.
        return Demo::hidesIps($user) ? $this->maskIps($request, $response) : $response;
    }

    /**
     * Answers that carry an address the browser has to use (console socket, signed download / upload links) stay as
     * they are; page HTML is not touched (the panel itself may be opened by its IP address). Everything else that is
     * JSON or text is masked: server addresses, allocations, activity, sessions, player IPs, file contents, logs.
     */
    private function maskIps(Request $request, Response $response): Response
    {
        if (! $request->is('api/client*', 'nexora/api*', 'api/auth*', 'nexora/sftp*') || $request->is(...self::RAW_ADDRESS)) {
            return $response;
        }
        if ($response instanceof \Symfony\Component\HttpFoundation\StreamedResponse || $response instanceof \Symfony\Component\HttpFoundation\BinaryFileResponse) {
            return $response;
        }
        $type = strtolower((string) $response->headers->get('Content-Type', ''));
        if ($type !== '' && ! str_contains($type, 'json') && ! str_starts_with($type, 'text/plain') && ! str_contains($type, 'yaml') && ! str_contains($type, 'xml')) {
            return $response;
        }
        $content = $response->getContent();
        if (! is_string($content) || $content === '' || strlen($content) > 8_000_000) {
            return $response;
        }
        $masked = \Pterodactyl\Nexora\IpMask::mask($content);
        if ($masked !== $content) {
            $response->setContent($masked);
            $response->headers->remove('Content-Length');
            $response->headers->remove('ETag');
        }

        return $response;
    }

    private function deny(string $message, int $status = 403): JsonResponse
    {
        return new JsonResponse([
            'errors' => [['code' => 'DemoAccount', 'status' => (string) $status, 'detail' => $message]],
            'message' => $message,
        ], $status);
    }
}
