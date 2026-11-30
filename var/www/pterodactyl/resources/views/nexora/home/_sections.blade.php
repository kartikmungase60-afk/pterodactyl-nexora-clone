{{-- Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved. nx-wm:2634043c19 --}}
{{-- 1.8.38: the sections added in 1.8.38 (Theme Editor -> Home Page -> Sections). Included by home.blade.php for every
     section that is on; $section is the row of the section list (id, variant, bg, eyebrow), $c the website config. --}}
@php
    $sid = $section['id'];
    $sv = $section['variant'];
    $eb = $eyebrow($section);
@endphp

{{-- ============================================================ NUMBERS BAND --}}
@if ($sid === 'stats')
    @php
        $statItems = $c['stats']['live']
            ? [
                ['icon' => 'tags', 'value' => number_format($planCount), 'label' => 'Plans', 'count' => $planCount],
                ['icon' => 'server', 'value' => number_format((int) $totals['servers']), 'label' => 'Active Servers', 'count' => (int) $totals['servers']],
                ['icon' => 'users', 'value' => number_format((int) $totals['users']), 'label' => 'Registered Users', 'count' => (int) $totals['users']],
                ['icon' => 'location-dot', 'value' => number_format(count($locations)), 'label' => 'Locations', 'count' => count($locations)],
            ]
            : $c['stats']['items'];
    @endphp
    @if (count($statItems))
        <section class="eh-sec eh-sec-stats" id="stats"{!! $secAttr($section) !!}>
            <div class="eh-wrap">
                @if ($c['stats']['title'] !== '')
                    <header class="eh-head" data-reveal>
                        @if ($eb !== '')<span class="eh-eyebrow" data-tx>{{ $eb }}</span>@endif
                        <h2 data-tx>{{ $c['stats']['title'] }}</h2>
                        @if ($c['stats']['subtitle'] !== '')<p data-tx>{{ $c['stats']['subtitle'] }}</p>@endif
                    </header>
                @endif
                <div class="eh-band" data-reveal style="--n: {{ count($statItems) }}">
                    @foreach ($statItems as $i => $st)
                        <div class="eh-band-item" style="--d:{{ $i }}">
                            <span class="eh-band-ico"><i class="fa-solid fa-{{ $st['icon'] }}"></i></span>
                            <b @if (isset($st['count']) && $st['count'] > 1) data-count="{{ $st['count'] }}" @endif>{{ $st['value'] }}</b>
                            <small data-tx>{{ $st['label'] }}</small>
                        </div>
                    @endforeach
                </div>
            </div>
        </section>
    @endif
@endif

{{-- ============================================================ HOW IT WORKS --}}
@if ($sid === 'steps' && count($c['steps']['items']))
    <section class="eh-sec" id="steps"{!! $secAttr($section) !!}>
        <div class="eh-wrap">
            <header class="eh-head" data-reveal>
                @if ($eb !== '')<span class="eh-eyebrow" data-tx>{{ $eb }}</span>@endif
                <h2 data-tx>{{ $c['steps']['title'] }}</h2>
                @if ($c['steps']['subtitle'] !== '')<p data-tx>{{ $c['steps']['subtitle'] }}</p>@endif
            </header>
            <ol class="eh-steps" style="--n: {{ count($c['steps']['items']) }}">
                @foreach ($c['steps']['items'] as $i => $st)
                    <li class="eh-step" data-reveal style="--d:{{ $i }}">
                        <span class="eh-step-no">{{ str_pad((string) ($i + 1), 2, '0', STR_PAD_LEFT) }}</span>
                        <span class="eh-step-ico"><i class="fa-solid fa-{{ $st['icon'] }}"></i></span>
                        <h3 data-tx>{{ $st['title'] }}</h3>
                        @if ($st['text'] !== '')<p data-tx>{{ $st['text'] }}</p>@endif
                    </li>
                @endforeach
            </ol>
        </div>
    </section>
@endif

