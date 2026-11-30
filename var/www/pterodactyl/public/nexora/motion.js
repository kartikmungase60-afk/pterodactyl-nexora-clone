/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:27ffb9bfea
 */
/*
 * Nexora - Animations runtime (1.8.38, Theme Editor -> Animations).
 *
 * Most animations are plain CSS (built by NexoraMotion.php). This small file only does what CSS can not:
 *   - ripple / bounce / jelly when a button is clicked,
 *   - the 3D tilt of cards that follows the mouse,
 *   - custom rules that play on click or when the element is scrolled into view,
 *   - background effects (snow, embers, stars, bubbles, confetti, leaves) on one light canvas.
 * Config: window.NexoraConfig.motion (panel) or window.NexoraMotion (website). Nothing to do: nothing runs.
 */
(function () {
    'use strict';
    var cfg = window.NexoraMotion || (window.NexoraConfig && window.NexoraConfig.motion) || null;
    if (!cfg) return;
    var d = document, root = d.documentElement;
    var reduce = cfg.reduced !== false && window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return;
    root.classList.add('nxa-js');

    function closest(el, sel) {
        if (!sel || !el || !el.closest) return null;
        try { return el.closest(sel); } catch (e) { return null; }
    }

    /* ---------------------------------------------------------------- click effects */
    if (cfg.press && cfg.press.sel) {
        d.addEventListener('pointerdown', function (e) {
            if (e.button !== 0) return;
            var el = closest(e.target, cfg.press.sel);
            if (!el || el.disabled) return;
            if (cfg.press.type === 'ripple') {
                var r = el.getBoundingClientRect();
                var size = Math.max(r.width, r.height) * 2.2;
                var dot = d.createElement('span');
                dot.className = 'nxa-ripple';
                dot.style.width = dot.style.height = size + 'px';
                dot.style.left = (e.clientX - r.left) + 'px';
                dot.style.top = (e.clientY - r.top) + 'px';
                // The wave stays inside the button while it runs; the button gets its own style back afterwards.
                var host = getComputedStyle(el).position === 'static', prev = el.style.overflow;
                if (host) el.classList.add('nxa-ripple-host'); else el.style.overflow = 'hidden';
                el.appendChild(dot);
                setTimeout(function () {
                    dot.remove();
                    if (el.querySelector('.nxa-ripple')) return;
                    if (host) el.classList.remove('nxa-ripple-host'); else el.style.overflow = prev;
                }, 1300);
            } else {
                var cls = cfg.press.type === 'jelly' ? 'nxa-press-jelly' : 'nxa-press-bounce';
                el.classList.remove(cls);
                void el.offsetWidth; // restart the animation
                el.classList.add(cls);
                el.addEventListener('animationend', function done() { el.classList.remove(cls); el.removeEventListener('animationend', done); });
            }
        }, { passive: true });
    }

    /* ---------------------------------------------------------------- 3D tilt */
    if (cfg.tilt && window.matchMedia && matchMedia('(hover: hover)').matches) {
        var tiltEl = null, raf = 0, px = 0, py = 0;
        var paint = function () {
            raf = 0;
            if (!tiltEl) return;
            var r = tiltEl.getBoundingClientRect();
            var x = (px - r.left) / r.width - 0.5, y = (py - r.top) / r.height - 0.5;
            tiltEl.style.setProperty('--nxa-rx', (-y * 7).toFixed(2) + 'deg');
            tiltEl.style.setProperty('--nxa-ry', (x * 9).toFixed(2) + 'deg');
        };
        var reset = function (el) { if (el) { el.style.removeProperty('--nxa-rx'); el.style.removeProperty('--nxa-ry'); } };
        d.addEventListener('pointermove', function (e) {
            var el = closest(e.target, cfg.tilt);
            if (el !== tiltEl) { reset(tiltEl); tiltEl = el; }
            if (!el) return;
            px = e.clientX; py = e.clientY;
            if (!raf) raf = requestAnimationFrame(paint);
        }, { passive: true });
        d.addEventListener('pointerleave', function () { reset(tiltEl); tiltEl = null; }, true);
    }

    /* ---------------------------------------------------------------- custom rules */
    var rules = cfg.rules || [];
    var clickRules = rules.filter(function (r) { return r.on === 'click'; });
    var scrollRules = rules.filter(function (r) { return r.on === 'scroll'; });
    if (clickRules.length) {
        d.addEventListener('click', function (e) {
            clickRules.forEach(function (r) {
                var el = closest(e.target, r.sel);
                if (!el) return;
                el.classList.remove('nxa-clicked');
                void el.offsetWidth;
                el.classList.add('nxa-clicked');
                el.addEventListener('animationend', function done() { el.classList.remove('nxa-clicked'); el.removeEventListener('animationend', done); });
            });
        }, true);
    }
    if (scrollRules.length) {
        if (!('IntersectionObserver' in window)) {
            root.classList.remove('nxa-js');
        } else {
            var io = new IntersectionObserver(function (entries) {
                entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('nxa-seen'); io.unobserve(en.target); } });
            }, { rootMargin: '0px 0px -6% 0px', threshold: 0.05 });
            var seen = typeof WeakSet === 'function' ? new WeakSet() : null;
            var scan = function () {
                scrollRules.forEach(function (r) {
                    var list;
                    try { list = d.querySelectorAll(r.sel); } catch (e) { return; }
                    for (var i = 0; i < list.length; i++) {
                        if (seen && seen.has(list[i])) continue;
                        if (seen) seen.add(list[i]);
                        io.observe(list[i]);
                    }
                });
            };
            var pending = 0;
            var later = function () { if (!pending) pending = setTimeout(function () { pending = 0; scan(); }, 120); };
            if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', scan); else scan();
            // The panel draws its pages later (single page app): look again when the page changes.
            if ('MutationObserver' in window) new MutationObserver(later).observe(d.documentElement, { childList: true, subtree: true });
        }
    }

    /* ---------------------------------------------------------------- background effects */
    if (cfg.fx && cfg.fx.type) {
        var start = function () {
            var cv = d.createElement('canvas');
            cv.className = 'nxa-fx';
            cv.setAttribute('aria-hidden', 'true');
            d.body.appendChild(cv);
            var ctx = cv.getContext('2d');
            if (!ctx) return;
            var type = cfg.fx.type, dpr = Math.min(2, window.devicePixelRatio || 1), W = 0, H = 0;
            var speed = (cfg.fx.speed || 100) / 100;
            var parts = [], running = true, last = 0;
            var styles = getComputedStyle(root);
            var primary = (styles.getPropertyValue('--primary') || '#7c5cff').trim() || '#7c5cff';
            var accent = (styles.getPropertyValue('--accent') || '#22d3ee').trim() || '#22d3ee';
            var confetti = [primary, accent, '#facc15', '#f472b6', '#4ade80', '#60a5fa'];
            var leaves = ['#d97706', '#b45309', '#ea580c', '#ca8a04', '#9a3412'];
            var resize = function () {
                W = window.innerWidth; H = window.innerHeight;
                cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
                ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            };
            var count = function () { return Math.round((cfg.fx.amount || 40) / 100 * Math.min(160, (W * H) / 9000)); };
            var make = function (fresh) {
                var p = { x: Math.random() * W, y: fresh ? Math.random() * H : -20, s: 0, vx: 0, vy: 0, r: 0, a: 1, rot: Math.random() * 6.28, vr: 0, c: '#fff', t: Math.random() * 6.28 };
                if (type === 'snow') { p.s = 1 + Math.random() * 2.6; p.vy = (0.35 + Math.random() * 0.8); p.vx = 0; p.a = 0.45 + Math.random() * 0.5; }
                else if (type === 'embers') { p.y = fresh ? Math.random() * H : H + 10; p.s = 0.8 + Math.random() * 2; p.vy = -(0.4 + Math.random() * 1.1); p.a = 0.5 + Math.random() * 0.5; p.c = Math.random() < 0.5 ? '#f97316' : '#fbbf24'; }
                else if (type === 'stars') { p.y = Math.random() * H; p.s = 0.6 + Math.random() * 1.6; p.a = Math.random(); p.vr = 0.01 + Math.random() * 0.03; }
                else if (type === 'bubbles') { p.y = fresh ? Math.random() * H : H + 20; p.s = 3 + Math.random() * 9; p.vy = -(0.3 + Math.random() * 0.7); p.a = 0.18 + Math.random() * 0.25; p.c = Math.random() < 0.5 ? primary : accent; }
                else if (type === 'confetti') { p.s = 3 + Math.random() * 4; p.vy = 0.7 + Math.random() * 1.2; p.vr = (Math.random() - 0.5) * 0.2; p.c = confetti[(Math.random() * confetti.length) | 0]; p.a = 0.85; }
                else if (type === 'leaves') { p.s = 5 + Math.random() * 6; p.vy = 0.5 + Math.random() * 0.8; p.vr = (Math.random() - 0.5) * 0.06; p.c = leaves[(Math.random() * leaves.length) | 0]; p.a = 0.8; }
                return p;
            };
            var fill = function () {
                var n = count();
                while (parts.length < n) parts.push(make(true));
                if (parts.length > n) parts.length = n;
            };
            var draw = function (p) {
                ctx.globalAlpha = Math.max(0, Math.min(1, p.a));
                if (type === 'confetti') {
                    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); ctx.restore();
                } else if (type === 'leaves') {
                    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.c;
                    ctx.beginPath(); ctx.ellipse(0, 0, p.s, p.s / 2.2, 0, 0, 6.283); ctx.fill(); ctx.restore();
                } else if (type === 'bubbles') {
                    ctx.strokeStyle = p.c; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, 6.283); ctx.stroke();
                } else {
                    ctx.fillStyle = type === 'embers' ? p.c : '#ffffff';
                    ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, 6.283); ctx.fill();
                }
            };
            var step = function (ts) {
                if (!running) return;
                var dt = last ? Math.min(3, (ts - last) / 16.7) : 1;
                last = ts;
                ctx.clearRect(0, 0, W, H);
                for (var i = 0; i < parts.length; i++) {
                    var p = parts[i];
                    p.t += 0.02 * dt;
                    if (type === 'stars') {
                        p.rot += p.vr * dt; p.a = 0.25 + Math.abs(Math.sin(p.rot)) * 0.75;
                    } else {
                        p.x += (p.vx + Math.sin(p.t) * (type === 'snow' ? 0.35 : type === 'leaves' ? 0.9 : 0.25)) * dt * speed;
                        p.y += p.vy * dt * speed;
                        p.rot += p.vr * dt;
                        if (type === 'embers') p.a -= 0.0012 * dt;
                        var out = p.vy > 0 ? p.y > H + 20 : p.y < -20 || p.a <= 0;
                        if (out || p.x < -30 || p.x > W + 30) parts[i] = make(false);
                    }
                    draw(parts[i]);
                }
                ctx.globalAlpha = 1;
                requestAnimationFrame(step);
            };
            resize(); fill();
            window.addEventListener('resize', function () { resize(); fill(); });
            d.addEventListener('visibilitychange', function () {
                running = !d.hidden;
                if (running) { last = 0; requestAnimationFrame(step); }
            });
            requestAnimationFrame(step);
        };
        if (d.body) start(); else d.addEventListener('DOMContentLoaded', start);
    }
})();
