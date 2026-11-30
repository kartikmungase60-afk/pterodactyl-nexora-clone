{{-- Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved. nx-wm:070c422dd6 --}}
{{-- Nexora theme: error page for requests the panel's app does not handle itself (Theme Editor → Error Pages).
     Included by resources/views/errors/<code>.blade.php. Never throws: without settings it uses the default colours. --}}
@php
    $code = (int) ($code ?? 500);
    $nexoraCss = '';
    $s = [];
    $name = config('app.name', 'Pterodactyl');
    $brandText = $name;
    $logo = '/nexora/logo.png';
    $logoLight = '';
    $brandMark = null;
    $style = 'orbit';
    $support = '';
    $supportLabel = 'Contact support';
    try {
        $settings = app(\Pterodactyl\Nexora\NexoraSettings::class);
        $s = $settings->all();
        $nexoraCss = \Pterodactyl\Nexora\NexoraCss::build($s);
        $name = ($s['site_name'] ?? '') !== '' ? $s['site_name'] : $name;
        $brandText = trim((string) ($s['site_name'] ?? ''));
        $logo = ($s['logo_dark'] ?? '') !== '' ? $s['logo_dark'] : $logo;
        $logoLight = (string) ($s['logo_light'] ?? '');
        $brandMark = ($s['logo_dark'] ?? '') === '' ? \Pterodactyl\Nexora\NexoraSettings::brandMark($s) : null;
        $style = in_array($s['error_style'] ?? 'orbit', ['orbit', 'glitch', 'minimal'], true) ? $s['error_style'] : 'orbit';
        $support = preg_match('#^(https?://|/)\S*$#i', (string) ($s['error_support_url'] ?? '')) ? (string) $s['error_support_url'] : '';
        $supportLabel = ($s['error_support_label'] ?? '') !== '' ? $s['error_support_label'] : $supportLabel;
    } catch (\Throwable $e) {
        $nexoraCss = '';
    }
    $texts = [
        403 => ['Access denied', 'You do not have permission to open this page.', 'lock'],
        404 => [($s['error_title'] ?? '') !== '' ? $s['error_title'] : 'Page not found', ($s['error_text'] ?? '') !== '' ? $s['error_text'] : 'The page you are looking for does not exist, was moved, or you do not have access to it.', 'compass'],
        419 => ['Page expired', 'Your session timed out. Reload the page and try again.', 'clock-rotate-left'],
        429 => ['Slow down', 'Too many requests in a short time. Wait a moment and try again.', 'gauge-high'],
        500 => ['Something went wrong', 'An unexpected error happened on our side. Try again in a moment.', 'triangle-exclamation'],
        503 => ['Back in a moment', 'We are updating the panel. It will be back in a minute or two.', 'screwdriver-wrench'],
    ];
    [$title, $text, $icon] = $texts[$code] ?? $texts[500];
    $button = ($s['error_button'] ?? '') !== '' ? $s['error_button'] : 'Back to dashboard';
    $mode = ($s['default_mode'] ?? 'dark') === 'light' ? 'light' : 'dark';
