{{-- Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved. nx-wm:22760e5033 --}}
@php
    /* Nexora 1.8.29: the 560 × 96 status banner (/status/<name>/banner.svg). No external files: an SVG used as an image may not load any. */
    $tones = ['online' => ['ONLINE', '#22c55e'], 'starting' => ['STARTING', '#f59e0b'], 'stopping' => ['STOPPING', '#f59e0b'], 'down' => ['DOWN', '#ef4444'], 'offline' => ['OFFLINE', '#64748b'], 'suspended' => ['UNAVAILABLE', '#64748b'], 'unknown' => ['UNKNOWN', '#64748b']];
    [$label, $tone] = $tones[$d['state']] ?? $tones['unknown'];
    $name = mb_strlen($d['name']) > 30 ? mb_substr($d['name'], 0, 29) . '…' : $d['name'];
    $sub = $d['game']['label'] . ($d['address'] ? '  ·  ' . $d['address'] : '');
    $sub = mb_strlen($sub) > 40 ? mb_substr($sub, 0, 39) . '…' : $sub;
    $up = $d['uptime']['30d'];
    $upText = $up === null ? 'No uptime data yet' : \Pterodactyl\Nexora\Watchdog::percent((float) $up) . ' uptime · 30 days';
    $players = $d['players'] !== null && $d['state'] === 'online' ? $d['players'] . ($d['players'] === 1 ? ' player' : ' players') : '';
    $colors = ['up' => '#22c55e', 'partial' => '#f59e0b', 'down' => '#ef4444', 'idle' => '#475569', 'none' => '#334155'];
    $initial = mb_strtoupper(mb_substr($d['game']['label'] ?: $d['name'], 0, 1));
    $pillW = 30 + mb_strlen($label) * 8.4;
@endphp
<svg xmlns="http://www.w3.org/2000/svg" width="560" height="96" viewBox="0 0 560 96" role="img" aria-label="{{ $d['name'] }}: {{ strtolower($label) }}">
    <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{{ $d['look']['from'] }}"/><stop offset="1" stop-color="{{ $d['look']['to'] }}"/></linearGradient>
        <clipPath id="c"><rect width="560" height="96" rx="14"/></clipPath>
    </defs>
    <style>text{font-family:Inter,'Segoe UI',system-ui,-apple-system,Roboto,Helvetica,Arial,sans-serif}</style>
    <g clip-path="url(#c)">
        <rect width="560" height="96" fill="#0d1220"/>
        <rect width="560" height="96" fill="none" stroke="#1f2a40" stroke-width="2" rx="14"/>
        <rect x="16" y="16" width="64" height="64" rx="14" fill="url(#g)"/>
        <text x="48" y="58" text-anchor="middle" font-size="28" font-weight="800" fill="#ffffff">{{ $initial }}</text>
        <text x="96" y="38" font-size="19" font-weight="700" fill="#f1f5f9">{{ $name }}</text>
        <text x="96" y="60" font-size="13" fill="#94a3b8">{{ $sub }}</text>
        @foreach ($d['days'] as $i => $day)
            <rect x="{{ 96 + $i * 9 }}" y="70" width="7" height="10" rx="2" fill="{{ $colors[$day['status']] ?? '#334155' }}"/>
        @endforeach
        <rect x="{{ 544 - $pillW }}" y="16" width="{{ $pillW }}" height="24" rx="12" fill="{{ $tone }}" fill-opacity="0.16" stroke="{{ $tone }}" stroke-opacity="0.45"/>
        <circle cx="{{ 544 - $pillW + 12 }}" cy="28" r="4" fill="{{ $tone }}"/>
        <text x="{{ 544 - $pillW + 21 }}" y="32.5" font-size="11.5" font-weight="800" fill="{{ $tone }}" letter-spacing=".6">{{ $label }}</text>
        @if ($players !== '')
            <text x="544" y="60" text-anchor="end" font-size="14" font-weight="700" fill="#f1f5f9">{{ $players }}</text>
        @endif
        <text x="544" y="80" text-anchor="end" font-size="11.5" fill="#94a3b8">{{ $upText }}</text>
        <rect x="0" y="92" width="560" height="4" fill="{{ $primary }}" fill-opacity="0.9"/>
    </g>
</svg>
