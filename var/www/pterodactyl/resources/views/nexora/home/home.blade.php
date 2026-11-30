{{-- Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved. nx-wm:9faa4e32f8 --}}
{{-- Nexora: All-in-One Website, the home page (/home). Sections and texts: Admin → Manage Website. --}}
@extends('nexora.home.layout', ['isHome' => true])

@php
    $c = $config;
    $h = $c['hero'];
    $heroImage = $h['image'] !== '' ? $h['image'] : '/nexora/home/hero.webp';
    $esc = fn ($v) => e((string) $v);
    $titleHtml = $esc($h['title']);
    if ($h['highlight'] !== '' && str_contains($h['title'], $h['highlight'])) {
        $pos = strpos($titleHtml, $esc($h['highlight']));
        if ($pos !== false) {
            $titleHtml = substr_replace($titleHtml, '<span class="eh-grad">' . $esc($h['highlight']) . '</span>', $pos, strlen($esc($h['highlight'])));
        }
    }
    $cycleNames = ['weekly' => 'Weekly', 'monthly' => 'Monthly', 'quarterly' => 'Quarterly', 'semiannually' => '6 months', 'annually' => 'Yearly', 'onetime' => 'One time'];
    $cycleShort = ['weekly' => '/wk', 'monthly' => '/mo', 'quarterly' => '/3 mo', 'semiannually' => '/6 mo', 'annually' => '/yr', 'onetime' => 'once'];
    $mem = fn (int $mb): string => $mb <= 0 ? 'Unlimited' : ($mb >= 1024 ? rtrim(rtrim(number_format($mb / 1024, 1), '0'), '.') . ' GB' : $mb . ' MB');
    $cpu = fn (int $p): string => $p <= 0 ? 'Unlimited' : rtrim(rtrim(number_format($p / 100, 2), '0'), '.') . ' vCore' . ($p === 100 ? '' : 's');
    $mockGames = array_slice($games, 0, 3);
    $reviewAvg = count($reviews) ? round(array_sum(array_column($reviews, 'rating')) / count($reviews), 1) : 0;
    $on = [];
    foreach ($c['sections'] as $s) { if ($s['on']) { $on[] = $s['id']; } }
    $planCount = array_sum(array_map(fn ($cat) => count($cat['items']), $catalog));
    // 1.8.38: layout, background and label of every section (Theme Editor -> Home Page -> Sections).
    $secAttr = function (array $section): string {
        $a = ' data-variant="' . e($section['variant'] ?? '') . '" data-bg="' . e($section['bg'] ?? 'default') . '"';
        if (($section['bg'] ?? '') === 'image' && ($section['bg_image'] ?? '') !== '') {
            $a .= ' style="--eh-sec-img:url(\'' . e($section['bg_image']) . '\')"';
        }

        return $a;
    };
    $eyebrow = fn (array $section): string => ($section['eyebrow'] ?? '') !== '' ? $section['eyebrow'] : (\Pterodactyl\Nexora\Website::EYEBROWS[$section['id']] ?? '');
    $heroBg = $c['design']['hero_bg'] ?? 'image';
@endphp

@section('head')
    {{-- 1.8.38: the hero picture is the biggest thing on the page: start loading it right away. --}}
    @if ($h['layout'] === 'slider' && count($slides ?? []) && ($slides[0]['image'] ?? '') !== '')
        <link rel="preload" as="image" href="{{ $slides[0]['image'] }}" fetchpriority="high">
    @elseif (! in_array($h['layout'], ['slider', 'deploy'], true) && $heroBg === 'image')
        <link rel="preload" as="image" href="{{ $heroImage }}" fetchpriority="high">
    @endif
@endsection