{{-- ============================================================ HARDWARE --}}
@if ($sid === 'hardware' && count($c['hardware']['items']))
    <section class="eh-sec" id="hardware"{!! $secAttr($section) !!}>
        <div class="eh-wrap {{ $sv === 'split' ? 'eh-hw-split' : '' }}">
            <div class="eh-hw-text">
                <header class="eh-head {{ $sv === 'split' ? 'is-left' : '' }}" data-reveal>
                    @if ($eb !== '')<span class="eh-eyebrow" data-tx>{{ $eb }}</span>@endif
                    <h2 data-tx>{{ $c['hardware']['title'] }}</h2>
                    @if ($c['hardware']['subtitle'] !== '')<p data-tx>{{ $c['hardware']['subtitle'] }}</p>@endif
                </header>
                @if ($sv === 'split')
                    <div class="eh-hw-media" data-reveal aria-hidden="true">
                        @if ($c['hardware']['image'] !== '')
                            <img src="{{ $c['hardware']['image'] }}" alt="" loading="lazy" decoding="async">
                        @else
                            <div class="eh-rack">@for ($r = 0; $r < 6; $r++)<span style="--d:{{ $r }}"><i></i><i></i><i></i><em></em></span>@endfor</div>
                        @endif
                    </div>
                @endif
            </div>
            <div class="eh-hws">
                @foreach ($c['hardware']['items'] as $i => $hw)
                    <article class="eh-hw" data-reveal style="--d:{{ $i % 3 }}">
                        <span class="eh-hw-ico"><i class="fa-solid fa-{{ $hw['icon'] }}"></i></span>
                        <div>
                            <h3><span data-tx>{{ $hw['title'] }}</span>@if ($hw['spec'] !== '')<em>{{ $hw['spec'] }}</em>@endif</h3>
                            @if ($hw['text'] !== '')<p data-tx>{{ $hw['text'] }}</p>@endif
                        </div>
                    </article>
                @endforeach
            </div>
        </div>
    </section>
@endif

{{-- ============================================================ PANEL SHOWCASE --}}
@if ($sid === 'panel')
    <section class="eh-sec" id="panel"{!! $secAttr($section) !!}>
        <div class="eh-wrap eh-show {{ $sv === 'left' ? 'is-left' : '' }}">
            <div class="eh-show-text" data-reveal>
                <header class="eh-head is-left">
                    @if ($eb !== '')<span class="eh-eyebrow" data-tx>{{ $eb }}</span>@endif
                    <h2 data-tx>{{ $c['panel']['title'] }}</h2>
                    @if ($c['panel']['subtitle'] !== '')<p data-tx>{{ $c['panel']['subtitle'] }}</p>@endif
                </header>
                @if (count($c['panel']['items']))
                    <ul class="eh-show-list">
                        @foreach ($c['panel']['items'] as $it)
                            <li><span><i class="fa-solid fa-{{ $it['icon'] }}"></i></span><b data-tx>{{ $it['title'] }}</b></li>
                        @endforeach
                    </ul>
                @endif
                @if ($c['panel']['button_label'] !== '' && $c['panel']['button_url'] !== '')
                    <a class="eh-btn eh-btn-primary" href="{{ $c['panel']['button_url'] }}"><span data-tx>{{ $c['panel']['button_label'] }}</span> <i class="fa-solid fa-arrow-right"></i></a>
                @endif
            </div>
            <div class="eh-show-media" data-reveal aria-hidden="true">
                @if ($c['panel']['image'] !== '')
                    <img src="{{ $c['panel']['image'] }}" alt="" loading="lazy" decoding="async">
                @else
                    <div class="eh-mock eh-mock-static">
                        <div class="eh-mock-bar"><i></i><i></i><i></i><span>{{ parse_url(config('app.url'), PHP_URL_HOST) ?: 'panel' }}</span></div>
                        <div class="eh-mock-body">
                            <aside class="eh-mock-side">
                                <img src="{{ $logo }}" alt="">
                                <span class="is-on"><i class="fa-solid fa-terminal"></i></span><span><i class="fa-solid fa-folder"></i></span><span><i class="fa-solid fa-puzzle-piece"></i></span><span><i class="fa-solid fa-cloud-arrow-up"></i></span>
                            </aside>
                            <div class="eh-mock-main">
                                <div class="eh-mock-head"><b data-tx>Console</b><span class="eh-mock-btn"><i class="fa-solid fa-play"></i> <span data-tx>Start</span></span></div>
                                <div class="eh-mock-stats">
                                    <div><small>CPU</small><b>24%</b><svg viewBox="0 0 120 34" preserveAspectRatio="none"><path d="M0 26 L15 22 L30 24 L45 14 L60 18 L75 9 L90 13 L105 7 L120 10" /></svg></div>
                                    <div><small data-tx>Memory</small><b>3.1 GB</b><svg viewBox="0 0 120 34" preserveAspectRatio="none"><path d="M0 22 L15 21 L30 19 L45 20 L60 16 L75 17 L90 14 L105 15 L120 12" /></svg></div>
                                </div>
                                <div class="eh-mock-console">
                                    <span><em>[12:00:01]</em> Loading libraries, please wait...</span>
                                    <span><em>[12:00:03]</em> Preparing spawn area: 100%</span>
                                    <span><em>[12:00:04]</em> Done! Server is online</span>
                                </div>
                            </div>
                        </div>
                    </div>
                @endif
            </div>
        </div>
    </section>
