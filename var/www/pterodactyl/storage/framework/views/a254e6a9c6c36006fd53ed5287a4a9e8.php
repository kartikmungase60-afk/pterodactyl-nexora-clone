

<?php
    $nexoraSettings = app(\Pterodactyl\Nexora\NexoraSettings::class);
    $nexoraConfig = $nexoraSettings->publicConfig();
    $nexoraUser = auth()->user();
    $nexoraConfig['me'] = $nexoraUser ? [
        'avatar' => \Pterodactyl\Http\Controllers\Nexora\AccountController::avatarFor((int) $nexoraUser->id),
        'first' => (string) ($nexoraUser->name_first ?? ''),
        'last' => (string) ($nexoraUser->name_last ?? ''),
        'username' => (string) $nexoraUser->username,
        // 1.55.0: the user's theme language (set from the sign up country, then from the language button),
        // 1.57.0: and their own server card style on the dashboard.
        ...(function () use ($nexoraUser): array {
            try {
                $prefs = \Illuminate\Support\Facades\DB::table('nexora_user_prefs')->where('user_id', $nexoraUser->id)
                    ->whereIn('key', ['language', 'card_style'])->pluck('value', 'key');
            } catch (\Throwable) {
                return ['lang' => null, 'cardStyle' => null];
            }
            $lang = json_decode((string) ($prefs['language'] ?? 'null'), true);
            $card = json_decode((string) ($prefs['card_style'] ?? 'null'), true);

            return [
                'lang' => is_string($lang) && in_array($lang, \Pterodactyl\Nexora\NexoraSettings::LANGUAGE_CODES, true) ? $lang : null,
                'cardStyle' => is_string($card) && in_array($card, ['row', 'grid', 'banner', 'compact'], true) ? $card : null,
            ];
        })(),
    ] : null;
    // 1.8.22: the user's role (Admin → Roles): what they may see and use.
    $nexoraConfig['role'] = \Pterodactyl\Nexora\Roles::publicFor($nexoraUser);
    // 1.8.28: Pterodactyl permissions of the role (admin area parts, server access); null for everyone else.
    $nexoraConfig['staff'] = \Pterodactyl\Nexora\Roles::staffFor($nexoraUser);
    // Demo account (Admin → Users): "Try the demo" for guests, the reset countdown for the demo account.
    $nexoraConfig['demo'] = \Pterodactyl\Nexora\Demo::publicConfig($nexoraUser);
    // 1.8.33: the demo account sees no IP addresses (Admin → Users → Demo Account → Hide IP addresses).
    if (\Pterodactyl\Nexora\Demo::hidesIps($nexoraUser)) {
        $nexoraConfig['hideIps'] = true;
        if (isset($nexoraConfig['pages']['dbHost']) && is_string($nexoraConfig['pages']['dbHost'])) {
            $nexoraConfig['pages']['dbHost'] = \Pterodactyl\Nexora\IpMask::mask($nexoraConfig['pages']['dbHost']);
        }
    }
    // Demo VPS (1.59.0): the VPS pages for the demo account, also while the Proxmox addon itself is off.
    if (empty($nexoraConfig['proxmox']) && \Pterodactyl\Nexora\DemoVps::active($nexoraUser)) {
        $nexoraConfig['proxmox'] = ['title' => '', 'sidebar' => true];
    }
    // Google AdSense (1.62.0): administrators see no ads when "No Ads for Admins" is on.
    if (! empty($nexoraConfig['ads']) && $nexoraUser && $nexoraUser->root_admin && ! empty($nexoraConfig['ads']['hideAdmins'])) {
        $nexoraConfig['ads'] = null;
    }
    $nexoraAds = $nexoraConfig['ads'] ?? null;
?>
<?php echo \Pterodactyl\Nexora\Seo::tags(); ?>

<link rel="stylesheet" href="/nexora/fontawesome/all.min.css?v=6.5.1">
<link rel="stylesheet" href="/nexora/nexora.css?v=<?php echo e(@filemtime(public_path('nexora/nexora.css'))); ?>">
<?php if(is_file(public_path('nexora/nexora-beta.css'))): ?>
    
    <link rel="stylesheet" href="/nexora/nexora-beta.css?v=<?php echo e(@filemtime(public_path('nexora/nexora-beta.css'))); ?>">
<?php endif; ?>
<?php echo $__env->make('nexora._app_head', array_diff_key(get_defined_vars(), ['__data' => 1, '__path' => 1]))->render(); ?>
<?php if(($nexoraSettings->all()['captcha_enabled'] ?? '0') === '1'): ?>

