/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:93c9475495
 */
/*
 * Nexora Captcha (1.67.0): draws the "I am not a robot" page from window.NexoraCaptcha.
 *
 * While the page is open a Web Worker does a small proof of work (SHA-256 of salt + number with N leading zero bits).
 * The tick sends it together with how the visitor got there (real pointer / touch / keyboard, time, automation flags).
 * The server answers: ok (cookie set, the page opens), image (select every <shape>), bot, expired or blocked.
 */
(function () {
    'use strict';

    var C = window.NexoraCaptcha || {};
    var root = document.getElementById('nxcap');
    if (!root) return;
    var T = function (s, vars) {
        var out = s;
        try { out = window.nxSiteT ? window.nxSiteT(s, vars) : s; } catch (e) { out = s; }
        if (vars) Object.keys(vars).forEach(function (k) { out = String(out).split('{' + k + '}').join(vars[k]); });
        return out;
    };
    var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
    var tx = function (k) { return (C.texts && C.texts[k]) || ''; };

    var ICON = {
        shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.8 4.5 5.6v6.1c0 4.6 3.1 8.6 7.5 9.7 4.4-1.1 7.5-5.1 7.5-9.7V5.6z"/><path d="m8.6 12.2 2.4 2.4 4.5-4.6"/></svg>',
        check: '<svg viewBox="0 0 24 24" fill="none" stroke="#22c55e" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
        stop: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9.5"/><path d="m5.5 5.5 13 13"/></svg>',
        bot: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01M9.5 17h5"/></svg>',
        refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.6-6.4L21 8"/><path d="M21 3v5h-5"/></svg>',
        lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4.5" y="10.5" width="15" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/></svg>'
    };
    var SHAPE_SVG = {
        circle: '<circle cx="12" cy="12" r="8" fill="#fff"/>',
        square: '<rect x="5" y="5" width="14" height="14" rx="1.5" fill="#fff"/>',
        triangle: '<path d="M12 4 21 19.5H3z" fill="#fff"/>',
        star: '<path d="m12 3 2.6 5.6 6.1.7-4.5 4.2 1.2 6.1L12 16.6l-5.4 3 1.2-6.1-4.5-4.2 6.1-.7z" fill="#fff"/>'
    };

    /* ------------------------------------------------------------------ look */

    function applyLook() {
        var de = document.documentElement, body = document.body;
        body.setAttribute('data-style', C.style || 'card');
        body.setAttribute('data-bg', C.background || 'aurora');
        if (C.accent) de.style.setProperty('--nxcap-accent', C.accent); else de.style.removeProperty('--nxcap-accent');
        de.style.setProperty('--nxcap-image', 'url("' + String(C.bgImage || '/nexora/auth-bg.webp').replace(/["\\\n]/g, '') + '")');
    }

    // Text next to the logo: the Site Name only. Cleared in Theme Editor -> Brand = just the logo.
    function brandText() { return C.brandText == null ? String(C.site || '') : String(C.brandText); }

    function logoHtml() {
        return '<div class="nxcap-logo"><img src="' + esc(C.logo || '/nexora/logo.png') + '" alt="" onerror="this.style.display=\'none\'">' + (brandText() !== '' ? '<span>' + esc(brandText()) + '</span>' : '') + '</div>';
    }

    function footHtml() {
        if (!C.footer) return '';
        return '<div class="nxcap-foot"><span>' + ICON.shield + esc(tx('footer')) + '</span><span>' + ICON.lock + esc(T(tx('privacy'))) + '</span></div>';
    }

    function frame(inner, brandTitle, brandText) {
        if (C.style === 'split') {
            return '<div class="nxcap-split"><aside class="nxcap-brand">' + logoHtml()
                + '<div><h2>' + esc(brandTitle) + '</h2><p>' + esc(brandText) + '</p></div>'
                + '<span class="nxcap-shield">' + ICON.shield.replace('<svg', '<svg width="16" height="16"') + esc(tx('footer')) + '</span></aside>'
                + '<div class="nxcap-side"><div class="nxcap-card">' + inner + footHtml() + '</div></div></div>';
        }
        return '<div class="nxcap-card">' + logoHtml() + inner + footHtml() + '</div>';
    }

    /* ------------------------------------------------------------------ proof of work (Web Worker) */

    // 1.8.30: the SHA-256 is a real function now. The worker is built from its source and the fallback for browsers
    // without workers calls it directly: the old fallback used new Function(), which a Content-Security-Policy without
    // 'unsafe-eval' blocks, so the tick spun forever on those panels.
    function makeHash() {
        var K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
            0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
            0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
            0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
        var W = new Int32Array(64);
        // The first 32 bits of SHA-256(s) for an ASCII string.
        return function (s) {
            var l = s.length, n = ((l + 8) >> 6) + 1, m = new Int32Array(n * 16), i, b;
            for (i = 0; i < l; i++) m[i >> 2] |= s.charCodeAt(i) << (24 - (i & 3) * 8);
            m[l >> 2] |= 0x80 << (24 - (l & 3) * 8);
            m[n * 16 - 1] = l * 8;
            var a0 = 0x6a09e667, a1 = 0xbb67ae85 | 0, a2 = 0x3c6ef372, a3 = 0xa54ff53a | 0, a4 = 0x510e527f, a5 = 0x9b05688c | 0, a6 = 0x1f83d9ab, a7 = 0x5be0cd19;
            for (b = 0; b < n; b++) {
                for (i = 0; i < 16; i++) W[i] = m[b * 16 + i];
                for (i = 16; i < 64; i++) {
                    var x = W[i - 15], y = W[i - 2];
                    W[i] = (W[i - 16] + ((x >>> 7 | x << 25) ^ (x >>> 18 | x << 14) ^ (x >>> 3)) + W[i - 7] + ((y >>> 17 | y << 15) ^ (y >>> 19 | y << 13) ^ (y >>> 10))) | 0;
                }
                var a = a0, c1 = a1, c = a2, d = a3, e = a4, f = a5, g = a6, h = a7;
                for (i = 0; i < 64; i++) {
                    var t1 = (h + ((e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7)) + ((e & f) ^ (~e & g)) + K[i] + W[i]) | 0;
                    var t2 = (((a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10)) + ((a & c1) ^ (a & c) ^ (c1 & c))) | 0;
                    h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = c1; c1 = a; a = (t1 + t2) | 0;
                }
                a0 = (a0 + a) | 0; a1 = (a1 + c1) | 0; a2 = (a2 + c) | 0; a3 = (a3 + d) | 0; a4 = (a4 + e) | 0; a5 = (a5 + f) | 0; a6 = (a6 + g) | 0; a7 = (a7 + h) | 0;
            }
            return a0 >>> 0;
        };
    }
    var WORKER = 'var h0of=(' + makeHash.toString() + ')();\n'
        + 'onmessage=function(ev){var s=ev.data.salt,bits=ev.data.bits,sh=32-bits,n=0,exp=Math.pow(2,bits);'
        + 'for(;;n++){if((h0of(s+n)>>>sh)===0){postMessage({done:true,nonce:String(n)});return;}'
        + 'if((n&8191)===0)postMessage({p:Math.min(.97,n/(exp*1.6))});}};';

    var pow = { done: false, nonce: '', waiters: [], run: 0 };
    function startPow(ch) {
        var run = ++pow.run;
        pow.done = false; pow.nonce = '';
        var finish = function (nonce) {
            if (run !== pow.run) return; // an older check (a new one was loaded meanwhile)
            pow.done = true; pow.nonce = nonce;
            var bar = root.querySelector('.nxcap-pow');
            if (bar) { bar.style.setProperty('--p', 1); bar.classList.add('is-done'); }
            pow.waiters.splice(0).forEach(function (f) { f(nonce); });
        };
        try {
            var url = URL.createObjectURL(new Blob([WORKER], { type: 'text/javascript' }));
            var w = new Worker(url);
            w.onmessage = function (e) {
                if (e.data.done) { finish(e.data.nonce); w.terminate(); URL.revokeObjectURL(url); return; }
                var bar = root.querySelector('.nxcap-pow');
                if (bar) bar.style.setProperty('--p', e.data.p);
            };
            var fellBack = false;
            w.onerror = function (e) { if (e && e.preventDefault) e.preventDefault(); try { w.terminate(); } catch (x) { /* gone */ } if (!fellBack) { fellBack = true; fallback(); } };
            w.postMessage({ salt: ch.salt, bits: ch.bits });
        } catch (e) { fallback(); }

        // Old browsers without workers (or a CSP without blob: workers): the same work in small steps on the page.
        function fallback() {
            var h0of = makeHash();
            var sh = 32 - ch.bits, n = 0;
            (function step() {
                if (run !== pow.run) return;
                for (var i = 0; i < 4000; i++, n++) { if ((h0of(ch.salt + n) >>> sh) === 0) { finish(String(n)); return; } }
                setTimeout(step, 0);
            })();
        }
    }
    function waitPow() {
        return new Promise(function (res) { if (pow.done) res(pow.nonce); else pow.waiters.push(res); });
    }

    /* ------------------------------------------------------------------ how the visitor got here */

    var sig = { mv: 0, tc: 0, kb: 0, t0: Date.now(), pts: [] };
    var onMove = function (e) {
        sig.mv++;
        if (sig.pts.length < 40) sig.pts.push([e.clientX, e.clientY]);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('mousemove', onMove, { passive: true });
    window.addEventListener('touchstart', function () { sig.tc = 1; }, { passive: true });
    window.addEventListener('keydown', function (e) { if (e.key === 'Tab' || e.key === ' ' || e.key === 'Enter') sig.kb = 1; });
    function straight() {
        var p = sig.pts;
        if (p.length < 8) return 0;
        var a = p[0], b = p[p.length - 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (len < 40) return 0;
        for (var i = 1; i < p.length - 1; i++) {
            var d = Math.abs((b[0] - a[0]) * (a[1] - p[i][1]) - (a[0] - p[i][0]) * (b[1] - a[1])) / len;
            if (d > 1.5) return 0;
        }
        return 1;
    }
    function signals(ev) {
        var ua = navigator.userAgent || '';
        return {
            mv: sig.mv, tc: sig.tc, kb: sig.kb, tr: ev && ev.isTrusted ? 1 : 0, dt: Date.now() - sig.t0,
            wd: navigator.webdriver ? 1 : 0,
            // 1.8.30: only real headless browsers are a hard "bot"; a 0 x 0 window happens in in-app browsers (oz = hint).
            hl: /HeadlessChrome|PhantomJS/.test(ua) ? 1 : 0,
            oz: (window.outerWidth === 0 && window.outerHeight === 0) || /Electron\//.test(ua) ? 1 : 0,
            lg: (navigator.languages || []).length, sw: (window.screen && screen.width) || 0, st: straight()
        };
    }

    /* ------------------------------------------------------------------ server */

    function post(body) {
        return fetch('/nexora-captcha/verify', {
            method: 'POST', credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-CSRF-TOKEN': C.csrf || '' },
            body: JSON.stringify(body)
        }).then(function (r) {
            if (r.status === 419) return { result: 'expired' };
            if (r.status === 429) return { result: 'slow' };
            return r.json().catch(function () { return { result: 'error' }; });
        });
    }

    /* ------------------------------------------------------------------ the check */

    var ch = C.challenge || null, busy = false, picked = [], preview = C.mode === 'preview';

    function render() {
        applyLook();
        if (C.mode === 'blocked' || C.mode === 'script') return renderStop();
        var lead = T(tx('text'), { site: C.site || '' });
        var inner = '<h1>' + esc(T(tx('title'))) + '</h1><p class="nxcap-lead">' + esc(lead) + '</p>'
            + '<div class="nxcap-box" data-box><div class="nxcap-row">'
            + '<button type="button" class="nxcap-check" role="checkbox" aria-checked="false" aria-labelledby="nxcap-l" data-check></button>'
            + '<label class="nxcap-label" id="nxcap-l" data-label>' + esc(T(tx('check'))) + '</label>'
            + '<div class="nxcap-mark">' + ICON.shield + '<span>Nexora<br>Captcha</span></div></div>'
            + '<div data-img></div><div class="nxcap-pow" style="--p:.04"></div></div>'
            + '<input type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" data-hp style="position:absolute;left:-9999px;width:1px;height:1px;opacity:0">'
            + '<p class="nxcap-msg" data-msg role="status"></p>';
        root.innerHTML = frame(inner, T(tx('title')), lead);
        var box = root.querySelector('[data-check]');
        var go = function (e) { if (e) e.preventDefault(); tick(e); };
        box.addEventListener('click', go);
        root.querySelector('[data-label]').addEventListener('click', go);
        if (pow.done) { var bar = root.querySelector('.nxcap-pow'); if (bar) bar.classList.add('is-done'); }
    }

    function renderStop() {
        var blocked = C.mode === 'blocked';
        var title = T(blocked ? tx('blockedTitle') : tx('scriptTitle'));
        var text = blocked ? T(tx('blockedText'), { minutes: String(C.blockedMinutes || 1) }) : T(tx('scriptText'));
        root.innerHTML = frame('<div class="nxcap-stop">' + (blocked ? ICON.stop : ICON.bot) + '</div><h1>' + esc(title) + '</h1><p class="nxcap-lead">' + esc(text) + '</p>', title, text);
    }

    function msg(text, tone) {
        var m = root.querySelector('[data-msg]');
        if (!m) return;
        m.textContent = text || '';
        m.className = 'nxcap-msg' + (tone ? ' is-' + tone : '');
    }
    function setCheck(state) {
        var b = root.querySelector('[data-check]'), wrap = root.querySelector('[data-box]');
        if (!b) return;
        b.className = 'nxcap-check' + (state === 'busy' ? ' is-busy' : state === 'ok' ? ' is-ok' : '');
        b.innerHTML = state === 'busy' ? '<span class="nxcap-spin"></span>' : state === 'ok' ? ICON.check : '';
        b.disabled = state === 'busy' || state === 'ok';
        b.setAttribute('aria-checked', state === 'ok' ? 'true' : 'false');
        wrap.classList.toggle('is-ok', state === 'ok');
        if (state === 'bad') { wrap.classList.remove('is-bad'); void wrap.offsetWidth; wrap.classList.add('is-bad'); }
    }

    function done() {
        setCheck('ok');
        var img = root.querySelector('[data-img]');
        if (img) img.innerHTML = '';
        msg(T(tx('success')), 'ok');
        if (preview) return;
        setTimeout(function () { window.location.reload(); }, 650);
    }

    function handle(r) {
        busy = false;
        switch (r.result) {
            case 'ok': return done();
            case 'image': case 'wrong': return showImage(r, r.result === 'wrong');
            case 'blocked': C.mode = 'blocked'; C.blockedMinutes = r.minutes || 1; return render();
            case 'bot': setCheck('bad'); setCheck(''); return renew(T(tx('bot')));
            case 'slow': setCheck(''); return msg(T('Too many attempts. Wait a moment and try again.'), 'bad');
            case 'expired': return renew(T('The check expired. Tick the box again.'));
            default: setCheck(''); return msg(T('Something went wrong. Try again.'), 'bad');
        }
    }

    // 1.8.30: an expired / refused check loads a new one in place. Before, the whole page reloaded, and when the
    // address of the visitor changed between two requests (IPv4 / IPv6, Cloudflare) it reloaded forever.
    var renewals = 0;
    function renew(text) {
        if (++renewals > 4) { window.location.reload(); return; }
        busy = true;
        fetch('/nexora-captcha/challenge', { credentials: 'same-origin', headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' } })
            .then(function (r) { return r.json().catch(function () { return {}; }); })
            .then(function (r) {
                busy = false;
                if (r && r.result === 'blocked') { C.mode = 'blocked'; C.blockedMinutes = r.minutes || 1; return render(); }
                if (!r || r.result !== 'ready' || !r.id) { window.location.reload(); return; }
                ch = { id: r.id, salt: r.salt, bits: r.bits };
                startPow(ch);
                render();
                msg(text, 'bad');
            }, function () { busy = false; setCheck(''); msg(T('No connection. Try again.'), 'bad'); });
    }

    function tick(ev) {
        if (busy) return;
        busy = true;
        msg('');
        setCheck('busy');
        if (preview) {
            setTimeout(function () { busy = false; showImage({ target: 'circle', image: demoImage() }, false); }, 700);
            return;
        }
        var s = signals(ev);
        waitPow().then(function (nonce) {
            var hp = root.querySelector('[data-hp]');
            return post({ id: ch.id, nonce: nonce, s: s, website: hp ? hp.value : '' });
        }).then(handle, function () { busy = false; setCheck(''); msg(T('No connection. Try again.'), 'bad'); });
    }

    function prompt(shape) {
        var t = tx('image');
        if (t === 'Select every {shape}') return T('Select every ' + shape);
        return T(t, { shape: T(shape) });
    }

    function showImage(r, wrong) {
        setCheck('busy');
        var b = root.querySelector('[data-check]');
        if (b) { b.className = 'nxcap-check'; b.innerHTML = ''; b.disabled = true; }
        picked = [];
        var holder = root.querySelector('[data-img]');
        var cells = '';
        for (var i = 0; i < 9; i++) {
            cells += '<button type="button" aria-pressed="false" data-tile="' + i + '" style="left:' + (i % 3) * 33.333 + '%;top:' + Math.floor(i / 3) * 33.333 + '%" aria-label="' + (i + 1) + '"></button>';
        }
        holder.innerHTML = '<div class="nxcap-img"><div class="nxcap-img-head"><svg viewBox="0 0 24 24" aria-hidden="true">' + (SHAPE_SVG[r.target] || '') + '</svg>'
            + '<div><b>' + esc(prompt(r.target)) + '</b><small>' + esc(T(tx('imageHint'))) + '</small></div></div>'
            + '<div class="nxcap-grid is-loading" data-grid>' + cells + '</div>'
            + '<div class="nxcap-img-foot"><button type="button" class="nxcap-btn" data-other title="' + esc(T(tx('other'))) + '">' + ICON.refresh + '<span>' + esc(T(tx('other'))) + '</span></button>'
            + '<button type="button" class="nxcap-btn is-pri" data-verify disabled>' + esc(T(tx('verify'))) + '</button></div></div>';
        var grid = holder.querySelector('[data-grid]');
        var im = new Image();
        im.onload = function () { grid.style.backgroundImage = 'url("' + r.image + '")'; grid.classList.remove('is-loading'); };
        im.onerror = function () { grid.classList.remove('is-loading'); };
        im.src = r.image;
        var verifyBtn = holder.querySelector('[data-verify]');
        holder.querySelectorAll('[data-tile]').forEach(function (t) {
            t.addEventListener('click', function () {
                var n = +t.getAttribute('data-tile'), at = picked.indexOf(n);
                if (at === -1) picked.push(n); else picked.splice(at, 1);
                t.setAttribute('aria-pressed', at === -1 ? 'true' : 'false');
                verifyBtn.disabled = picked.length === 0;
            });
        });
        holder.querySelector('[data-other]').addEventListener('click', function () {
            if (busy) return;
            if (preview) return showImage({ target: ['square', 'triangle', 'star', 'circle'][Math.floor(Math.random() * 4)], image: demoImage() }, false);
            busy = true;
            post({ id: ch.id, another: 1 }).then(handle, function () { busy = false; });
        });
        verifyBtn.addEventListener('click', function () {
            if (busy || !picked.length) return;
            busy = true;
            verifyBtn.disabled = true;
            if (preview) { busy = false; return done(); }
            post({ id: ch.id, tiles: picked.slice() }).then(handle, function () { busy = false; verifyBtn.disabled = false; });
        });
        if (wrong) { var wrap = root.querySelector('[data-box]'); wrap.classList.remove('is-bad'); void wrap.offsetWidth; wrap.classList.add('is-bad'); msg(T(tx('wrong')), 'bad'); }
        else msg('');
    }

    /* ------------------------------------------------------------------ Theme Editor preview */

    function demoImage() {
        var o = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 312 312">', shapes = ['circle', 'square', 'triangle', 'star'];
        for (var i = 0; i < 9; i++) {
            var x = (i % 3) * 104, y = Math.floor(i / 3) * 104, cx = x + 52, cy = y + 52, s = shapes[(i * 7 + 3) % 4];
            o += '<rect x="' + x + '" y="' + y + '" width="104" height="104" fill="hsl(' + (220 + i * 9) + ',40%,' + (12 + (i % 3) * 3) + '%)"/>';
            var fill = 'hsl(' + (i * 47) % 360 + ',75%,70%)';
            if (s === 'circle') o += '<circle cx="' + cx + '" cy="' + cy + '" r="26" fill="' + fill + '"/>';
            else if (s === 'square') o += '<rect x="' + (cx - 22) + '" y="' + (cy - 22) + '" width="44" height="44" fill="' + fill + '" transform="rotate(' + i * 13 + ' ' + cx + ' ' + cy + ')"/>';
            else if (s === 'triangle') o += '<path d="M' + cx + ' ' + (cy - 28) + 'L' + (cx + 26) + ' ' + (cy + 18) + 'L' + (cx - 26) + ' ' + (cy + 18) + 'Z" fill="' + fill + '"/>';
            else o += '<path d="M' + cx + ' ' + (cy - 28) + 'l7 17 18 1-14 11 5 18-16-10-16 10 5-18-14-11 18-1z" fill="' + fill + '"/>';
        }
        o += '<path d="M104 0V312M208 0V312M0 104H312M0 208H312" stroke="#080a12" stroke-width="4"/></svg>';
        return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(o);
    }

    if (preview) {
        window.addEventListener('message', function (e) {
            if (e.origin !== window.location.origin || !e.data || e.data.type !== 'nx-captcha-preview') return;
            var v = e.data.values || {};
            var pick = function (k, d) { return typeof v[k] === 'string' && v[k].trim() !== '' ? v[k].trim() : d; };
            C.style = ['card', 'split', 'minimal'].indexOf(v.captcha_style) !== -1 ? v.captcha_style : C.style;
            C.background = ['theme', 'aurora', 'grid', 'image'].indexOf(v.captcha_bg) !== -1 ? v.captcha_bg : C.background;
            C.accent = v.captcha_accent_custom === '1' && /^#[0-9a-f]{6}$/i.test(v.captcha_accent || '') ? v.captcha_accent : '';
            C.logo = pick('captcha_logo', pick('logo_dark', '/nexora/logo.png'));
            C.bgImage = pick('captcha_bg_image', '/nexora/auth-bg.webp');
            C.site = pick('site_name', C.site);
            if (typeof v.site_name === 'string') C.brandText = v.site_name.trim();
            C.footer = v.captcha_footer !== '0';
            C.texts.title = pick('captcha_title', 'Checking that you are human');
            C.texts.text = pick('captcha_text', 'This keeps {site} safe from bots and attacks. It only takes a second.');
            C.texts.check = pick('captcha_check', 'I am not a robot');
            C.texts.image = pick('captcha_image_text', 'Select every {shape}');
            C.texts.success = pick('captcha_success', 'Verified! Taking you there…');
            C.texts.blockedTitle = pick('captcha_blocked_title', 'Access blocked');
            C.texts.blockedText = pick('captcha_blocked_text', 'Too many failed checks from your network. Try again in {minutes} minutes.');
            if (e.data.show === 'blocked') { C.mode = 'blocked'; C.blockedMinutes = 30; } else C.mode = 'preview';
            busy = false;
            render();
        });
        try { window.parent.postMessage({ type: 'nx-captcha-ready' }, window.location.origin); } catch (err) { /* not in the editor */ }
    } else if (ch && C.mode === 'check') {
        startPow(ch);
    }

    render();
    window.addEventListener('nexora:lang', render);
})();