@section('content')
{{-- ============================================================ HERO --}}
@if ($h['layout'] === 'slider' && count($slides ?? []))
@php $sl = $h['slider']; @endphp
{{-- 1.65.0 Game Slider: one slide per game for sale (Admin -> Manage Website -> Hero -> Game Slider). --}}
<section class="eh-gs" data-gs data-autoplay="{{ $sl['autoplay'] ? $sl['interval'] : 0 }}" data-effect="{{ $sl['effect'] }}" data-style="{{ $sl['style'] }}" data-align="{{ $sl['align'] }}" data-height="{{ $sl['height'] }}" style="--gs-dim:{{ $sl['overlay'] / 100 }};--gs-time:{{ $sl['interval'] }}s" aria-roledescription="carousel" aria-label="Games">
    <div class="eh-gs-slides">
        @foreach ($slides as $i => $s)
            <article class="eh-gs-slide{{ $i === 0 ? ' is-on' : '' }}" data-slide="{{ $i }}" aria-roledescription="slide" aria-label="{{ $s['name'] }}" @if ($i > 0) aria-hidden="true" @endif @if ($s['accent'] !== '') style="--gs-acc:{{ $s['accent'] }}" @endif>
                <div class="eh-gs-bg" aria-hidden="true">
                    @if ($s['image'] !== '')
                        <div class="eh-gs-img" style="background-image:url('{{ $s['image'] }}')"></div>
                    @else
                        <div class="eh-gs-img is-empty"><i class="fa-solid fa-{{ $s['icon'] }}"></i></div>
                    @endif
                    <div class="eh-gs-shade"></div>
                </div>
                <div class="eh-wrap eh-gs-in">
                    <div class="eh-gs-text">
                        @php $gsTx = $s['title_tpl'] !== '' ? ' data-tx="' . e($s['title_tpl']) . '" data-tx-vars="' . e(json_encode(['game' => $s['name']])) . '"' : ' data-tx'; @endphp
                        @if ($i === 0)
                            <h1 class="eh-gs-title"{!! $gsTx !!}>{{ $s['title'] }}</h1>
                        @else
                            <h2 class="eh-gs-title"{!! $gsTx !!}>{{ $s['title'] }}</h2>
                        @endif
                        @if ($s['subtitle'] !== '')<p class="eh-gs-sub" data-tx>{{ $s['subtitle'] }}</p>@endif
                        @if ($sl['flags'] && count($s['countries']))
                            <div class="eh-gs-flags" aria-label="Locations">
                                @foreach ($s['countries'] as $cc)
                                    <img src="/nexora/flags/{{ $cc }}.svg" alt="{{ strtoupper($cc) }}" title="{{ strtoupper($cc) }}" loading="lazy" decoding="async" width="32" height="32">
                                @endforeach
                            </div>
                        @endif
                        @if ($s['price_text'] !== '')<p class="eh-gs-price" data-tx="{{ $sl['price_text'] }}" data-tx-vars="{{ json_encode(['price' => $s['price']]) }}">{{ $s['price_text'] }}</p>@endif
                        <div class="eh-gs-cta">
                            <a class="eh-btn eh-btn-primary eh-btn-lg" href="{{ $s['order_url'] }}" data-gs-order="{{ $s['id'] }}" @if ($i > 0) tabindex="-1" @endif><span data-tx>{{ $sl['button_label'] !== '' ? $sl['button_label'] : 'Order now' }}</span></a>
                            @if ($sl['second_label'] !== '' && $sl['second_url'] !== '')
                                <a class="eh-btn eh-btn-glass eh-btn-lg" href="{{ $sl['second_url'] }}" @if ($i > 0) tabindex="-1" @endif>{{ $sl['second_label'] }}</a>
                            @endif
                        </div>
                        @if ($sl['note'] !== '')<p class="eh-gs-note"><i class="fa-solid fa-{{ $sl['note_icon'] }}"></i> <span data-tx>{{ $sl['note'] }}</span></p>@endif
                    </div>
                </div>
            </article>
        @endforeach
    </div>
    @if (count($slides) > 1)
        <button type="button" class="eh-gs-arrow is-prev" data-gs-prev aria-label="Previous game"><i class="fa-solid fa-arrow-left"></i></button>
        <button type="button" class="eh-gs-arrow is-next" data-gs-next aria-label="Next game"><i class="fa-solid fa-arrow-right"></i></button>
        <div class="eh-gs-dots" role="tablist" aria-label="Games">
            @foreach ($slides as $i => $s)
                <button type="button" role="tab" class="eh-gs-dot{{ $i === 0 ? ' is-on' : '' }}" data-gs-go="{{ $i }}" aria-selected="{{ $i === 0 ? 'true' : 'false' }}" aria-label="{{ $s['name'] }}"><span data-tx>{{ $s['name'] }}</span><i aria-hidden="true"></i></button>
            @endforeach
        </div>
    @endif