<script>
    (function () {
        var again = function (status, header) {
            if (status !== 429 || header !== 'required') return;
            try {
                var last = +sessionStorage.getItem('nx-captcha-reload') || 0;
                if (Date.now() - last < 15000) return; // never a reload loop
                sessionStorage.setItem('nx-captcha-reload', String(Date.now()));
            } catch (e) { /* no storage: reload anyway */ }
            window.location.reload();
        };
        var of = window.fetch;
        if (of) window.fetch = function () {
            return of.apply(this, arguments).then(function (r) { try { again(r.status, r.headers.get('X-Nexora-Captcha')); } catch (e) {} return r; });
        };
        var open = XMLHttpRequest.prototype.open;
        XMLHttpRequest.prototype.open = function () {
            this.addEventListener('load', function () { try { again(this.status, this.getResponseHeader('X-Nexora-Captcha')); } catch (e) {} });
            return open.apply(this, arguments);
        };
    })();
</script>
<?php endif; ?>

<?php if(! empty($nexoraConfig['staff']['admin'])): ?>
<script>window.NexoraStaff = true;</script>
<?php endif; ?>
<?php $nexoraConsent = \Pterodactyl\Nexora\Consent::publicConfig($nexoraSettings->all(), 'panel'); ?>
<?php if(! empty($nexoraConsent)): ?>

<script>window.NexoraConsent = <?php echo json_encode($nexoraConsent, 15, 512) ?>;</script>
<script src="/nexora/site-i18n.js?v=<?php echo e(@filemtime(public_path('nexora/site-i18n.js'))); ?>"></script>
<script src="/nexora/consent.js?v=<?php echo e(@filemtime(public_path('nexora/consent.js'))); ?>"></script>
<?php endif; ?>
<?php if(! empty($nexoraAds) && ! (bool) (auth()->user()?->root_admin) && \Pterodactyl\Nexora\Ads::headCode($nexoraSettings->all()) !== ''): ?>

<script type="application/json" id="nx-ads-head"><?php echo json_encode(\Pterodactyl\Nexora\Ads::headCode($nexoraSettings->all()), 15, 512) ?></script>
<?php endif; ?>
<?php if(! empty($nexoraAds) && ($nexoraAds['network'] ?? 'adsense') === 'adsense'): ?>

<script>
    (function () {
        try { if (window.top !== window && window.top.location.pathname === '/nexora/editor') return; } catch (e) {}
        if (!<?php echo e(! empty($nexoraAds['mobile']) ? 'true' : 'false'); ?> && window.matchMedia && matchMedia('(max-width: 640px)').matches) return;
        var load = function () {
            var s = document.createElement('script');
            s.async = true;
            s.crossOrigin = 'anonymous';
            s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(<?php echo json_encode($nexoraAds['client'], 15, 512) ?>);
            document.head.appendChild(s);
        };
        // Cookie Consent: ads wait until the visitor allowed "marketing".
        var c = window.nxConsent;
        if (c && c.adsWait && !c.has('marketing')) {
            window.addEventListener('nx-consent', function wait() {
                if (!window.nxConsent.has('marketing')) return;
                window.removeEventListener('nx-consent', wait);
                load();
            });
            return;
        }
        load();
    })();
</script>
<?php endif; ?>
<style id="nexora-vars"><?php echo \Pterodactyl\Nexora\NexoraCss::build($nexoraSettings->all()); ?></style>

