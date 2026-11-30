{{--
Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket, https://pteromarket.com - All rights reserved.
Proprietary software. Licensed, not sold. One license = one panel. See LICENSE.txt.
--}}
{{-- Shown on every page when the store gives a definite "not licensed" answer (1.8.34 anti-leak lock). --}}
@php
    $nxName = config('app.name', 'Pterodactyl');
    $nxLogo = '/nexora/logo.png';
    try {
        $all = app(\Pterodactyl\Nexora\NexoraSettings::class)->all();
        $nxName = ($all['site_name'] ?? '') !== '' ? $all['site_name'] : $nxName;
        $nxLogo = ($all['logo_dark'] ?? '') !== '' ? $all['logo_dark'] : '/nexora/logo.png';
    } catch (\Throwable $e) {}
    $reason = trim((string) ($reason ?? ''));
@endphp
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex, nofollow">
    <link rel="stylesheet" href="/nexora/fontawesome/all.min.css?v=6.5.1">
    <title>License Required</title>
    <style>
        *{box-sizing:border-box}html,body{height:100%;margin:0}
        body{background:radial-gradient(1000px 600px at 50% -10%,#1b1430,#0a0a0c 60%);color:#ece9f6;
            font-family:system-ui,-apple-system,'Segoe UI',sans-serif;display:grid;place-items:center;padding:24px;text-align:center}
        .box{width:100%;max-width:560px}
        .logo{height:40px;width:auto;margin-bottom:26px;opacity:.9}
        .icon{width:76px;height:76px;margin:0 auto 22px;border-radius:50%;display:grid;place-items:center;
            background:rgba(124,92,255,.16);color:#a78bfa;font-size:32px;box-shadow:0 0 0 8px rgba(124,92,255,.08)}
        h1{margin:0 0 8px;font-size:30px;font-weight:800;letter-spacing:-.02em}
        .sub{margin:0 0 24px;color:#b6aede;font-size:15px;line-height:1.55}
        .reason{margin:0 auto;max-width:520px;padding:16px 18px;border-radius:14px;text-align:left;
            background:rgba(124,92,255,.1);border:1px solid rgba(124,92,255,.35);color:#c9bdf6;font-size:14.5px;line-height:1.55}
        .reason b{display:block;color:#ddd3ff;font-weight:800;font-size:12px;letter-spacing:.08em;text-transform:uppercase;margin-bottom:6px}
        .cta{display:inline-flex;align-items:center;gap:8px;margin-top:26px;padding:11px 20px;border-radius:12px;
            background:#7c5cff;color:#fff;text-decoration:none;font-weight:700;font-size:14px}
        .foot{margin-top:24px;font-size:12px;color:#7d7795}
        .foot a{color:#a78bfa;text-decoration:none}
    </style>
</head>
<body>
    <div class="box">
        <img class="logo" src="{{ $nxLogo }}" alt="{{ $nxName }}">
        <div class="icon"><i class="fa-solid fa-lock"></i></div>
        <h1>License Required</h1>
        <p class="sub">This panel's Nexora theme license is not active, so the panel is locked.</p>
        @if ($reason !== '')
            <div class="reason"><b>Reason</b>{{ $reason }}</div>
        @endif
        <a class="cta" href="https://pteromarket.com" target="_blank" rel="noopener"><i class="fa-solid fa-key"></i> Get a license</a>
        <div class="foot">Already have a license? Enter it on <a href="/control">/control</a>. &middot; {{ $nxName }}</div>
    </div>
</body>
</html>
