{{-- Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved. nx-wm:386844b75e --}}
{{-- Nexora Captcha (1.67.0): the "I am not a robot" page. Theme Editor -> Addons -> Nexora Captcha. Drawn by /nexora/captcha.js from $config. --}}
@php
    $nxSettings = app(\Pterodactyl\Nexora\NexoraSettings::class);
    $nxAll = $nxSettings->all();
    $nxMode = ($nxAll['default_mode'] ?? 'dark') === 'light' ? 'light' : 'dark';
    $nxLang = (string) ($nxAll['default_language'] ?? 'en');
    $nxLang = in_array($nxLang, \Pterodactyl\Nexora\NexoraSettings::LANGUAGE_CODES, true) ? $nxLang : 'en';
    $config['csrf'] = csrf_token();
    $config['mode'] = $config['mode'] ?? 'check';
    $nxSiteLang = ['source' => 'en', 'default' => $nxLang, 'auto' => true, 'custom' => new \stdClass()];
    $titles = ['blocked' => $config['texts']['blockedTitle'], 'script' => $config['texts']['scriptTitle']];
@endphp
<!DOCTYPE html>
<html lang="{{ $nxLang }}" class="{{ $nxMode === 'dark' ? 'dark' : '' }}" data-nx-mode="{{ $nxMode }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="robots" content="noindex, nofollow">
    <meta name="referrer" content="same-origin">
    <title>{{ $titles[$config['mode']] ?? $config['texts']['title'] }} · {{ $config['site'] }}</title>
    <link rel="icon" href="{{ ($nxAll['seo_favicon'] ?? '') !== '' ? $nxAll['seo_favicon'] : '/nexora/favicon.png' }}">
    <style>:root{--background:#07090f;--foreground:#eef2ff;--card:#0d1220;--popover:#121a2c;--border:#1f2a40;--muted-foreground:#8a94ab;--primary:#7c5cff;--primary-foreground:#fff;--radius:12px}</style>
    <style>{!! \Pterodactyl\Nexora\NexoraCss::build($nxAll) !!}</style>
    <link rel="stylesheet" href="/nexora/captcha.css?v={{ @filemtime(public_path('nexora/captcha.css')) }}">
</head>
<body class="nxcap-body" data-style="{{ $config['style'] }}" data-bg="{{ $config['background'] }}">
    <div class="nxcap-bg" aria-hidden="true"><i></i><i></i><i></i></div>
    <main id="nxcap" class="nxcap" aria-live="polite">
        <noscript>
            <div class="nxcap-card"><h1>{{ $config['texts']['title'] }}</h1><p>JavaScript is needed for this check. Turn it on and reload the page.</p></div>
        </noscript>
    </main>
    <script>window.NexoraCaptcha = @json($config); window.NexoraSiteLang = @json($nxSiteLang);</script>
    <script src="/nexora/site-i18n.js?v={{ @filemtime(public_path('nexora/site-i18n.js')) }}"></script>
    <script src="/nexora/captcha.js?v={{ @filemtime(public_path('nexora/captcha.js')) }}"></script>
</body>
</html>
