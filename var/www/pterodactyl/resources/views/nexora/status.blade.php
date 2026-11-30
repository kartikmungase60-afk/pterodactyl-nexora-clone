{{-- Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved. nx-wm:70e7ad8155 --}}
{{-- Nexora 1.8.29: Public Status Page (/status/<name>). Data: StatusPageController::data(), written by the Server Watchdog. --}}
@php
    $states = [
        'online' => ['Online', 'ok'],
        'offline' => ['Offline', 'off'],
        'starting' => ['Starting', 'warn'],
        'stopping' => ['Stopping', 'warn'],
        'down' => ['Down', 'bad'],
        'suspended' => ['Unavailable', 'off'],
        'unknown' => ['Status unknown', 'off'],
    ];
    [$stateLabel, $stateTone] = $states[$d['state']] ?? $states['unknown'];
    $pct = static fn ($v): string => \Pterodactyl\Nexora\Watchdog::percent($v === null ? null : (float) $v);
    $barText = ['up' => 'No downtime', 'partial' => 'Some downtime', 'down' => 'Mostly down', 'idle' => 'Stopped by the owner', 'none' => 'No data'];
    $url = url('/status/' . $d['slug']);
    $banner = $url . '/banner.svg';
    $initial = mb_strtoupper(mb_substr($d['game']['label'] ?: $d['name'], 0, 1));