@endif

{{-- ============================================================ PARTNERS --}}
@if ($sid === 'partners' && count($c['partners']['items']))
    <section class="eh-sec eh-sec-partners" id="partners"{!! $secAttr($section) !!}>
        <div class="eh-wrap">
            @if ($c['partners']['title'] !== '')
                <p class="eh-partners-title" data-tx>{{ $c['partners']['title'] }}</p>
            @endif
            @php $pList = $sv === 'strip' && count($c['partners']['items']) > 3 ? array_merge($c['partners']['items'], $c['partners']['items']) : $c['partners']['items']; @endphp
            <div class="eh-partners {{ $sv === 'strip' && count($c['partners']['items']) > 3 ? 'is-moving' : '' }}">
                <div class="eh-partners-track">
                    @foreach ($pList as $k => $pt)
                        @php $ptTag = $pt['url'] !== '' ? 'a' : 'span'; @endphp
                        <{{ $ptTag }} class="eh-partner" @if ($pt['url'] !== '') href="{{ $pt['url'] }}" target="_blank" rel="noopener" @endif @if ($k >= count($c['partners']['items'])) aria-hidden="true" tabindex="-1" @endif>
                            @if ($pt['image'] !== '')<img src="{{ $pt['image'] }}" alt="{{ $pt['name'] }}" loading="lazy" decoding="async">@else<b>{{ $pt['name'] }}</b>@endif
                        </{{ $ptTag }}>
                    @endforeach
                </div>
            </div>
        </div>
    </section>
@endif

{{-- ============================================================ VIDEO --}}
@if ($sid === 'video' && $c['video']['url'] !== '')
    @php
        $yt = \Pterodactyl\Nexora\NexoraSettings::youtubeId($c['video']['url']);
    @endphp
    <section class="eh-sec" id="video"{!! $secAttr($section) !!}>
        <div class="eh-wrap {{ $sv === 'split' ? 'eh-video-split' : '' }}">
            <header class="eh-head {{ $sv === 'split' ? 'is-left' : '' }}" data-reveal>
                @if ($eb !== '')<span class="eh-eyebrow" data-tx>{{ $eb }}</span>@endif
                <h2 data-tx>{{ $c['video']['title'] }}</h2>
                @if ($c['video']['subtitle'] !== '')<p data-tx>{{ $c['video']['subtitle'] }}</p>@endif
            </header>
            <div class="eh-video" data-reveal>
                @if ($yt !== '')
                    {{-- Loads YouTube only after a click: fast page, nothing sent to YouTube before. --}}
                    <button type="button" class="eh-video-poster" data-yt="{{ $yt }}" style="background-image:url('https://i.ytimg.com/vi/{{ $yt }}/hqdefault.jpg')" aria-label="Play video">
                        <span class="eh-video-play"><i class="fa-solid fa-play"></i></span>
                    </button>
                @else
                    <video src="{{ $c['video']['url'] }}" controls preload="metadata" playsinline></video>
                @endif
            </div>
        </div>
    </section>
@endif