</section>
@elseif ($h['layout'] === 'deploy')
{{-- 1.8.47: "Deploy" hero with the server configurator (plans from the Billing Module). --}}
@include('nexora.home._hero_deploy')
@else
<section class="eh-hero" data-layout="{{ $h['layout'] === 'slider' ? 'center' : $h['layout'] }}" data-hero-bg="{{ $heroBg }}" style="--eh-hero-img:url('{{ $heroImage }}');--eh-hero-dim:{{ $h['overlay'] / 100 }}">
    <div class="eh-hero-bg" aria-hidden="true">
        @if ($heroBg === 'image')<div class="eh-hero-img"></div>@endif
        @if ($heroBg === 'video' && ($c['design']['hero_video'] ?? '') !== '')
            {{-- 1.8.38: muted looping clip; phones and "reduce motion" keep the still picture (home.js). --}}
            <div class="eh-hero-img eh-hero-poster"></div>
            <video class="eh-hero-video" data-src="{{ $c['design']['hero_video'] }}" muted loop playsinline preload="none"></video>
        @endif
        @if ($heroBg === 'mesh')<div class="eh-hero-mesh"><i></i><i></i><i></i></div>@endif
        @if ($heroBg === 'gradient')<div class="eh-hero-gradient"></div>@endif
        <div class="eh-hero-shade"></div><div class="eh-hero-grid"></div><div class="eh-hero-glow"></div>
    </div>
    <div class="eh-wrap eh-hero-in">
        <div class="eh-hero-text">
            @if ($h['badge'] !== '')
                <span class="eh-pill"><span class="eh-pill-dot"></span><span data-tx>{{ $h['badge'] }}</span></span>
            @endif
            <h1 data-tx="{{ $h['title'] }}" data-tx-hl="{{ $h['highlight'] }}">{!! $titleHtml !!}</h1>
            @if (! empty($h['trustpilot']['on']))
                @php
                    $tp = $h['trustpilot'];
                    $tpTag = $tp['url'] !== '' ? 'a' : 'div';
                    $tpAttr = $tp['url'] !== '' ? ' href="' . e($tp['url']) . '" target="_blank" rel="noopener"' : '';
                @endphp
                {!! '<' . $tpTag . $tpAttr !!} class="eh-tp">
                    <span class="eh-tp-label" data-tx>{{ $tp['label'] }}</span>
                    <span class="eh-tp-stars" aria-hidden="true">@for ($i = 1; $i <= 5; $i++)<i class="fa-solid fa-star {{ $i <= round((float) $tp['score']) ? '' : 'is-off' }}"></i>@endfor</span>
                    <span class="eh-tp-text"><b>{{ $tp['score'] }}</b> <span data-tx>out of 5</span> @if ($tp['count'] !== '')· <span data-tx>based on</span> <b>{{ $tp['count'] }}</b> <span data-tx>reviews</span> @endif</span>
                    <span class="eh-tp-brand"><i class="fa-solid fa-star"></i> <span data-tx>Trustpilot</span></span>
                {!! '</' . $tpTag . '>' !!}
            @endif
            @if ($h['subtitle'] !== '')
                <p class="eh-lead" data-tx>{{ $h['subtitle'] }}</p>
            @endif
            <div class="eh-hero-cta">
                @if ($h['cta1_label'] !== '' && $h['cta1_url'] !== '')
                    <a class="eh-btn eh-btn-primary eh-btn-lg" href="{{ $h['cta1_url'] }}"><span data-tx>{{ $h['cta1_label'] }}</span> <i class="fa-solid fa-arrow-right"></i></a>
                @endif
                @if ($h['cta2_label'] !== '' && $h['cta2_url'] !== '')
                    <a class="eh-btn eh-btn-glass eh-btn-lg" href="{{ $h['cta2_url'] }}"><i class="fa-solid fa-terminal"></i> <span data-tx>{{ $h['cta2_label'] }}</span></a>
                @endif
            </div>
            @if (! empty($h['live_stats']))
                <dl class="eh-stats">
                    <div><dt data-count="{{ $planCount }}">{{ number_format($planCount) }}</dt><dd data-tx>Plans</dd></div>
                    <div><dt data-count="{{ (int) $totals['servers'] }}">{{ number_format((int) $totals['servers']) }}</dt><dd data-tx>Active Servers</dd></div>
                    <div><dt data-count="{{ (int) $totals['users'] }}">{{ number_format((int) $totals['users']) }}</dt><dd data-tx>Registered Users</dd></div>
                </dl>
            @elseif (count($h['stats']))
                <dl class="eh-stats">
                    @foreach ($h['stats'] as $st)
                        <div><dt>{{ $st['value'] }}</dt><dd data-tx>{{ $st['label'] }}</dd></div>
                    @endforeach
                </dl>
            @endif
        </div>

        @if ($h['mockup'] && $h['layout'] === 'split')
            <div class="eh-mock-wrap" aria-hidden="true">
                <div class="eh-mock">
                    <div class="eh-mock-bar"><i></i><i></i><i></i><span>{{ parse_url(config('app.url'), PHP_URL_HOST) ?: 'panel' }}</span></div>
                    <div class="eh-mock-body">
                        <aside class="eh-mock-side">
                            <img src="{{ $logo }}" alt=""@if (! empty($logoLight)) class="eh-logo-dark"@endif>@if (! empty($logoLight))<img class="eh-logo-light" src="{{ $logoLight }}" alt="">@endif
                            <span class="is-on"><i class="fa-solid fa-house"></i></span>
                            <span><i class="fa-solid fa-gamepad"></i></span>
                            <span><i class="fa-solid fa-layer-group"></i></span>
                            <span><i class="fa-solid fa-file-invoice-dollar"></i></span>
                            <span><i class="fa-solid fa-life-ring"></i></span>
                        </aside>
                        <div class="eh-mock-main">
                            <div class="eh-mock-head"><b data-tx>Your servers</b><span class="eh-mock-btn"><i class="fa-solid fa-plus"></i> <span data-tx>Order</span></span></div>
                            @forelse ($mockGames as $i => $g)
                                <div class="eh-mock-card" style="--d:{{ $i }}">
                                    <span class="eh-mock-logo">@include('nexora.home._egg', ['egg' => $g])</span>
                                    <span class="eh-mock-name"><b data-tx>{{ $g['name'] }}</b><small>{{ ['play.', 'eu.', 'mc.'][$i % 3] }}{{ \Illuminate\Support\Str::slug($g['name']) ?: 'server' }}.net</small></span>
                                    <span class="eh-mock-state {{ $i === 1 ? 'is-busy' : '' }}"><i></i>{{ $i === 1 ? 'Starting' : 'Online' }}</span>
                                </div>
                            @empty
                                @foreach (['Minecraft', 'Rust', 'FiveM'] as $i => $n)
                                    <div class="eh-mock-card" style="--d:{{ $i }}">
                                        <span class="eh-mock-logo"><span class="eh-kind"><i class="fa-solid fa-{{ ['cube', 'radiation', 'car-side'][$i] }}"></i></span></span>
                                        <span class="eh-mock-name"><b data-tx>{{ $n }}</b><small>play.{{ strtolower($n) }}.net</small></span>
                                        <span class="eh-mock-state"><i></i> <span data-tx>Online</span></span>
                                    </div>
                                @endforeach
                            @endforelse
                            <div class="eh-mock-stats">
                                <div><small>CPU</small><b>38%</b><svg viewBox="0 0 120 34" preserveAspectRatio="none"><path d="M0 28 L12 24 L24 26 L36 16 L48 20 L60 10 L72 15 L84 8 L96 13 L108 6 L120 9" /></svg></div>
                                <div><small data-tx>Memory</small><b>4.2 GB</b><svg viewBox="0 0 120 34" preserveAspectRatio="none"><path d="M0 22 L12 21 L24 19 L36 20 L48 16 L60 17 L72 14 L84 15 L96 12 L108 13 L120 11" /></svg></div>
                            </div>
                            <div class="eh-mock-console">
                                <span><em>[12:00:01]</em> Server marked as running</span>
                                <span><em>[12:00:02]</em> Done (1.84s)! For help, type "help"</span>
                                <span class="eh-type"><em>&gt;</em> <b data-typing>say Welcome to {{ $name }}!</b></span>
                            </div>
                        </div>
                    </div>
                </div>
                @foreach (array_slice($catalog, 0, 3) as $i => $cat)
                    <span class="eh-float eh-float-{{ $i }}"><i class="fa-solid fa-{{ $cat['icon'] ?: 'gamepad' }}"></i> {{ $cat['name'] }}@if ($cat['from'] !== null) <b>{{ \Pterodactyl\Nexora\Website::price((int) $cat['from'], $currency) }}/mo</b>@endif</span>
                @endforeach
            </div>
        @endif
    </div>
    <a class="eh-scroll" href="#{{ $on[0] ?? 'plans' }}" aria-label="Scroll down"><i class="fa-solid fa-chevron-down"></i></a>