@endphp
<!DOCTYPE html>
<html lang="en" data-mode="{{ $colors['mode'] }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ $d['name'] }} · Server Status</title>
    <meta name="robots" content="{{ $site['index'] ? 'index, follow' : 'noindex, nofollow' }}">
    <meta name="description" content="{{ $d['name'] }} ({{ $d['game']['label'] }}) is {{ strtolower($stateLabel) }}. Uptime over 30 days: {{ $pct($d['uptime']['30d']) }}.">
    <meta property="og:title" content="{{ $d['name'] }} · {{ $stateLabel }}">
    <meta property="og:description" content="{{ $d['game']['label'] }} server · Uptime {{ $pct($d['uptime']['30d']) }} (30 days){{ $d['players'] !== null ? ' · ' . $d['players'] . ' players online' : '' }}">
    <meta property="og:image" content="{{ $banner }}">
    <meta name="theme-color" content="{{ $colors['background'] }}">
    <style>{!! $fontFace !!}</style>
    <style>
        :root {
            --bg: {{ $colors['background'] }}; --card: {{ $colors['card'] }}; --line: {{ $colors['border'] }}; --fg: {{ $colors['foreground'] }};
            --muted: {{ $colors['muted'] }}; --primary: {{ $colors['primary'] }};
            --ok: #22c55e; --warn: #f59e0b; --bad: #ef4444; --off: color-mix(in oklab, var(--muted) 70%, var(--card));
            --soft: color-mix(in oklab, var(--fg) 4%, var(--card));
            --r: 16px;
        }
        * { box-sizing: border-box; }
        html, body { margin: 0; }
        body { min-height: 100vh; background: var(--bg); color: var(--fg); font: 15px/1.55 {!! $fontStack !!}; -webkit-font-smoothing: antialiased; }
        a { color: inherit; }
        .sp { width: min(880px, 100% - 32px); margin: 0 auto; padding: 28px 0 56px; display: grid; gap: 16px; }
        .sp-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 4px 2px 8px; }
        .sp-brand { display: inline-flex; align-items: center; gap: 10px; min-width: 0; font-weight: 700; text-decoration: none; }
        .sp-brand img { height: 28px; width: auto; max-width: 160px; object-fit: contain; }
        .sp-updated { color: var(--muted); font-size: 12.5px; white-space: nowrap; }
        .card { background: var(--card); border: 1px solid var(--line); border-radius: var(--r); }
        .sp-hero { overflow: hidden; }
        .sp-cover { height: 120px; background: linear-gradient(135deg, {{ $d['look']['from'] }}, {{ $d['look']['to'] }}); position: relative; }
        .sp-cover::after { content: ''; position: absolute; inset: 0; background: linear-gradient(180deg, transparent 30%, var(--card)); }
        .sp-cover.has-image { background-size: cover; background-position: center; }
        .sp-head { display: flex; align-items: flex-end; gap: 18px; padding: 0 24px 22px; margin-top: -52px; position: relative; z-index: 1; flex-wrap: wrap; }
        .sp-logo { width: 84px; height: 84px; flex: none; border-radius: 20px; border: 1px solid var(--line); background: var(--card); display: grid; place-items: center; overflow: hidden; font-size: 34px; font-weight: 800; color: #fff; }
        .sp-logo img { width: 100%; height: 100%; object-fit: contain; padding: 10px; }
        .sp-logo.is-letter { background: linear-gradient(135deg, {{ $d['look']['from'] }}, {{ $d['look']['to'] }}); }
        .sp-id { flex: 1; min-width: 220px; }
        .sp-game { display: inline-block; color: var(--muted); font-size: 12px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; }
        .sp-id h1 { margin: 2px 0 0; font-size: clamp(24px, 4vw, 32px); line-height: 1.15; letter-spacing: -.02em; overflow-wrap: anywhere; }
        .sp-id p { margin: 6px 0 0; color: color-mix(in oklab, var(--fg) 78%, transparent); }
        .sp-state { display: inline-flex; align-items: center; gap: 9px; height: 38px; padding: 0 14px; border-radius: 999px; border: 1px solid color-mix(in oklab, var(--tone) 35%, var(--line)); background: color-mix(in oklab, var(--tone) 12%, var(--card)); color: var(--fg); font-weight: 700; font-size: 14px; white-space: nowrap; }
        .sp-state i { width: 9px; height: 9px; border-radius: 50%; background: var(--tone); }
        .sp-state[data-tone="ok"] i { animation: sp-pulse 2s ease-in-out infinite; }
        .sp-state small { color: var(--muted); font-weight: 600; font-size: 13px; }
        [data-tone="ok"] { --tone: var(--ok); } [data-tone="warn"] { --tone: var(--warn); } [data-tone="bad"] { --tone: var(--bad); } [data-tone="off"] { --tone: var(--off); }
        @keyframes sp-pulse { 50% { opacity: .35; } }
        .sp-addr { display: flex; align-items: center; gap: 14px; padding: 14px 16px 14px 20px; flex-wrap: wrap; }
        .sp-addr span { color: var(--muted); font-size: 12.5px; font-weight: 600; }
        .sp-addr code { flex: 1; min-width: 0; font: 600 16px/1.3 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; overflow-wrap: anywhere; }
        .btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; height: 38px; padding: 0 14px; border-radius: 11px; border: 1px solid var(--line); background: var(--soft); color: var(--fg); font: inherit; font-size: 13.5px; font-weight: 600; cursor: pointer; text-decoration: none; transition: background .15s, border-color .15s; }
        .btn:hover { border-color: color-mix(in oklab, var(--fg) 18%, var(--line)); }
        .btn.is-primary { background: var(--primary); border-color: transparent; color: #fff; }
        .btn svg { width: 15px; height: 15px; }
        .sp-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
        .sp-stat { padding: 16px 18px; }
        .sp-stat span { display: block; color: var(--muted); font-size: 12.5px; font-weight: 600; }
        .sp-stat strong { display: block; margin-top: 4px; font-size: 24px; letter-spacing: -.02em; font-variant-numeric: tabular-nums; }
        .sp-sec { padding: 18px 20px 20px; }
        .sp-sec h2 { margin: 0; font-size: 15px; }
        .sp-sec-head { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; margin-bottom: 14px; }
        .sp-sec-head small { color: var(--muted); font-size: 12.5px; }
        .sp-bars { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 3px; height: 38px; }
        .sp-bars.is-small { height: 26px; }
        .sp-bars b { border-radius: 4px; background: var(--off); opacity: .55; transition: transform .12s; }
        .sp-bars b:hover { transform: scaleY(1.08); opacity: 1; }
        .sp-bars b[data-s="up"] { background: var(--ok); opacity: 1; }
        .sp-bars b[data-s="partial"] { background: var(--warn); opacity: 1; }
        .sp-bars b[data-s="down"] { background: var(--bad); opacity: 1; }
        .sp-bars b[data-s="none"] { opacity: .25; }
        .sp-axis { display: flex; justify-content: space-between; margin-top: 8px; color: var(--muted); font-size: 12px; }
        .sp-legend { display: flex; flex-wrap: wrap; gap: 14px; margin-top: 12px; color: var(--muted); font-size: 12px; }
        .sp-legend i { display: inline-block; width: 9px; height: 9px; border-radius: 3px; margin-right: 6px; vertical-align: -1px; background: var(--c); }
        .sp-events { list-style: none; margin: 0; padding: 0; display: grid; }
        .sp-events li { display: flex; gap: 12px; align-items: flex-start; padding: 11px 0; border-top: 1px solid var(--line); }
        .sp-events li:first-child { border-top: 0; padding-top: 0; }
        .sp-events i { flex: none; width: 10px; height: 10px; margin-top: 6px; border-radius: 50%; background: var(--tone); }
        .sp-events strong { display: block; font-size: 14px; }
        .sp-events small { color: var(--muted); font-size: 12.5px; }
        .sp-empty { color: var(--muted); font-size: 14px; margin: 0; }
        .sp-embed { display: grid; gap: 14px; }
        .sp-embed img { width: 100%; max-width: 560px; height: auto; border-radius: 12px; display: block; }
        .sp-tabs { display: inline-flex; gap: 4px; padding: 4px; border: 1px solid var(--line); border-radius: 12px; background: var(--soft); flex-wrap: wrap; }
        .sp-tabs button { height: 30px; padding: 0 12px; border: 0; border-radius: 8px; background: transparent; color: var(--muted); font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; }
        .sp-tabs button[aria-selected="true"] { background: var(--card); color: var(--fg); box-shadow: 0 1px 2px rgba(0,0,0,.18); }
        .sp-code { display: flex; gap: 10px; align-items: stretch; }
        .sp-code pre { flex: 1; min-width: 0; margin: 0; padding: 12px 14px; border: 1px solid var(--line); border-radius: 11px; background: var(--bg); font: 12.5px/1.5 ui-monospace, Menlo, Consolas, monospace; white-space: pre-wrap; overflow-wrap: anywhere; }
        .sp-foot { display: flex; justify-content: center; align-items: center; gap: 10px; color: var(--muted); font-size: 13px; padding-top: 8px; }
        .sp-foot a { display: inline-flex; align-items: center; gap: 8px; text-decoration: none; font-weight: 600; color: var(--fg); }
        .sp-foot img { height: 20px; width: auto; }
        .sp-toast { position: fixed; left: 50%; bottom: 24px; transform: translate(-50%, 20px); opacity: 0; padding: 10px 16px; border-radius: 12px; background: var(--fg); color: var(--bg); font-weight: 600; font-size: 13.5px; transition: .2s; pointer-events: none; }
        .sp-toast.is-on { opacity: 1; transform: translate(-50%, 0); }
        @media (max-width: 720px) {
            .sp-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
            .sp-head { padding: 0 18px 18px; }
            .sp-bars { gap: 2px; }
            .sp-code { flex-direction: column; }
        }
        @media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }
    </style>
