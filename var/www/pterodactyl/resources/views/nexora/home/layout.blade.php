{{-- Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved. nx-wm:1bd8c80bf0 --}}
{{-- Nexora: All-in-One Website (Theme Editor → Addons → All-in-One Website). Layout of /home and /home/<slug>:
     navbar, footer, theme colours and dark / light mode. Content comes from Admin → Manage Website. --}}
@php
    $c = $config;
    $navPages = array_values(array_filter($pages, fn ($p) => in_array($p['place'], ['navbar', 'both'], true)));
    $footPages = array_values(array_filter($pages, fn ($p) => in_array($p['place'], ['footer', 'both'], true)));
    $isHome = $isHome ?? false;
    $link = function (string $url) use ($isHome): string {
        // "#plans" on a sub page points back to the home page.
        return ! $isHome && str_starts_with($url, '#') ? '/home' . $url : $url;
    };
    $title = $pageTitle ?? (($c['seo']['title'] ?? '') !== '' ? $c['seo']['title'] : $name . ' · ' . ($c['brand']['tagline'] ?: 'Game Server Hosting'));
    $description = ($c['seo']['description'] ?? '') !== '' ? $c['seo']['description'] : ($c['hero']['subtitle'] ?? '');
    $year = date('Y');
    $langs = ['en' => ['English', 'gb'], 'sr' => ['Srpski', 'rs'], 'hr' => ['Hrvatski', 'hr'], 'de' => ['Deutsch', 'de'], 'es' => ['Español', 'es'], 'fr' => ['Français', 'fr'], 'ru' => ['Русский', 'ru'], 'it' => ['Italiano', 'it'], 'pt' => ['Português', 'pt'], 'pl' => ['Polski', 'pl'], 'tr' => ['Türkçe', 'tr'], 'nl' => ['Nederlands', 'nl'], 'ro' => ['Română', 'ro'], 'bg' => ['Български', 'bg'], 'uk' => ['Українська', 'ua'], 'cs' => ['Čeština', 'cz'], 'hu' => ['Magyar', 'hu'], 'zh' => ['简体中文', 'cn'], 'zh-tw' => ['繁體中文', 'tw'], 'hi' => ['हिन्दी', 'in'], 'bn' => ['বাংলা', 'bd'], 'ta' => ['தமிழ்', 'in'], 'te' => ['తెలుగు', 'in'], 'ur' => ['اردو', 'pk'], 'ar' => ['العربية', 'sa'], 'he' => ['עברית', 'il'], 'fa' => ['فارسی', 'ir'], 'ja' => ['日本語', 'jp'], 'ko' => ['한국어', 'kr'], 'id' => ['Bahasa Indonesia', 'id'], 'ms' => ['Bahasa Melayu', 'my'], 'th' => ['ไทย', 'th'], 'vi' => ['Tiếng Việt', 'vn'], 'fil' => ['Filipino', 'ph'], 'el' => ['Ελληνικά', 'gr'], 'sv' => ['Svenska', 'se'], 'no' => ['Norsk', 'no'], 'da' => ['Dansk', 'dk'], 'fi' => ['Suomi', 'fi'], 'sk' => ['Slovenčina', 'sk'], 'sl' => ['Slovenščina', 'si']];
    $langList = array_values(array_filter($langList ?? [], fn ($code) => isset($langs[$code])));
    $langCur = $langs[$langDefault ?? 'en'] ?? $langs['en'];
