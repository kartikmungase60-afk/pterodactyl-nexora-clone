<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:0c92b7a421
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Nexora\AppIcons;
use Pterodactyl\Nexora\NexoraSettings;

/**
 * Nexora Theme App (Theme Editor → Addons): the web app manifest and the small service
 * worker that let browsers install the panel as an app. Both are public (the browser fetches
 * them without a session) and contain no secrets.
 */
class PwaController extends Controller
{
    public function __construct(private NexoraSettings $settings) {}

    public function manifest(): JsonResponse
    {
        abort_unless($this->settings->bool('app_enabled'), 404);

        $s = $this->settings->all();
        $name = AppIcons::name($s);
        $icons = AppIcons::urls($s);

        return (new JsonResponse([
            'name' => $name,
            'short_name' => AppIcons::shortName($s),
            'description' => mb_substr(trim((string) ($s['seo_description'] ?? '')), 0, 200) ?: $name,
            'id' => '/',
            'start_url' => \Pterodactyl\Nexora\CustomRoutes::url('dashboard'),
            'scope' => '/',
            'display' => 'standalone',
            'display_override' => ['standalone', 'minimal-ui'],
            'prefer_related_applications' => false,
            'launch_handler' => ['client_mode' => 'navigate-existing'],
            'orientation' => 'any',
            'background_color' => AppIcons::background($s),
            'theme_color' => AppIcons::color($s),
            // 1.80.0: real square PNGs drawn from the admin's icon / logo (see AppIcons). Chrome and Edge refuse to offer
            // "Install" when the declared 192 / 512 icons are not really that size, which was the case for most logos.
            'icons' => [
                ['src' => $icons['any-192'], 'sizes' => '192x192', 'type' => 'image/png', 'purpose' => 'any'],
                ['src' => $icons['any-512'], 'sizes' => '512x512', 'type' => 'image/png', 'purpose' => 'any'],
                ['src' => $icons['maskable-192'], 'sizes' => '192x192', 'type' => 'image/png', 'purpose' => 'maskable'],
                ['src' => $icons['maskable-512'], 'sizes' => '512x512', 'type' => 'image/png', 'purpose' => 'maskable'],
            ],
            'shortcuts' => [
                ['name' => 'Dashboard', 'url' => \Pterodactyl\Nexora\CustomRoutes::url('dashboard'), 'icons' => [['src' => $icons['any-192'], 'sizes' => '192x192', 'type' => 'image/png']]],
                ['name' => 'Account', 'url' => '/account', 'icons' => [['src' => $icons['any-192'], 'sizes' => '192x192', 'type' => 'image/png']]],
            ],
        ]))->header('Content-Type', 'application/manifest+json')->header('Cache-Control', 'public, max-age=300');
    }

    /** A service worker that only makes the panel installable: nothing of the panel is cached. */
    public function worker(): Response
    {
        abort_unless($this->settings->bool('app_enabled'), 404);

        $js = <<<'JS'
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function (e) {
    if (e.request.mode !== 'navigate') return;
    e.respondWith(fetch(e.request).catch(function () {
        return new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline</title><body style="font-family:system-ui;background:#0b1120;color:#eef2fb;display:grid;place-items:center;height:100vh;margin:0;text-align:center"><div><h1>You are offline</h1><p>Check your connection and reopen the app.</p></div>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    }));
});
JS;

        return (new Response($js, 200))
            ->header('Content-Type', 'application/javascript; charset=utf-8')
            ->header('Service-Worker-Allowed', '/')
            ->header('Cache-Control', 'no-cache');
    }
}
