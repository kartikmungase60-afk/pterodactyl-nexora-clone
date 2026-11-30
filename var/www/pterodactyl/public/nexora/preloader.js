/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:103a5f2736
 */
/*
 * Nexora preloader (Theme Editor → Preloader). Loaded in <head> before the panel starts, so the
 * loading screen shows at once and covers the panel while it builds its first page. Also used by
 * the Theme Editor for its live preview (NexoraPreloader.markup / mount).
 *
 *   window.NexoraPreloader.markup(cfg)            HTML of the loading screen
 *   window.NexoraPreloader.mount(cfg, parent)     show it inside an element (editor preview)
 *   window.NexoraPreloader.boot(cfg)              page load: show, then hide when the app is ready
 *   window.NexoraPreloader.matches(cfg, path, q)  is the loading screen meant for this page? (Show It On)
 */
(function () {
    'use strict';

    var STYLES = ['pulse', 'ring', 'orbit', 'bars', 'dots', 'cube', 'progress', 'glitch', 'spinner', 'logo', 'line'];
    var EXITS = ['fade', 'zoom', 'slide', 'none'];

    function esc(t) {
        return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    function markup(cfg) {
        cfg = cfg || {};
        var style = STYLES.indexOf(cfg.style) !== -1 ? cfg.style : 'pulse';
        // Light mode logo (Theme Editor → Brand) while light mode is on.
        var light = document.documentElement.getAttribute('data-nx-mode') === 'light';
        var src = light && cfg.logoLight ? cfg.logoLight : cfg.logo;
        var logo = src ? '<img class="elp-logo" src="' + esc(src) + '" alt="">' : '';
        var art = '';
        switch (style) {
            case 'ring':
                art = '<div class="elp-ring"><svg viewBox="0 0 50 50"><circle cx="25" cy="25" r="21"/></svg>' + logo + '</div>';
                break;
            case 'orbit':
                art = '<div class="elp-orbit"><i></i><i></i><i></i>' + logo + '</div>';
                break;
            case 'bars':
                art = (logo ? '<div class="elp-solo">' + logo + '</div>' : '') + '<div class="elp-bars"><i></i><i></i><i></i><i></i><i></i></div>';
                break;
            case 'dots':
                art = (logo ? '<div class="elp-solo">' + logo + '</div>' : '') + '<div class="elp-dots"><i></i><i></i><i></i></div>';
                break;
            case 'cube':
                art = '<div class="elp-cube"><div><i></i><i></i><i></i><i></i><i></i><i></i></div></div>';
                break;
            case 'progress':
                art = (logo ? '<div class="elp-solo is-big">' + logo + '</div>' : '') + '<div class="elp-progress"><i></i></div>';
                break;
            case 'spinner':
                art = '<div class="elp-spinner">' + logo + '</div>';
                break;
            case 'logo':
                art = '<div class="elp-brand">' + (logo || '<b>' + esc(cfg.name || 'Loading') + '</b>') + '</div>';
                break;
            case 'line':
                art = '<div class="elp-line">' + logo + '<span></span></div>';
                break;
            case 'glitch':
                art = '<div class="elp-glitch" data-text="' + esc(cfg.name || 'Loading') + '">' + esc(cfg.name || 'Loading') + '</div>';
                break;
            default:
                art = '<div class="elp-pulse"><span></span><span></span>' + (logo || '<b></b>') + '</div>';
        }
        var text = cfg.text ? '<p class="elp-text">' + esc(cfg.text) + '</p>' : '';
        return '<div class="elp-inner" data-style="' + style + '">' + art + text + '</div>';
    }

    function apply(el, cfg) {
        el.className = 'nx-preloader';
        el.setAttribute('data-bg', cfg.bg || 'theme');
        el.setAttribute('role', 'status');
        el.setAttribute('aria-label', cfg.text || 'Loading');
        el.style.setProperty('--elp-size', Math.max(28, Math.min(140, Number(cfg.size) || 64)) + 'px');
        // 1.8.20: speed (100 = normal), exit animation and the optional glow.
        var speed = Math.max(50, Math.min(200, Number(cfg.speed) || 100));
        el.style.setProperty('--elp-k', String(speed / 100));
        el.setAttribute('data-exit', EXITS.indexOf(cfg.exit) !== -1 ? cfg.exit : 'fade');
        if (cfg.glow) el.setAttribute('data-glow', ''); else el.removeAttribute('data-glow');
        if (cfg.color) el.style.setProperty('--elp-color', cfg.color);
        if (cfg.color2) el.style.setProperty('--elp-color-2', cfg.color2);
        el.innerHTML = markup(cfg);
        return el;
    }

    function mount(cfg, parent) {
        var el = apply(document.createElement('div'), cfg || {});
        el.classList.add('is-inline');
        parent.innerHTML = '';
        parent.appendChild(el);
        return el;
    }

    function hide(el) {
        if (!el || el.getAttribute('data-hiding')) return;
        el.setAttribute('data-hiding', '');
        el.classList.add('is-out');
        // Removed after its exit animation (scaled by the speed), so nothing keeps animating behind the page.
        var k = parseFloat(el.style.getPropertyValue('--elp-k')) || 1;
        var ms = el.getAttribute('data-exit') === 'none' ? 0 : Math.round(460 * k) + 60;
        setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, ms);
    }

    /* ------------------------------------------------------------------ loading bar
     * Theme Editor -> Preloader -> Loading Bar. One bar for the whole panel: it starts on a page change
     * (and on a link that leaves the page), then follows the requests that page sends and finishes when
     * they are done, so a slow page shows a slow bar instead of a fixed 650 ms animation.
     */
    var BAR_STYLES = ['solid', 'gradient', 'flow', 'striped', 'comet', 'center'];
    // Polling and live feeds never hold the bar open.
    var BAR_SKIP = /\/(ws|socket|websocket|events|resources|broadcast\/feed|notifications\/count|presence)(\/|\?|$)/i;

    function barOpts(b) {
        b = b || {};
        var colors = (b.colors || []).filter(function (c) { return typeof c === 'string' && /^#[0-9a-f]{3,8}$/i.test(c); });
        return {
            style: BAR_STYLES.indexOf(b.style) !== -1 ? b.style : 'gradient',
            colors: colors,
            height: Math.max(1, Math.min(8, Number(b.height) || 3)),
            position: b.position === 'bottom' ? 'bottom' : 'top',
            round: !!b.round,
            track: !!b.track,
            spinner: !!b.spinner,
            glow: !!b.glow,
            follow: b.follow !== false,
            saves: !!b.saves,
            speed: Math.max(50, Math.min(200, Number(b.speed) || 100))
        };
    }

    /** Applies the look to a bar element (also used by the Theme Editor previews). */
    function barPaint(el, o) {
        var c = o.colors;
        el.className = 'nx-lb';
        el.setAttribute('data-style', o.style);
        el.setAttribute('data-pos', o.position);
        el.toggleAttribute('data-round', o.round);
        el.toggleAttribute('data-track', o.track);
        el.toggleAttribute('data-glow', o.glow);
        el.style.setProperty('--lb-h', o.height + 'px');
        el.style.setProperty('--lb-speed', (o.speed / 100).toFixed(2));
        el.style.removeProperty('--lb-1'); el.style.removeProperty('--lb-2'); el.style.removeProperty('--lb-3');
        if (c[0]) el.style.setProperty('--lb-1', c[0]);
        if (c[1] || c[0]) el.style.setProperty('--lb-2', c[1] || c[0]);
        if (c[2] || c[1] || c[0]) el.style.setProperty('--lb-3', c[2] || c[1] || c[0]);
        if (!el.firstChild) el.innerHTML = '<i class="nx-lb-fill"></i><i class="nx-lb-spin"></i>';
        el.querySelector('.nx-lb-spin').hidden = !o.spinner;
        return el;
    }

    function loadingBar(raw) {
        var o = barOpts(raw);
        var el = null, value = 0, active = false, pending = 0, started = 0, quiet = null, trickle = null, cap = null, hide = null, window_ = 0;

        function node() {
            if (!el) {
                el = barPaint(document.createElement('div'), o);
                el.setAttribute('aria-hidden', 'true');
                (document.body || document.documentElement).appendChild(el);
            }
            return el;
        }
        function paint() { node().style.setProperty('--lb-v', value.toFixed(4)); }
        function start() {
            if (!document.documentElement) return;
            clearTimeout(hide); clearTimeout(quiet);
            window_ = Date.now() + 700;
            if (active) return;
            active = true; started = Date.now(); value = 0;
            var n = node();
            n.removeAttribute('data-done');
            n.setAttribute('data-on', '');
            paint();
            void n.offsetWidth;
            value = 0.12; paint();
            clearInterval(trickle);
            trickle = setInterval(function () {
                // Slows down the closer it gets, never reaches the end on its own.
                value = Math.min(0.94, value + (0.94 - value) * (0.05 + Math.random() * 0.05));
                paint();
            }, 240 * o.speed / 100);
            clearTimeout(cap);
            cap = setTimeout(finish, 12000);
            settle();
        }
        function settle() {
            clearTimeout(quiet);
            if (!active || pending > 0) return;
            // Wait a moment: the next page often sends its requests right after it is drawn.
            var wait = Math.max(160, window_ - Date.now(), 280 - (Date.now() - started));
            quiet = setTimeout(function () { if (pending === 0) finish(); }, wait);
        }
        function finish() {
            if (!active) return;
            active = false; pending = 0;
            clearInterval(trickle); clearTimeout(cap); clearTimeout(quiet);
            value = 1; paint();
            el.setAttribute('data-done', '');
            hide = setTimeout(function () { if (el && !active) { el.removeAttribute('data-on'); el.removeAttribute('data-done'); } }, 380);
        }
        function track(url, method) {
            url = String(url || '');
            if (BAR_SKIP.test(url)) return null;
            var write = method && !/^(GET|HEAD|OPTIONS)$/i.test(method);
            if (!(active && Date.now() < window_ + 4000) && !(o.saves && write)) return null;
            if (!active) start();
            pending++;
            var done = false;
            var end = function () {
                if (done) return;
                done = true;
                pending = Math.max(0, pending - 1);
                window_ = Math.max(window_, Date.now() + 120);
                settle();
            };
            setTimeout(end, 8000); // a request that hangs does not hold the bar
            return end;
        }

        if (o.follow && window.fetch) {
            var origFetch = window.fetch;
            window.fetch = function (input, init) {
                var url = typeof input === 'string' ? input : (input && input.url) || '';
                var method = (init && init.method) || (input && input.method) || 'GET';
                var end = track(url, method);
                var p = origFetch.apply(this, arguments);
                if (end) p.then(end, end);
                return p;
            };
        }
        if (o.follow && window.XMLHttpRequest) {
            var X = window.XMLHttpRequest.prototype, origOpen = X.open, origSend = X.send;
            X.open = function (method, url) { this.__nxlb = [method, url]; return origOpen.apply(this, arguments); };
            X.send = function () {
                var meta = this.__nxlb || [];
                var end = track(meta[1], meta[0]);
                if (end) this.addEventListener('loadend', end);
                return origSend.apply(this, arguments);
            };
        }

        var origPush = history.pushState;
        history.pushState = function (state, title, url) {
            var before = location.pathname + location.search;
            var out = origPush.apply(this, arguments);
            try {
                var next = new URL(String(url == null ? location.href : url), location.href);
                if (next.pathname + next.search !== before) start();
            } catch (e) { /* ignore */ }
            return out;
        };
        window.addEventListener('popstate', start);
        // A plain link to another page (the website, the old admin pages): the bar runs until the page goes.
        document.addEventListener('click', function (e) {
            if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
            if (!a || a.target && a.target !== '_self' || a.hasAttribute('download')) return;
            var to;
            try { to = new URL(a.href, location.href); } catch (err) { return; }
            if (to.origin !== location.origin || (to.pathname === location.pathname && to.search === location.search)) return;
            setTimeout(function () { if (!e.defaultPrevented) start(); }, 0);
        });
        document.addEventListener('submit', function (e) {
            setTimeout(function () { if (!e.defaultPrevented) start(); }, 0);
        });
        // Back from the browser cache: no bar left over.
        window.addEventListener('pageshow', function (e) { if (e.persisted) finish(); });

        return { start: start, finish: finish };
    }

    /** Theme Editor: a bar that loops inside an element, so the look can be judged while it is changed. */
    function barDemo(host, raw) {
        var o = barOpts(raw);
        var el = host.querySelector(':scope > .nx-lb') || host.appendChild(document.createElement('div'));
        barPaint(el, o);
        el.setAttribute('data-demo', '');
        el.setAttribute('data-on', '');
        clearInterval(host.__nxlbt);
        var v = 0;
        var tick = function () {
            if (!host.isConnected) { clearInterval(host.__nxlbt); return; }
            v = v >= 1 ? 0 : v < 0.9 ? v + (0.92 - v) * 0.16 + 0.01 : 1;
            el.toggleAttribute('data-done', v >= 1);
            el.style.setProperty('--lb-v', v.toFixed(4));
        };
        tick();
        host.__nxlbt = setInterval(tick, 260 * o.speed / 100);
        return el;
    }

    /** Theme Editor -> Play in preview: one full run in another document (the preview frame). */
    function barRun(raw, doc) {
        doc = doc || document;
        var o = barOpts(raw);
        var old = doc.querySelector('.nx-lb[data-run]');
        if (old) old.remove();
        var el = barPaint(doc.createElement('div'), o);
        el.setAttribute('data-run', '');
        (doc.body || doc.documentElement).appendChild(el);
        var v = 0.1;
        el.style.setProperty('--lb-v', '0');
        setTimeout(function () { el.setAttribute('data-on', ''); el.style.setProperty('--lb-v', String(v)); }, 30);
        var t = setInterval(function () { v = Math.min(0.94, v + (0.94 - v) * 0.12); el.style.setProperty('--lb-v', v.toFixed(4)); }, 240);
        setTimeout(function () {
            clearInterval(t);
            el.setAttribute('data-done', ''); el.style.setProperty('--lb-v', '1');
            setTimeout(function () { el.remove(); }, 420);
        }, 2200);
    }

    /* 1.68.4: Theme Editor -> Preloader -> Show It On. Which kind of page an address is (same names as the editor's list). */
    function pageOf(pathname, search) {
        var path = String(pathname || '/').replace(/\/+$/, '') || '/';
        if (path === '/home') return 'home';
        if (path.indexOf('/home/') === 0) return 'site';
        if (path.indexOf('/auth') === 0) return 'auth';
        if (path.indexOf('/server/') === 0) return 'server';
        if (path === '/account' || path.indexOf('/account/') === 0) return 'account';
        if (path !== '/') return null;
        var q = String(search || '');
        function has(k) { return new RegExp('[?&]' + k + '(=|&|$)').test(q); }
        if (has('forum')) return 'forum';
        if (has('tickets')) return 'tickets';
        if (has('billing')) return 'billing';
        if (has('free')) return 'free';
        if (has('notifications')) return 'notifications';
        if (has('vps')) return 'vps';
        return 'dashboard';
    }

    /** True when the loading screen is meant for this address ("Every page" always matches). */
    function matches(cfg, pathname, search) {
        if (!cfg || cfg.where !== 'selected') return true;
        var path = String(pathname || '/').replace(/\/+$/, '') || '/';
        var kind = pageOf(path, search);
        if (kind && (cfg.pages || []).indexOf(kind) !== -1) return true;
        var paths = cfg.paths || [];
        for (var i = 0; i < paths.length; i++) {
            var rule = String(paths[i]);
            if (rule.slice(-1) === '*') {
                var base = rule.slice(0, -1).replace(/\/+$/, '');
                if (path === base || path.indexOf(base + '/') === 0) return true;
            } else if ((rule.replace(/\/+$/, '') || '/') === path) {
                return true;
            }
        }
        return false;
    }

    /* "Also When Moving Between Pages": the loading screen for a moment when a visitor moves to a chosen page inside the panel. */
    function navWatch(cfg) {
        // 1.8.20: only a real move to another page (pushState / back and forward). replaceState only tidies the
        // address (filters, ?nexora_error=, tabs) and showed the loading screen without any page change.
        var key = function () { return location.pathname + '|' + (pageOf(location.pathname, location.search) || ''); };
        var last = key();
        function check() {
            var now = key();
            if (now === last) return;
            last = now;
            if (!matches(cfg, location.pathname, location.search)) return;
            if (document.querySelector('.nx-preloader')) return;
            show(cfg, document, Math.max(450, Math.min(4000, Number(cfg.min) || 0)));
        }
        var orig = history.pushState;
        history.pushState = function () {
            var out = orig.apply(this, arguments);
            setTimeout(check, 0);
            return out;
        };
        window.addEventListener('popstate', function () { setTimeout(check, 0); });
    }

    function boot(cfg) {
        cfg = cfg || {};
        // The panel's own page bar steps aside for ours (or for none, when the bar is switched off).
        try { document.documentElement.setAttribute('data-nx-lb', cfg.routes ? 'on' : 'off'); } catch (e) { /* ignore */ }
        if (cfg.routes) {
            var inFrame = false;
            try { inFrame = window.top !== window; } catch (e) { inFrame = true; }
            // In the Theme Editor frame the bar would run on every preview reload; "Play in preview" shows it there.
            if (!inFrame || cfg.force) loadingBar(cfg.bar);
        }
        if (!cfg.enabled) return;
        // Never in the Theme Editor's frame or the Manage Website live preview (they show it on request only).
        try { if (/[?&]nx-preview=/.test(location.search)) return; } catch (e) { /* ignore */ }
        // Show It On: only the chosen pages.
        var framed = false;
        try { framed = window.top !== window && !cfg.force; } catch (e) { framed = true; }
        if (cfg.nav && !framed) navWatch(cfg);
        if (!matches(cfg, location.pathname, location.search)) return;
        try { if (cfg.once && sessionStorage.getItem('nexora:preloaded')) return; } catch (e) { /* ignore */ }
        // Never inside the Theme Editor's preview frame, unless the editor asks for it.
        try { if (window.top !== window && !cfg.force) return; } catch (e) { /* ignore */ }
        var el = apply(document.createElement('div'), cfg);
        document.documentElement.appendChild(el);
        var started = Date.now();
        var min = Math.max(0, Math.min(4000, Number(cfg.min) || 0));
        var finished = false;
        function ready() {
            if (finished) return;
            finished = true;
            if (obs) obs.disconnect();
            try { sessionStorage.setItem('nexora:preloaded', '1'); } catch (e) { /* ignore */ }
            setTimeout(function () { hide(el); }, Math.max(0, min - (Date.now() - started)));
        }
        // 1.8.20: cheap check - the panel root has elements and some visible text. Run at most once per frame
        // (it read the whole page text on every single DOM change while the panel was building).
        function check() {
            var app = document.getElementById('app');
            if (!app || !app.firstElementChild) return false;
            return /\S/.test(app.textContent || '');
        }
        // The panel is ready when its root has content; never longer than 10 seconds.
        var obs = null;
        function watch() {
            var app = document.getElementById('app');
            // Server rendered pages (the website at /home) have no panel root: ready once the page has loaded.
            if (!app) {
                if (document.readyState === 'complete') ready(); else window.addEventListener('load', ready);
                return;
            }
            if (check()) { ready(); return; }
            if (!window.MutationObserver) return;
            var queued = false;
            obs = new MutationObserver(function () {
                if (queued || finished) return;
                queued = true;
                requestAnimationFrame(function () {
                    queued = false;
                    if (finished || !check()) return;
                    obs.disconnect();
                    // One more frame so the first page is painted under the overlay.
                    setTimeout(ready, 120);
                });
            });
            obs.observe(app, { childList: true, subtree: true });
        }
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch();
        window.addEventListener('load', function () { setTimeout(ready, 1800); });
        setTimeout(ready, 10000);
        el.addEventListener('click', function () { if (Date.now() - started > 1500) ready(); });
    }

    /* Theme Editor: show the loading screen in a document (the preview frame) for a moment. */
    function show(cfg, doc, ms) {
        doc = doc || document;
        var el = apply(doc.createElement('div'), cfg || {});
        doc.documentElement.appendChild(el);
        var t = setTimeout(function () { hide(el); }, ms || 2600);
        el.addEventListener('click', function () { clearTimeout(t); hide(el); });
        return el;
    }

    window.NexoraPreloader = { markup: markup, mount: mount, boot: boot, hide: hide, show: show, matches: matches, pageOf: pageOf, styles: STYLES, exits: EXITS, barDemo: barDemo, barRun: barRun, barStyles: BAR_STYLES };
})();