{{-- ============================================================ SUPPORT --}}
@if ($sid === 'support' && count($c['support']['items']))
    <section class="eh-sec" id="support"{!! $secAttr($section) !!}>
        <div class="eh-wrap">
            <header class="eh-head" data-reveal>
                @if ($eb !== '')<span class="eh-eyebrow" data-tx>{{ $eb }}</span>@endif
                <h2 data-tx>{{ $c['support']['title'] }}</h2>
                @if ($c['support']['subtitle'] !== '')<p data-tx>{{ $c['support']['subtitle'] }}</p>@endif
                @if ($c['support']['badge'] !== '')<span class="eh-live-badge"><i></i> <span data-tx>{{ $c['support']['badge'] }}</span></span>@endif
            </header>
            <div class="eh-sups">
                @foreach ($c['support']['items'] as $i => $sp)
                    @php $brand = in_array($sp['icon'], ['discord', 'telegram', 'whatsapp', 'x-twitter', 'youtube', 'twitch', 'teamspeak', 'steam'], true); @endphp
                    <article class="eh-sup" data-reveal style="--d:{{ $i % 4 }}">
                        <span class="eh-sup-ico"><i class="{{ $brand ? 'fa-brands' : 'fa-solid' }} fa-{{ $sp['icon'] }}"></i></span>
                        <div class="eh-sup-t">
                            <h3 data-tx>{{ $sp['title'] }}</h3>
                            @if ($sp['text'] !== '')<p data-tx>{{ $sp['text'] }}</p>@endif
                        </div>
                        @if ($sp['label'] !== '' && $sp['url'] !== '')
                            <a class="eh-btn eh-btn-soft" href="{{ $sp['url'] }}" @if (str_starts_with($sp['url'], 'http')) target="_blank" rel="noopener" @endif><span data-tx>{{ $sp['label'] }}</span> <i class="fa-solid fa-arrow-right"></i></a>
                        @endif
                    </article>
                @endforeach
            </div>
        </div>
    </section>
@endif

{{-- ============================================================ PROMO --}}
@php $promoEnds = $c['promo']['ends'] !== '' ? strtotime($c['promo']['ends']) : null; @endphp
@if ($sid === 'promo' && $c['promo']['title'] !== '' && ($promoEnds === null || $promoEnds === false || $promoEnds > time()))
    <section class="eh-sec eh-sec-promo" id="promo"{!! $secAttr($section) !!}>
        <div class="eh-wrap">
            <div class="eh-promo" data-reveal>
                <div class="eh-promo-t">
                    @if ($eb !== '')<span class="eh-eyebrow" data-tx>{{ $eb }}</span>@endif
                    <h2 data-tx>{{ $c['promo']['title'] }}</h2>
                    @if ($c['promo']['text'] !== '')<p data-tx>{{ $c['promo']['text'] }}</p>@endif
                </div>
                @if ($promoEnds)
                    <div class="eh-count" data-countdown="{{ $c['promo']['ends'] }}" aria-label="Time left">
                        <span><b data-cd="d">00</b><small data-tx>Days</small></span>
                        <span><b data-cd="h">00</b><small data-tx>Hours</small></span>
                        <span><b data-cd="m">00</b><small data-tx>Minutes</small></span>
                        <span><b data-cd="s">00</b><small data-tx>Seconds</small></span>
                    </div>
                @endif
                <div class="eh-promo-actions">
                    @if ($c['promo']['code'] !== '')
                        <button type="button" class="eh-code" data-copy="{{ $c['promo']['code'] }}" title="Copy">
                            <span>{{ $c['promo']['code'] }}</span><i class="fa-regular fa-copy"></i>
                        </button>
                    @endif
                    @if ($c['promo']['button_label'] !== '' && $c['promo']['button_url'] !== '')
                        <a class="eh-btn eh-btn-light eh-btn-lg" href="{{ $c['promo']['button_url'] }}"><span data-tx>{{ $c['promo']['button_label'] }}</span> <i class="fa-solid fa-arrow-right"></i></a>
                    @endif
                </div>
            </div>
        </div>
    </section>
@endif

{{-- ============================================================ COMPARISON --}}
@if ($sid === 'compare' && count($c['compare']['rows']))
    @php
        $cmpCell = function (string $v): string {
            $l = strtolower(trim($v));
            if (in_array($l, ['yes', 'y', 'true', '1', '✓'], true)) {
                return '<i class="fa-solid fa-circle-check is-yes" aria-label="Yes"></i>';
            }
            if (in_array($l, ['no', 'n', 'false', '0', '✗', 'x', '-'], true)) {
                return '<i class="fa-solid fa-circle-xmark is-no" aria-label="No"></i>';
            }

            return '<span data-tx>' . e($v) . '</span>';
        };
    @endphp
    <section class="eh-sec" id="compare"{!! $secAttr($section) !!}>
        <div class="eh-wrap">
            <header class="eh-head" data-reveal>
                @if ($eb !== '')<span class="eh-eyebrow" data-tx>{{ $eb }}</span>@endif
                <h2 data-tx>{{ $c['compare']['title'] }}</h2>
                @if ($c['compare']['subtitle'] !== '')<p data-tx>{{ $c['compare']['subtitle'] }}</p>@endif
            </header>
            <div class="eh-cmp" data-reveal>
                <table>
                    <thead><tr><th></th><th class="is-us">{{ $c['compare']['col_us'] !== '' ? $c['compare']['col_us'] : ($brandText ?: $name) }}</th><th data-tx>{{ $c['compare']['col_them'] }}</th></tr></thead>
                    <tbody>
                        @foreach ($c['compare']['rows'] as $row)
                            <tr><th scope="row" data-tx>{{ $row['label'] }}</th><td class="is-us">{!! $cmpCell($row['us']) !!}</td><td>{!! $cmpCell($row['them']) !!}</td></tr>
                        @endforeach
                    </tbody>
                </table>
            </div>
        </div>
    </section>
