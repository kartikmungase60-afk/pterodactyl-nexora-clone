{{-- Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved. nx-wm:1e7d0880ad --}}
{{-- Nexora 1.8.29 Log Doctor: a console log shared as a link (/logs/<id>). IPs and secrets were removed before it was stored. --}}
@php
    $sev = ['error' => ['Problem', 'bad'], 'warn' => ['Warning', 'warn'], 'info' => ['Note', 'info']];
    $errors = count(array_filter($lines, static fn ($l) => $l['level'] === 'error'));
    $warns = count(array_filter($lines, static fn ($l) => $l['level'] === 'warn'));
@endphp
<!DOCTYPE html>
<html lang="en" data-mode="{{ $colors['mode'] }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ $title !== '' ? $title . ' · ' : '' }}Console log · {{ $site['name'] }}</title>
    <meta name="robots" content="noindex, nofollow">
    <meta name="referrer" content="no-referrer">
    <style>
        :root {
            --bg: {{ $colors['background'] }}; --card: {{ $colors['card'] }}; --line: {{ $colors['border'] }}; --fg: {{ $colors['foreground'] }};
            --muted: {{ $colors['muted'] }}; --primary: {{ $colors['primary'] }};
            --bad: #ef4444; --warn: #f59e0b; --info: #38bdf8; --soft: color-mix(in oklab, var(--fg) 4%, var(--card));
            --term: color-mix(in oklab, #000 55%, var(--card));
        }
        * { box-sizing: border-box; }
        body { margin: 0; background: var(--bg); color: var(--fg); font: 14.5px/1.55 system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; -webkit-font-smoothing: antialiased; }
        a { color: inherit; }
        .lg { width: min(1180px, 100% - 32px); margin: 0 auto; padding: 24px 0 48px; display: grid; gap: 14px; }
        .lg-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
        .lg-brand { display: inline-flex; align-items: center; gap: 10px; font-weight: 700; text-decoration: none; }
        .lg-brand img { height: 26px; width: auto; max-width: 150px; object-fit: contain; }
        .lg-note { color: var(--muted); font-size: 12.5px; display: inline-flex; align-items: center; gap: 6px; }
        .card { background: var(--card); border: 1px solid var(--line); border-radius: 16px; }
        .lg-head { display: flex; align-items: center; gap: 16px; padding: 18px 20px; flex-wrap: wrap; }
        .lg-icon { width: 46px; height: 46px; flex: none; display: grid; place-items: center; border-radius: 13px; background: color-mix(in oklab, var(--primary) 14%, var(--card)); color: var(--primary); }
        .lg-icon svg { width: 22px; height: 22px; }
        .lg-title { flex: 1; min-width: 220px; }
        .lg-title h1 { margin: 0; font-size: 20px; letter-spacing: -.01em; overflow-wrap: anywhere; }
        .lg-title p { margin: 3px 0 0; color: var(--muted); font-size: 13px; }
        .lg-actions { display: flex; gap: 8px; flex-wrap: wrap; }
        .btn { display: inline-flex; align-items: center; gap: 7px; height: 36px; padding: 0 13px; border-radius: 10px; border: 1px solid var(--line); background: var(--soft); color: var(--fg); font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; text-decoration: none; }
        .btn:hover { border-color: color-mix(in oklab, var(--fg) 18%, var(--line)); }
        .btn.is-primary { background: var(--primary); color: #fff; border-color: transparent; }
        .btn svg { width: 14px; height: 14px; }
        .lg-found { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 12px; }
        .lg-f { padding: 16px 18px; border-left: 3px solid var(--tone); }
        .lg-f[data-tone="bad"] { --tone: var(--bad); } .lg-f[data-tone="warn"] { --tone: var(--warn); } .lg-f[data-tone="info"] { --tone: var(--info); }
        .lg-f-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
        .lg-f-tag { font-size: 11px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; color: var(--tone); }
        .lg-f-line { color: var(--muted); font-size: 12px; text-decoration: none; }
        .lg-f-line:hover { color: var(--fg); }
        .lg-f h2 { margin: 6px 0 4px; font-size: 15.5px; }
        .lg-f p { margin: 0; color: color-mix(in oklab, var(--fg) 80%, transparent); font-size: 13.5px; }
        .lg-f ol { margin: 10px 0 0; padding-left: 18px; font-size: 13.5px; display: grid; gap: 4px; }
        .lg-ok { display: flex; align-items: center; gap: 10px; padding: 14px 18px; color: var(--muted); font-size: 13.5px; }
        .lg-ok b { width: 8px; height: 8px; border-radius: 50%; background: #22c55e; }
        .lg-bar { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-bottom: 1px solid var(--line); flex-wrap: wrap; }
        .lg-search { flex: 1; min-width: 200px; display: flex; align-items: center; gap: 8px; height: 36px; padding: 0 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--bg); color: var(--muted); }
        .lg-search input { flex: 1; min-width: 0; border: 0; outline: 0; background: none; color: var(--fg); font: inherit; font-size: 13.5px; }
        .lg-filter { display: inline-flex; gap: 4px; padding: 3px; border: 1px solid var(--line); border-radius: 10px; }
        .lg-filter button { height: 28px; padding: 0 10px; border: 0; border-radius: 7px; background: none; color: var(--muted); font: inherit; font-size: 12.5px; font-weight: 600; cursor: pointer; }
        .lg-filter button[aria-pressed="true"] { background: var(--soft); color: var(--fg); }
        .lg-filter em { font-style: normal; opacity: .7; margin-left: 4px; }
        .lg-term { margin: 0; background: var(--term); border-radius: 0 0 16px 16px; max-height: 75vh; overflow: auto; font: 12.5px/1.6 ui-monospace, 'JetBrains Mono', SFMono-Regular, Menlo, Consolas, monospace; counter-reset: l; }
        .lg-l { display: grid; grid-template-columns: 64px minmax(0, 1fr); color: #d4d8e2; }
        .lg-l:hover { background: rgba(255,255,255,.03); }
        .lg-l a { padding: 0 12px 0 0; text-align: right; color: #5c6478; text-decoration: none; user-select: none; border-right: 1px solid rgba(255,255,255,.06); }
        .lg-l span { padding: 0 14px; white-space: pre-wrap; overflow-wrap: anywhere; }
        .lg-l[data-l="error"] { color: #fca5a5; background: rgba(239, 68, 68, .07); }
        .lg-l[data-l="warn"] { color: #fcd34d; }
        .lg-l[data-l="daemon"] { color: #93c5fd; }
        .lg-l:target, .lg-l.is-hit { background: color-mix(in oklab, var(--primary) 22%, transparent); }
        .lg-l[hidden] { display: none; }
        .lg-foot { text-align: center; color: var(--muted); font-size: 12.5px; }
        .lg-toast { position: fixed; left: 50%; bottom: 22px; transform: translate(-50%, 16px); opacity: 0; padding: 10px 16px; border-radius: 12px; background: var(--fg); color: var(--bg); font-weight: 600; font-size: 13px; transition: .2s; pointer-events: none; }
        .lg-toast.is-on { opacity: 1; transform: translate(-50%, 0); }
        [data-mode="light"] .lg-term { --term: #0f172a; }
    </style>
</head>
<body>
<main class="lg">
    <div class="lg-top">
        <a class="lg-brand" href="{{ $site['home'] }}">
            @if ($site['logo'] !== '')<img src="{{ $site['logo'] }}" alt="{{ $site['name'] }}">@else<span>{{ $site['name'] }}</span>@endif
        </a>
        <span class="lg-note">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>
            IP addresses and secrets were removed
        </span>
    </div>

    <section class="card lg-head">
        <span class="lg-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m4 17 6-6-6-6"/><path d="M12 19h8"/></svg></span>
        <div class="lg-title">
            <h1>{{ $title !== '' ? $title : 'Console log' }}</h1>
            <p>{{ $game }} · {{ number_format(count($lines)) }} lines · shared {{ $created->diffForHumans() }} · deleted {{ $expires->diffForHumans() }}</p>
        </div>
        <div class="lg-actions">
            <button type="button" class="btn is-primary" id="lg-link">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>
                Copy link
            </button>
            <a class="btn" href="/logs/{{ $id }}/raw" target="_blank" rel="noopener">Raw</a>
            <a class="btn" href="/logs/{{ $id }}/raw" download>Download</a>
        </div>
    </section>

    @if (count($findings) > 0)
        <section class="lg-found">
            @foreach ($findings as $f)
                @php [$tag, $tone] = $sev[$f['severity'] ?? 'info'] ?? $sev['info']; @endphp
                <article class="card lg-f" data-tone="{{ $tone }}">
                    <div class="lg-f-top">
                        <span class="lg-f-tag">{{ $tag }}</span>
                        <a class="lg-f-line" href="#L{{ (int) ($f['line'] ?? 1) }}">Line {{ (int) ($f['line'] ?? 1) }}</a>
                    </div>
                    <h2>{{ $f['title'] ?? '' }}</h2>
                    <p>{{ $f['text'] ?? '' }}</p>
                    @if (! empty($f['fix']))
                        <ol>@foreach ((array) $f['fix'] as $step)<li>{{ $step }}</li>@endforeach</ol>
                    @endif
                </article>
            @endforeach
        </section>
    @else
        <section class="card lg-ok"><b></b> Log Doctor found no known problem in this log.</section>
    @endif

    <section class="card">
        <div class="lg-bar">
            <label class="lg-search">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
                <input type="search" id="lg-q" placeholder="Search the log…" autocomplete="off">
            </label>
            <div class="lg-filter" role="group">
                <button type="button" aria-pressed="true" data-f="">All<em>{{ number_format(count($lines)) }}</em></button>
                <button type="button" aria-pressed="false" data-f="error">Errors<em>{{ $errors }}</em></button>
                <button type="button" aria-pressed="false" data-f="warn">Warnings<em>{{ $warns }}</em></button>
            </div>
        </div>
        <div class="lg-term" id="lg-term">@foreach ($lines as $i => $l)<div class="lg-l" id="L{{ $i + 1 }}" data-l="{{ $l['level'] }}"><a href="#L{{ $i + 1 }}">{{ $i + 1 }}</a><span>{{ $l['text'] }}</span></div>@endforeach</div>
    </section>

    <p class="lg-foot">Shared from {{ $site['name'] }} with Log Doctor.</p>
</main>
<div class="lg-toast" id="lg-toast">Link copied</div>
<script>
(function () {
    var toast = document.getElementById('lg-toast'), t;
    document.getElementById('lg-link').addEventListener('click', function () {
        var url = location.origin + location.pathname;
        var done = function () { toast.classList.add('is-on'); clearTimeout(t); t = setTimeout(function () { toast.classList.remove('is-on'); }, 1400); };
        if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(url).then(done, done);
        else { var a = document.createElement('textarea'); a.value = url; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); } catch (e) {} a.remove(); done(); }
    });
    var rows = Array.prototype.slice.call(document.querySelectorAll('.lg-l')), level = '', q = '', timer;
    function apply() {
        var needle = q.toLowerCase();
        rows.forEach(function (r) {
            var ok = (!level || r.getAttribute('data-l') === level) && (!needle || r.lastChild.textContent.toLowerCase().indexOf(needle) !== -1);
            r.hidden = !ok;
            r.classList.toggle('is-hit', !!needle && ok);
        });
    }
    document.getElementById('lg-q').addEventListener('input', function (e) { clearTimeout(timer); var v = e.target.value; timer = setTimeout(function () { q = v.trim(); apply(); }, 150); });
    document.querySelectorAll('.lg-filter button').forEach(function (b) {
        b.addEventListener('click', function () {
            level = b.getAttribute('data-f');
            document.querySelectorAll('.lg-filter button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
            apply();
        });
    });
    if (location.hash && /^#L\d+$/.test(location.hash)) {
        var el = document.querySelector(location.hash);
        if (el) { var term = document.getElementById('lg-term'); term.scrollTop = el.offsetTop - term.offsetTop - 80; }
    }
})();
</script>
</body>
</html>