</head>
<body>
<main class="sp">
    <div class="sp-top">
        <a class="sp-brand" href="{{ $site['home'] }}">
            @if ($site['logo'] !== '')
                <img src="{{ $site['logo'] }}" alt="{{ $site['name'] }}">
            @else
                <span>{{ $site['name'] }}</span>
            @endif
        </a>
        <span class="sp-updated" id="sp-updated" data-at="{{ $d['updated_at'] }}">Updated just now</span>
    </div>

    <section class="card sp-hero">
        <div class="sp-cover{{ $d['look']['image'] !== '' ? ' has-image' : '' }}" @if ($d['look']['image'] !== '') style="background-image:url('{{ $d['look']['image'] }}')" @endif></div>
        <div class="sp-head">
            @if ($d['look']['logo'] !== '')
                <span class="sp-logo" data-letter="{{ $initial }}"><img src="{{ $d['look']['logo'] }}" alt="{{ $d['game']['label'] }}" onerror="var p=this.parentNode;p.classList.add('is-letter');p.textContent=p.getAttribute('data-letter')"></span>
            @else
                <span class="sp-logo is-letter">{{ $initial }}</span>
            @endif
            <div class="sp-id">
                <span class="sp-game">{{ $d['game']['label'] }}</span>
                <h1>{{ $d['name'] }}</h1>
                @if ($d['text'] !== '')
                    <p>{{ $d['text'] }}</p>
                @endif
            </div>
            <span class="sp-state" id="sp-state" data-tone="{{ $stateTone }}">
                <i></i><span id="sp-state-label">{{ $stateLabel }}</span>
                <small id="sp-players">{{ $d['players'] !== null && $d['state'] === 'online' ? $d['players'] . ' ' . ($d['players'] === 1 ? 'player' : 'players') : '' }}</small>
            </span>
        </div>
    </section>

    @if ($d['address'])
        <section class="card sp-addr">
            <span>Server address</span>
            <code id="sp-address">{{ $d['address'] }}</code>
            <button type="button" class="btn is-primary" data-copy="{{ $d['address'] }}">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>
                Copy address
            </button>
        </section>
    @endif

    <section class="sp-stats">
        <div class="card sp-stat"><span>Uptime · 24 hours</span><strong>{{ $pct($d['uptime']['24h']) }}</strong></div>
        <div class="card sp-stat"><span>Uptime · 7 days</span><strong>{{ $pct($d['uptime']['7d']) }}</strong></div>
        <div class="card sp-stat"><span>Uptime · 30 days</span><strong>{{ $pct($d['uptime']['30d']) }}</strong></div>
        <div class="card sp-stat"><span>{{ $d['players_peak_24h'] !== null ? 'Most players · 24 h' : 'Online since' }}</span><strong>{{ $d['players_peak_24h'] !== null ? $d['players_peak_24h'] : ($d['since'] ? \Illuminate\Support\Carbon::parse($d['since'])->diffForHumans(null, true) : '–') }}</strong></div>
    </section>

    <section class="card sp-sec">
        <div class="sp-sec-head"><h2>Uptime · last 30 days</h2><small>{{ $pct($d['uptime']['30d']) }} uptime</small></div>
        <div class="sp-bars" style="--n: {{ count($d['days']) }}">
            @foreach ($d['days'] as $day)
                <b data-s="{{ $day['status'] }}" title="{{ \Illuminate\Support\Carbon::parse($day['date'])->format('D, j M') }} · {{ $barText[$day['status']] ?? '' }}{{ $day['down'] > 0 ? ' (' . \Pterodactyl\Nexora\Watchdog::duration($day['down'] * 60) . ' down)' : '' }}"></b>
            @endforeach
        </div>
        <div class="sp-axis"><span>30 days ago</span><span>Today</span></div>
        <div class="sp-legend">
            <span><i style="--c: var(--ok)"></i>Online</span>
            <span><i style="--c: var(--warn)"></i>Some downtime</span>
            <span><i style="--c: var(--bad)"></i>Down</span>
            <span><i style="--c: var(--off)"></i>Stopped / no data</span>
        </div>
    </section>

    <section class="card sp-sec">
        <div class="sp-sec-head"><h2>Last 24 hours</h2><small>{{ $pct($d['uptime']['24h']) }} uptime</small></div>
        <div class="sp-bars is-small" style="--n: {{ count($d['hours']) }}">
            @foreach ($d['hours'] as $h)
                <b data-s="{{ $h['status'] }}" title="{{ \Illuminate\Support\Carbon::parse($h['at'])->format('H:i') }} · {{ $barText[$h['status']] ?? '' }}{{ $d['players_peak_24h'] !== null && $h['players'] > 0 ? ' · up to ' . $h['players'] . ' players' : '' }}"></b>
            @endforeach
        </div>
        <div class="sp-axis"><span>24 hours ago</span><span>Now</span></div>
    </section>

    <section class="card sp-sec">
        <div class="sp-sec-head"><h2>Incidents</h2><small>Crashes and recoveries</small></div>
        @if (count($d['events']) === 0)
            <p class="sp-empty">No incidents recorded. Smooth sailing.</p>
        @else
            <ul class="sp-events">
                @foreach ($d['events'] as $e)
                    @php
                        $t = ['crash' => ['Crashed', 'bad'], 'freeze' => ['Stopped responding', 'warn'], 'recovered' => ['Back online', 'ok']][$e['type']];
                    @endphp
                    <li data-tone="{{ $t[1] }}">
                        <i></i>
                        <div>
                            <strong>{{ $t[0] }}{{ $e['duration'] !== null ? ' after ' . \Pterodactyl\Nexora\Watchdog::duration($e['duration']) : '' }}</strong>
                            <small><time datetime="{{ $e['at'] }}">{{ \Illuminate\Support\Carbon::parse($e['at'])->format('j M Y, H:i') }}</time></small>
                        </div>
                    </li>
                @endforeach
            </ul>
        @endif
    </section>

    <section class="card sp-sec">
        <div class="sp-sec-head"><h2>Show it on your website or forum</h2><small>Updates every minute</small></div>
        <div class="sp-embed">
            <img src="{{ $banner }}" alt="{{ $d['name'] }} status" width="560" height="96" loading="lazy">
            <div class="sp-tabs" role="tablist">
                <button type="button" role="tab" aria-selected="true" data-code="html">HTML</button>
                <button type="button" role="tab" aria-selected="false" data-code="md">Markdown</button>
                <button type="button" role="tab" aria-selected="false" data-code="bb">BBCode</button>
                <button type="button" role="tab" aria-selected="false" data-code="img">Image link</button>
                <button type="button" role="tab" aria-selected="false" data-code="json">JSON</button>
            </div>
            <div class="sp-code">
                <pre id="sp-code"></pre>
                <button type="button" class="btn" id="sp-code-copy">Copy</button>
            </div>
        </div>
    </section>

    @if ($site['brand'])
        <footer class="sp-foot">
            <span>Hosted by</span>
            <a href="{{ $site['home'] }}">
                @if ($site['logo'] !== '')<img src="{{ $site['logo'] }}" alt="">@endif
                <span>{{ $site['name'] }}</span>
            </a>
        </footer>
    @endif