<script src="/nexora/motion.js?v=<?php echo e(@filemtime(public_path('nexora/motion.js'))); ?>" defer></script>
<script>
    window.NexoraConfig = <?php echo json_encode($nexoraConfig, 15, 512) ?>;
    (function () {
        // Theme Editor live preview: unsaved settings, only inside the editor's preview frame.
        try {
            if (window.top !== window && window.top.location.pathname === '/nexora/editor') {
                var raw = sessionStorage.getItem('nexora:preview-config');
                if (raw) {
                    var me = window.NexoraConfig.me;
                    window.NexoraConfig = JSON.parse(raw);
                    window.NexoraConfig.me = me;
                }
            }
        } catch (e) {}
    })();
    document.documentElement.setAttribute('data-nexora-layout', window.NexoraConfig.layout.style);
    document.documentElement.setAttribute('data-nx-sidebar', window.NexoraConfig.sidebarStyle);
    // 1.75.0 Top Bar Style (classic / floating / solid): the phone menu bar follows it.
    document.documentElement.setAttribute('data-nx-tb', ((window.NexoraConfig.topbar || {}).enabled && (window.NexoraConfig.topbar || {}).style) || 'classic');
    (function () {
        // Collapsed (icons only) sidebar, before the page renders (no jump).
        var m = window.NexoraConfig.sidebarCollapse || 'expanded', mini = m === 'icons' || m === 'collapsed';
        if (m === 'expanded' || m === 'collapsed') {
            try { var v = localStorage.getItem('nexora:sb-mini'); if (v === '1' || v === '0') mini = v === '1'; } catch (e) {}
        }
        if (m !== 'off' && mini) document.documentElement.setAttribute('data-nx-sb-mini', '');
    })();
    document.documentElement.setAttribute('data-nx-cards', (window.NexoraConfig.look || {}).cards || 'solid');
    (function () {
        // Blur IP addresses (Theme Editor → Layout → IP Addresses), before the page renders.
        var p = window.NexoraConfig.privacy || {}, h = document.documentElement;
        if (p.ipBlur) { h.setAttribute('data-nx-ipblur', ''); if (p.ipReveal !== false) h.setAttribute('data-nx-ipreveal', ''); }
    })();
    if ((window.NexoraConfig.look || {}).glow) document.documentElement.setAttribute('data-nx-glow', (window.NexoraConfig.look || {}).glowStyle || 'corners');
    if ((window.NexoraConfig.look || {}).wallpaper) document.documentElement.setAttribute('data-nx-wall', (window.NexoraConfig.look || {}).wallpaperLight === false ? 'dark' : 'all');
    if ((window.NexoraConfig.look || {}).hover === false) document.documentElement.setAttribute('data-nx-nohover', '');
    if ((window.NexoraConfig.look || {}).pattern) document.documentElement.setAttribute('data-nx-pattern', window.NexoraConfig.look.pattern);
    (function () {
        // Dark / light mode and language, before the page renders (no flash).
        var c = window.NexoraConfig, h = document.documentElement, mode = c.topbar.mode, lang = c.topbar.language;
        // The signed in user's own language (sign up country / language button), on any device.
        var own = c.me && c.me.lang && (!c.topbar.list || c.topbar.list.indexOf(c.me.lang) !== -1);
        if (own) lang = c.me.lang;
        try {
            if (c.topbar.modes) mode = localStorage.getItem('nexora:mode') || mode;
            if (own) localStorage.setItem('nexora:lang', lang);
            else if (c.topbar.languages) {
                var saved = localStorage.getItem('nexora:lang');
                if (saved && (!c.topbar.list || c.topbar.list.indexOf(saved) !== -1)) lang = saved;
            }
        } catch (e) {}
        if (mode === 'system') mode = window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
        h.setAttribute('data-nx-mode', mode === 'light' ? 'light' : 'dark');
        h.classList.toggle('dark', mode !== 'light');
        h.setAttribute('data-nx-lang', lang);
        h.setAttribute('lang', lang);
        h.setAttribute('dir', ['ur', 'ar', 'he', 'fa'].indexOf(lang) !== -1 ? 'rtl' : 'ltr');
    })();
    <?php if($nexoraConfig['layout']['style'] === 'sidebar' && ! $nexoraConfig['server']['sidebar']): ?>
        document.documentElement.setAttribute('data-sub-navigation', 'side');
    <?php endif; ?>
</script>


<?php if(! empty($nexoraConfig['preloader']['enabled']) || ! empty($nexoraConfig['preloader']['routes'])): ?>
<link rel="stylesheet" href="/nexora/preloader.css?v=<?php echo e(@filemtime(public_path('nexora/preloader.css'))); ?>">
<script src="/nexora/preloader.js?v=<?php echo e(@filemtime(public_path('nexora/preloader.js'))); ?>"></script>
<script>try { window.NexoraPreloader && window.NexoraPreloader.boot(window.NexoraConfig.preloader); } catch (e) {}</script>
<?php else: ?>
<style>[data-ui='ProgressBar'][data-variant='page'] { display: none !important; }</style>
<?php endif; ?>

<?php echo $__env->make('nexora.license', array_diff_key(get_defined_vars(), ['__data' => 1, '__path' => 1]))->render(); ?>
<?php /**PATH /var/www/pterodactyl/resources/views/nexora/head.blade.php ENDPATH**/ ?>