{{-- Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved. nx-wm:f7213ccde4 --}}
{{-- Nexora 1.65.0: the Cookie Policy (/cookie-policy) when the All-in-One Website is off. Text: Theme Editor -> Addons -> Cookie Consent. --}}
<!DOCTYPE html>
<html lang="en" class="dark" data-nx-mode="dark">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ $title }} · {{ $name }}</title>
    <meta name="robots" content="index, follow">
    <style>:root{--background:#07090f;--foreground:#eef2ff;--card:#0d1220;--border:#1f2a40;--muted-foreground:#8a94ab;--primary:#7c5cff}</style>
    <style>{!! $css !!}</style>
    <style>
        body { margin: 0; background: var(--background); color: var(--foreground); font: 15.5px/1.7 var(--nx-font, system-ui), system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; -webkit-font-smoothing: antialiased; }
        .cp { width: min(820px, 100% - 40px); margin: 0 auto; padding: 64px 0 80px; }
        .cp-back { display: inline-flex; align-items: center; gap: 8px; color: var(--muted-foreground); font-size: 13.5px; font-weight: 600; text-decoration: none; }
        .cp-back:hover { color: var(--foreground); }
        .cp h1 { margin: 18px 0 30px; font-size: clamp(30px, 5vw, 44px); line-height: 1.1; letter-spacing: -.03em; }
        .cp article { padding: 30px 34px; border: 1px solid var(--border); border-radius: 18px; background: var(--card); }
        .cp article h2 { margin: 28px 0 10px; font-size: 19px; letter-spacing: -.01em; }
        .cp article h2:first-child { margin-top: 0; }
        .cp article p, .cp article li { color: color-mix(in oklab, var(--foreground) 82%, transparent); }
        .cp article ul { padding-left: 20px; }
        .cp article a { color: var(--primary); }
        .cp article strong { color: var(--foreground); }
        @media (max-width: 560px) { .cp { padding-top: 40px; } .cp article { padding: 22px 20px; } }
    </style>
</head>
<body>
    <main class="cp">
        <a class="cp-back" href="/">&larr; {{ $name }}</a>
        <h1>{{ $title }}</h1>
        <article>{!! $html !!}</article>
    </main>
    @php $nexoraConsent = \Pterodactyl\Nexora\Consent::publicConfig(app(\Pterodactyl\Nexora\NexoraSettings::class)->all(), 'panel'); @endphp
    @if (! empty($nexoraConsent))
        <script>window.NexoraConsent = @json($nexoraConsent);</script>
        <script src="/nexora/site-i18n.js?v={{ @filemtime(public_path('nexora/site-i18n.js')) }}"></script>
        <script src="/nexora/consent.js?v={{ @filemtime(public_path('nexora/consent.js')) }}"></script>
    @endif
</body>
</html>
