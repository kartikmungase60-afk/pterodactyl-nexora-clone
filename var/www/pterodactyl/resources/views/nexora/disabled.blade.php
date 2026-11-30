{{--
Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket, https://pteromarket.com - All rights reserved.
Proprietary software. Licensed, not sold. One license = one panel. See LICENSE.txt.
--}}
{{-- Shown on every page while the panel is switched off from /control. --}}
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
    <title>Panel Has Been Disabled</title>
    <style>
        *{box-sizing:border-box}html,body{height:100%;margin:0}
        body{background:radial-gradient(1000px 600px at 50% -10%,#2a0b0b,#0a0a0c 60%);color:#f6e9e9;
            font-family:system-ui,-apple-system,'Segoe UI',sans-serif;display:grid;place-items:center;padding:24px;text-align:center}
        .box{width:100%;max-width:560px}
        .logo{height:40px;width:auto;margin-bottom:26px;opacity:.9;filter:grayscale(.2)}
        .icon{width:76px;height:76px;margin:0 auto 22px;border-radius:50%;display:grid;place-items:center;
            background:rgba(220,38,38,.14);color:#f87171;font-size:34px;box-shadow:0 0 0 8px rgba(220,38,38,.08)}
        h1{margin:0 0 8px;font-size:30px;font-weight:800;letter-spacing:-.02em}
        .sub{margin:0 0 24px;color:#d4a3a3;font-size:15px}
        .reason{margin:0 auto;max-width:520px;padding:16px 18px;border-radius:14px;text-align:left;
            background:rgba(220,38,38,.1);border:1px solid rgba(220,38,38,.35);color:#fca5a5;font-size:14.5px;line-height:1.55}
        .reason b{display:block;color:#fecaca;font-weight:800;font-size:12px;letter-spacing:.08em;text-transform:uppercase;margin-bottom:6px}
        .foot{margin-top:28px;font-size:12px;color:#8a7d7d}
    </style>
</head>
<body>
    <div class="box">
        <img class="logo" src="{{ $nxLogo }}" alt="{{ $nxName }}">
        <div class="icon"><i class="fa-solid fa-ban"></i></div>
        <h1>Panel Has Been Disabled</h1>
        <p class="sub">Access to this panel has been turned off by the administrator.</p>
        @if ($reason !== '')
            <div class="reason"><b>Reason</b>{{ $reason }}</div>
        @endif
        <div class="foot">{{ $nxName }}</div>
    </div>
</body>
</html>