</section>
@endif

{{-- Games strip --}}
@if (count($games) > 2)
    <div class="eh-strip" aria-hidden="true">
        <div class="eh-strip-track">
            @foreach (array_merge($games, $games) as $g)
                <span class="eh-strip-item"><span class="eh-strip-logo">@include('nexora.home._egg', ['egg' => $g])</span>{{ $g['name'] }}</span>
            @endforeach
        </div>
    </div>
@endif

@foreach ($c['sections'] as $section)
    @continue(! $section['on'])

    {{-- ============================================================ FEATURES --}}
    @if ($section['id'] === 'features' && count($c['features']['items']))
        <section class="eh-sec" id="features"{!! $secAttr($section) !!}>
            <div class="eh-wrap">
                <header class="eh-head" data-reveal>
                    @if ($eyebrow($section) !== '')<span class="eh-eyebrow" data-tx>{{ $eyebrow($section) }}</span>@endif
                    <h2 data-tx>{{ $c['features']['title'] }}</h2>
                    @if ($c['features']['subtitle'] !== '')<p data-tx>{{ $c['features']['subtitle'] }}</p>@endif
                </header>
                <div class="eh-bento">
                    @foreach ($c['features']['items'] as $i => $f)
                        <article class="eh-feature" data-reveal style="--d:{{ $i % 3 }}">
                            <span class="eh-feature-no">{{ str_pad((string) ($i + 1), 2, '0', STR_PAD_LEFT) }}</span>
                            <span class="eh-feature-ico"><i class="fa-solid fa-{{ $f['icon'] }}"></i></span>
                            <h3 data-tx>{{ $f['title'] }}</h3>
                            <p data-tx>{{ $f['text'] }}</p>
                        </article>
                    @endforeach
                </div>
            </div>
        </section>
    @endif

    {{-- ============================================================ GAMES --}}
    @if ($section['id'] === 'games' && count($games))
        @php
            $groups = [];
            foreach ($games as $g) {
                $gr = trim((string) $g['group']);
                if ($gr !== '') { $groups[\Illuminate\Support\Str::slug($gr)] = $gr; }
            }
        @endphp
        <section class="eh-sec" id="games"{!! $secAttr($section) !!}>
            <div class="eh-wrap">
                <header class="eh-head" data-reveal>
                    @if ($eyebrow($section) !== '')<span class="eh-eyebrow" data-tx>{{ $eyebrow($section) }}</span>@endif
                    <h2 data-tx>{{ $c['games']['title'] }}</h2>
                    @if ($c['games']['subtitle'] !== '')<p data-tx>{{ $c['games']['subtitle'] }}</p>@endif
                </header>
                <div class="eh-games-box" data-games data-limit="12" data-reveal>
                    <div class="eh-games-bar">
                        @if (count($groups) > 1)
                            <div class="eh-chips eh-scroller" role="tablist" aria-label="Game categories">
                                <button type="button" class="is-on" data-filter="all"><span data-tx>All</span> <small>{{ count($games) }}</small></button>
                                @foreach ($groups as $slug => $label)
                                    <button type="button" data-filter="{{ $slug }}">{{ $label }} <small>{{ count(array_filter($games, fn ($g) => \Illuminate\Support\Str::slug((string) $g['group']) === $slug)) }}</small></button>
                                @endforeach
                            </div>
                        @else
                            <span class="eh-games-count"><b>{{ count($games) }}</b> <span data-tx>supported games</span></span>
                        @endif
                    </div>
                    <div class="eh-games">
                        @foreach ($games as $g)
                            <article class="eh-game" data-group="{{ \Illuminate\Support\Str::slug((string) $g['group']) }}" @if ($g['image']) style="--g-img:url('{{ $g['image'] }}')" @endif>
                                <span class="eh-game-logo">@include('nexora.home._egg', ['egg' => $g])</span>
                                <span class="eh-game-body"><b data-tx>{{ $g['name'] }}</b><small data-tx>{{ $g['group'] !== '' ? $g['group'] : 'Game server' }}</small></span>
                                <i class="fa-solid fa-arrow-right eh-game-go" aria-hidden="true"></i>
                            </article>
                        @endforeach
                    </div>
                    <button type="button" class="eh-more" data-games-more hidden><span data-tx>Show all games</span> <i class="fa-solid fa-chevron-down"></i></button>
                </div>
            </div>
        </section>
    @endif

    {{-- ============================================================ PLANS --}}
    @if ($section['id'] === 'plans')
        <section class="eh-sec eh-sec-plans" id="plans"{!! $secAttr($section) !!}>
            <div class="eh-wrap">
                <header class="eh-head" data-reveal>
                    @if ($eyebrow($section) !== '')<span class="eh-eyebrow" data-tx>{{ $eyebrow($section) }}</span>@endif
                    <h2 data-tx>{{ $c['plans']['title'] }}</h2>
                    @if ($c['plans']['subtitle'] !== '')<p data-tx>{{ $c['plans']['subtitle'] }}</p>@endif
                </header>
                @if ($planCount === 0)
                    @include('nexora.home._plans_state')
                @elseif (($section['variant'] ?? '') === 'pricing')
                    @include('nexora.home._pricing')
                @else
                    <div class="eh-store" data-plans data-reveal>
                        <aside class="eh-store-side">
                            <div class="eh-store-side-h"><span data-tx>Categories</span><small>{{ count($catalog) }}</small></div>
                            <div class="eh-store-cats eh-scroller" role="tablist" aria-orientation="vertical">
                                @foreach ($catalog as $i => $cat)
                                    @php
                                        $catImg = $cat['image'] ?: (($cat['items'][0]['image'] ?? '') ?: ($cat['items'][0]['egg']['image'] ?? ''));
                                    @endphp
                                    <button type="button" role="tab" class="eh-scat {{ $i === 0 ? 'is-on' : '' }}" data-cat="{{ $cat['id'] }}" aria-selected="{{ $i === 0 ? 'true' : 'false' }}">
                                        <span class="eh-scat-img" @if ($catImg) style="background-image:url('{{ $catImg }}')" @endif>
                                            @if (! $catImg)<i class="fa-solid fa-{{ $cat['icon'] ?: 'gamepad' }}"></i>@endif
                                        </span>
                                        <span class="eh-scat-t">
                                            <b data-tx>{{ $cat['name'] }}</b>
                                            @php
                                                $catTpl = (count($cat['items']) === 1 ? '{n} plan' : '{n} plans') . ($cat['from'] !== null ? ' · from {price}' : '');
                                                $catVars = ['n' => (string) count($cat['items']), 'price' => $cat['from'] !== null ? \Pterodactyl\Nexora\Website::price((int) $cat['from'], $currency) : ''];
                                            @endphp
                                            <small data-tx="{{ $catTpl }}" data-tx-vars="{{ json_encode($catVars) }}">{{ str_replace(['{n}', '{price}'], [$catVars['n'], $catVars['price']], $catTpl) }}</small>
                                        </span>
                                        <i class="fa-solid fa-chevron-right eh-scat-go" aria-hidden="true"></i>
                                    </button>
                                @endforeach
                            </div>
                            <div class="eh-store-help">
                                <i class="fa-solid fa-circle-question"></i>
                                <div>
                                    <b data-tx>Not sure what to pick?</b>
                                    @if ($c['footer']['email'] !== '')
                                        <a href="mailto:{{ $c['footer']['email'] }}"><span data-tx>Ask our team</span> <i class="fa-solid fa-arrow-right"></i></a>
                                    @else
                                        <a href="#faq"><span data-tx>Read the FAQ</span> <i class="fa-solid fa-arrow-right"></i></a>
                                    @endif
                                </div>
                            </div>
                        </aside>

                        <div class="eh-store-main">
                            @foreach ($catalog as $i => $cat)
                                @php
                                    $cycles = [];
                                    foreach ($cat['items'] as $p) { foreach (array_keys($p['prices']) as $cy) { $cycles[$cy] = true; } }
                                    $cycles = array_values(array_filter(array_keys($cycleNames), fn ($cy) => isset($cycles[$cy])));
                                    $default = in_array('monthly', $cycles, true) ? 'monthly' : ($cycles[0] ?? 'monthly');
                                    $panelImg = $cat['image'] ?: (($cat['items'][0]['image'] ?? '') ?: ($cat['items'][0]['egg']['image'] ?? ''));
                                @endphp
                                <div class="eh-cat-panel" data-panel="{{ $cat['id'] }}" data-cycle="{{ $default }}" @if ($i !== 0) hidden @endif>
                                    <div class="eh-panel-head">
                                        <div class="eh-panel-title">
                                            <span class="eh-panel-ico" @if ($panelImg) style="background-image:url('{{ $panelImg }}')" @endif>
                                                @if (! $panelImg)<i class="fa-solid fa-{{ $cat['icon'] ?: 'gamepad' }}"></i>@endif
                                            </span>
                                            <div>
                                                <h3 data-tx>{{ $cat['name'] }}</h3>
                                                @if ($cat['description'] !== '')<p data-tx>{{ $cat['description'] }}</p>@endif
                                            </div>
                                        </div>
                                        @if (count($cycles) > 1)
                                            <div class="eh-cycles eh-scroller" role="radiogroup" aria-label="Billing period">
                                                @foreach ($cycles as $cy)
                                                    <button type="button" data-set-cycle="{{ $cy }}" class="{{ $cy === $default ? 'is-on' : '' }}" data-tx>{{ $cycleNames[$cy] }}</button>
                                                @endforeach
                                            </div>
                                        @endif
                                    </div>
                                    <div class="eh-plan-grid">
                                        @foreach ($cat['items'] as $j => $p)
                                            @php
                                                $pImg = $p['image'] ?: ($p['egg']['image'] ?? '');
                                                $extra = max(0, count($p['features']) - 4);
                                            @endphp
                                            <article class="eh-plan {{ $p['badge'] !== '' ? 'is-featured' : '' }}" data-reveal style="--d:{{ $j % 3 }}">
                                                <header class="eh-plan-h">
                                                    <span class="eh-plan-img" @if ($pImg) style="background-image:url('{{ $pImg }}')" @endif>
                                                        @if (! $pImg && ! empty($p['egg']))<span class="eh-plan-egg">@include('nexora.home._egg', ['egg' => $p['egg']])</span>@endif
                                                    </span>
                                                    <div class="eh-plan-name">
                                                        <h3 data-tx>{{ $p['name'] }}</h3>
                                                        @if ($p['badge'] !== '')<span class="eh-plan-badge"><i class="fa-solid fa-fire"></i> <span data-tx>{{ $p['badge'] }}</span></span>@endif
                                                    </div>
                                                </header>
                                                @if ($p['description'] !== '')<p class="eh-plan-desc" data-tx>{{ $p['description'] }}</p>@endif
                                                <div class="eh-price">
                                                    @foreach ($p['prices'] as $cy => $cents)
                                                        <span class="eh-price-v" data-for="{{ $cy }}"><b>{{ \Pterodactyl\Nexora\Website::price((int) $cents, $currency) }}</b><small data-tx>{{ $cycleShort[$cy] ?? '' }}</small></span>
                                                    @endforeach
                                                    @if ($p['setup_fee'] > 0)<em data-tx="+ {price} one-time setup fee" data-tx-vars="{{ json_encode(['price' => \Pterodactyl\Nexora\Website::price((int) $p['setup_fee'], $currency)]) }}">+ {{ \Pterodactyl\Nexora\Website::price((int) $p['setup_fee'], $currency) }} one-time setup fee</em>@endif
                                                </div>
                                                @if ($p['sold_out'])
                                                    <span class="eh-btn eh-btn-block is-disabled"><i class="fa-solid fa-ban"></i> <span data-tx>Sold out</span></span>
                                                @else
                                                    <a class="eh-btn eh-btn-block {{ $p['badge'] !== '' ? 'eh-btn-primary' : 'eh-btn-soft' }}" href="{{ \Pterodactyl\Nexora\Website::orderUrl((int) $cat['id'], (int) $p['id'], $signedIn) }}">
                                                        <span data-tx>Order now</span> <i class="fa-solid fa-arrow-right"></i>
                                                    </a>
                                                @endif
                                                <dl class="eh-spec">
                                                    <div><dt><i class="fa-solid fa-memory"></i> <span data-tx>Memory</span></dt><dd @if ((int) $p['memory'] <= 0) data-tx @endif>{{ $mem((int) $p['memory']) }}</dd></div>
                                                    <div><dt><i class="fa-solid fa-microchip"></i> <span data-tx>CPU</span></dt><dd @if ((int) $p['cpu'] <= 0) data-tx @endif>{{ $cpu((int) $p['cpu']) }}</dd></div>
                                                    <div><dt><i class="fa-solid fa-hard-drive"></i> <span data-tx>NVMe storage</span></dt><dd @if ((int) $p['disk'] <= 0) data-tx @endif>{{ $mem((int) $p['disk']) }}</dd></div>
                                                    @if ($p['databases'] > 0)<div><dt><i class="fa-solid fa-database"></i> <span data-tx>Databases</span></dt><dd data-tx>{{ $p['databases'] }}</dd></div>@endif
                                                    @if ($p['backups'] > 0)<div><dt><i class="fa-solid fa-cloud-arrow-up"></i> <span data-tx>Backups</span></dt><dd data-tx>{{ $p['backups'] }}</dd></div>@endif
                                                    @if ($p['allocations'] > 0)<div><dt><i class="fa-solid fa-network-wired"></i> <span data-tx>Extra ports</span></dt><dd>+{{ $p['allocations'] }}</dd></div>@endif
                                                </dl>
                                                @if (count($p['features']))
                                                    <ul class="eh-checks">
                                                        @foreach ($p['features'] as $k => $feat)<li @if ($k >= 4) class="is-extra" hidden @endif><i class="fa-solid fa-check"></i> <span data-tx>{{ $feat }}</span></li>@endforeach
                                                    </ul>
                                                    @if ($extra > 0)
                                                        <button type="button" class="eh-link" data-feat-more data-more="Show {{ $extra }} more" data-less="Show less" data-tx-more="{{ $extra }}">Show {{ $extra }} more</button>
                                                    @endif
                                                @endif
                                            </article>
                                        @endforeach
                                    </div>
                                </div>
                            @endforeach
                        </div>
                    </div>
                @endif
            </div>
        </section>
    @endif

    {{-- ============================================================ NEWS --}}
    @if ($section['id'] === 'news' && count($c['news']['items']))
        <section class="eh-sec" id="news"{!! $secAttr($section) !!}>
            <div class="eh-wrap">
                <header class="eh-head" data-reveal>
                    @if ($eyebrow($section) !== '')<span class="eh-eyebrow" data-tx>{{ $eyebrow($section) }}</span>@endif
                    <h2 data-tx>{{ $c['news']['title'] }}</h2>
                    @if ($c['news']['subtitle'] !== '')<p data-tx>{{ $c['news']['subtitle'] }}</p>@endif
                </header>
                <div class="eh-news">
                    @foreach ($c['news']['items'] as $i => $n)
                        @php
                            $nTag = $n['url'] !== '' ? 'a' : 'article';
                            $nAttr = $n['url'] !== '' ? ' href="' . e($n['url']) . '"' : '';
                        @endphp
                        {!! '<' . $nTag . $nAttr !!} class="eh-post" data-reveal style="--d:{{ $i % 3 }}">
                            @if ($n['image'] !== '')<span class="eh-post-img" style="background-image:url('{{ $n['image'] }}')"></span>@endif
                            <span class="eh-post-body">
                                @if ($n['date'] !== '')<small><i class="fa-regular fa-calendar"></i> {{ $n['date'] }}</small>@endif
                                <b data-tx>{{ $n['title'] }}</b>
                                @if ($n['text'] !== '')<span data-tx>{{ $n['text'] }}</span>@endif
                                @if ($n['url'] !== '')<em><span data-tx>Read more</span> <i class="fa-solid fa-arrow-right"></i></em>@endif
                            </span>
                        {!! '</' . $nTag . '>' !!}
                    @endforeach
                </div>
            </div>
        </section>
    @endif

    {{-- ============================================================ DISCORD --}}
    @if ($section['id'] === 'discord' && $c['discord']['url'] !== '')
        <section class="eh-sec eh-sec-discord" id="discord"{!! $secAttr($section) !!}>
            <div class="eh-wrap">
                <div class="eh-discord" data-reveal>
                    <span class="eh-discord-ico"><i class="fa-brands fa-discord"></i></span>
                    <div>
                        <h2 data-tx>{{ $c['discord']['title'] }}</h2>
                        @if ($c['discord']['text'] !== '')<p data-tx>{{ $c['discord']['text'] }}</p>@endif
                    </div>
                    <a class="eh-btn eh-btn-primary eh-btn-lg" href="{{ $c['discord']['url'] }}" target="_blank" rel="noopener"><i class="fa-brands fa-discord"></i> <span data-tx>{{ $c['discord']['button_label'] !== '' ? $c['discord']['button_label'] : 'Join Discord' }}</span></a>
                </div>
            </div>
        </section>
    @endif

    {{-- ============================================================ LOCATIONS --}}
    @if ($section['id'] === 'locations' && count($locations))
        <section class="eh-sec" id="locations"{!! $secAttr($section) !!}>
            <div class="eh-wrap">
                <header class="eh-head" data-reveal>
                    @if ($eyebrow($section) !== '')<span class="eh-eyebrow" data-tx>{{ $eyebrow($section) }}</span>@endif
                    <h2 data-tx>{{ $c['locations']['title'] }}</h2>
                    @if ($c['locations']['subtitle'] !== '')<p data-tx>{{ $c['locations']['subtitle'] }}</p>@endif
                    @if (! empty($c['locations']['ping']))
                        {{-- 1.8.39 Ping test: the visitor's own browser times every location. --}}
                        <button type="button" class="eh-btn eh-btn-soft eh-ping-btn" data-ping-run><i class="fa-solid fa-gauge-high"></i> <span data-tx>Test my ping</span></button>
                    @endif
                </header>
                <div class="eh-locs" data-reveal @if (! empty($c['locations']['ping'])) data-ping @endif>
                    @foreach ($locations as $l)
                        <article class="eh-loc" @if (! empty($c['locations']['ping']) && ! empty($l['ping'])) data-ping-urls="{{ json_encode($l['ping']) }}" @endif>
                            <span class="eh-flag">
                                @if ($l['country'] !== '')
                                    <img src="/nexora/flags/{{ $l['country'] }}.svg" alt="" onerror="this.replaceWith(document.createTextNode('{{ strtoupper($l['country']) }}'))">
                                @else
                                    <i class="fa-solid fa-location-dot"></i>
                                @endif
                            </span>
                            <span class="eh-loc-t">
                                <b>{{ $l['long'] !== '' ? $l['long'] : strtoupper($l['short']) }}</b>
                                <small>{{ $l['country_name'] !== '' ? $l['country_name'] : strtoupper($l['short']) }}</small>
                            </span>
                            <span class="eh-loc-on" data-ping-out><i></i> <span data-tx>Online</span></span>
                        </article>
                    @endforeach
                </div>
            </div>
        </section>
    @endif

    {{-- ============================================================ REVIEWS --}}
    @if ($section['id'] === 'reviews' && (count($reviews) || $c['reviews']['submit']))
        <section class="eh-sec" id="reviews"{!! $secAttr($section) !!}>
            <div class="eh-wrap">
                <header class="eh-head" data-reveal>
                    @if ($eyebrow($section) !== '')<span class="eh-eyebrow" data-tx>{{ $eyebrow($section) }}</span>@endif
                    <h2 data-tx>{{ $c['reviews']['title'] }}</h2>
                    @if ($c['reviews']['subtitle'] !== '')<p data-tx>{{ $c['reviews']['subtitle'] }}</p>@endif
                    @if (count($reviews))
                        <div class="eh-rating"><span class="eh-stars" style="--r:{{ $reviewAvg }}"></span><b>{{ number_format($reviewAvg, 1) }}</b><small data-tx="{{ count($reviews) === 1 ? 'from {n} review' : 'from {n} reviews' }}" data-tx-vars="{{ json_encode(['n' => (string) count($reviews)]) }}">from {{ count($reviews) }} review{{ count($reviews) === 1 ? '' : 's' }}</small></div>
                    @endif
                </header>
                @if ($flash !== '')
                    <p class="eh-flash" data-reveal><i class="fa-solid fa-circle-check"></i> <span data-tx>{{ $flash }}</span></p>
                @endif
                @if (count($reviews))
                    <div class="eh-car" data-car data-reveal>
                    <div class="eh-car-ctl">
                        <button type="button" class="eh-icon-btn" data-car-prev aria-label="Previous reviews"><i class="fa-solid fa-chevron-left"></i></button>
                        <button type="button" class="eh-icon-btn" data-car-next aria-label="Next reviews"><i class="fa-solid fa-chevron-right"></i></button>
                    </div>
                    <div class="eh-reviews eh-scroller" data-car-track>
                        @foreach ($reviews as $i => $r)
                            <figure class="eh-review">
                                <span class="eh-stars" style="--r:{{ $r['rating'] }}" aria-label="{{ $r['rating'] }} of 5"></span>
                                <blockquote data-tx>{{ $r['text'] }}</blockquote>
                                <figcaption>
                                    @if ($r['avatar'])<img src="{{ $r['avatar'] }}" alt="" loading="lazy" decoding="async">@else<span class="eh-avatar">{{ mb_strtoupper(mb_substr($r['name'], 0, 1)) }}</span>@endif
                                    <span><b data-tx>{{ $r['name'] }}</b><small>{{ $r['subtitle'] !== '' ? $r['subtitle'] : $r['date'] }}</small></span>
                                </figcaption>
                            </figure>
                        @endforeach
                    </div>
                    </div>
                @endif
                @if ($c['reviews']['submit'])
                    <div class="eh-review-cta" data-reveal>
                        @if ($me && ! $demo)
                            <details class="eh-review-form">
                                <summary class="eh-btn eh-btn-soft"><i class="fa-solid fa-pen"></i> <span data-tx>Write a review</span></summary>
                                <form method="post" action="/home/reviews">
                                    <input type="hidden" name="_token" value="{{ csrf_token() }}">
                                    <div class="eh-star-input" role="radiogroup" aria-label="Rating">
                                        @for ($s = 5; $s >= 1; $s--)
                                            <input type="radio" id="star{{ $s }}" name="rating" value="{{ $s }}" @if ($s === 5) checked @endif><label for="star{{ $s }}" title="{{ $s }} stars"><i class="fa-solid fa-star"></i></label>
                                        @endfor
                                    </div>
                                    <input class="eh-input" name="subtitle" maxlength="80" data-tx-ph placeholder="Your server, e.g. Minecraft network owner (optional)">
                                    <textarea class="eh-input" name="text" minlength="10" maxlength="600" required data-tx-ph placeholder="How is your experience?"></textarea>
                                    <button class="eh-btn eh-btn-primary" type="submit"><i class="fa-solid fa-paper-plane"></i> <span data-tx>Send review</span></button>
                                </form>
                            </details>
                        @elseif (! $me)
                            <a class="eh-btn eh-btn-soft" href="{{ \Pterodactyl\Nexora\CustomRoutes::url('login') }}?redirect={{ rawurlencode('/home?review=1') }}"><i class="fa-solid fa-pen"></i> <span data-tx>Sign in to write a review</span></a>
                        @endif
                    </div>
                @endif
            </div>
        </section>
    @endif

    {{-- ============================================================ FAQ --}}
    @if ($section['id'] === 'faq' && count($c['faq']['items']))
        <section class="eh-sec" id="faq"{!! $secAttr($section) !!}>
            <div class="eh-wrap eh-faq-wrap">
                <header class="eh-head is-left" data-reveal>
                    @if ($eyebrow($section) !== '')<span class="eh-eyebrow" data-tx>{{ $eyebrow($section) }}</span>@endif
                    <h2 data-tx>{{ $c['faq']['title'] }}</h2>
                    @if ($c['faq']['subtitle'] !== '')<p data-tx>{{ $c['faq']['subtitle'] }}</p>@endif
                    @if ($c['footer']['email'] !== '')
                        <a class="eh-btn eh-btn-soft" href="mailto:{{ $c['footer']['email'] }}"><i class="fa-solid fa-envelope"></i> <span data-tx>Still have questions?</span></a>
                    @endif
                </header>
                <div class="eh-faq">
                    @foreach ($c['faq']['items'] as $i => $q)
                        <details class="eh-qa" data-reveal @if ($i === 0) open @endif>
                            <summary><span data-tx>{{ $q['q'] }}</span><i class="fa-solid fa-plus"></i></summary>
                            <p data-tx>{{ $q['a'] }}</p>
                        </details>
                    @endforeach
                </div>
            </div>
        </section>
    @endif

    {{-- ============================================================ CTA --}}
    @if ($section['id'] === 'cta' && $c['cta']['title'] !== '')
        <section class="eh-sec eh-sec-cta" id="cta"{!! $secAttr($section) !!}>
            <div class="eh-wrap">
                <div class="eh-cta" data-reveal>
                    <div class="eh-cta-glow" aria-hidden="true"></div>
                    <div>
                        <h2 data-tx>{{ $c['cta']['title'] }}</h2>
                        @if ($c['cta']['text'] !== '')<p data-tx>{{ $c['cta']['text'] }}</p>@endif
                    </div>
                    <div class="eh-cta-actions">
                        @if ($c['cta']['button_label'] !== '' && $c['cta']['button_url'] !== '')
                            <a class="eh-btn eh-btn-light eh-btn-lg" href="{{ $c['cta']['button_url'] }}"><span data-tx>{{ $c['cta']['button_label'] }}</span> <i class="fa-solid fa-arrow-right"></i></a>
                        @endif
                        @if (! $me && $register)
                            <a class="eh-btn eh-btn-glass eh-btn-lg" href="{{ \Pterodactyl\Nexora\CustomRoutes::url('register') }}" data-tx>Create account</a>
                        @endif
                    </div>
                </div>
            </div>
        </section>
    @endif

    {{-- 1.8.38: the new sections (numbers, steps, hardware, panel, partners, video, support, promo, comparison, text & picture, help) --}}
    @if (in_array($section['id'], \Pterodactyl\Nexora\Website::NEW_SECTIONS, true))
        @include('nexora.home._sections')
    @endif
@endforeach
@endsection