@endif

{{-- ============================================================ TEXT & PICTURE --}}
@if ($sid === 'textimage' && count($c['textimage']['items']))
    <section class="eh-sec" id="textimage"{!! $secAttr($section) !!}>
        <div class="eh-wrap eh-tis">
            @foreach ($c['textimage']['items'] as $i => $tb)
                <article class="eh-ti {{ $sv === 'zigzag' && $i % 2 ? 'is-flip' : '' }} {{ $tb['image'] === '' ? 'no-img' : '' }}" data-reveal>
                    <div class="eh-ti-t">
                        @if ($i === 0 && $eb !== '')<span class="eh-eyebrow" data-tx>{{ $eb }}</span>@endif
                        <h2 data-tx>{{ $tb['title'] }}</h2>
                        @if ($tb['text'] !== '')<p data-tx>{{ $tb['text'] }}</p>@endif
                        @if ($tb['button_label'] !== '' && $tb['button_url'] !== '')
                            <a class="eh-btn eh-btn-soft" href="{{ $tb['button_url'] }}"><span data-tx>{{ $tb['button_label'] }}</span> <i class="fa-solid fa-arrow-right"></i></a>
                        @endif
                    </div>
                    @if ($tb['image'] !== '')
                        <div class="eh-ti-img"><img src="{{ $tb['image'] }}" alt="" loading="lazy" decoding="async"></div>
                    @endif
                </article>
            @endforeach
        </div>
    </section>
@endif

{{-- ============================================================ HELP CENTER --}}
@if ($sid === 'help' && ! empty($kb))
    @php
        $kbPopular = array_values(array_filter($kb['articles'], fn ($a) => $a['popular']));
        $kbPopular = array_slice(count($kbPopular) ? $kbPopular : $kb['articles'], 0, 6);
    @endphp
    <section class="eh-sec" id="help"{!! $secAttr($section) !!}>
        <div class="eh-wrap">
            <header class="eh-head" data-reveal>
                @if ($eb !== '')<span class="eh-eyebrow" data-tx>{{ $eb }}</span>@endif
                <h2 data-tx>{{ $c['help']['title'] }}</h2>
                @if ($c['help']['subtitle'] !== '')<p data-tx>{{ $c['help']['subtitle'] }}</p>@endif
            </header>
            @if ($sv === 'search')
                <form class="eh-kb-search is-home" action="/home/help" method="get" role="search" data-reveal>
                    <i class="fa-solid fa-magnifying-glass"></i>
                    <input class="eh-input" type="search" name="q" data-tx-ph placeholder="Search the Help Center…" aria-label="Search the Help Center">
                    <button class="eh-btn eh-btn-primary" type="submit" data-tx>Search</button>
                </form>
            @endif
            <div class="eh-kb-cats is-home">
                @foreach (array_slice($kb['categories'], 0, 6) as $i => $cat)
                    <a class="eh-kb-cat" href="/home/help#{{ $cat['id'] }}" data-reveal style="--d:{{ $i % 3 }}">
                        <span class="eh-kb-cat-ico"><i class="fa-solid fa-{{ $cat['icon'] }}"></i></span>
                        <span><b data-tx>{{ $cat['title'] }}</b>@if ($cat['text'] !== '')<small data-tx>{{ $cat['text'] }}</small>@endif</span>
                    </a>
                @endforeach
            </div>
            @if (count($kbPopular))
                <div class="eh-kb-pop" data-reveal>
                    <h3 data-tx>Popular articles</h3>
                    <div class="eh-kb-list">
                        @foreach ($kbPopular as $a)
                            <a class="eh-kb-item" href="/home/help/{{ $a['slug'] }}"><i class="fa-regular fa-file-lines"></i><span data-tx>{{ $a['title'] }}</span><i class="fa-solid fa-arrow-right"></i></a>
                        @endforeach
                    </div>
                </div>
            @endif
        </div>
    </section>