</main>
<div class="sp-toast" id="sp-toast">Copied</div>
<script>
(function () {
    var page = @json($url), banner = @json($banner), name = @json($d['name']);
    var codes = {
        html: '<a href="' + page + '"><img src="' + banner + '" alt="' + name.replace(/"/g, '&quot;') + ' status" width="560" height="96"></a>',
        md: '[![' + name.replace(/[\[\]]/g, '') + ' status](' + banner + ')](' + page + ')',
        bb: '[url=' + page + '][img]' + banner + '[/img][/url]',
        img: banner,
        json: page + '.json'
    };
    var toast = document.getElementById('sp-toast'), timer;
    function copy(text) {
        var done = function () { toast.classList.add('is-on'); clearTimeout(timer); timer = setTimeout(function () { toast.classList.remove('is-on'); }, 1400); };
        if (navigator.clipboard && window.isSecureContext) { navigator.clipboard.writeText(text).then(done, done); return; }
        var t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select();
        try { document.execCommand('copy'); } catch (e) {} t.remove(); done();
    }
    document.querySelectorAll('[data-copy]').forEach(function (b) { b.addEventListener('click', function () { copy(b.getAttribute('data-copy')); }); });
    var pre = document.getElementById('sp-code'), current = 'html';
    function show(k) { current = k; pre.textContent = codes[k]; document.querySelectorAll('.sp-tabs button').forEach(function (b) { b.setAttribute('aria-selected', String(b.getAttribute('data-code') === k)); }); }
    document.querySelectorAll('.sp-tabs button').forEach(function (b) { b.addEventListener('click', function () { show(b.getAttribute('data-code')); }); });
    document.getElementById('sp-code-copy').addEventListener('click', function () { copy(codes[current]); });
    show('html');

    var labels = { online: ['Online', 'ok'], offline: ['Offline', 'off'], starting: ['Starting', 'warn'], stopping: ['Stopping', 'warn'], down: ['Down', 'bad'], suspended: ['Unavailable', 'off'], unknown: ['Status unknown', 'off'] };
    var updated = document.getElementById('sp-updated');
    function ago() {
        var at = Date.parse(updated.getAttribute('data-at') || '');
        if (!at) { updated.textContent = 'Waiting for the first check'; return; }
        var s = Math.max(0, Math.round((Date.now() - at) / 1000));
        updated.textContent = 'Updated ' + (s < 60 ? s + ' s ago' : Math.round(s / 60) + ' min ago');
    }
    ago(); setInterval(ago, 5000);
    setInterval(function () {
        fetch(page + '.json', { headers: { Accept: 'application/json' } }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
            if (!d) return;
            var l = labels[d.state] || labels.unknown;
            document.getElementById('sp-state').setAttribute('data-tone', l[1]);
            document.getElementById('sp-state-label').textContent = l[0];
            document.getElementById('sp-players').textContent = d.players !== null && d.state === 'online' ? d.players + (d.players === 1 ? ' player' : ' players') : '';
            if (d.updated_at) { updated.setAttribute('data-at', d.updated_at); ago(); }
        }).catch(function () {});
    }, 60000);
})();
</script>
</body>
</html>