@endphp
<!DOCTYPE html>
<html lang="en" class="dark" data-nx-mode="dark">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ $title }}</title>
    <meta name="description" content="{{ $description }}">
    <meta property="og:title" content="{{ $title }}">
    <meta property="og:description" content="{{ $description }}">
    <meta property="og:type" content="website">
    <meta name="theme-color" content="#07090f">
    <link rel="icon" href="{{ $favicon }}">
    @include('nexora._app_head')
    <link rel="stylesheet" href="/nexora/fontawesome/all.min.css?v=6.5.1">
    <style>:root{--background:#07090f;--foreground:#eef2ff;--card:#0d1220;--popover:#121a2c;--border:#1f2a40;--muted-foreground:#8a94ab;--primary:#7c5cff;--primary-foreground:#fff;--accent:#22d3ee;--radius:12px}</style>
    <style>{!! $css !!}</style>
    <link rel="stylesheet" href="/nexora/home.css?v={{ @filemtime(public_path('nexora/home.css')) }}">
    @php
        // 1.8.38: own colours, title font and text size of the website (Theme Editor -> Home Page -> Design).
        $dzx = is_array($c['design'] ?? null) ? $c['design'] : [];
        $siteCss = '';
        if (($dzx['colors'] ?? 'theme') === 'own' && preg_match('/^#[0-9a-f]{6}$/i', (string) ($dzx['primary'] ?? '')) && preg_match('/^#[0-9a-f]{6}$/i', (string) ($dzx['accent'] ?? ''))) {
            $siteCss .= 'body.eh{--primary:' . $dzx['primary'] . ';--accent:' . $dzx['accent'] . ';--eh-pri:' . $dzx['primary'] . ';--eh-acc:' . $dzx['accent'] . ';--primary-foreground:' . \Pterodactyl\Nexora\NexoraCss::readable($dzx['primary']) . '}';
        }
        if (($dzx['font'] ?? 'theme') !== 'theme' && ($fstack = \Pterodactyl\Nexora\Fonts::stack((string) $dzx['font'])) !== null) {
            $siteCss .= \Pterodactyl\Nexora\Fonts::face((string) $dzx['font']) . 'body.eh{--eh-head:' . $fstack . '}';
        }
        if ((int) ($dzx['body_size'] ?? 15) !== 15) {
            $siteCss .= 'body.eh{font-size:' . max(14, min(18, (int) $dzx['body_size'])) . 'px}';
        }
    @endphp
    @if ($siteCss !== '')<style>{!! str_ireplace('</style', '', $siteCss) !!}</style>@endif
    @yield('head')
    {{-- 1.66.0: the texts follow the visitor's language (built-in translations + Manage Website -> Translations). --}}
    @php $nexoraSiteLang = \Pterodactyl\Nexora\Website::langConfig($c, $langDefault ?? 'en', ! empty($langSwitch) && count($langList) > 1); @endphp
    <script>window.NexoraSiteLang = @json($nexoraSiteLang);</script>
    {{-- 1.8.38: deferred (both run on DOMContentLoaded anyway), so they no longer hold up the first paint. --}}
    <script src="/nexora/site-i18n.js?v={{ @filemtime(public_path('nexora/site-i18n.js')) }}" defer></script>
    @php $nexoraConsent = \Pterodactyl\Nexora\Consent::publicConfig(app(\Pterodactyl\Nexora\NexoraSettings::class)->all(), 'website'); @endphp
    @if (! empty($nexoraConsent))
        {{-- Cookie Consent (Theme Editor -> Addons -> Cookie Consent) --}}
        <script>window.NexoraConsent = @json($nexoraConsent);</script>
        <script src="/nexora/consent.js?v={{ @filemtime(public_path('nexora/consent.js')) }}" defer></script>
    @endif
    <script>
        (function () {
            var h = document.documentElement, mode = @json($mode);
            try { mode = localStorage.getItem('nexora:mode') || mode; } catch (e) {}
            if (mode === 'system') mode = window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
            h.setAttribute('data-nx-mode', mode === 'light' ? 'light' : 'dark');
            h.classList.toggle('dark', mode !== 'light');
        })();
    </script>
    {{-- 1.68.4: Theme Editor -> Preloader. The loading screen of the website (/home and /home/<slug>) when it is on for these pages. --}}
    @php $nexoraPreloader = app(\Pterodactyl\Nexora\NexoraSettings::class)->preloaderConfig(app(\Pterodactyl\Nexora\NexoraSettings::class)->all()); @endphp
    {{-- 1.8.48: the loading bar runs on the website too, when a visitor follows a link to another page. --}}
    @if (! empty($nexoraPreloader['enabled']) || ! empty($nexoraPreloader['routes']))
        <style>.nx-lb { --primary: var(--eh-pri); --accent: var(--eh-acc, var(--eh-pri)); }</style>
        <link rel="stylesheet" href="/nexora/preloader.css?v={{ @filemtime(public_path('nexora/preloader.css')) }}">
        <script src="/nexora/preloader.js?v={{ @filemtime(public_path('nexora/preloader.js')) }}"></script>
        <script>try { window.NexoraPreloader && window.NexoraPreloader.boot(Object.assign({}, @json($nexoraPreloader), { nav: false })); } catch (e) {}</script>
    @endif
</head>
@php
    $navStyle = $c['navbar']['style'] ?? 'solid';
    // "Transparent" only makes sense over the hero of the home page; sub pages keep a normal bar.
    if ($navStyle === 'transparent' && ! $isHome) {
        $navStyle = 'solid';
    }
@endphp
@php $dz = array_merge(\Pterodactyl\Nexora\Website::defaults()['design'], is_array($c['design'] ?? null) ? $c['design'] : []); @endphp
<body class="eh {{ $isHome ? 'is-home' : 'is-page' }} eh-nav-{{ $navStyle }}{{ $isHome && ($c['hero']['layout'] ?? '') === 'slider' && count($slides ?? []) ? ' eh-has-gs' : '' }}"
    data-w="{{ $dz['width'] }}" data-sp="{{ $dz['spacing'] }}" data-cards="{{ $dz['cards'] }}" data-btn="{{ $dz['buttons'] }}" data-hd="{{ $dz['headings'] }}"
    data-align="{{ $dz['align'] }}" data-pattern="{{ $dz['pattern'] }}" data-rv="{{ $dz['reveal'] }}" data-hero-h="{{ $dz['hero_height'] }}"
    @if ($dz['alt']) data-alt @endif @if (! $dz['dividers']) data-nodiv @endif @if (! $dz['glow']) data-noglow @endif @if (isset($dz['hover']) && ! $dz['hover']) data-nohover @endif @if (! $dz['eyebrow']) data-noeyebrow @endif
    data-btnfill="{{ $dz['btn_fill'] ?? 'gradient' }}" data-footer="{{ $dz['footer'] ?? 'columns' }}" 
    style="--eh-r: {{ (int) $dz['radius'] }}px; --eh-sc: {{ round(((int) $dz['scale']) / 100, 2) }}">
<a class="eh-skip" href="#main">Skip to content</a>

@if (! empty($c['announce']['on']) && $c['announce']['text'] !== '')
    <div class="eh-announce" data-announce>
        <span><i class="fa-brands fa-discord"></i> <span data-tx>{{ $c['announce']['text'] }}</span></span>
        @if ($c['announce']['url'] !== '' && $c['announce']['button_label'] !== '')
            <a class="eh-announce-btn" href="{{ $c['announce']['url'] }}" target="_blank" rel="noopener" data-tx>{{ $c['announce']['button_label'] }}</a>
        @endif
        <button type="button" class="eh-announce-x" data-announce-close aria-label="Close"><i class="fa-solid fa-xmark"></i></button>
    </div>
@endif

<header class="eh-nav" data-nav data-style="{{ $navStyle }}" @if (! empty($c['navbar']['auto_hide'])) data-autohide @endif>
    <div class="eh-wrap eh-nav-in">
        <a class="eh-brand" href="/home" aria-label="{{ $name }}">
            @include('nexora.home._logo')
            @if (($brandText ?? $name) !== '')<span class="nx-brandname">{{ $brandText ?? $name }}</span>@endif
        </a>

        <nav class="eh-links" aria-label="Main">
            @foreach (empty($kbOnly) ? $c['navbar']['links'] : [] as $l)
                <a href="{{ $link($l['url']) }}" @if ($l['new_tab']) target="_blank" rel="noopener" @endif data-tx>{{ $l['label'] }}</a>
            @endforeach
            @foreach ($navPages as $p)
                <a href="{{ $p['url'] }}" @if ($p['new_tab']) target="_blank" rel="noopener" @endif data-tx>{{ $p['title'] }}</a>
            @endforeach
            @if (! empty($kbNav))
                <a href="/home/help" @if (! empty($kbActive)) class="is-on" aria-current="page" @endif data-tx>{{ $kbNav }}</a>
            @endif
        </nav>

        <div class="eh-nav-right">
            @if (! empty($langSwitch) && count($langList) > 1)
                <div class="eh-lang" data-lang data-default="{{ $langDefault }}">
                    <button type="button" class="eh-lang-btn" data-lang-btn aria-haspopup="listbox" aria-expanded="false" title="Language">
                        <img data-lang-flag src="/nexora/flags/{{ $langCur[1] }}.svg" alt="" width="20" height="14"><span data-lang-code>{{ strtoupper($langDefault) }}</span><i class="fa-solid fa-chevron-down"></i>
                    </button>
                    <div class="eh-lang-menu eh-scroller" role="listbox">
                        @foreach ($langList as $code)
                            <button type="button" role="option" data-lang-opt="{{ $code }}" data-flag="{{ $langs[$code][1] }}" aria-selected="{{ $code === $langDefault ? 'true' : 'false' }}">
                                <img src="/nexora/flags/{{ $langs[$code][1] }}.svg" alt="" width="20" height="14" loading="lazy" decoding="async"><span>{{ $langs[$code][0] }}</span><i class="fa-solid fa-check"></i>
                            </button>
                        @endforeach
                    </div>
                </div>
            @endif
            @if ($c['navbar']['mode_toggle'])
                <button type="button" class="eh-icon-btn" data-mode-toggle aria-label="Dark / light mode" title="Dark / light mode">
                    <i class="fa-solid fa-moon eh-when-light"></i><i class="fa-solid fa-sun eh-when-dark"></i>
                </button>
            @endif
            @if (($c['navbar']['cta_label'] ?? '') !== '' && ($c['navbar']['cta_url'] ?? '') !== '' && empty($kbOnly))
                <a class="eh-btn eh-btn-primary eh-nav-cta eh-hide-sm" href="{{ $link($c['navbar']['cta_url']) }}"><span data-tx>{{ $c['navbar']['cta_label'] }}</span></a>
            @endif
            @if ($me)
                <a class="eh-btn eh-btn-ghost eh-hide-sm" href="{{ \Pterodactyl\Nexora\CustomRoutes::url('dashboard') }}"><i class="fa-solid fa-gauge-high"></i> <span data-tx>Dashboard</span></a>
                <div class="eh-user" data-user>
                    <button type="button" class="eh-user-btn" data-user-btn aria-haspopup="true" aria-expanded="false">
                        @if ($me['avatar'])
                            <img src="{{ $me['avatar'] }}" alt="">
                        @else
                            <span class="eh-avatar">{{ $me['initials'] }}</span>
                        @endif
                        <span class="eh-user-name">{{ $me['name'] }}</span>
                        <i class="fa-solid fa-chevron-down"></i>
                    </button>
                    <div class="eh-user-menu" role="menu">
                        <div class="eh-user-head">
                            <b>{{ $me['name'] }}</b>
                            <small>{{ '@' . $me['username'] }}</small>
                        </div>
                        <a href="{{ \Pterodactyl\Nexora\CustomRoutes::url('dashboard') }}" role="menuitem"><i class="fa-solid fa-gauge-high"></i> <span data-tx>Dashboard</span></a>
                        <a href="/?billing=plans" role="menuitem"><i class="fa-solid fa-layer-group"></i> <span data-tx>My Plans</span></a>
                        <a href="/?billing=invoices" role="menuitem"><i class="fa-solid fa-file-invoice-dollar"></i> <span data-tx>Invoices</span></a>
                        <a href="/account" role="menuitem"><i class="fa-solid fa-circle-user"></i> <span data-tx>Account</span></a>
                        @if ($me['admin'])
                            <a href="/?website=admin" role="menuitem"><i class="fa-solid fa-pen-ruler"></i> <span data-tx>Manage Website</span></a>
                        @endif
                    </div>
                </div>
            @else
                <a class="eh-btn eh-btn-ghost" href="{{ \Pterodactyl\Nexora\CustomRoutes::url('login') }}" data-tx>Sign In</a>
                @if ($register)
                    <a class="eh-btn eh-btn-primary eh-hide-xs" href="{{ \Pterodactyl\Nexora\CustomRoutes::url('register') }}"><span data-tx>Sign Up</span> <i class="fa-solid fa-arrow-right"></i></a>
                @endif
            @endif
            <button type="button" class="eh-icon-btn eh-burger" data-burger aria-label="Menu" aria-expanded="false"><i class="fa-solid fa-bars"></i></button>
        </div>
    </div>
    <div class="eh-progress" data-progress aria-hidden="true"></div>
    <div class="eh-mobile" data-mobile>
        @foreach (empty($kbOnly) ? $c['navbar']['links'] : [] as $l)
            <a href="{{ $link($l['url']) }}" data-tx>{{ $l['label'] }}</a>
        @endforeach
        @foreach ($navPages as $p)
            <a href="{{ $p['url'] }}" data-tx>{{ $p['title'] }}</a>
        @endforeach
        @if (! empty($kbNav))
            <a href="/home/help" data-tx>{{ $kbNav }}</a>
        @endif
        <div class="eh-mobile-actions">
            @if ($me)
                <a class="eh-btn eh-btn-primary" href="{{ \Pterodactyl\Nexora\CustomRoutes::url('dashboard') }}"><i class="fa-solid fa-gauge-high"></i> <span data-tx>Dashboard</span></a>
            @else
                <a class="eh-btn eh-btn-ghost" href="{{ \Pterodactyl\Nexora\CustomRoutes::url('login') }}" data-tx>Sign In</a>
                @if ($register)
                    <a class="eh-btn eh-btn-primary" href="{{ \Pterodactyl\Nexora\CustomRoutes::url('register') }}" data-tx>Sign Up</a>
                @endif
            @endif
        </div>
    </div>
</header>

<main id="main">
    @yield('content')
</main>

<footer class="eh-footer">
    <div class="eh-footer-glow" aria-hidden="true"></div>
    <div class="eh-wrap">
        @if (($dz['footer'] ?? 'columns') !== 'minimal')
        <div class="eh-footer-grid">
            <div class="eh-footer-brand">
                <a class="eh-brand" href="/home">@include('nexora.home._logo')@if (($brandText ?? $name) !== '')<span class="nx-brandname">{{ $brandText ?? $name }}</span>@endif</a>
                @if ($c['footer']['about'] !== '')
                    <p data-tx>{{ $c['footer']['about'] }}</p>
                @endif
                @if (! empty($c['footer']['address']))
                    <p class="eh-footer-addr"><i class="fa-solid fa-location-dot"></i><span>{!! nl2br(e($c['footer']['address'])) !!}</span></p>
                @endif
                @if ($c['footer']['email'] !== '')
                    <a class="eh-footer-mail" href="mailto:{{ $c['footer']['email'] }}"><i class="fa-solid fa-envelope"></i> <span>{{ $c['footer']['email'] }}</span></a>
                @endif
                @if (count($c['footer']['socials']))
                    <div class="eh-socials">
                        @foreach ($c['footer']['socials'] as $so)
                            <a href="{{ $so['url'] }}" target="_blank" rel="noopener" aria-label="{{ $so['icon'] }}">
                                <i class="{{ in_array($so['icon'], ['envelope', 'globe'], true) ? 'fa-solid' : 'fa-brands' }} fa-{{ $so['icon'] }}"></i>
                            </a>
                        @endforeach
                    </div>
                @endif
            </div>
            @foreach ($c['footer']['columns'] as $col)
                <div class="eh-footer-col">
                    <h4 data-tx>{{ $col['title'] }}</h4>
                    @foreach ($col['links'] as $l)
                        <a href="{{ $link($l['url']) }}" data-tx>{{ $l['label'] }}</a>
                    @endforeach
                </div>
            @endforeach
            @if (count($footPages))
                <div class="eh-footer-col">
                    <h4 data-tx>Legal</h4>
                    @foreach ($footPages as $p)
                        <a href="{{ $p['url'] }}" @if ($p['new_tab']) target="_blank" rel="noopener" @endif data-tx>{{ $p['title'] }}</a>
                    @endforeach
                </div>
            @endif
        </div>
        @endif
        <div class="eh-footer-bottom">
            @if (($dz['footer'] ?? 'columns') === 'minimal')
                <a class="eh-brand" href="/home">@include('nexora.home._logo')@if (($brandText ?? $name) !== '')<span class="nx-brandname">{{ $brandText ?? $name }}</span>@endif</a>
                @if (count($footPages))
                    <nav class="eh-footer-mini">@foreach ($footPages as $p)<a href="{{ $p['url'] }}" data-tx>{{ $p['title'] }}</a>@endforeach</nav>
                @endif
            @endif
            @if ($c['footer']['copyright'] !== '')
                <span data-tx>{{ $c['footer']['copyright'] }}</span>
            @else
                <span>© {{ $year }} {{ $name }}. <span data-tx>All rights reserved.</span></span>
            @endif
            <a href="https://builtbybit.com/resources/nexora-pterodactyl-v2-theme.130300/" target="_blank" rel="noopener">Powered by Nexora theme</a>
        </div>
    </div>
</footer>

@if (! empty($dz['back_top']))
    <button type="button" class="eh-top" data-top aria-label="Back to top" hidden><i class="fa-solid fa-arrow-up"></i></button>
@endif
@if (! empty($dz['float']['on']) && ($dz['float']['url'] ?? '') !== '')
    <a class="eh-float-btn" href="{{ $dz['float']['url'] }}" @if (str_starts_with($dz['float']['url'], 'http')) target="_blank" rel="noopener" @endif>
        <i class="{{ $dz['float']['icon'] === 'discord' ? 'fa-brands' : 'fa-solid' }} fa-{{ $dz['float']['icon'] }}"></i>@if (($dz['float']['label'] ?? '') !== '')<span data-tx>{{ $dz['float']['label'] }}</span>@endif
    </a>
@endif
<script src="/nexora/home.js?v={{ @filemtime(public_path('nexora/home.js')) }}" defer></script>
{{-- 1.8.38 Theme Editor -> Animations on the website (in the editor preview: the unsaved settings). --}}
@php $nxMotion = \Pterodactyl\Nexora\NexoraMotion::jsConfig(app(\Pterodactyl\Nexora\NexoraSettings::class)->all(), 'site'); @endphp
<script>
    window.NexoraMotion = @json($nxMotion);
    try {
        if (window.top !== window && window.top.location.pathname === '/nexora/editor') {
            var nxPrev = sessionStorage.getItem('nexora:preview-config');
            if (nxPrev) window.NexoraMotion = (JSON.parse(nxPrev) || {}).motionSite || null;
        }
    } catch (e) {}
</script>
<script src="/nexora/motion.js?v={{ @filemtime(public_path('nexora/motion.js')) }}" defer></script>
</body>
</html>