@endif

{{-- ============================================================ PLAN FINDER (1.8.39) --}}
@if ($sid === 'finder' && count($catalog))
    @php
        $finderData = array_map(function (array $cat) use ($currency, $signedIn): array {
            return [
                'id' => (int) $cat['id'], 'name' => (string) $cat['name'], 'icon' => (string) ($cat['icon'] ?: 'gamepad'),
                'plans' => array_map(function (array $p) use ($cat, $currency, $signedIn): array {
                    $cents = $p['prices']['monthly'] ?? (count($p['prices']) ? min($p['prices']) : 0);
                    $cycle = isset($p['prices']['monthly']) ? '/mo' : '';

                    return [
                        'name' => (string) $p['name'], 'mem' => (int) $p['memory'], 'cpu' => (int) $p['cpu'], 'disk' => (int) $p['disk'],
                        'price' => \Pterodactyl\Nexora\Website::price((int) $cents, $currency) . $cycle, 'badge' => (string) $p['badge'],
                        'features' => array_slice($p['features'], 0, 3), 'sold' => (bool) $p['sold_out'],
                        'url' => \Pterodactyl\Nexora\Website::orderUrl((int) $cat['id'], (int) $p['id'], $signedIn),
                    ];
                }, $cat['items']),
            ];
        }, $catalog);
    @endphp
    <section class="eh-sec" id="finder"{!! $secAttr($section) !!}>
        <div class="eh-wrap">
            <header class="eh-head" data-reveal>
                @if ($eb !== '')<span class="eh-eyebrow" data-tx>{{ $eb }}</span>@endif
                <h2 data-tx>{{ $c['finder']['title'] }}</h2>
                @if ($c['finder']['subtitle'] !== '')<p data-tx>{{ $c['finder']['subtitle'] }}</p>@endif
            </header>
            <div class="eh-finder" data-finder data-reveal>
                <script type="application/json" data-finder-data>@json($finderData)</script>
                <div class="eh-finder-steps" aria-hidden="true"><span class="is-on">1</span><i></i><span>2</span><i></i><span>3</span></div>
                <div class="eh-finder-q" data-q="game">
                    <h3 data-tx>Which game do you want to host?</h3>
                    <div class="eh-finder-opts" data-opts="game">
                        @foreach ($finderData as $cat)
                            <button type="button" data-val="{{ $cat['id'] }}"><i class="fa-solid fa-{{ $cat['icon'] }}"></i><span data-tx>{{ $cat['name'] }}</span></button>
                        @endforeach
                    </div>
                </div>
                <div class="eh-finder-q" data-q="players" hidden>
                    <h3 data-tx>How many players at the same time?</h3>
                    <div class="eh-finder-opts is-row" data-opts="players">
                        @foreach ([[5, '1–5'], [10, '6–10'], [20, '11–20'], [40, '21–40'], [80, '41–80'], [150, '81–150'], [300, '150+']] as $pl)
                            <button type="button" data-val="{{ $pl[0] }}"><b>{{ $pl[1] }}</b></button>
                        @endforeach
                    </div>
                </div>
                <div class="eh-finder-q" data-q="mods" hidden>
                    <h3 data-tx>Plugins, mods or scripts?</h3>
                    <div class="eh-finder-opts is-row" data-opts="mods">
                        <button type="button" data-val="1"><i class="fa-solid fa-feather"></i><span data-tx>None or a few</span></button>
                        <button type="button" data-val="1.4"><i class="fa-solid fa-puzzle-piece"></i><span data-tx>Some</span></button>
                        <button type="button" data-val="2.2"><i class="fa-solid fa-cubes"></i><span data-tx>A lot / big modpack</span></button>
                    </div>
                </div>
                <div class="eh-finder-res" data-finder-res hidden></div>
                <button type="button" class="eh-link eh-finder-back" data-finder-back hidden><i class="fa-solid fa-arrow-left"></i> <span data-tx>Back</span></button>
            </div>
        </div>
    </section>
@endif