@endphp
<!DOCTYPE html>
<html lang="en" class="{{ $mode === 'dark' ? 'dark' : '' }}" data-nx-mode="{{ $mode }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex">
    <title>{{ $title }} · {{ $name }}</title>
    <link rel="icon" href="{{ ($s['seo_favicon'] ?? '') !== '' ? $s['seo_favicon'] : '/nexora/favicon.png' }}">
    <link rel="stylesheet" href="/nexora/fontawesome/all.min.css?v=6.5.1">
    <style>
        :root{--background:#07090f;--foreground:#eef2ff;--card:#0d1220;--popover:#121a2c;--border:#1f2a40;--muted-foreground:#8a94ab;--primary:#3b82f6;--primary-foreground:#fff;--accent:#22d3ee;--radius:12px}
    
        .nx-logo-l{display:none!important}html[data-nx-mode='light'] .nx-logo-l{display:inline-block!important}html[data-nx-mode='light'] .nx-logo-d{display:none!important}
    </style>
    <style>{!! $nexoraCss !!}</style>
    <style>
        *{box-sizing:border-box}html,body{height:100%;margin:0}
        body{display:flex;flex-direction:column;min-height:100vh;background:var(--background);color:var(--foreground);font-family:var(--font-sans,'Plus Jakarta Sans'),system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;overflow-x:hidden}
        .bg{position:fixed;inset:0;pointer-events:none;background:radial-gradient(60% 50% at 80% 0%,color-mix(in oklab,var(--primary) 26%,transparent),transparent 70%),radial-gradient(50% 45% at 0% 100%,color-mix(in oklab,var(--accent,var(--primary)) 18%,transparent),transparent 70%)}
        .grid{position:fixed;inset:0;pointer-events:none;background-image:linear-gradient(color-mix(in oklab,var(--foreground) 5%,transparent) 1px,transparent 1px),linear-gradient(90deg,color-mix(in oklab,var(--foreground) 5%,transparent) 1px,transparent 1px);background-size:48px 48px;mask-image:radial-gradient(70% 60% at 50% 40%,#000,transparent)}
        header{position:relative;display:flex;align-items:center;gap:10px;padding:22px 28px;font-weight:700;--nx-bn:16px;--nx-bm:30px}
        header img{width:30px;height:30px;object-fit:contain}
        main{position:relative;flex:1;display:grid;place-items:center;padding:24px}
        .card{width:min(560px,100%);text-align:center}
        .code{position:relative;display:inline-block;margin:0 0 6px;font-size:clamp(84px,18vw,150px);font-weight:900;line-height:1;letter-spacing:-.06em;background:linear-gradient(135deg,var(--foreground),color-mix(in oklab,var(--primary) 80%,var(--foreground)) 45%,var(--accent,var(--primary)));-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 18px 40px color-mix(in oklab,var(--primary) 40%,transparent))}
        [data-style=glitch] .code::before,[data-style=glitch] .code::after{content:attr(data-text);position:absolute;inset:0;background:inherit;-webkit-background-clip:text;background-clip:text;color:transparent}
        [data-style=glitch] .code::before{transform:translate(-3px,0);clip-path:inset(0 0 55% 0);opacity:.8;animation:g1 2.6s infinite steps(2)}
        [data-style=glitch] .code::after{transform:translate(3px,0);clip-path:inset(55% 0 0 0);opacity:.8;animation:g2 2.2s infinite steps(2)}
        @keyframes g1{50%{transform:translate(-6px,-2px)}}@keyframes g2{50%{transform:translate(6px,2px)}}
        .badge{display:inline-grid;place-items:center;width:84px;height:84px;margin-bottom:18px;border-radius:24px;background:linear-gradient(145deg,color-mix(in oklab,var(--primary) 85%,#fff 0%),color-mix(in oklab,var(--primary) 45%,#000));color:#fff;font-size:34px;box-shadow:0 22px 50px -20px var(--primary)}
        .orbit{position:absolute;left:50%;top:50%;width:0;height:0}
        .orbit i{position:absolute;display:grid;place-items:center;width:38px;height:38px;margin:-19px;border-radius:12px;background:color-mix(in oklab,var(--card) 80%,transparent);border:1px solid var(--border);color:color-mix(in oklab,var(--primary) 70%,var(--foreground));font-size:15px;animation:orbit 18s linear infinite;animation-delay:calc(var(--i) * -2.25s)}
        @keyframes orbit{from{transform:rotate(0) translateX(190px) rotate(0)}to{transform:rotate(360deg) translateX(190px) rotate(-360deg)}}
        @media (max-width:560px){.orbit{display:none}}
        h1{margin:8px 0 10px;font-size:26px;font-weight:800;letter-spacing:-.02em}
        p{margin:0 auto;max-width:440px;color:var(--muted-foreground);font-size:15px;line-height:1.6}
        .actions{display:flex;justify-content:center;gap:10px;flex-wrap:wrap;margin-top:28px}
        .btn{display:inline-flex;align-items:center;gap:8px;height:42px;padding:0 18px;border:1px solid var(--border);border-radius:var(--radius);background:var(--card);color:var(--foreground);font:inherit;font-size:14px;font-weight:600;text-decoration:none;cursor:pointer;transition:transform .15s,border-color .15s}
        .btn:hover{transform:translateY(-1px);border-color:color-mix(in oklab,var(--primary) 50%,var(--border))}
        .btn.primary{background:var(--primary);border-color:var(--primary);color:var(--primary-foreground,#fff);box-shadow:0 12px 30px -14px var(--primary)}
        footer{position:relative;padding:20px;color:var(--muted-foreground);font-size:12px;text-align:center}
        .spin{animation:spin 1.6s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}
    </style>
    @if ($code === 503)
        <meta http-equiv="refresh" content="30">
    @endif
</head>
<body data-style="{{ $style }}">
<div class="bg"></div><div class="grid"></div>
<header>@if ($brandMark && $brandMark['mark'] === 'initials')<i class="nx-brandmark" aria-hidden="true">{{ $brandMark['initials'] }}</i>@elseif ($brandMark && $brandMark['mark'] === 'icon')<i class="nx-brandmark" aria-hidden="true"><i class="fa-solid fa-{{ $brandMark['icon'] }} nx-fa"></i></i>@elseif (! $brandMark || $brandMark['mark'] !== 'none')<img src="{{ $logo }}" alt=""@if ($logoLight !== '') class="nx-logo-d"@endif>@if ($logoLight !== '')<img class="nx-logo-l" src="{{ $logoLight }}" alt="">@endif @endif @if ($brandText !== '')<span class="nx-brandname">{{ $brandText }}</span>@endif</header>
<main>
    <div class="card">
        @if ($style === 'minimal' || ! in_array($code, [403, 404, 500], true))
            <span class="badge"><i class="fa-solid fa-{{ $icon }}{{ $code === 503 ? ' spin' : '' }}"></i></span>
        @else
            <div style="position:relative">
                @if ($style === 'orbit')
                    <div class="orbit" aria-hidden="true">
                        @foreach (['cube', 'gamepad', 'server', 'radiation', 'car-side', 'dragon', 'crosshairs', 'shield-halved'] as $i => $orbitIcon)
                            <i class="fa-solid fa-{{ $orbitIcon }}" style="--i:{{ $i }}"></i>
                        @endforeach
                    </div>
                @endif
                <span class="code" data-text="{{ $code }}">{{ $code }}</span>
            </div>
        @endif
        <h1>{{ $title }}</h1>
        <p>{{ $text }}</p>
        <div class="actions">
            @if ($code === 419 || $code === 503 || $code === 429)
                <a class="btn primary" href="javascript:location.reload()"><i class="fa-solid fa-rotate"></i> Reload</a>
            @else
                <a class="btn primary" href="/"><i class="fa-solid fa-house"></i> {{ $button }}</a>
                <a class="btn" href="javascript:history.length>1?history.back():location.assign('/')"><i class="fa-solid fa-arrow-left"></i> Go back</a>
            @endif
            @if ($support !== '' && $code !== 503)
                <a class="btn" href="{{ $support }}"><i class="fa-solid fa-headset"></i> {{ $supportLabel }}</a>
            @endif
        </div>
    </div>
</main>
<footer>{{ $name }} · Error {{ $code }}</footer>
</body>
</html>
