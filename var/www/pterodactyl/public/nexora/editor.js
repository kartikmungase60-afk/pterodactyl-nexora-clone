/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:24b79d2824
 */
(function () {
    'use strict';

    var E = window.NEXORA_EDITOR;
    var csrf = document.querySelector('meta[name="csrf-token"]').getAttribute('content');
    var state = { values: Object.assign({}, E.values), section: E.sections[0].id, query: '', dirty: false };
    // /nexora/editor?section=<id> opens that section.
    try {
        var nxQs = new URLSearchParams(location.search);
        var nxSec = nxQs.get('section');
        if (nxSec && E.sections.some(function (s) { return s.id === nxSec; })) state.section = nxSec;
    } catch (e) { /* old browsers: start on the first section */ }
    // "Unsaved changes" marker on the Save button and in the tab title, so it is always clear.
    (function () {
        var flag = false;
        Object.defineProperty(state, 'dirty', {
            get: function () { return flag; },
            set: function (v) {
                flag = !!v;
                var btn = document.getElementById('btn-save');
                if (btn) btn.classList.toggle('is-dirty', flag);
                document.title = (flag ? '\u25CF ' : '') + 'Nexora Theme Editor';
            }
        });
    })();
    Object.keys(E.eggImages || {}).forEach(function (id) {
        state.values['egg_image.' + id] = E.eggImages[id];
    });
    Object.keys(E.eggLogos || {}).forEach(function (id) {
        state.values['egg_logo.' + id] = E.eggLogos[id];
    });
    Object.keys(E.eggKinds || {}).forEach(function (id) {
        state.values['egg_kind.' + id] = E.eggKinds[id];
    });

    var ICONS = {
        shield: '<path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
        motion: '<path d="M4 12c2-6 6-6 8 0s6 6 8 0"/><path d="M4 18c2-3 4-3 6 0"/><circle cx="18" cy="6" r="2"/>',
        gem: '<path d="M6 3h12l4 6-10 12L2 9z"/><path d="M2 9h20"/><path d="m12 21-4-12 4-6 4 6z"/>',
        help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.2a2.6 2.6 0 0 1 5 .9c0 1.7-2.5 2.2-2.5 3.9"/><path d="M12 17h.01"/>',
        settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
        palette: '<path d="M12 22a10 10 0 1 1 10-10c0 3-2 4-4 4h-2a2 2 0 0 0-1.5 3.3A1.8 1.8 0 0 1 12 22z"/><circle cx="7.5" cy="11" r="1"/><circle cx="12" cy="7" r="1"/><circle cx="16.5" cy="11" r="1"/>',
        bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
        megaphone: '<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
        search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
        chart: '<path d="M3 3v18h18"/><path d="m7 15 4-5 4 3 5-7"/>',
        image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
        sidebar: '<rect x="3" y="3" width="18" height="18" rx="2.5"/><path d="M9 3v18"/><path d="M5.5 7.5h1M5.5 11h1M5.5 14.5h1"/>',
        layout: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
        key: '<circle cx="8" cy="15" r="4"/><path d="M10.8 12.2 20 3"/><path d="m16 7 3 3"/><path d="m14 9 2 2"/>',
        egg: '<path d="M12 2C8 2 4 9 4 14a8 8 0 0 0 16 0c0-5-4-12-8-12z"/>',
        target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
        code: '<path d="m16 18 6-6-6-6"/><path d="m8 6-6 6 6 6"/>',
        brand: '<path d="M12 2l2.4 4.9 5.4.8-3.9 3.8.9 5.4L12 14.4 7.2 16.9l.9-5.4L4.2 7.7l5.4-.8z"/><path d="M5 21h14"/>',
        puzzle: '<path d="M19.4 14.6a2 2 0 1 0-2.8-2.8l-.9-.9 1.6-1.6a2 2 0 0 0 0-2.8l-.8-.8-1.6 1.6a2 2 0 1 1-2.8-2.8L13.7 3l-.8-.8a2 2 0 0 0-2.8 0L3 9.3l1.6 1.6a2 2 0 1 1 2.8 2.8L5.8 15.3 8.7 18.2l1.6-1.6a2 2 0 1 1 2.8 2.8l-1.6 1.6.8.8a2 2 0 0 0 2.8 0l4.3-4.3z"/>',
        home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
        plugin: '<path d="M12 22v-5"/><path d="M9 8V2"/><path d="M15 8V2"/><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/>',
        back: '<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>',
        wand: '<path d="m14.5 6.5 3 3"/><path d="M3.5 20.5 16 8"/><path d="M19 2.5v3M17.5 4h3"/><path d="M8 3v2M7 4h2"/><path d="M20 12.5v2.5M18.75 13.75h2.5"/>',
        send: '<path d="M4.5 12h11"/><path d="m11 6 6 6-6 6"/>',
        sparkles: '<path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9z"/><path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z"/><path d="M5 2.5l.6 1.4L7 4.5l-1.4.6L5 6.5l-.6-1.4L3 4.5l1.4-.6z"/>',
        undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
        redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
        download: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
        upload: '<path d="M12 21V9"/><path d="m7 14 5-5 5 5"/><path d="M5 3h14"/>',
        reset: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
        moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
        sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
        loader: '<path d="M12 2v4"/><path d="m16.2 7.8 2.9-2.9"/><path d="M18 12h4"/><path d="m16.2 16.2 2.9 2.9"/><path d="M12 18v4"/><path d="m4.9 19.1 2.9-2.9"/><path d="M2 12h4"/><path d="m4.9 4.9 2.9 2.9"/>',
        alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5"/><path d="M12 16.5h.01"/>',
        external: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
        lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
        play: '<path d="M7 4.5v15l12-7.5z"/>',
        terminal: '<rect x="2.5" y="4" width="19" height="16" rx="2.5"/><path d="m7 9 3 3-3 3"/><path d="M13 15h4"/>',
        close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
        globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18z"/>'
    };
    var RAIL_LABELS = { ai: 'AI', studio: 'Studio', brand: 'Brand', theme: 'Colours', layout: 'Layout', sidebar: 'Sidebar', server: 'Server', background: 'Backdrop', look: 'Cards', announce: 'News', seo: 'SEO', dashboard: 'Home', auth: 'Sign in', homepage: 'Website', addons: 'Addons', eggs: 'Eggs', css: 'CSS', preloader: 'Loader', errors: 'Errors', console: 'Console', animations: 'Motion', help: 'Help' };
    // Rail groups (1.28): the sections in the order people usually work through them.
    var RAIL_GROUPS = [
        { label: '', ids: ['studio', 'ai'] },
        { label: 'Design', ids: ['brand', 'theme', 'background', 'look', 'animations', 'preloader'] },
        { label: 'Pages', ids: ['layout', 'sidebar', 'dashboard', 'homepage', 'server', 'console', 'auth', 'errors', 'announce'] },
        { label: 'Extras', ids: ['addons', 'eggs'] },
        { label: 'Advanced', ids: ['seo', 'css'] },
        { label: 'Help', ids: ['help'] }
    ];
    // Demo account in the editor (Admin → Users → Demo Account): only the look, never secrets or addons.
    var DEMO = E.demo || null;
    var DEMO_KEYS = {};
    if (DEMO) (DEMO.allowed || []).forEach(function (k) { DEMO_KEYS[k] = true; });
    function demoLocked(key) { return !!DEMO && !!key && !DEMO_KEYS[key]; }
    function visibleSections() {
        // 1.8.20: a section can need an addon (Home Page needs the All-in-One Website): it shows once that is switched on.
        return E.sections.filter(function (s) {
            if (s.requires && (typeof state === 'undefined' || !state.values || state.values[s.requires] !== '1')) return false;
            return !DEMO || (DEMO.sections || []).indexOf(s.id) !== -1;
        });
    }

    function svg(name) {
        return '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + (ICONS[name] || ICONS.settings) + '</svg>';
    }

    /* In-editor confirm dialog (replaces the browser's confirm()). */
    function ask(opts, onYes) {
        var wrap = h('div', { class: 'edlg-wrap' });
        var yes = h('button', { type: 'button', class: 'btn ' + (opts.danger ? 'dangerfill' : 'primary'), text: opts.confirm || 'Confirm' });
        var no = h('button', { type: 'button', class: 'btn', text: 'Cancel' });
        var box = h('div', { class: 'edlg' + (opts.danger ? ' is-danger' : ''), role: 'alertdialog', 'aria-modal': 'true' },
            h('div', { class: 'edlg-head' },
                h('span', { class: 'edlg-icon', html: '<i class="fa-solid fa-' + (opts.icon || (opts.danger ? 'triangle-exclamation' : 'circle-question')) + '"></i>' }),
                h('div', {}, h('strong', { text: opts.title }), opts.text ? h('p', { text: opts.text }) : null)
            ),
            h('div', { class: 'edlg-foot' }, no, yes)
        );
        wrap.appendChild(box);
        function close() { document.removeEventListener('keydown', key, true); wrap.classList.add('out'); setTimeout(function () { wrap.remove(); }, 130); }
        function key(e) { if (e.key === 'Escape') { e.preventDefault(); close(); } }
        no.addEventListener('click', close);
        yes.addEventListener('click', function () { close(); onYes(); });
        wrap.addEventListener('mousedown', function (e) { if (e.target === wrap) close(); });
        document.addEventListener('keydown', key, true);
        document.body.appendChild(wrap);
        setTimeout(function () { yes.focus(); }, 20);
    }

    function h(tag, attrs) {
        var el = document.createElement(tag);
        attrs = attrs || {};
        Object.keys(attrs).forEach(function (k) {
            if (k === 'class') el.className = attrs[k];
            else if (k === 'html') el.innerHTML = attrs[k];
            else if (k === 'text') el.textContent = attrs[k];
            else if (k.indexOf('on') === 0) el.addEventListener(k.slice(2), attrs[k]);
            else if (attrs[k] !== false && attrs[k] !== null && attrs[k] !== undefined) el.setAttribute(k, attrs[k]);
        });
        for (var i = 2; i < arguments.length; i++) {
            var c = arguments[i];
            if (c === null || c === undefined || c === false) continue;
            el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
        }
        return el;
    }

    function toast(message, isError) {
        var t = document.getElementById('toast');
        t.textContent = message;
        t.className = 'show' + (isError ? ' error' : '');
        clearTimeout(toast.timer);
        toast.timer = setTimeout(function () { t.className = ''; }, 3200);
    }

    function api(path, body, isForm) {
        var headers = { 'X-CSRF-TOKEN': csrf, 'Accept': 'application/json', 'X-Requested-With': 'XMLHttpRequest' };
        if (!isForm) headers['Content-Type'] = 'application/json';
        return fetch(path, { method: 'POST', headers: headers, body: isForm ? body : JSON.stringify(body), credentials: 'same-origin' })
            .then(function (r) {
                return r.json().catch(function () { return {}; }).then(function (data) {
                    if (!r.ok) {
                        var msg = (data.errors && data.errors[0] && data.errors[0].detail) || data.message || ('Request failed (' + r.status + ')');
                        throw new Error(msg);
                    }
                    return data;
                });
            });
    }

    /* ---------------------------------------------------------------- state */

    var FONT_FAMILY = { jakarta: "'Plus Jakarta Sans'", inter: "'Inter'", outfit: "'Outfit'", manrope: "'Manrope'", lexend: "'Lexend'", default: "'IBM Plex Sans', system-ui", system: 'system-ui, -apple-system, Segoe UI, sans-serif', mono: 'ui-monospace, Menlo, Consolas, monospace' };
    var PILL_ICONS = {
        'toast_position:top-right': '<i class="pos tr"></i>', 'toast_position:top-center': '<i class="pos tc"></i>', 'toast_position:bottom-right': '<i class="pos br"></i>',
        'toast_position:bottom-center': '<i class="pos bc"></i>', 'toast_position:top-left': '<i class="pos tl"></i>', 'toast_position:bottom-left': '<i class="pos bl"></i>',
        'default_mode:dark': '\u263E', 'default_mode:light': '\u2600', 'default_mode:system': '\u25D0'
    };
    var watchers = [];
    function set(key, value) {
        if (demoLocked(key)) return;
        state.values[key] = value;
        state.dirty = true;
        schedulePreview();
        clearTimeout(set.t);
        set.t = setTimeout(paintSave, 120);
        watchers.forEach(function (w) { try { w(key); } catch (e) { /* ignore */ } });
        if (/^brand_|^site_name$|^color_(primary|accent)$|^font$/.test(key)) refreshBrandLive();
        if (/^search_|^topbar_(search|style|bg)$|^color_primary$/.test(key)) refreshSearchPreview();
    }

    var previewTimer = null;
    function schedulePreview() {
        clearTimeout(previewTimer);
        previewTimer = setTimeout(updatePreview, 250);
        scheduleHistory();
        paintAccent();
    }

    /* ------------------------------------------------------- undo / redo */

    // Every change ends up in schedulePreview(), so the history hooks in there: quick edits
    // (typing, dragging a slider) are grouped into one step.
    var history = { past: [], future: [], last: JSON.stringify(state.values), saved: JSON.stringify(state.values), timer: null };
    function scheduleHistory() {
        clearTimeout(history.timer);
        history.timer = setTimeout(commitHistory, 450);
    }
    function commitHistory() {
        clearTimeout(history.timer);
        var now = JSON.stringify(state.values);
        if (now === history.last) return;
        history.past.push(history.last);
        if (history.past.length > 80) history.past.shift();
        history.last = now;
        history.future = [];
        paintHistory();
    }
    function travel(from, to) {
        commitHistory();
        if (!from.length) return;
        to.push(history.last);
        history.last = from.pop();
        // My Presets are stored on their own, undo never brings back an old list.
        var keep = state.values.custom_presets;
        state.values = JSON.parse(history.last);
        state.values.custom_presets = keep;
        state.dirty = history.last !== history.saved;
        clearTimeout(previewTimer);
        previewTimer = setTimeout(updatePreview, 120);
        paintAccent();
        paintHistory();
        render();
    }
    function undo() { travel(history.past, history.future); paintSave(); toast('Undone'); }
    function redo() { travel(history.future, history.past); paintSave(); toast('Redone'); }
    function paintHistory() {
        var u = document.getElementById('btn-undo'), r = document.getElementById('btn-redo');
        if (u) u.disabled = !history.past.length;
        if (r) r.disabled = !history.future.length;
    }

    /* The editor itself wears the theme's primary colour (kept bright enough to read). */
    function paintAccent() {
        var c = state.values.color_primary;
        if (!/^#[0-9a-f]{6}$/i.test(c || '')) return;
        // Visible on the dark editor, and white button text stays readable on it.
        var hsl = hexToHsl(c);
        if (hsl[1] < 0.15) hsl[1] = 0.1;
        hsl[2] = Math.max(0.44, Math.min(0.64, hsl[2]));
        var out = hslToHex(hsl[0], hsl[1], hsl[2]);
        for (var i = 0; i < 12 && contrast('#ffffff', out) < 3 && hsl[2] > 0.34; i++) { hsl[2] -= 0.02; out = hslToHex(hsl[0], hsl[1], hsl[2]); }
        document.documentElement.style.setProperty('--ed-accent', out);
    }

    /* ------------------------------------------------------- colour maths */

    function hexToRgb(hex) {
        var n = parseInt(String(hex).replace('#', ''), 16);
        return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }
    function rgbToHex(r, g, b) {
        return '#' + [r, g, b].map(function (x) { var v = Math.max(0, Math.min(255, Math.round(x))).toString(16); return v.length === 1 ? '0' + v : v; }).join('');
    }
    function hexToHsl(hex) {
        var c = hexToRgb(hex).map(function (x) { return x / 255; });
        var max = Math.max(c[0], c[1], c[2]), min = Math.min(c[0], c[1], c[2]), l = (max + min) / 2, hh = 0, ss = 0;
        if (max !== min) {
            var d = max - min;
            ss = l > 0.5 ? d / (2 - max - min) : d / (max + min);
            if (max === c[0]) hh = (c[1] - c[2]) / d + (c[1] < c[2] ? 6 : 0);
            else if (max === c[1]) hh = (c[2] - c[0]) / d + 2;
            else hh = (c[0] - c[1]) / d + 4;
            hh *= 60;
        }
        return [hh, ss, l];
    }
    function hslToHex(hh, ss, l) {
        hh = ((hh % 360) + 360) % 360; ss = Math.max(0, Math.min(1, ss)); l = Math.max(0, Math.min(1, l));
        var k = function (n) { return (n + hh / 30) % 12; };
        var a = ss * Math.min(l, 1 - l);
        var f = function (n) { return l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))); };
        return rgbToHex(f(0) * 255, f(8) * 255, f(4) * 255);
    }
    function luminance(hex) {
        var c = hexToRgb(hex).map(function (x) { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
        return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    }
    function contrast(a, b) {
        var x = luminance(a), y = luminance(b);
        return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
    }

    // Live preview: colours are swapped in place, every other setting (layout, cards,
    // announcements, notifications...) reloads the preview with the unsaved settings.
    var lastConfig = null;
    var configTimer = null;
    var PREVIEW_KEY = 'nexora:preview-config';
    try { sessionStorage.removeItem(PREVIEW_KEY); } catch (e) { /* ignore */ }

    var previewSeq = 0;
    function updatePreview() {
        if (previewMode === 'auth') { renderAuthPreview(); return; }
        if (previewMode === 'captcha') { capSend(); return; }
        var seq = ++previewSeq;
        api('/nexora/api/css', { values: state.values }).then(function (data) {
            if (seq !== previewSeq) return; // a newer change is already on its way
            // 1.8.38: the Animation Studio stage takes the same answer.
            if (ANIM.stage && ANIM.stage.isConnected) animTake(data);
            var doc = document.getElementById('frame').contentDocument;
            if (doc && doc.head) {
                var style = doc.getElementById('nexora-vars');
                if (!style) {
                    style = doc.createElement('style');
                    style.id = 'nexora-vars';
                    doc.head.appendChild(style);
                }
                style.textContent = data.css;
            }
            if (!data.config) return;
            var json = JSON.stringify(data.config);
            if (lastConfig === null) { lastConfig = json; return; }
            if (json === lastConfig) return;
            lastConfig = json;
            clearTimeout(configTimer);
            configTimer = setTimeout(function () {
                try { sessionStorage.setItem(PREVIEW_KEY, json); } catch (e) { return; }
                showPreviewBusy();
                try { document.getElementById('frame').contentWindow.location.reload(); } catch (e) { /* ignore */ }
            }, 450);
        }).catch(function () { /* preview is best-effort */ });
    }

    function showPreviewBusy() {
        var wrap = document.getElementById('frame').parentNode;
        wrap.classList.add('is-reloading');
        clearTimeout(showPreviewBusy.t);
        showPreviewBusy.t = setTimeout(function () { wrap.classList.remove('is-reloading'); }, 4000);
    }

    /** The page the preview shows for a section (only changed when it is somewhere else). */
    function previewPathFor(section) {
        var srv = E.previewServer ? '/server/' + E.previewServer : '';
        var map = { dashboard: '/', adminarea: DEMO ? '' : '/panel', homepage: '/home?nx-preview=1', server: srv ? srv + '/overview' : '', console: srv, layout: '', look: '', announce: '', errors: '/nexora-preview/this-page-does-not-exist' };
        if (pageMode !== 'auto') return '';
        return map[section] || '';
    }

    function goPreview(path) {
        if (!path || previewMode !== 'panel') return;
        paintPagePick();
        var frameEl = document.getElementById('frame');
        try {
            if (frameEl.contentWindow.location.pathname === path) return;
            showPreviewBusy();
            frameEl.contentWindow.location.href = path;
        } catch (e) { frameEl.src = path; }
    }

    /* 1.8.7: one click sign in styles - layout, form, inputs, button, glow and alignment together. */
    var AUTH_PRESETS = [
        { id: 'gaming', name: 'Gaming', text: 'Image beside the form, gradient button, soft glow.', art: 'split',
          v: { auth_layout: 'split', auth_radius: '24', auth_field_radius: '14', auth_title_size: '32', auth_background: 'image', auth_form_style: 'clean', auth_input_style: 'soft', auth_button_style: 'gradient', auth_align: 'left', auth_glow: '1', auth_button_glow: '1', auth_card_glow: '0' } },
        { id: 'studio', name: 'Studio', text: 'Solid side panel, outline inputs, no glow.', art: 'panel',
          v: { auth_layout: 'panel', auth_radius: '24', auth_field_radius: '14', auth_title_size: '32', auth_background: 'image', auth_form_style: 'clean', auth_input_style: 'outline', auth_button_style: 'solid', auth_align: 'left', auth_glow: '0' } },
        { id: 'glass', name: 'Glass', text: 'Frosted card over the full image, pill button.', art: 'glass',
          v: { auth_layout: 'glass', auth_radius: '24', auth_field_radius: '14', auth_title_size: '32', auth_background: 'image', auth_form_style: 'glass', auth_input_style: 'filled', auth_button_style: 'pill', auth_align: 'left', auth_glow: '0' } },
        { id: 'banner', name: 'Banner', text: 'Image on top, centered card below.', art: 'banner',
          v: { auth_layout: 'banner', auth_radius: '24', auth_field_radius: '14', auth_title_size: '32', auth_background: 'image', auth_form_style: 'card', auth_input_style: 'soft', auth_button_style: 'pill', auth_align: 'center', auth_glow: '0' } },
        { id: 'clean', name: 'Clean', text: 'Form only, underline inputs, centered.', art: 'minimal',
          v: { auth_layout: 'minimal', auth_radius: '24', auth_field_radius: '14', auth_title_size: '32', auth_background: 'none', auth_form_style: 'clean', auth_input_style: 'underline', auth_button_style: 'solid', auth_align: 'center', auth_glow: '0' } },
        { id: 'stage', name: 'Stage', text: 'Card centered over the image.', art: 'center',
          v: { auth_layout: 'center', auth_radius: '24', auth_field_radius: '14', auth_title_size: '32', auth_background: 'image', auth_form_style: 'glass', auth_input_style: 'soft', auth_button_style: 'solid', auth_align: 'center', auth_glow: '1', auth_glow_position: 'behind' } },
        /* 1.8.19: professional looks without glow */
        { id: 'spotlight', name: 'Spotlight', text: 'Full image, big headline, solid card on the right.', art: 'spotlight',
          v: { auth_layout: 'spotlight', auth_background: 'image', auth_form_style: 'card', auth_input_style: 'filled', auth_button_style: 'solid', auth_align: 'left', auth_glow: '0', auth_radius: '20', auth_field_radius: '12', auth_title_size: '32' } },
        { id: 'frame', name: 'Frame', text: 'The image in a rounded frame, card on its left.', art: 'frame',
          v: { auth_layout: 'frame', auth_background: 'image', auth_form_style: 'card', auth_input_style: 'soft', auth_button_style: 'solid', auth_align: 'left', auth_glow: '0', auth_radius: '22', auth_gap: '16', auth_field_radius: '14', auth_title_size: '32' } },
        { id: 'hero', name: 'Hero', text: 'Tall image with a centred headline, card below.', art: 'hero',
          v: { auth_layout: 'hero', auth_background: 'image', auth_form_style: 'card', auth_input_style: 'outline', auth_button_style: 'pill', auth_align: 'center', auth_glow: '0', auth_radius: '24', auth_field_radius: '14', auth_title_size: '30' } },
        { id: 'duo', name: 'Duo', text: 'One centred box: image card and form.', art: 'duo',
          v: { auth_layout: 'duo', auth_background: 'image', auth_form_style: 'clean', auth_input_style: 'filled', auth_button_style: 'solid', auth_align: 'left', auth_glow: '0', auth_radius: '22', auth_field_radius: '12', auth_title_size: '30' } },
        { id: 'brutal', name: 'Brutal', text: 'Sharp corners, heavy title, outline fields.', art: 'panel',
          v: { auth_layout: 'panel', auth_background: 'image', auth_form_style: 'clean', auth_input_style: 'outline', auth_button_style: 'solid', auth_align: 'left', auth_glow: '0', auth_radius: '0', auth_field_radius: '0', auth_title_size: '42' } },
        { id: 'corporate', name: 'Corporate', text: 'Calm split, underline fields, clean and serious.', art: 'split',
          v: { auth_layout: 'split', auth_background: 'image', auth_form_style: 'clean', auth_input_style: 'underline', auth_button_style: 'solid', auth_align: 'left', auth_glow: '0', auth_radius: '12', auth_field_radius: '8', auth_title_size: '30' } },
        { id: 'esports', name: 'Esports', text: 'Full image, gradient pill button, bold title.', art: 'spotlight',
          v: { auth_layout: 'spotlight', auth_background: 'image', auth_form_style: 'card', auth_input_style: 'filled', auth_button_style: 'gradient', auth_align: 'left', auth_glow: '0', auth_radius: '18', auth_field_radius: '26', auth_title_size: '38' } },
        { id: 'boxed', name: 'Boxed', text: 'Duo box on a plain page, no image glow.', art: 'duo',
          v: { auth_layout: 'duo', auth_background: 'gradient', auth_form_style: 'clean', auth_input_style: 'soft', auth_button_style: 'pill', auth_align: 'center', auth_glow: '0', auth_radius: '28', auth_field_radius: '14', auth_title_size: '30' } }
    ];
    function authPresets(field) {
        var v = state.values;
        var grid = h('div', { class: 'qs-grid' });
        AUTH_PRESETS.forEach(function (p) {
            var on = Object.keys(p.v).every(function (k) { return String(v[k]) === p.v[k]; });
            grid.appendChild(h('button', {
                type: 'button', class: 'qs-card' + (on ? ' active' : ''), title: p.text,
                onclick: function () {
                    Object.keys(p.v).forEach(function (k) { set(k, p.v[k]); });
                    render();
                    toast(p.name + ' style applied. Fine-tune it below, then save.');
                }
            }, h('span', { class: 'choice-art', html: miniPreview('auth_layout', p.art) }), h('strong', { text: p.name }), h('small', { text: p.text })));
        });
        return h('div', { class: 'field qs' }, field.label ? h('label', { text: field.label }) : null, grid,
            h('p', { class: 'help', text: 'Sets layout, form, inputs, button, corners, title size and glow at once. Images, texts and colours stay as they are.' }));
    }

    /* 1.8.14: Console layout presets - the whole console page in one click (banner, cards, charts, window).
       "Layouts" only move and shape things; "Full looks" also set the colour theme, font and window. */
    var CON_PRESETS = [
        { id: 'nexora', group: 'layout', name: 'Nexora', text: 'Slim header, cards and charts on the left.',
          v: { con_layout: 'classic', con_head_show: '1', con_head_style: 'minimal', con_head_image: '0', con_side: 'left', con_side_width: '270', con_card_style: 'minimal', con_card_icons: '0', con_card_bar: '1', con_charts: '1', con_graph_type: 'chart', con_graph: 'small', con_graph_style: 'same', con_window: 'modern', con_power_pos: 'right', con_power_labels: '1', con_address_style: 'minimal', con_height: 'fill', con_input_style: 'separate' } },
        { id: 'command', group: 'layout', name: 'Command Center', text: 'Big picture banner, stats on the left, large graphs.',
          v: { con_layout: 'classic', con_head_show: '1', con_head_style: 'banner', con_side: 'left', con_side_width: '300', con_card_style: 'boxed', con_card_icons: '1', con_card_bar: '1', con_charts: '1', con_graph_type: 'both', con_graph: 'large', con_graph_style: 'area', con_window: 'modern', con_power_pos: 'right', con_power_labels: '1', con_address_style: 'modern', con_height: 'fill', con_input_style: 'separate' } },
        { id: 'studio', group: 'layout', name: 'Studio', text: 'Compact header, stats on the right, macOS window.',
          v: { con_layout: 'classic', con_head_show: '1', con_head_style: 'compact', con_side: 'right', con_side_width: '260', con_card_style: 'minimal', con_card_icons: '0', con_card_bar: '1', con_charts: '1', con_graph_type: 'chart', con_graph: 'small', con_graph_style: 'line', con_window: 'mac', con_power_pos: 'right', con_power_labels: '0', con_address_style: 'compact', con_height: 'fill', con_input_style: 'inside' } },
        { id: 'overview', group: 'layout', name: 'Dashboard', text: 'Banner on top, a row of ring cards, console below.',
          v: { con_layout: 'classic', con_head_show: '1', con_head_style: 'banner', con_side: 'top', con_card_style: 'boxed', con_card_icons: '1', con_card_bar: '0', con_charts: '1', con_graph_type: 'ring', con_graph: 'small', con_graph_style: 'same', con_window: 'modern', con_power_pos: 'bottom', con_power_labels: '1', con_address_style: 'modern', con_height: 'fill', con_input_style: 'separate' } },
        { id: 'focus', group: 'layout', name: 'Focus', text: 'The console first: numbers only in a row below.',
          v: { con_layout: 'classic', con_head_show: '1', con_head_style: 'minimal', con_head_image: '0', con_side: 'bottom', con_card_style: 'minimal', con_card_icons: '0', con_card_bar: '1', con_charts: '1', con_graph_type: 'chart', con_graph: 'none', con_window: 'minimal', con_power_pos: 'right', con_power_labels: '0', con_address_style: 'compact', con_height: 'fill', con_input_style: 'inside' } },
        { id: 'rings', group: 'layout', name: 'Rings', text: 'Round gauges on the right, picture behind the header.',
          v: { con_layout: 'classic', con_head_show: '1', con_head_style: 'minimal', con_head_image: '1', con_side: 'right', con_side_width: '280', con_card_style: 'boxed', con_card_icons: '1', con_card_bar: '0', con_charts: '1', con_graph_type: 'ring', con_graph: 'small', con_graph_style: 'same', con_window: 'modern', con_power_pos: 'right', con_power_labels: '1', con_address_style: 'minimal', con_height: 'fill', con_input_style: 'separate' } },
        { id: 'wide', group: 'layout', name: 'Wide', text: 'Compact header, graphs in a row on top, tall console.',
          v: { con_layout: 'classic', con_head_show: '1', con_head_style: 'compact', con_side: 'top', con_card_style: 'minimal', con_card_icons: '0', con_card_bar: '1', con_charts: '1', con_graph_type: 'chart', con_graph: 'small', con_graph_style: 'area', con_window: 'modern', con_power_pos: 'right', con_power_labels: '1', con_address_style: 'compact', con_height: 'fill', con_input_style: 'separate' } },
        { id: 'gamer', group: 'layout', name: 'Gamer', text: 'Picture banner, rings and graphs left, aurora address.',
          v: { con_layout: 'classic', con_head_show: '1', con_head_style: 'banner', con_side: 'left', con_side_width: '290', con_card_style: 'boxed', con_card_icons: '1', con_card_bar: '1', con_charts: '1', con_graph_type: 'both', con_graph: 'small', con_graph_style: 'area', con_window: 'modern', con_power_pos: 'bottom', con_power_look: 'gradient', con_power_labels: '1', con_address_style: 'aurora', con_height: 'fill', con_input_style: 'separate' } },
        { id: 'control', group: 'layout', name: 'Control Room', text: 'Header with block buttons, big stat tiles, info card and charts left.',
          v: { con_layout: 'hub', con_hub_charts: 'cpu_mem', con_hub_chart_look: 'cards', con_hub_chart_h: '96', con_hub_order: 'info', con_head_show: '1', con_tile_style: 'watermark', con_tile_image: '1', con_tile_network: '0', con_hub_info: '1', con_head_style: 'minimal', con_head_image: '0', con_head_desc: '1', con_head_id: '1', con_side_width: '270', con_charts: '1', con_window: 'modern', con_power_pos: 'right', con_power_look: 'block', con_power_shape: 'rounded', con_power_labels: '1', con_height: 'fill', con_input_style: 'separate' } },
        { id: 'pulse', group: 'layout', name: 'Pulse', text: 'Sparkline tiles, all four charts stacked left, segmented buttons.',
          v: { con_layout: 'hub', con_hub_charts: 'all', con_hub_chart_look: 'stack', con_hub_chart_h: '70', con_hub_order: 'charts', con_head_show: '1', con_tile_style: 'spark', con_tile_image: '0', con_tile_network: '1', con_hub_info: '1', con_head_style: 'compact', con_head_desc: '1', con_head_id: '0', con_side_width: '260', con_charts: '1', con_graph_style: 'area', con_window: 'mac', con_power_pos: 'right', con_power_look: 'segmented', con_power_labels: '1', con_height: 'fill', con_input_style: 'inside' } },
        { id: 'arena', group: 'layout', name: 'Arena', text: 'Server picture banner, tiles on it, wide console.',
          v: { con_layout: 'stage', con_head_show: '1', con_tile_style: 'watermark', con_tile_image: '0', con_head_style: 'banner', con_head_desc: '1', con_head_id: '1', con_charts: '1', con_window: 'modern', con_power_pos: 'right', con_power_look: 'block', con_power_shape: 'rounded', con_power_labels: '1', con_height: 'fill', con_input_style: 'separate' } },
        { id: 'tournament', group: 'layout', name: 'Tournament', text: 'Picture banner, segmented meters, stripe buttons.',
          v: { con_layout: 'stage', con_head_show: '1', con_tile_style: 'meter', con_tile_image: '1', con_head_style: 'banner', con_head_desc: '1', con_head_id: '0', con_charts: '1', con_window: 'minimal', con_power_pos: 'right', con_power_look: 'bordered', con_power_shape: 'square', con_power_labels: '1', con_height: 'fill', con_input_style: 'inside' } },
        { id: 'gauges', group: 'layout', name: 'Gauges', text: 'Ring tiles, info card, one big CPU chart, soft buttons.',
          v: { con_layout: 'hub', con_hub_charts: 'cpu', con_hub_chart_look: 'cards', con_hub_chart_h: '150', con_hub_order: 'info', con_head_show: '1', con_tile_style: 'ring', con_tile_image: '0', con_tile_network: '1', con_hub_info: '1', con_head_style: 'minimal', con_head_image: '1', con_head_desc: '1', con_charts: '1', con_window: 'modern', con_power_pos: 'right', con_power_look: 'soft', con_power_shape: 'pill', con_power_labels: '1', con_height: 'fill', con_input_style: 'separate' } },
        { id: 'analytics', group: 'layout', name: 'Analytics', text: 'Wide side column with big CPU, Memory and Network charts.',
          v: { con_layout: 'hub', con_head_show: '1', con_head_style: 'minimal', con_tile_style: 'badge', con_tile_image: '0', con_tile_network: '0', con_hub_info: '1', con_hub_charts: 'cpu_mem_net', con_hub_chart_look: 'cards', con_hub_chart_h: '120', con_hub_chart_axis: '1', con_hub_order: 'charts', con_side_width: '380', con_charts: '1', con_graph_style: 'area', con_window: 'modern', con_power_pos: 'right', con_power_look: 'block', con_power_labels: '1', con_height: 'fill', con_input_style: 'separate' } },
        { id: 'panel', group: 'layout', name: 'Panel', text: 'No header: icon stat cards on top, the console below.',
          v: { con_layout: 'deck', con_head_show: '0', con_tile_style: 'badge', con_tile_image: '0', con_tile_network: '0', con_charts: '1', con_window: 'minimal', con_power_look: 'block', con_power_shape: 'rounded', con_power_labels: '1', con_address_style: 'tile', con_height: 'fill', con_input_style: 'separate' } },
        { id: 'deck', group: 'layout', name: 'Deck', text: 'Slim header, icon stat cards, full width console.',
          v: { con_layout: 'deck', con_head_show: '1', con_head_style: 'minimal', con_head_image: '0', con_head_desc: '1', con_tile_style: 'badge', con_tile_image: '1', con_tile_network: '1', con_charts: '1', con_window: 'modern', con_power_pos: 'right', con_power_look: 'block', con_power_labels: '1', con_address_style: 'tile', con_height: 'fill', con_input_style: 'separate' } },
        { id: 'dock', group: 'layout', name: 'Dock', text: 'Compact header, one slim status bar, the tallest console.',
          v: { con_layout: 'dock', con_head_show: '1', con_head_style: 'compact', con_head_desc: '0', con_tile_network: '1', con_charts: '1', con_window: 'mac', con_power_pos: 'right', con_power_look: 'segmented', con_power_labels: '1', con_address_style: 'pill', con_height: 'fill', con_input_style: 'inside' } },
        { id: 'zen', group: 'layout', name: 'Zen', text: 'No header, a slim status bar, buttons in the toolbar.',
          v: { con_layout: 'dock', con_head_show: '0', con_charts: '1', con_window: 'minimal', con_power_look: 'text', con_power_labels: '1', con_address_style: 'pill', con_height: 'fill', con_input_style: 'minimal' } },
        { id: 'hacker', group: 'look', name: 'Matrix', text: 'Green terminal, minimal window, stats on the right.', theme: 'matrix',
          v: { con_layout: 'classic', con_head_show: '1', con_theme: 'matrix', con_font: 'jetbrains', con_glow: '35', con_scanlines: '0', con_head_style: 'compact', con_side: 'right', con_card_style: 'minimal', con_graph_type: 'chart', con_graph: 'small', con_graph_style: 'line', con_window: 'minimal', con_address_style: 'terminal', con_caret: 'dollar', con_input_style: 'inside' } },
        { id: 'dracula', group: 'look', name: 'Dracula Pro', text: 'Dracula colours, macOS window, banner and rings.', theme: 'dracula',
          v: { con_layout: 'classic', con_head_show: '1', con_theme: 'dracula', con_font: 'firacode', con_glow: '0', con_scanlines: '0', con_head_style: 'banner', con_side: 'left', con_card_style: 'boxed', con_graph_type: 'both', con_graph: 'small', con_graph_style: 'area', con_window: 'mac', con_address_style: 'modern', con_caret: 'arrow', con_input_style: 'separate' } },
        { id: 'craft', group: 'look', name: 'Minecraft', text: 'Minecraft colours, cards on top, classic look.', theme: 'minecraft',
          v: { con_layout: 'classic', con_head_show: '1', con_theme: 'minecraft', con_font: 'spacemono', con_glow: '0', con_scanlines: '0', con_head_style: 'banner', con_side: 'top', con_card_style: 'boxed', con_graph_type: 'ring', con_graph: 'small', con_graph_style: 'bars', con_window: 'modern', con_address_style: 'classic', con_caret: 'slash', con_input_style: 'separate' } },
        { id: 'crt', group: 'look', name: 'Amber CRT', text: 'Retro screen with scanlines, numbers below.', theme: 'amber',
          v: { con_layout: 'classic', con_head_show: '1', con_theme: 'amber', con_font: 'plexmono', con_glow: '45', con_scanlines: '1', con_head_style: 'minimal', con_side: 'bottom', con_card_style: 'minimal', con_graph_type: 'chart', con_graph: 'none', con_window: 'retro', con_address_style: 'terminal', con_caret: 'angle', con_input_style: 'minimal' } }
    ];
    function conPresets(field) {
        var v = state.values;
        var wrap = h('div', { class: 'field qs cps' });
        if (field.label) wrap.appendChild(h('label', { text: field.label }));
        [['layout', 'Layouts', 'Moves and shapes the page: banner, cards, charts and window. Your colours, fonts and texts stay.'],
         ['look', 'Full looks', 'A layout together with a terminal colour theme, font and prompt.']].forEach(function (g) {
            var grid = h('div', { class: 'qs-grid' });
            CON_PRESETS.filter(function (p) { return p.group === g[0]; }).forEach(function (p) {
                var on = Object.keys(p.v).every(function (k) { return String(v[k] == null ? '' : v[k]) === p.v[k]; });
                var c = p.theme ? conColors(p.theme, false) : null;
                var art = conLayoutArt({ id: p.id, v: p.v, term: c ? c.bg : null, accent: c ? c.prompt : null, ansi: c ? [c.ansi[2], c.fg, c.ansi[4], c.ansi[3], c.fg, c.ansi[1]] : null });
                grid.appendChild(h('button', {
                    type: 'button', class: 'qs-card' + (on ? ' active' : ''), title: p.text, 'aria-pressed': on ? 'true' : 'false',
                    onclick: function () {
                        Object.keys(p.v).forEach(function (k) { set(k, p.v[k]); });
                        render();
                        toast(p.name + ' applied. Fine-tune everything below, then save.');
                    }
                }, h('span', { class: 'choice-art', html: art }), h('strong', { text: p.name }), h('small', { text: p.text })));
            });
            wrap.appendChild(h('div', { class: 'cps-head' }, h('p', { class: 'cps-title', text: g[1] }), h('p', { class: 'cps-note', text: g[2] })));
            wrap.appendChild(grid);
        });
        return wrap;
    }

    /* --------------------------------------------------------------- fields */

    function fieldWrap(field, control, inline) {
        return h('div', { class: 'field' + (inline ? ' inline' : '') },
            field.label ? h('label', { text: field.label }) : null,
            control,
            field.help ? h('p', { class: 'help', text: field.help }) : null
        );
    }

    function uploadImage(key, onDone) {
        var isFav = key === 'seo_favicon';
        var input = h('input', { type: 'file', accept: isFav ? 'image/png,image/x-icon,image/vnd.microsoft.icon,.ico,image/jpeg,image/webp,image/gif' : 'image/png,image/jpeg,image/webp,image/gif', hidden: true });
        input.addEventListener('change', function () {
            if (!input.files.length) return;
            var form = new FormData();
            form.append('file', input.files[0]);
            if (isFav) form.append('kind', 'favicon');
            toast('Uploading...');
            api('/nexora/api/upload', form, true).then(function (data) {
                set(key, data.url);
                toast(isFav ? 'Favicon uploaded. Remember to save.' : 'Image uploaded. Remember to save.');
                onDone();
            }).catch(function (e) { toast(e.message, true); });
        });
        document.body.appendChild(input);
        input.click();
        setTimeout(function () { input.remove(); }, 60000);
    }

    function imageBox(key, rerender, small) {
        var value = state.values[key] || '';
        var box = h('div', { class: 'imgbox' + (small ? ' small' : '') });
        if (value) box.style.backgroundImage = 'url("' + value + '")';
        else box.textContent = '+';
        box.addEventListener('click', function () { uploadImage(key, rerender); });
        return box;
    }

    // Fields that decide whether other fields are shown: changing them re-renders the list.
    var CONTROLLERS = {};
    E.sections.forEach(function (sec) {
        var all = sec.fields.slice();
        (sec.addons || []).forEach(function (a) { all = all.concat(a.fields); });
        all.forEach(function (f) {
            if (f.when) CONTROLLERS[f.when] = true;
            if (f.when_value) CONTROLLERS[f.when_value[0]] = true;
            if (f.when_not) CONTROLLERS[f.when_not[0]] = true;
        });
    });

    /* Modern dropdown (searchable, keyboard friendly) used instead of a native <select> for long lists. */
    function dropdown(field, value, onPick) {
        var keys = Object.keys(field.options);
        var short = function (k) { return String(field.options[k]).split(' \u2013 ')[0].split(' (')[0]; };
        var fontKey = field.key === 'font';
        var btn = h('button', { type: 'button', class: 'dd-btn', 'aria-haspopup': 'listbox', 'aria-expanded': 'false' });
        var label = h('span', { class: 'dd-label' });
        btn.appendChild(label);
        btn.appendChild(h('i', { class: 'fa-solid fa-chevron-down dd-caret' }));
        var root = h('div', { class: 'dd' }, btn);
        var menu = null;
        var current = value;
        var active = -1;

        function paintLabel() {
            label.textContent = current in field.options ? short(current) : 'Choose...';
            if (fontKey && FONT_FAMILY[current]) label.style.fontFamily = FONT_FAMILY[current];
        }
        function close() {
            if (!menu) return;
            menu.remove(); menu = null;
            btn.setAttribute('aria-expanded', 'false');
            document.removeEventListener('mousedown', outside, true);
        }
        function outside(e) { if (!root.contains(e.target)) close(); }
        function pick(k) { current = k; paintLabel(); close(); onPick(k); btn.focus(); }
        function open() {
            if (menu) { close(); return; }
            menu = h('div', { class: 'dd-menu', role: 'listbox' });
            var search = keys.length > 8 ? h('input', { type: 'search', class: 'dd-search', placeholder: 'Search...', autocomplete: 'off' }) : null;
            var list = h('div', { class: 'dd-list' });
            function fill(q) {
                list.textContent = '';
                var shown = keys.filter(function (k) { return !q || (short(k) + ' ' + field.options[k]).toLowerCase().indexOf(q) !== -1; });
                shown.forEach(function (k, i) {
                    var full = String(field.options[k]);
                    var row = h('button', { type: 'button', role: 'option', class: 'dd-opt' + (k === current ? ' selected' : ''), 'aria-selected': k === current ? 'true' : 'false', 'data-k': k },
                        h('span', { class: 'dd-opt-main' },
                            h('strong', { text: short(k) }),
                            full.indexOf(' \u2013 ') !== -1 ? h('small', { text: full.split(' \u2013 ').slice(1).join(' \u2013 ') }) : null
                        ),
                        k === current ? h('i', { class: 'fa-solid fa-check' }) : null
                    );
                    if (fontKey && FONT_FAMILY[k]) row.style.fontFamily = FONT_FAMILY[k];
                    row.addEventListener('click', function () { pick(k); });
                    row.addEventListener('mousemove', function () { active = i; mark(); });
                    list.appendChild(row);
                });
                if (!shown.length) list.appendChild(h('p', { class: 'dd-empty', text: 'Nothing found.' }));
                active = Math.max(0, shown.indexOf(current));
                mark();
            }
            function mark() {
                var rows = list.querySelectorAll('.dd-opt');
                rows.forEach(function (r, i) { r.classList.toggle('hover', i === active); });
                if (rows[active]) rows[active].scrollIntoView({ block: 'nearest' });
            }
            menu.appendChild(search || document.createComment(''));
            menu.appendChild(list);
            menu.addEventListener('keydown', function (e) {
                var rows = list.querySelectorAll('.dd-opt');
                if (e.key === 'ArrowDown') { e.preventDefault(); active = Math.min(rows.length - 1, active + 1); mark(); }
                else if (e.key === 'ArrowUp') { e.preventDefault(); active = Math.max(0, active - 1); mark(); }
                else if (e.key === 'Enter' && rows[active]) { e.preventDefault(); pick(rows[active].getAttribute('data-k')); }
                else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); btn.focus(); }
            });
            if (search) search.addEventListener('input', function () { fill(search.value.trim().toLowerCase()); });
            root.appendChild(menu);
            btn.setAttribute('aria-expanded', 'true');
            document.addEventListener('mousedown', outside, true);
            // Open upwards when there is no room below.
            var r = btn.getBoundingClientRect();
            menu.classList.toggle('up', window.innerHeight - r.bottom < 280 && r.top > 280);
            fill('');
            (search || btn).focus();
        }
        btn.addEventListener('click', open);
        btn.addEventListener('keydown', function (e) { if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !menu) { e.preventDefault(); open(); } });
        paintLabel();
        return root;
    }

    /* ------------------------------------------------ Custom CSS studio (1.39) */
    // Pick an element in the preview, change it with simple controls or one-click ideas,
    // or switch on a ready-made preset. Everything ends up as plain CSS in the box below,
    // so it can still be edited by hand.

    var CSS_PRESETS = [
        { id: 'rounded', name: 'Extra rounded', desc: 'Big soft corners on cards and buttons',
          css: '.nx-card, .nx-stat, .nx-promo, .nx-plg-card {\n  border-radius: 24px !important;\n}\n.nx-btn, .nx-pbtn {\n  border-radius: 999px !important;\n}' },
        { id: 'sharp', name: 'Sharp corners', desc: 'Square, no-nonsense look',
          css: '.nx-card, .nx-stat, .nx-promo, .nx-plg-card, .nx-btn, .nx-pbtn, .nx-sb-link {\n  border-radius: 2px !important;\n}' },
        { id: 'glass', name: 'Glass cards', desc: 'Frosted, see-through cards',
          css: '.nx-card, .nx-stat, .nx-plg-card {\n  background: rgba(255, 255, 255, 0.06) !important;\n  backdrop-filter: blur(14px) saturate(140%);\n  -webkit-backdrop-filter: blur(14px) saturate(140%);\n  border: 1px solid rgba(255, 255, 255, 0.12) !important;\n}' },
        { id: 'glow', name: 'Neon glow', desc: 'Cards and buttons glow in your accent colour',
          css: '.nx-card:hover, .nx-plg-card:hover {\n  box-shadow: 0 0 0 1px var(--primary), 0 0 24px color-mix(in srgb, var(--primary) 45%, transparent) !important;\n}\n.nx-btn:hover, .nx-pbtn:hover {\n  box-shadow: 0 0 18px color-mix(in srgb, var(--primary) 55%, transparent) !important;\n}' },
        { id: 'lift', name: 'Hover lift', desc: 'Cards rise a little when hovered',
          css: '.nx-card, .nx-plg-card {\n  transition: transform .18s ease, box-shadow .18s ease;\n}\n.nx-card:hover, .nx-plg-card:hover {\n  transform: translateY(-3px);\n  box-shadow: 0 14px 30px rgba(0, 0, 0, 0.35);\n}' },
        { id: 'shadow', name: 'Soft shadows', desc: 'Gentle depth under every card',
          css: '.nx-card, .nx-stat, .nx-plg-card {\n  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.28) !important;\n}' },
        { id: 'gradhead', name: 'Gradient headings', desc: 'Page titles in a colour gradient',
          css: 'h1, h2 {\n  background: linear-gradient(90deg, var(--primary), #38bdf8);\n  -webkit-background-clip: text;\n  background-clip: text;\n  color: transparent !important;\n}' },
        { id: 'scroll', name: 'Thin scrollbars', desc: 'Slim, quiet scrollbars everywhere',
          css: '* {\n  scrollbar-width: thin;\n  scrollbar-color: color-mix(in srgb, var(--primary) 60%, transparent) transparent;\n}\n*::-webkit-scrollbar { width: 6px; height: 6px; }\n*::-webkit-scrollbar-thumb { background: color-mix(in srgb, var(--primary) 60%, transparent); border-radius: 99px; }' },
        { id: 'compact', name: 'Compact spacing', desc: 'Tighter cards and menu, more on screen',
          css: '.nx-card {\n  padding: 12px !important;\n}\n.nx-sb-link {\n  padding-top: 6px !important;\n  padding-bottom: 6px !important;\n}' },
        { id: 'bigtext', name: 'Bigger text', desc: 'Slightly larger text across the panel',
          css: 'html {\n  font-size: 17px;\n}' },
        { id: 'sidebar', name: 'Accent menu line', desc: 'Coloured bar on the active menu item',
          css: '.nx-sb-link[aria-current="page"], .nx-sb-link.active {\n  box-shadow: inset 3px 0 0 var(--primary) !important;\n}' },
        { id: 'fade', name: 'Smooth fade-in', desc: 'Pages fade in softly',
          css: '.nx-content {\n  animation: nx-fade-in .35s ease both;\n}\n@keyframes nx-fade-in {\n  from { opacity: 0; transform: translateY(6px); }\n  to { opacity: 1; transform: none; }\n}' }
    ];

    // One-click ideas for the picked element. `d` = normal state, `hover` = while hovered.
    var CSS_IDEAS = [
        { name: 'Round corners', d: { 'border-radius': '16px' } },
        { name: 'Glass', d: { 'background': 'rgba(255,255,255,0.07)', 'backdrop-filter': 'blur(12px)', 'border': '1px solid rgba(255,255,255,0.14)' } },
        { name: 'Glow', d: { 'box-shadow': '0 0 22px rgba(99,102,241,0.55)' } },
        { name: 'Outline', d: { 'border': '2px solid #6366f1' } },
        { name: 'Gradient', d: { 'background': 'linear-gradient(135deg, #6366f1, #06b6d4)', 'color': '#ffffff' } },
        { name: 'Gradient text', d: { 'background': 'linear-gradient(90deg, #a78bfa, #38bdf8)', '-webkit-background-clip': 'text', 'background-clip': 'text', 'color': 'transparent' } },
        { name: 'Bigger text', d: { 'font-size': '1.25em' } },
        { name: 'Bold', d: { 'font-weight': '700' } },
        { name: 'Uppercase', d: { 'text-transform': 'uppercase', 'letter-spacing': '0.06em' } },
        { name: 'Soft shadow', d: { 'box-shadow': '0 10px 28px rgba(0,0,0,0.35)' } },
        { name: 'Hover lift', d: { 'transition': 'transform .18s ease, box-shadow .18s ease' }, hover: { 'transform': 'translateY(-3px)', 'box-shadow': '0 14px 30px rgba(0,0,0,0.35)' } },
        { name: 'Hover glow', d: { 'transition': 'box-shadow .18s ease' }, hover: { 'box-shadow': '0 0 24px rgba(99,102,241,0.6)' } },
        { name: 'Fade a bit', d: { 'opacity': '0.7' } },
        { name: 'Hide it', d: { 'display': 'none' } }
    ];

    var CSS_TIPS = [
        'Press "Pick an element", then click anything in the preview on the right.',
        'Change it with the sliders and colours, or tap an idea. The preview updates as you go.',
        'Each element you style is added to the code box below. You can edit that code by hand any time.',
        'Presets are ready-made looks. Switch them on or off, they do not touch your own code.',
        'Use "Wider" if the style should apply to every card or button of the same kind.'
    ];

    var STUDIO_RE = /\/\* nx-studio: ([^\n]*?) \*\/\n([\s\S]*?)\n?\/\* \/nx-studio \*\/\n?/g;
    var PRESET_RE = function (id) { return new RegExp('\\/\\* nx-preset:' + id + ' \\*\\/\\n[\\s\\S]*?\\n?\\/\\* \\/nx-preset \\*\\/\\n?', 'g'); };

    function studioParse(css) {
        var blocks = [];
        STUDIO_RE.lastIndex = 0;
        var m;
        while ((m = STUDIO_RE.exec(css || '')) !== null) {
            var props = {};
            m[2].split('\n').forEach(function (line) {
                var mm = /^\s*([a-z-]+)\s*:\s*(.*?)\s*(?:!important)?\s*;?\s*$/i.exec(line);
                if (mm && line.indexOf('{') === -1 && line.indexOf('}') === -1) props[mm[1]] = mm[2];
            });
            blocks.push({ sel: m[1], props: props });
        }
        return blocks;
    }

    function studioBuild(blocks) {
        return blocks.filter(function (b) { return Object.keys(b.props).length; }).map(function (b) {
            var body = Object.keys(b.props).map(function (p) { return '  ' + p + ': ' + b.props[p] + ' !important;'; }).join('\n');
            return '/* nx-studio: ' + b.sel + ' */\n' + b.sel + ' {\n' + body + '\n}\n/* /nx-studio */\n';
        }).join('\n');
    }

    // The code box holds: your own code, then studio blocks. Studio blocks are rewritten as a whole.
    function studioSplit(css) {
        css = css || '';
        var blocks = studioParse(css);
        STUDIO_RE.lastIndex = 0;
        var rest = css.replace(STUDIO_RE, '').replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '');
        return { rest: rest, blocks: blocks };
    }

    function studioJoin(rest, blocks) {
        var b = studioBuild(blocks);
        var out = (rest ? rest + '\n' : '') + (rest && b ? '\n' : '') + b;
        return out.replace(/\s+$/, out ? '\n' : '');
    }

    function cssColorToHex(c) {
        var m = /rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)(?:[ ,/]+([\d.]+))?/.exec(c || '');
        if (!m) return null;
        if (m[4] !== undefined && parseFloat(m[4]) === 0) return null;
        return '#' + [m[1], m[2], m[3]].map(function (n) { return ('0' + parseInt(n, 10).toString(16)).slice(-2); }).join('');
    }

    function cssStudio(field, key) {
        var frameEl = function () { return document.getElementById('frame'); };
        var frameDoc = function () { try { return frameEl().contentDocument; } catch (e) { return null; } };
        var sel = '';           // the selector being styled
        var chain = [];         // elements from the picked one up to the wider ones
        var chainIdx = 0;
        var picking = false;
        var overlay = null;
        var area = null;
        var root = h('div', { class: 'css-studio' });
        var body = h('div', { class: 'cs-body' });

        function cur() { return state.values[key] || ''; }
        function write(css) {
            set(key, css);
            if (area && area.value !== css) area.value = css;
        }
        function esc(s) { var w = frameEl() && frameEl().contentWindow; return (w && w.CSS && w.CSS.escape) ? w.CSS.escape(s) : String(s).replace(/[^a-zA-Z0-9_-]/g, '\\$&'); }

        /* ------------------------------------------------ selectors */
        function goodClass(c) {
            return c && c.length <= 32 && !/^(css|sc|jss|emotion|svelte)-/i.test(c) && !/[:/\[\]\.%!@#*()]/.test(c) && !/^(dark|light|group|peer)$/.test(c) && !/\d{3,}/.test(c);
        }
        function simple(el) {
            var tag = el.tagName.toLowerCase();
            if (el.id && !/\d{4,}/.test(el.id)) return '#' + esc(el.id);
            var cls = Array.prototype.slice.call(el.classList || []).filter(goodClass);
            var pref = cls.filter(function (c) { return /^(nx|nexora)/i.test(c); });
            var use = (pref.length ? pref : cls).slice(0, 2);
            var out = tag + use.map(function (c) { return '.' + esc(c); }).join('');
            if (!use.length) {
                var role = el.getAttribute('role');
                if (role) out += '[role="' + role + '"]';
                else if (el.getAttribute('type') && /^(input|button)$/.test(tag)) out += '[type="' + el.getAttribute('type') + '"]';
            }
            return out;
        }
        function nth(el) {
            var p = el.parentElement; if (!p) return '';
            var i = Array.prototype.indexOf.call(p.children, el) + 1;
            return ':nth-child(' + i + ')';
        }
        function count(doc, s) { try { return doc.querySelectorAll(s).length; } catch (e) { return 0; } }
        function candidates(el) {
            var doc = el.ownerDocument; var out = []; var seen = {};
            function add(label, s) { if (!s || seen[s]) return; seen[s] = 1; var n = count(doc, s); if (n) out.push({ label: label, sel: s, n: n }); }
            var s0 = simple(el);
            add('Same kind', s0);
            var par = el.parentElement;
            if (par && par.tagName !== 'BODY') add('Inside its parent', simple(par) + ' > ' + s0);
            // This element only: climb until the path is unique.
            var parts = []; var node = el; var guard = 0; var uniq = null;
            while (node && node.tagName !== 'BODY' && node.tagName !== 'HTML' && guard++ < 8) {
                parts.unshift(simple(node) + nth(node));
                var joined = parts.join(' > ');
                if (count(doc, joined) === 1) { uniq = joined; break; }
                node = node.parentElement;
            }
            if (uniq) add('Only this one', uniq);
            return out;
        }

        /* ------------------------------------------------ picking in the preview */
        function ensureOverlay(doc) {
            if (overlay && overlay.ownerDocument === doc && doc.body.contains(overlay)) return overlay;
            var st = doc.getElementById('nx-pick-style');
            if (!st) {
                st = doc.createElement('style'); st.id = 'nx-pick-style';
                st.textContent = '#nx-pick-hover{position:fixed;z-index:2147483647;pointer-events:none;border:2px solid #6366f1;background:rgba(99,102,241,.16);border-radius:3px;transition:all .06s}' +
                    '#nx-pick-hover span{position:absolute;left:-2px;top:-22px;background:#6366f1;color:#fff;font:600 11px/18px system-ui,sans-serif;padding:0 6px;border-radius:3px;white-space:nowrap}' +
                    '[data-nx-hit]{outline:2px dashed #6366f1!important;outline-offset:-2px}' +
                    'html.nx-picking,html.nx-picking *{cursor:crosshair!important}';
                doc.head.appendChild(st);
            }
            overlay = doc.createElement('div'); overlay.id = 'nx-pick-hover'; overlay.appendChild(doc.createElement('span'));
            overlay.style.display = 'none';
            doc.body.appendChild(overlay);
            return overlay;
        }
        function label(el) { return simple(el).replace(/\\/g, ''); }
        function boxOn(el) {
            var doc = el.ownerDocument; var o = ensureOverlay(doc); var r = el.getBoundingClientRect();
            o.style.display = 'block'; o.style.left = r.left + 'px'; o.style.top = r.top + 'px'; o.style.width = r.width + 'px'; o.style.height = r.height + 'px';
            o.firstChild.textContent = label(el);
            o.firstChild.style.top = r.top < 26 ? (r.height + 4) + 'px' : '-22px';
        }
        var hooks = [];
        function stopEv(e) { if (picking) { e.preventDefault(); e.stopPropagation(); } }
        function onMove(e) {
            if (!picking) return;
            var el = e.target; if (!el || el.id === 'nx-pick-hover' || el.closest('#nx-pick-hover') || el === el.ownerDocument.documentElement) return;
            boxOn(el);
        }
        function onClick(e) {
            if (!picking) return;
            e.preventDefault(); e.stopPropagation();
            var el = e.target; if (!el || el.closest('#nx-pick-hover')) return;
            if (el === el.ownerDocument.documentElement || el === el.ownerDocument.body) return;
            stopPicking();
            chain = []; var n = el;
            while (n && n.tagName !== 'BODY' && n.tagName !== 'HTML' && chain.length < 8) { chain.push(n); n = n.parentElement; }
            chainIdx = 0;
            choose(el);
        }
        function onKey(e) { if (e.key === 'Escape' && picking) { e.preventDefault(); stopPicking(); draw(); } }
        function attach() {
            detach();
            var doc = frameDoc(); if (!doc || !doc.documentElement) return;
            doc.documentElement.classList.add('nx-picking');
            ['mousedown', 'mouseup', 'pointerdown', 'pointerup', 'submit', 'dblclick', 'contextmenu'].forEach(function (t) { doc.addEventListener(t, stopEv, true); hooks.push([doc, t, stopEv]); });
            doc.addEventListener('click', onClick, true); hooks.push([doc, 'click', onClick]);
            doc.addEventListener('mousemove', onMove, true); hooks.push([doc, 'mousemove', onMove]);
            doc.addEventListener('keydown', onKey, true); hooks.push([doc, 'keydown', onKey]);
        }
        function detach() {
            hooks.forEach(function (x) { try { x[0].removeEventListener(x[1], x[2], true); } catch (e) { /* ignore */ } });
            hooks = [];
            var doc = frameDoc();
            if (doc && doc.documentElement) doc.documentElement.classList.remove('nx-picking');
            if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
            overlay = null;
        }
        function startPicking() {
            if (!frameDoc()) { toast('The preview is not ready yet.', true); return; }
            picking = true; attach(); draw();
        }
        function stopPicking() { picking = false; detach(); }
        // The preview reloads when you change page: keep picking / the highlight working.
        function onFrameLoad() { if (picking) attach(); if (sel) mark(); }
        var fr = frameEl();
        if (fr) fr.addEventListener('load', onFrameLoad);
        document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && picking && root.isConnected) { stopPicking(); draw(); } });

        function mark() {
            var doc = frameDoc(); if (!doc) return;
            Array.prototype.forEach.call(doc.querySelectorAll('[data-nx-hit]'), function (n) { n.removeAttribute('data-nx-hit'); });
            if (!sel) return;
            ensureOverlay(doc);
            try { Array.prototype.forEach.call(doc.querySelectorAll(sel), function (n) { n.setAttribute('data-nx-hit', ''); }); } catch (e) { /* bad selector */ }
        }
        function unmark() {
            var doc = frameDoc(); if (!doc) return;
            Array.prototype.forEach.call(doc.querySelectorAll('[data-nx-hit]'), function (n) { n.removeAttribute('data-nx-hit'); });
        }
        function choose(el) {
            var c = candidates(el);
            sel = c.length ? c[0].sel : simple(el);
            body._cands = c;
            mark(); draw();
        }

        /* ------------------------------------------------ reading / writing a rule */
        function getBlock(s) {
            var sp = studioSplit(cur());
            for (var i = 0; i < sp.blocks.length; i++) if (sp.blocks[i].sel === s) return { sp: sp, block: sp.blocks[i] };
            return { sp: sp, block: null };
        }
        function setProps(s, kv, hover) {
            var target = hover ? s + ':hover' : s;
            var g = getBlock(target);
            var b = g.block;
            if (!b) { b = { sel: target, props: {} }; g.sp.blocks.push(b); }
            Object.keys(kv).forEach(function (p) { if (kv[p] === null || kv[p] === '') delete b.props[p]; else b.props[p] = kv[p]; });
            if (!hover && (kv['border-color'] || kv['border-width']) && !b.props['border-style']) b.props['border-style'] = 'solid';
            write(studioJoin(g.sp.rest, g.sp.blocks));
        }
        function clearRule(s) {
            var sp = studioSplit(cur());
            sp.blocks = sp.blocks.filter(function (b) { return b.sel !== s && b.sel !== s + ':hover'; });
            write(studioJoin(sp.rest, sp.blocks));
        }
        function prop(p) { var b = getBlock(sel).block; return b && b.props[p] !== undefined ? b.props[p] : null; }
        function computed(p) {
            var doc = frameDoc(); if (!doc) return '';
            var el = null; try { el = doc.querySelector('[data-nx-hit]') || doc.querySelector(sel); } catch (e) { /* ignore */ }
            if (!el) return '';
            return doc.defaultView.getComputedStyle(el).getPropertyValue(p);
        }

        /* ------------------------------------------------ small controls */
        function colorRow(title, p) {
            var set_ = prop(p); var shown = set_ && /^#[0-9a-f]{6}$/i.test(set_) ? set_ : (cssColorToHex(set_ || computed(p)) || '#6366f1');
            var inp = h('input', { type: 'color', value: shown });
            var txt = h('span', { class: 'cs-val', text: set_ || 'not set' });
            var clr = h('button', { type: 'button', class: 'cs-x', title: 'Remove', text: '\u00d7', onclick: function () { var o = {}; o[p] = null; setProps(sel, o); draw(); } });
            inp.addEventListener('input', function () { var o = {}; o[p] = inp.value; setProps(sel, o); txt.textContent = inp.value; clr.style.visibility = 'visible'; });
            if (!set_) clr.style.visibility = 'hidden';
            return h('div', { class: 'cs-row' }, h('span', { class: 'cs-lbl', text: title }), h('span', { class: 'cs-ctl' }, inp, txt, clr));
        }
        function sliderRow(title, p, min, max, step, unit, scale) {
            var raw = prop(p); var num = raw !== null ? parseFloat(raw) : parseFloat(computed(p));
            if (isNaN(num)) num = min;
            if (scale) num = Math.round(num * scale);
            var inp = h('input', { type: 'range', min: min, max: max, step: step, value: Math.min(max, Math.max(min, num)) });
            var txt = h('span', { class: 'cs-val', text: raw !== null ? (scale ? Math.round(parseFloat(raw) * scale) : parseFloat(raw)) + (unit === '%' ? '%' : unit) : 'not set' });
            var clr = h('button', { type: 'button', class: 'cs-x', title: 'Remove', text: '\u00d7', onclick: function () { var o = {}; o[p] = null; setProps(sel, o); draw(); } });
            if (raw === null) clr.style.visibility = 'hidden';
            inp.addEventListener('input', function () {
                var v = parseFloat(inp.value); var o = {};
                o[p] = scale ? String(v / scale) : v + unit;
                setProps(sel, o); txt.textContent = v + (unit === '%' ? '%' : unit); clr.style.visibility = 'visible';
            });
            return h('div', { class: 'cs-row' }, h('span', { class: 'cs-lbl', text: title }), h('span', { class: 'cs-ctl' }, inp, txt, clr));
        }
        function selectRow(title, p, opts) {
            var raw = prop(p);
            var s = h('select', {});
            s.appendChild(h('option', { value: '', text: 'Default' }));
            opts.forEach(function (o) { s.appendChild(h('option', { value: o[1], text: o[0] })); });
            var found = false;
            Array.prototype.forEach.call(s.options, function (o) { if (o.value === raw) { s.value = raw; found = true; } });
            if (raw && !found) { s.appendChild(h('option', { value: raw, text: 'Custom' })); s.value = raw; }
            s.addEventListener('change', function () { var o = {}; o[p] = s.value || null; setProps(sel, o); });
            return h('div', { class: 'cs-row' }, h('span', { class: 'cs-lbl', text: title }), h('span', { class: 'cs-ctl' }, s));
        }

        /* ------------------------------------------------ drawing */
        function applyIdea(idea) {
            setProps(sel, idea.d);
            if (idea.hover) setProps(sel, idea.hover, true);
            toast(idea.name + ' added to ' + sel);
            draw();
        }
        function togglePreset(p) {
            var css = cur(); var re = PRESET_RE(p.id);
            if (re.test(css)) {
                css = css.replace(PRESET_RE(p.id), '').replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '');
                css = css ? css + '\n' : '';
            } else {
                var sp = studioSplit(css);
                var block = '/* nx-preset:' + p.id + ' */\n' + p.css + '\n/* /nx-preset */\n';
                css = studioJoin(sp.rest ? sp.rest + '\n\n' + block.replace(/\n$/, '') : block.replace(/\n$/, ''), sp.blocks);
            }
            write(css); draw();
        }

        function draw() {
            body.innerHTML = '';
            // 1. Picker
            var pick = h('button', { type: 'button', class: 'btn primary cs-pick', html: svg('target') + '<span>' + (picking ? 'Click something in the preview\u2026 (Esc to cancel)' : (sel ? 'Pick another element' : 'Pick an element to style')) + '</span>',
                onclick: function () { if (picking) { stopPicking(); draw(); } else startPicking(); } });
            body.appendChild(pick);

            if (!sel && !picking) {
                var tips = h('ol', { class: 'cs-tips' });
                CSS_TIPS.slice(0, 3).forEach(function (t) { tips.appendChild(h('li', { text: t.replace(/^Press "Pick an element", then click/, 'Press the button, then click') })); });
                body.appendChild(tips);
            }

            // 2. Picked element
            if (sel) {
                var doc = frameDoc(); var n = doc ? count(doc, sel) : 0;
                var card = h('div', { class: 'cs-card' });
                var selInput = h('input', { type: 'text', class: 'cs-sel', value: sel, spellcheck: 'false' });
                selInput.addEventListener('change', function () {
                    var v = selInput.value.trim(); if (!v) return;
                    var d = frameDoc(); var ok = true; try { d.querySelector(v); } catch (e) { ok = false; }
                    if (!ok) { toast('That selector is not valid.', true); selInput.value = sel; return; }
                    sel = v; mark(); draw();
                });
                card.appendChild(h('div', { class: 'cs-head' }, h('b', { text: 'Selected' }), h('span', { class: 'cs-count', text: n + (n === 1 ? ' element' : ' elements') + ' in the preview' })));
                card.appendChild(selInput);

                var tools = h('div', { class: 'cs-tools' });
                if (chain.length > 1) {
                    tools.appendChild(h('button', { type: 'button', class: 'btn small', text: '\u2191 Wider', title: 'Select the parent element', disabled: chainIdx >= chain.length - 1 ? 'disabled' : false,
                        onclick: function () { chainIdx++; choose(chain[chainIdx]); } }));
                    tools.appendChild(h('button', { type: 'button', class: 'btn small', text: '\u2193 Narrower', title: 'Select the element inside', disabled: chainIdx <= 0 ? 'disabled' : false,
                        onclick: function () { chainIdx--; choose(chain[chainIdx]); } }));
                }
                var cands = body._cands || [];
                if (cands.length > 1) {
                    var cs = h('select', { class: 'cs-cands', title: 'Which elements the style applies to' });
                    cands.forEach(function (c) { cs.appendChild(h('option', { value: c.sel, text: c.label + ' (' + c.n + ')' })); });
                    var matched = false;
                    Array.prototype.forEach.call(cs.options, function (o) { if (o.value === sel) { cs.value = sel; matched = true; } });
                    if (!matched) { cs.insertBefore(h('option', { value: sel, text: 'Custom' }), cs.firstChild); cs.value = sel; }
                    cs.addEventListener('change', function () { sel = cs.value; mark(); draw(); });
                    tools.appendChild(cs);
                }
                card.appendChild(tools);
                body.appendChild(card);

                // Ideas
                body.appendChild(h('div', { class: 'cs-title', text: 'Quick ideas' }));
                var ideas = h('div', { class: 'cs-chips' });
                CSS_IDEAS.forEach(function (i) { ideas.appendChild(h('button', { type: 'button', class: 'cs-chip', text: i.name, onclick: function () { applyIdea(i); } })); });
                body.appendChild(ideas);

                // Controls
                body.appendChild(h('div', { class: 'cs-title', text: 'Style it yourself' }));
                var ctl = h('div', { class: 'cs-controls' },
                    colorRow('Text colour', 'color'),
                    colorRow('Background', 'background-color'),
                    colorRow('Border colour', 'border-color'),
                    sliderRow('Corner radius', 'border-radius', 0, 48, 1, 'px'),
                    sliderRow('Border width', 'border-width', 0, 8, 1, 'px'),
                    sliderRow('Text size', 'font-size', 8, 48, 1, 'px'),
                    sliderRow('Padding', 'padding', 0, 48, 1, 'px'),
                    sliderRow('Opacity', 'opacity', 0, 100, 5, '%', 100),
                    selectRow('Font weight', 'font-weight', [['Light', '300'], ['Normal', '400'], ['Medium', '500'], ['Semi-bold', '600'], ['Bold', '700'], ['Extra bold', '800']]),
                    selectRow('Shadow', 'box-shadow', [['None', 'none'], ['Soft', '0 4px 14px rgba(0,0,0,0.25)'], ['Medium', '0 10px 28px rgba(0,0,0,0.35)'], ['Strong', '0 18px 44px rgba(0,0,0,0.5)'], ['Glow', '0 0 22px rgba(99,102,241,0.55)']]),
                    selectRow('Border style', 'border-style', [['Solid', 'solid'], ['Dashed', 'dashed'], ['Dotted', 'dotted'], ['None', 'none']])
                );
                body.appendChild(ctl);
                body.appendChild(h('div', { class: 'cs-actions' },
                    h('button', { type: 'button', class: 'btn small danger', text: 'Remove styles of this element', onclick: function () { clearRule(sel); toast('Styles removed'); draw(); } }),
                    h('button', { type: 'button', class: 'btn small', text: 'Done', onclick: function () { sel = ''; chain = []; unmark(); draw(); } })));
            }

            // 3. Presets
            body.appendChild(h('div', { class: 'cs-title', text: 'Presets' }));
            body.appendChild(h('p', { class: 'help', text: 'Ready-made looks. Tap to switch on or off.' }));
            var grid = h('div', { class: 'cs-presets' });
            CSS_PRESETS.forEach(function (p) {
                var on = PRESET_RE(p.id).test(cur());
                grid.appendChild(h('button', { type: 'button', class: 'cs-preset' + (on ? ' on' : ''), onclick: function () { togglePreset(p); } },
                    h('b', { text: p.name }), h('span', { text: p.desc }), h('i', { text: on ? 'On' : 'Off' })));
            });
            body.appendChild(grid);

            // 4. Code
            body.appendChild(h('div', { class: 'cs-title', text: 'Your CSS code' }));
            area = h('textarea', { rows: 14, spellcheck: 'false', class: 'code', placeholder: '/* Anything you write here is added after the theme */\n.nx-card {\n  border-radius: 20px;\n}',
                oninput: function (e) { set(key, e.target.value); } }, cur());
            body.appendChild(area);
            body.appendChild(h('p', { class: 'help', text: 'Blocks marked "nx-studio" and "nx-preset" are managed by the tools above. Everything else is yours. Add !important if a style does not take effect.' }));
        }

        root.appendChild(body);
        draw();
        // Leaving the section clears the highlight.
        var obs = new MutationObserver(function () { if (!root.isConnected) { stopPicking(); unmark(); if (fr) fr.removeEventListener('load', onFrameLoad); obs.disconnect(); } });
        obs.observe(fieldsEl, { childList: true, subtree: true });
        return fieldWrap(field, root);
    }

    function renderField(field, rerender) {
        if (field.hidden) return document.createComment('hidden: ' + field.key);
        if (field.when && state.values[field.when] !== '1') return document.createComment('hidden: ' + field.key);
        if (field.when_value && [].concat(field.when_value[1]).indexOf(state.values[field.when_value[0]]) === -1) return document.createComment('hidden: ' + field.key);
        if (field.when_not && state.values[field.when_not[0]] === field.when_not[1]) return document.createComment('hidden: ' + field.key);
        var needsRerender = field.rerender || CONTROLLERS[field.key];
        var key = field.key;
        var value = key ? state.values[key] : '';

        switch (field.type) {
            case 'heading':
                return h('div', { class: 'heading' }, h('h3', { text: field.label }), field.help ? h('p', { class: 'help', text: field.help }) : null);

            case 'note':
                if (field.goto) {
                    return h('button', { type: 'button', class: 'note note-link', onclick: function () { state.section = field.goto; state.addon = null; fieldsEl.scrollTop = 0; render(); } },
                        h('span', { html: svg('sparkles') }), h('span', { text: field.label }), h('b', { text: 'Open \u2192' }));
                }
                return h('p', { class: 'note', text: field.label });

            case 'text':
                if (key === 'auth_youtube') return youtubeField(field, value);
                return fieldWrap(field, h('input', {
                    type: 'text', value: value, placeholder: field.placeholder || false,
                    oninput: function (e) { set(key, e.target.value); }
                }));

            case 'secret':
                return fieldWrap(field, h('input', {
                    type: 'password', value: value, autocomplete: 'new-password',
                    placeholder: value ? '' : 'Not set',
                    onfocus: function (e) { if (e.target.value === '********') { e.target.value = ''; } },
                    oninput: function (e) { set(key, e.target.value); },
                    onblur: function (e) { if (e.target.value === '' && E.values[key] === '********') { e.target.value = '********'; state.values[key] = '********'; } }
                }));

            case 'textarea':
                if (field.studio) return cssStudio(field, key);
                if (field.max) {
                    var counter = h('span', { class: 'char-count' });
                    var paint = function (v) {
                        var n = (v || '').length;
                        counter.textContent = n + ' / ' + field.max;
                        counter.className = 'char-count' + (n > field.max ? ' bad' : n >= 120 && n <= 160 ? ' good' : '');
                    };
                    paint(value);
                    var ta = h('textarea', { rows: field.rows || (field.placeholder ? 4 : 3), maxlength: field.max, class: 'plain', placeholder: field.placeholder || false, oninput: function (e) { set(key, e.target.value); paint(e.target.value); } }, value);
                    return fieldWrap(field, h('div', { class: 'ta-wrap' }, ta, counter));
                }
                return fieldWrap(field, h('textarea', {
                    rows: field.rows || 14, spellcheck: 'false', class: 'code', placeholder: field.placeholder || false,
                    oninput: function (e) { set(key, e.target.value); }
                }, value));

            case 'toggle':
                var cb = h('input', { type: 'checkbox', role: 'switch', checked: value === '1' ? 'checked' : false });
                var row = h('label', { class: 'switch-row' + (value === '1' ? ' on' : '') },
                    h('span', { class: 'switch-text' },
                        h('span', { class: 'switch-label', text: field.label }),
                        field.help ? h('span', { class: 'switch-help', text: field.help }) : null
                    ),
                    cb,
                    h('span', { class: 'switch', 'aria-hidden': 'true' })
                );
                cb.addEventListener('change', function () {
                    row.classList.toggle('on', cb.checked);
                    set(key, cb.checked ? '1' : '0');
                    if (needsRerender) rerender();
                });
                return h('div', { class: 'field' }, row);

            case 'select':
                if (field.picker === 'font') return fontPicker(field, value, needsRerender ? rerender : null);
                if (field.picker === 'conthemes') return conThemePicker(field, value, needsRerender ? rerender : null);
                var optKeys = Object.keys(field.options);
                if (optKeys.length > 6) {
                    var dd = dropdown(field, value, function (opt) { set(key, opt); if (needsRerender) rerender(); });
                    return fieldWrap(field, dd);
                }
                var pills = h('div', { class: 'pills' + (optKeys.length > 3 ? ' wrap' : ''), role: 'radiogroup', 'aria-label': field.label || key });
                optKeys.forEach(function (opt) {
                    var label = String(field.options[opt]);
                    var pill = h('button', { type: 'button', role: 'radio', class: 'pill' + (opt === value ? ' active' : ''), 'aria-checked': opt === value ? 'true' : 'false', title: label },
                        PILL_ICONS[key + ':' + opt] ? h('span', { class: 'pill-ico', html: PILL_ICONS[key + ':' + opt] }) : null,
                        h('span', { text: label.split(' – ')[0].split(' (')[0] })
                    );
                    if (key === 'font' && FONT_FAMILY[opt]) pill.style.fontFamily = FONT_FAMILY[opt];
                    pill.addEventListener('click', function () {
                        set(key, opt);
                        pills.querySelectorAll('.pill').forEach(function (b) { b.classList.remove('active'); b.setAttribute('aria-checked', 'false'); });
                        pill.classList.add('active'); pill.setAttribute('aria-checked', 'true');
                        var d = pills.parentNode && pills.parentNode.querySelector('.pill-desc');
                        if (d) d.textContent = field.options[opt].indexOf(' – ') !== -1 ? field.options[opt] : '';
                        if (needsRerender) rerender();
                    });
                    pills.appendChild(pill);
                });
                var cur = String(field.options[value] || '');
                return h('div', { class: 'field' },
                    field.label ? h('label', { text: field.label }) : null,
                    pills,
                    h('p', { class: 'pill-desc', text: cur.indexOf(' – ') !== -1 ? cur : '' }),
                    field.help ? h('p', { class: 'help', text: field.help }) : null
                );

            case 'range':
                var out = h('span', { class: 'rangeval', text: value });
                var range = h('input', { type: 'range', min: field.min, max: field.max, step: field.step, value: value });
                range.addEventListener('input', function () { out.textContent = range.value; set(key, range.value); });
                return fieldWrap(field, h('div', { class: 'rangerow' }, range, out));

            case 'color':
                var hex = h('input', { type: 'text', class: 'hex', value: value, maxlength: 7 });
                var picker = h('input', { type: 'color', value: value });
                function apply(v) {
                    if (!/^#[0-9a-fA-F]{6}$/.test(v)) return;
                    picker.value = v; hex.value = v;
                    set(key, v);
                    if (state.values.preset !== 'Custom') { state.values.preset = 'Custom'; }
                }
                picker.addEventListener('input', function () { apply(picker.value); });
                hex.addEventListener('input', function () { apply(hex.value); });
                return fieldWrap(field, h('div', { class: 'colorrow' }, picker, hex));

            case 'image':
                if (DEMO) return fieldWrap(field, h('p', { class: 'note demo-note', html: svg('lock') + '<span>Uploads are turned off in the demo.</span>' }));
                var wrap = h('div', { class: 'imgrow' },
                    imageBox(key, rerender, false),
                    h('div', { class: 'imgbtns' },
                        h('button', { class: 'btn small', type: 'button', text: 'Upload', onclick: function () { uploadImage(key, rerender); } }),
                        value ? h('button', { class: 'btn small danger', type: 'button', text: 'Remove', onclick: function () { set(key, ''); rerender(); } }) : null
                    )
                );
                return fieldWrap(field, wrap);

            case 'testbutton':
                var tbOut = h('p', { class: 'help', text: '' });
                var tbBtn = h('button', { class: 'btn small', type: 'button', text: field.label || 'Test', onclick: function () {
                    var body = {};
                    (field.send || []).forEach(function (k) { body[k] = state.values[k] == null ? '' : String(state.values[k]); });
                    tbBtn.disabled = true; tbOut.textContent = 'Testing…'; tbOut.style.color = '';
                    api(field.endpoint, body).then(function (r) {
                        tbOut.textContent = r.message || 'OK'; tbOut.style.color = '#22c55e';
                    }).catch(function (e) {
                        tbOut.textContent = e.message; tbOut.style.color = '#ef4444';
                    }).then(function () { tbBtn.disabled = false; });
                } });
                return h('div', { class: 'field' }, h('div', { class: 'colorrow' }, tbBtn), tbOut, field.help ? h('p', { class: 'help', text: field.help }) : null);

            case 'readonly':
                var url = E.callbacks[field.callback] || '';
                var ro = h('input', { type: 'text', value: url, readonly: 'readonly' });
                return fieldWrap(field, h('div', { class: 'colorrow' }, ro,
                    h('button', { class: 'btn small', type: 'button', text: 'Copy', onclick: function () {
                        ro.select();
                        try { document.execCommand('copy'); toast('Copied'); } catch (e) { /* ignore */ }
                    } })));

            case 'presets':
                // 1.8.21: 70+ palettes, filtered by category and name; the filter is remembered in this browser.
                var PG = E.presetGroups || {};
                var groupsOrder = ['All', 'Gaming', 'Professional', 'Colour', 'Nature', 'Editor', 'Minimal'].filter(function (g) { return g === 'All' || Object.keys(E.presets).some(function (n) { return PG[n] === g; }); });
                Object.keys(E.presets).forEach(function (n) { var g = PG[n] || 'Other'; if (groupsOrder.indexOf(g) === -1) groupsOrder.push(g); });
                var pState = { group: storeGet('nexora:preset-group', 'All'), q: '' };
                if (groupsOrder.indexOf(pState.group) === -1) pState.group = 'All';
                var grid = h('div', { class: 'presets' });
                var empty = h('p', { class: 'help presets-empty', text: 'No palette matches.', hidden: true });
                var count = h('span', { class: 'presets-count' });
                var cards = [];
                Object.keys(E.presets).forEach(function (name) {
                    var p = E.presets[name];
                    var card = h('button', { type: 'button', class: 'preset' + (state.values.preset === name ? ' active' : ''), title: name + ' – ' + (PG[name] || 'Other') },
                        h('span', { class: 'sw' },
                            h('i', { style: 'background:' + p.color_primary }),
                            h('i', { style: 'background:' + p.color_accent }),
                            h('i', { style: 'background:' + p.color_card }),
                            h('i', { style: 'background:' + p.color_background })
                        ),
                        h('span', { class: 'preset-name', text: name })
                    );
                    card.addEventListener('click', function () {
                        Object.keys(p).forEach(function (k) { state.values[k] = p[k]; });
                        state.values.preset = name;
                        state.dirty = true;
                        schedulePreview();
                        rerender();
                    });
                    cards.push({ name: name, group: PG[name] || 'Other', el: card });
                    grid.appendChild(card);
                });
                var applyFilter = function () {
                    var q = pState.q.trim().toLowerCase(), shown = 0;
                    cards.forEach(function (c) {
                        var ok = (pState.group === 'All' || c.group === pState.group) && (!q || c.name.toLowerCase().indexOf(q) !== -1);
                        c.el.hidden = !ok; if (ok) shown++;
                    });
                    empty.hidden = shown > 0;
                    count.textContent = shown + ' / ' + cards.length;
                };
                var chips = h('div', { class: 'preset-chips', role: 'tablist', 'aria-label': 'Palette category' });
                groupsOrder.forEach(function (g) {
                    var n = g === 'All' ? cards.length : cards.filter(function (c) { return c.group === g; }).length;
                    var chip = h('button', { type: 'button', role: 'tab', class: 'preset-chip' + (pState.group === g ? ' on' : ''), 'aria-selected': pState.group === g ? 'true' : 'false' },
                        h('span', { text: g }), h('em', { text: String(n) }));
                    chip.addEventListener('click', function () {
                        pState.group = g; storeSet('nexora:preset-group', g);
                        chips.querySelectorAll('.preset-chip').forEach(function (x) { x.classList.remove('on'); x.setAttribute('aria-selected', 'false'); });
                        chip.classList.add('on'); chip.setAttribute('aria-selected', 'true');
                        applyFilter();
                    });
                    chips.appendChild(chip);
                });
                var search = h('input', { type: 'search', class: 'preset-search', placeholder: 'Find a palette…', 'aria-label': 'Find a palette' });
                search.addEventListener('input', function () { pState.q = search.value; applyFilter(); });
                applyFilter();
                return h('div', { class: 'presets-box' }, h('div', { class: 'presets-tools' }, search, count), chips, grid, empty);

            case 'brandstyle':
                return fieldWrap(field, brandStyleGallery(field, rerender));

            case 'searchpreview':
                return fieldWrap(field, searchPreview());

            case 'looks':
                var lookGrid = h('div', { class: 'looks' });
                var LOOKS = E.looks || {};
                Object.keys(LOOKS).forEach(function (name) {
                    var L = LOOKS[name], v = L.values;
                    var tile = h('button', { type: 'button', class: 'look' + (state.values.look_preset === name ? ' active' : '') },
                        h('span', { class: 'look-art', style: 'background:' + v.color_background + ';border-color:' + v.color_border + ';border-radius:' + Math.min(14, parseInt(v.radius || '8', 10)) + 'px' },
                            h('i', { class: 'look-side', style: 'background:' + v.color_card + ';border-color:' + v.color_border + ';border-radius:' + Math.min(8, parseInt(v.radius || '8', 10)) + 'px' }),
                            h('i', { class: 'look-card', style: 'background:' + v.color_card + ';border-color:' + v.color_border + ';border-radius:' + Math.min(8, parseInt(v.radius || '8', 10)) + 'px' }),
                            h('i', { class: 'look-btn', style: 'background:' + v.color_primary + ';border-radius:' + Math.min(6, parseInt(v.radius || '8', 10)) + 'px' }),
                            h('i', { class: 'look-dot', style: 'background:' + v.color_accent })
                        ),
                        h('span', { class: 'look-name', text: name }),
                        h('span', { class: 'look-desc', text: L.description })
                    );
                    tile.addEventListener('click', function () {
                        Object.keys(v).forEach(function (k) { state.values[k] = v[k]; });
                        state.values.look_preset = name;
                        state.dirty = true;
                        schedulePreview();
                        rerender();
                        toast('Look applied: ' + name);
                    });
                    lookGrid.appendChild(tile);
                });
                return lookGrid;

            case 'cards':
                var cards;
                try { cards = JSON.parse(value || '[]'); } catch (e) { cards = []; }
                if (!Array.isArray(cards)) cards = [];
                var STYLES = { solid: 'Solid colour', soft: 'Soft tint', outline: 'Outline', glass: 'Glass' };
                var ICON_HINT = 'Font Awesome icon name, e.g. globe, discord, credit-card, headset, book, server, gift, store';
                var wrapC = h('div', { class: 'cards-ed' });

                function saveCards(redraw) {
                    set(key, JSON.stringify(cards));
                    if (redraw) drawCards();
                }
                function input(label, val, onIn, attrs) {
                    var el = h('input', Object.assign({ type: 'text', value: val || '' }, attrs || {}));
                    el.addEventListener('input', function () { onIn(el.value); });
                    return h('label', { class: 'cards-ed-field' }, h('span', { text: label }), el);
                }
                function drawCards() {
                    wrapC.innerHTML = '';
                    cards.forEach(function (card, i) {
                        var preview = h('span', { class: 'cards-ed-swatch' + (card.style === 'solid' ? ' is-solid' : ''), style: card.color ? 'background:' + card.color : '' },
                            h('i', { class: 'cards-ed-icon', text: (card.icon || '?').slice(0, 2).toUpperCase() }));
                        var head = h('div', { class: 'cards-ed-head' },
                            preview,
                            h('strong', { text: card.title || 'Untitled card' }),
                            h('span', { class: 'cards-ed-tools' },
                                h('button', { type: 'button', class: 'btn small icon', title: 'Move up', text: '↑', disabled: i === 0 ? 'disabled' : false,
                                    onclick: function () { cards.splice(i - 1, 0, cards.splice(i, 1)[0]); saveCards(true); } }),
                                h('button', { type: 'button', class: 'btn small icon', title: 'Move down', text: '↓', disabled: i === cards.length - 1 ? 'disabled' : false,
                                    onclick: function () { cards.splice(i + 1, 0, cards.splice(i, 1)[0]); saveCards(true); } }),
                                h('button', { type: 'button', class: 'btn small icon danger', title: 'Remove', text: '✕',
                                    onclick: function () { ask({ title: 'Remove "' + (card.title || 'this card') + '"?', danger: true, icon: 'trash-can', confirm: 'Remove' }, function () { cards.splice(i, 1); saveCards(true); }); } })
                            )
                        );
                        var titleSpan = head.querySelector('strong');
                        // Buttons in the <summary> must not open / close the card.
                        head.querySelector('.cards-ed-tools').addEventListener('click', function (e) { e.preventDefault(); });
                        var styleSel = h('select', {});
                        Object.keys(STYLES).forEach(function (k) {
                            var o = h('option', { value: k, text: STYLES[k] });
                            if ((card.style || 'outline') === k) o.selected = true;
                            styleSel.appendChild(o);
                        });
                        styleSel.addEventListener('change', function () { card.style = styleSel.value; saveCards(true); });
                        var picker = h('input', { type: 'color', value: card.color || '#4a63ff' });
                        var clear = h('button', { type: 'button', class: 'btn small', text: 'Theme colour', disabled: card.color ? false : 'disabled' });
                        picker.addEventListener('input', function () { card.color = picker.value; preview.style.background = picker.value; clear.disabled = false;  saveCards(false); });
                        clear.addEventListener('click', function () { card.color = ''; saveCards(true); });

                        var body = h('div', { class: 'cards-ed-body' },
                            input('Title', card.title, function (v) { card.title = v; titleSpan.textContent = v || 'Untitled card'; saveCards(false); }, { maxlength: 40 }),
                            input('Small text', card.text, function (v) { card.text = v; saveCards(false); }, { maxlength: 140 }),
                            input('Link', card.link, function (v) { card.link = v.trim(); saveCards(false); }, { placeholder: 'https://... or /billing', maxlength: 300 }),
                            h('div', { class: 'cards-ed-row' },
                                input('Icon', card.icon, function (v) { card.icon = v.trim().toLowerCase(); preview.firstChild.textContent = (card.icon || '?').slice(0, 2).toUpperCase(); saveCards(false); }, { placeholder: 'globe', title: ICON_HINT, maxlength: 40 }),
                                input('Button', card.button, function (v) { card.button = v; saveCards(false); }, { placeholder: 'Visit', maxlength: 20 })
                            ),
                            h('div', { class: 'cards-ed-row' },
                                h('label', { class: 'cards-ed-field' }, h('span', { text: 'Style' }), styleSel),
                                h('label', { class: 'cards-ed-field' }, h('span', { text: 'Colour' }), h('span', { class: 'colorrow' }, picker, clear))
                            )
                        );
                        var item = h('details', { class: 'cards-ed-item' }, h('summary', {}, head), body);
                        if (i === cards.length - 1 && cards._justAdded) { item.open = true; cards._justAdded = false; }
                        wrapC.appendChild(item);
                    });
                    if (!cards.length) wrapC.appendChild(h('p', { class: 'help', text: 'No cards. Add one below.' }));
                    wrapC.appendChild(h('div', { class: 'cards-ed-bar' },
                        h('button', { type: 'button', class: 'btn small', text: '+ Add card', disabled: cards.length >= 8 ? 'disabled' : false, onclick: function () {
                            cards.push({ title: 'New card', text: 'Short description', link: '/', icon: 'star', style: 'outline', color: '', button: 'Visit' });
                            cards._justAdded = true;
                            saveCards(true);
                        } }),
                        h('button', { type: 'button', class: 'btn small', text: 'Reset to default', onclick: function () {
                            ask({ title: 'Reset the cards?', text: 'Your cards are replaced with the default Website / Discord / Billing / Support cards.', icon: 'rotate-left', confirm: 'Reset cards' }, function () {
                                try { cards = JSON.parse(E.defaults[key] || '[]'); } catch (e) { cards = []; }
                                saveCards(true);
                            });
                        } }),
                        h('span', { class: 'help', text: cards.length + ' / 8' })
                    ));
                }
                drawCards();
                return h('div', { class: 'field' }, h('label', { text: field.label }), wrapC,
                    h('p', { class: 'help', text: 'Icons: any Font Awesome Free name (globe, discord, credit-card, headset, book, server, gift...). Links starting with http open in a new tab.' }));

            case 'links':
                var links;
                try { links = JSON.parse(value || '[]'); } catch (e) { links = []; }
                if (!Array.isArray(links)) links = [];
                var wrapL = h('div', { class: 'links-ed' });
                var openPicker = null;

                function saveLinks(redraw) {
                    set(key, JSON.stringify(links));
                    if (redraw) drawLinks();
                }
                function closePicker() { if (openPicker) { openPicker.remove(); openPicker = null; } }
                function iconPicker(link, anchorBtn) {
                    closePicker();
                    var pop = h('div', { class: 'icon-pop' });
                    var search = h('input', { type: 'search', placeholder: 'Search or type any Font Awesome name...', class: 'icon-pop-search' });
                    var grid = h('div', { class: 'icon-pop-grid' });
                    function drawIcons() {
                        grid.innerHTML = '';
                        var q = search.value.trim().toLowerCase();
                        var list = LINK_ICONS.filter(function (n) { return !q || n.indexOf(q) !== -1; });
                        if (q && /^[a-z0-9-]{2,40}$/.test(q) && list.indexOf(q) === -1) list.unshift(q);
                        list.forEach(function (name) {
                            var b = h('button', { type: 'button', class: 'icon-pop-item' + (link.icon === name ? ' on' : ''), title: name, html: faIcon(name) });
                            b.addEventListener('click', function () { link.icon = name; closePicker(); saveLinks(true); });
                            grid.appendChild(b);
                        });
                        if (!list.length) grid.appendChild(h('p', { class: 'help', text: 'No icon found.' }));
                    }
                    search.addEventListener('input', drawIcons);
                    pop.appendChild(search);
                    pop.appendChild(grid);
                    drawIcons();
                    anchorBtn.parentNode.appendChild(pop);
                    openPicker = pop;
                    setTimeout(function () { search.focus(); }, 0);
                }
                function drawLinks() {
                    closePicker();
                    wrapL.innerHTML = '';
                    var list = h('div', { class: 'links-ed-list' });
                    links.forEach(function (link, i) {
                        var iconBtn = h('button', { type: 'button', class: 'links-ed-icon', title: 'Change icon', html: faIcon(link.icon || 'link') });
                        if (link.color) iconBtn.style.color = link.color;
                        iconBtn.addEventListener('click', function (e) { e.stopPropagation(); if (openPicker && openPicker.parentNode === iconBtn.parentNode) closePicker(); else iconPicker(link, iconBtn); });
                        var label = h('input', { type: 'text', value: link.label || '', placeholder: 'Name', maxlength: 32, class: 'links-ed-label' });
                        label.addEventListener('input', function () { link.label = label.value; saveLinks(false); });
                        var url = h('input', { type: 'text', value: link.url || '', placeholder: 'https://... or /page', maxlength: 300, class: 'links-ed-url' });
                        url.addEventListener('input', function () {
                            link.url = url.value.trim();
                            row.classList.toggle('is-bad', !!link.url && !/^(https?:\/\/|\/|mailto:)\S+$/i.test(link.url));
                            saveLinks(false);
                        });
                        var badge = h('input', { type: 'text', value: link.badge || '', placeholder: 'Badge', maxlength: 12, class: 'links-ed-badge', title: 'Small badge, e.g. New or Sale (optional)' });
                        badge.addEventListener('input', function () { link.badge = badge.value; saveLinks(false); });
                        var color = h('input', { type: 'color', value: link.color || '#8b8b96', title: 'Icon colour' });
                        color.addEventListener('input', function () { link.color = color.value; iconBtn.style.color = color.value; saveLinks(false); });
                        var resetColor = h('button', { type: 'button', class: 'btn small', text: 'Auto', title: 'Use the theme colour', disabled: link.color ? false : 'disabled' });
                        resetColor.addEventListener('click', function () { link.color = ''; saveLinks(true); });
                        var newtab = h('input', { type: 'checkbox' });
                        newtab.checked = link.newtab !== false;
                        newtab.addEventListener('change', function () { link.newtab = newtab.checked; saveLinks(false); });
                        var row = h('div', { class: 'links-ed-row' },
                            h('div', { class: 'links-ed-main' },
                                h('span', { class: 'links-ed-iconwrap' }, iconBtn),
                                h('div', { class: 'links-ed-inputs' }, label, url),
                                h('span', { class: 'links-ed-tools' },
                                    h('button', { type: 'button', class: 'btn small icon', title: 'Move up', text: '↑', disabled: i === 0 ? 'disabled' : false,
                                        onclick: function () { links.splice(i - 1, 0, links.splice(i, 1)[0]); saveLinks(true); } }),
                                    h('button', { type: 'button', class: 'btn small icon', title: 'Move down', text: '↓', disabled: i === links.length - 1 ? 'disabled' : false,
                                        onclick: function () { links.splice(i + 1, 0, links.splice(i, 1)[0]); saveLinks(true); } }),
                                    h('button', { type: 'button', class: 'btn small icon danger', title: 'Remove', text: '✕',
                                        onclick: function () { links.splice(i, 1); saveLinks(true); } })
                                )
                            ),
                            h('div', { class: 'links-ed-extra' },
                                h('label', { class: 'links-ed-check' }, newtab, h('span', { text: 'New tab' })),
                                badge,
                                h('span', { class: 'links-ed-color' }, color, resetColor)
                            )
                        );
                        if (link.url && !/^(https?:\/\/|\/|mailto:)\S+$/i.test(link.url)) row.classList.add('is-bad');
                        list.appendChild(row);
                    });
                    if (!links.length) list.appendChild(h('div', { class: 'links-ed-empty', text: 'No links yet. Add one of the ready-made links below or a custom one.' }));
                    wrapL.appendChild(list);

                    var quick = h('div', { class: 'links-ed-quick' });
                    LINK_PRESETS.forEach(function (p) {
                        var used = links.some(function (l) { return l.label === p.label; });
                        var b = h('button', { type: 'button', class: 'links-ed-chip', disabled: used || links.length >= 12 ? 'disabled' : false, html: faIcon(p.icon) + '<span>' + p.label + '</span>' });
                        b.addEventListener('click', function () {
                            links.push({ label: p.label, url: p.url, icon: p.icon, color: p.color || '', badge: '', newtab: p.url.indexOf('http') === 0 });
                            saveLinks(true);
                            var rows = wrapL.querySelectorAll('.links-ed-url');
                            var last = rows[rows.length - 1];
                            if (last) { last.focus(); last.select(); }
                        });
                        quick.appendChild(b);
                    });
                    var custom = h('button', { type: 'button', class: 'links-ed-chip is-custom', disabled: links.length >= 12 ? 'disabled' : false, html: faIcon('plus') + '<span>Custom link</span>' });
                    custom.addEventListener('click', function () {
                        links.push({ label: 'New link', url: 'https://', icon: 'link', color: '', badge: '', newtab: true });
                        saveLinks(true);
                        var inputs = wrapL.querySelectorAll('.links-ed-label');
                        var last = inputs[inputs.length - 1];
                        if (last) { last.focus(); last.select(); }
                    });
                    quick.appendChild(custom);
                    wrapL.appendChild(h('div', { class: 'links-ed-add' }, h('span', { class: 'links-ed-add-title', text: 'Add a link · ' + links.length + ' / 12' }), quick));
                }
                document.addEventListener('click', function (e) { if (openPicker && !openPicker.contains(e.target)) closePicker(); });
                drawLinks();
                return h('div', { class: 'field' }, h('label', { text: field.label }), wrapL,
                    field.help ? h('p', { class: 'help', text: field.help }) : null);

            case 'ovlayout':
                var ovBlocks = field.blocks || [];
                var ovMeta = {};
                ovBlocks.forEach(function (b) { ovMeta[b.id] = b; });
                var ovItems;
                try { ovItems = JSON.parse(value || '[]'); } catch (e) { ovItems = []; }
                if (!Array.isArray(ovItems)) ovItems = [];
                var ovSeen = {};
                ovItems = ovItems.filter(function (it) {
                    if (!it || !ovMeta[it.id] || ovSeen[it.id]) return false;
                    ovSeen[it.id] = true;
                    return true;
                });
                // Nothing stored (or reset to defaults): start from the default layout. Otherwise blocks missing from a saved layout are added switched off.
                var ovFresh = ovItems.length === 0;
                ovBlocks.forEach(function (b) { if (!ovSeen[b.id]) ovItems.push({ id: b.id, on: ovFresh ? b.on !== false : false, span: b.span, style: b.style }); });
                var ovWrap = h('div', { class: 'ovl' });
                var OV_SPANS = [[3, '\u00BC'], [4, '\u2153'], [6, '\u00BD'], [8, '\u2154'], [12, 'Full']];
                var OV_STYLES = { chart: 'Chart', ring: 'Ring', both: 'Both' };
                var ovDrag = -1;

                function ovSave(redraw) {
                    set(key, JSON.stringify(ovItems));
                    if (redraw) ovDraw();
                }
                function ovMove(from, to) {
                    if (from === to || from < 0 || to < 0 || from >= ovItems.length || to >= ovItems.length) return;
                    ovItems.splice(to, 0, ovItems.splice(from, 1)[0]);
                    ovSave(true);
                }
                function ovDraw() {
                    ovWrap.innerHTML = '';
                    var list = h('div', { class: 'ovl-list' });
                    ovItems.forEach(function (it, i) {
                        var m = ovMeta[it.id];
                        var row = h('div', { class: 'ovl-row' + (it.on ? '' : ' off'), draggable: 'true' });
                        row.addEventListener('dragstart', function (e) {
                            ovDrag = i;
                            row.classList.add('dragging');
                            try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', it.id); } catch (err) { /* ignore */ }
                        });
                        row.addEventListener('dragend', function () {
                            ovDrag = -1;
                            row.classList.remove('dragging');
                            list.querySelectorAll('.drop-before,.drop-after').forEach(function (n) { n.classList.remove('drop-before', 'drop-after'); });
                        });
                        row.addEventListener('dragover', function (e) {
                            if (ovDrag < 0) return;
                            e.preventDefault();
                            var r = row.getBoundingClientRect();
                            var after = e.clientY > r.top + r.height / 2;
                            list.querySelectorAll('.drop-before,.drop-after').forEach(function (n) { n.classList.remove('drop-before', 'drop-after'); });
                            if (ovDrag !== i) row.classList.add(after ? 'drop-after' : 'drop-before');
                        });
                        row.addEventListener('drop', function (e) {
                            if (ovDrag < 0) return;
                            e.preventDefault();
                            var r = row.getBoundingClientRect();
                            var after = e.clientY > r.top + r.height / 2;
                            var to = i + (after ? 1 : 0);
                            if (ovDrag < to) to -= 1;
                            ovMove(ovDrag, to);
                        });

                        var eye = h('button', { type: 'button', class: 'ovl-eye' + (it.on ? ' on' : ''), title: it.on ? 'Shown - click to hide' : 'Hidden - click to show', 'aria-pressed': it.on ? 'true' : 'false', html: faIcon(it.on ? 'eye' : 'eye-slash') });
                        eye.addEventListener('click', function () { it.on = !it.on; ovSave(true); });

                        var spans = h('span', { class: 'ovl-spans', role: 'radiogroup', 'aria-label': 'Width' });
                        OV_SPANS.forEach(function (sp) {
                            var b = h('button', { type: 'button', class: 'ovl-span' + (it.span === sp[0] ? ' active' : ''), title: sp[0] === 12 ? 'Full width' : sp[0] + ' of 12 columns', text: sp[1], role: 'radio', 'aria-checked': it.span === sp[0] ? 'true' : 'false' });
                            b.addEventListener('click', function () { it.span = sp[0]; ovSave(true); });
                            spans.appendChild(b);
                        });

                        var styles = null;
                        if (m.styles) {
                            styles = h('span', { class: 'ovl-styles', role: 'radiogroup', 'aria-label': 'Look' });
                            m.styles.forEach(function (st) {
                                var b = h('button', { type: 'button', class: 'ovl-style' + ((it.style || m.style) === st ? ' active' : ''), text: OV_STYLES[st] || st, role: 'radio', 'aria-checked': (it.style || m.style) === st ? 'true' : 'false' });
                                b.addEventListener('click', function () { it.style = st; ovSave(true); });
                                styles.appendChild(b);
                            });
                        }

                        row.appendChild(h('div', { class: 'ovl-main' },
                            h('span', { class: 'ovl-grip', title: 'Drag to move', html: '\u22EE\u22EE' }),
                            h('span', { class: 'ovl-icon', html: faIcon(m.icon || 'square') }),
                            h('span', { class: 'ovl-name' }, h('b', { text: m.label }), m.help ? h('small', { text: m.help }) : null),
                            h('span', { class: 'ovl-tools' },
                                h('button', { type: 'button', class: 'btn small icon', title: 'Move up', text: '\u2191', disabled: i === 0 ? 'disabled' : false, onclick: function () { ovMove(i, i - 1); } }),
                                h('button', { type: 'button', class: 'btn small icon', title: 'Move down', text: '\u2193', disabled: i === ovItems.length - 1 ? 'disabled' : false, onclick: function () { ovMove(i, i + 1); } }),
                                eye
                            )
                        ));
                        if (it.on) row.appendChild(h('div', { class: 'ovl-opts' }, h('span', { class: 'ovl-lbl', text: 'Width' }), spans, styles ? h('span', { class: 'ovl-lbl', text: 'Look' }) : null, styles));
                        list.appendChild(row);
                    });
                    ovWrap.appendChild(list);
                    ovWrap.appendChild(h('div', { class: 'ovl-foot' },
                        h('button', {
                            type: 'button', class: 'btn small', text: 'Reset layout',
                            onclick: function () {
                                ovItems = ovBlocks.map(function (b) { return { id: b.id, on: b.on !== false, span: b.span, style: b.style }; });
                                ovSave(true);
                            }
                        }),
                        h('span', { class: 'help', text: 'Blocks narrower than the full width sit side by side when they fit.' })
                    ));
                }
                ovDraw();
                return h('div', { class: 'field' }, field.label ? h('label', { text: field.label }) : null, ovWrap,
                    field.help ? h('p', { class: 'help', text: field.help }) : null);

            case 'seopreview':
                var box = h('div', { class: 'seo-preview' });
                var drawSeo = function () {
                    var v = state.values;
                    var title = (v.seo_title || v.site_name || 'Pterodactyl').trim();
                    var desc = (v.seo_description || '').trim();
                    var host = (v.seo_canonical || location.origin).replace(/^https?:\/\//, '').replace(/\/.*$/, '');
                    var img = v.seo_image || '';
                    var bgImg = v.seo_auto_bg === 'theme' ? '' : (v.login_image || '/nexora/auth-bg.webp');
                    var auto = '<div class="og-auto' + (bgImg ? ' has-photo' : '') + '" style="--p:' + esc(v.color_primary || '#4a63ff') + ';' + (bgImg ? 'background-image:url(' + esc(bgImg) + ')' : '') + '">' +
                        '<img src="' + esc(v.logo_dark || '/nexora/logo.png') + '" alt="">' +
                        '<b>' + esc(title) + '</b><i>' + esc((v.seo_auto_tagline || desc || 'Manage your game servers in one place.').slice(0, 120)) + '</i><u>' + esc(host) + '</u></div>';
                    var small = v.seo_twitter_card === 'summary';
                    box.innerHTML =
                        '<p class="seo-label">Google</p>' +
                        '<div class="serp' + (v.seo_index === '1' ? '' : ' is-off') + '">' +
                        '<div class="serp-site"><span class="serp-fav">' + (v.seo_favicon ? '<img src="' + esc(v.seo_favicon) + '" alt="">' : '') + '</span><span><b>' + esc(v.site_name || title) + '</b><small>https://' + esc(host) + '</small></span></div>' +
                        '<div class="serp-title">' + esc(title.slice(0, 60)) + '</div>' +
                        '<div class="serp-desc">' + (desc ? esc(desc.slice(0, 160)) + (desc.length > 160 ? '…' : '') : '<em>Add a description below.</em>') + '</div>' +
                        (v.seo_index === '1' ? '' : '<div class="serp-block">Hidden from search engines – turn on "Allow Search Engines" to appear in Google.</div>') +
                        '</div>' +
                        '<p class="seo-label">Link preview (Discord)</p>' +
                        '<div class="og-card' + (small ? ' is-small' : '') + '"><div class="og-text"><small>' + esc(v.site_name || title) + '</small><b>' + esc(title) + '</b>' + (desc ? '<p>' + esc(desc.slice(0, 200)) + '</p>' : '') + '</div>' +
                        '<div class="og-img">' + (img ? '<img src="' + esc(img) + '" alt="">' : auto) + '</div></div>' +
                        (img ? '' : '<p class="seo-hint">No image uploaded: this automatic image is used (made on the server after saving).</p>');
                };
                drawSeo();
                watchers.push(function (k) { if (/^(seo_|site_name|logo_dark|login_image|color_primary)/.test(k)) { if (box.isConnected) drawSeo(); } });
                return box;

            case 'announcements':
                var anns;
                try { anns = JSON.parse(value || '[]'); } catch (e) { anns = []; }
                if (!Array.isArray(anns)) anns = [];
                var annWrap = h('div', { class: 'ann-ed' });
                var openId = null;
                var TYPES = { info: ['Info', '#4a63ff', 'circle-info'], success: ['Success', '#22c55e', 'circle-check'], warning: ['Warning', '#f59e0b', 'triangle-exclamation'], danger: ['Danger', '#ef4444', 'circle-exclamation'], promo: ['Promo', '#a855f7', 'gift'] };
                var STYLES = { card: 'Card', banner: 'Banner', glass: 'Glass', minimal: 'Minimal' };
                var TARGETS = { panel: 'Whole panel', dashboard: 'Dashboard', servers: 'All servers', nodes: 'Servers on nodes' };
                var ANN_ICONS = ['circle-info', 'triangle-exclamation', 'screwdriver-wrench', 'bullhorn', 'gift', 'percent', 'rocket', 'star', 'server', 'shield-halved', 'bolt', 'calendar-days', 'heart', 'circle-check', 'clock'];
                var TEMPLATES = [
                    { title: 'Scheduled maintenance', message: 'The panel will be unavailable on **Sunday 03:00–04:00 CET** while we upgrade our systems.', type: 'warning', style: 'card', icon: 'screwdriver-wrench', target: 'panel' },
                    { title: 'Node maintenance', message: 'This server\'s node restarts tonight at 03:00. Your server will be back in a few minutes.', type: 'warning', style: 'card', icon: 'server', target: 'nodes' },
                    { title: 'New feature', message: 'You can now install plugins and mods with one click from the server menu.', type: 'success', style: 'glass', icon: 'rocket', target: 'panel' },
                    { title: 'Black Friday – 30% off', message: 'Upgrade any plan this week and save 30%.', type: 'promo', style: 'banner', icon: 'gift', target: 'dashboard', button: 'View plans', url: 'https://' }
                ];
                var saveAnns = function (redraw) { set(key, JSON.stringify(anns)); if (redraw) drawAnns(); };
                var uid = function () { return Math.random().toString(36).slice(2, 10); };
                var esc2 = function (t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
                var richPrev = function (t) { return esc2(t).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>'); };
                var previewHtml = function (a) {
                    var t = TYPES[a.type] || TYPES.info;
                    var col = a.color || t[1];
                    return '<div class="ann-prev" data-style="' + esc2(a.style || 'card') + '" style="--ann:' + esc2(col) + '">' +
                        '<span class="ann-prev-ico"><i class="fa-solid fa-' + esc2(a.icon || t[2]) + '"></i></span>' +
                        '<span class="ann-prev-body">' + (a.title ? '<b>' + esc2(a.title) + '</b>' : '') + (a.message ? '<span>' + richPrev(a.message) + '</span>' : '') + '</span>' +
                        (a.button ? '<span class="ann-prev-btn">' + esc2(a.button) + '</span>' : '') +
                        (a.dismissible !== false ? '<span class="ann-prev-x">&times;</span>' : '') + '</div>';
                };
                var pillsOf = function (opts, cur, onPick, colors) {
                    var box = h('div', { class: 'pills wrap' });
                    Object.keys(opts).forEach(function (k) {
                        var label = Array.isArray(opts[k]) ? opts[k][0] : opts[k];
                        var b = h('button', { type: 'button', class: 'pill' + (k === cur ? ' active' : '') },
                            colors ? h('i', { class: 'dot', style: 'background:' + opts[k][1] }) : null, h('span', { text: label }));
                        b.addEventListener('click', function () { onPick(k); });
                        box.appendChild(b);
                    });
                    return box;
                };
                var fieldBox = function (label, control, help) {
                    return h('label', { class: 'ann-field' }, h('span', { text: label }), control, help ? h('small', { text: help }) : null);
                };
                var drawAnns = function () {
                    annWrap.innerHTML = '';
                    anns.forEach(function (a, i) {
                        var isOpen = openId === a.id;
                        var prev = h('div', { class: 'ann-ed-prev', html: previewHtml(a) });
                        var onOff = h('input', { type: 'checkbox', role: 'switch', checked: a.enabled !== false ? 'checked' : false, title: 'Show this announcement' });
                        onOff.addEventListener('click', function (e) { e.stopPropagation(); });
                        onOff.addEventListener('change', function () { a.enabled = onOff.checked; item.classList.toggle('is-off', !onOff.checked); saveAnns(false); });
                        var head = h('div', { class: 'ann-ed-head' },
                            h('label', { class: 'addon-switch', onclick: function (e) { e.stopPropagation(); } }, onOff, h('span', { class: 'switch' })),
                            h('span', { class: 'ann-ed-meta', text: (TARGETS[a.target] || 'Whole panel') + (a.target === 'nodes' ? ' (' + (a.nodes || []).length + ')' : '') + (a.ends ? ' · until ' + a.ends.replace('T', ' ') : '') }),
                            h('span', { class: 'ann-ed-tools' },
                                h('button', { type: 'button', class: 'btn small icon', title: 'Move up', text: '↑', disabled: i === 0 ? 'disabled' : false, onclick: function (e) { e.stopPropagation(); anns.splice(i - 1, 0, anns.splice(i, 1)[0]); saveAnns(true); } }),
                                h('button', { type: 'button', class: 'btn small icon', title: 'Move down', text: '↓', disabled: i === anns.length - 1 ? 'disabled' : false, onclick: function (e) { e.stopPropagation(); anns.splice(i + 1, 0, anns.splice(i, 1)[0]); saveAnns(true); } }),
                                h('button', { type: 'button', class: 'btn small icon danger', title: 'Delete', text: '✕', onclick: function (e) { e.stopPropagation(); ask({ title: 'Delete this announcement?', danger: true, icon: 'trash-can', confirm: 'Delete' }, function () { anns.splice(i, 1); saveAnns(true); }); } })
                            )
                        );
                        var item = h('div', { class: 'ann-ed-item' + (isOpen ? ' open' : '') + (a.enabled === false ? ' is-off' : '') }, head, prev);
                        prev.addEventListener('click', function () { openId = isOpen ? null : a.id; drawAnns(); });
                        if (isOpen) {
                            var refresh = function () { prev.innerHTML = previewHtml(a); saveAnns(false); };
                            var title = h('input', { type: 'text', value: a.title || '', maxlength: 100, placeholder: 'Title' });
                            title.addEventListener('input', function () { a.title = title.value; refresh(); });
                            var msg = h('textarea', { rows: 3, class: 'plain', maxlength: 1000, placeholder: 'Message. **bold** and links work.' }, a.message || '');
                            msg.addEventListener('input', function () { a.message = msg.value; refresh(); });
                            var btnText = h('input', { type: 'text', value: a.button || '', maxlength: 30, placeholder: 'Read more' });
                            btnText.addEventListener('input', function () { a.button = btnText.value; refresh(); });
                            var url = h('input', { type: 'text', value: a.url || '', maxlength: 300, placeholder: 'https://... or /account' });
                            url.addEventListener('input', function () { a.url = url.value.trim(); saveAnns(false); });
                            var starts = h('input', { type: 'datetime-local', value: a.starts || '' });
                            starts.addEventListener('change', function () { a.starts = starts.value; saveAnns(false); });
                            var ends = h('input', { type: 'datetime-local', value: a.ends || '' });
                            ends.addEventListener('change', function () { a.ends = ends.value; saveAnns(true); });
                            var dis = h('input', { type: 'checkbox', checked: a.dismissible !== false ? 'checked' : false });
                            dis.addEventListener('change', function () { a.dismissible = dis.checked; refresh(); });
                            var color = h('input', { type: 'color', value: a.color || (TYPES[a.type] || TYPES.info)[1] });
                            color.addEventListener('input', function () { a.color = color.value; refresh(); });
                            var icons = h('div', { class: 'ann-icons' });
                            ANN_ICONS.forEach(function (ic) {
                                var b = h('button', { type: 'button', class: 'icon-pop-item' + (a.icon === ic ? ' on' : ''), title: ic, html: '<i class="fa-solid fa-' + ic + '"></i>' });
                                b.addEventListener('click', function () { a.icon = a.icon === ic ? '' : ic; saveAnns(true); });
                                icons.appendChild(b);
                            });
                            var nodesBox = null;
                            if (a.target === 'nodes') {
                                nodesBox = h('div', { class: 'ann-nodes' });
                                (E.nodes || []).forEach(function (n) {
                                    var on = (a.nodes || []).indexOf(n.id) !== -1;
                                    var b = h('button', { type: 'button', class: 'pill' + (on ? ' active' : ''), title: n.fqdn }, h('i', { class: 'fa-solid fa-server' }), h('span', { text: n.name }));
                                    b.addEventListener('click', function () {
                                        a.nodes = a.nodes || [];
                                        var at = a.nodes.indexOf(n.id);
                                        if (at === -1) a.nodes.push(n.id); else a.nodes.splice(at, 1);
                                        saveAnns(true);
                                    });
                                    nodesBox.appendChild(b);
                                });
                                if (!(E.nodes || []).length) nodesBox.appendChild(h('p', { class: 'help', text: 'No nodes found.' }));
                            }
                            item.appendChild(h('div', { class: 'ann-ed-body' },
                                fieldBox('Title', title),
                                fieldBox('Message', msg),
                                fieldBox('Type', pillsOf(TYPES, a.type || 'info', function (k) { a.type = k; a.color = ''; saveAnns(true); }, true)),
                                fieldBox('Look', pillsOf(STYLES, a.style || 'card', function (k) { a.style = k; saveAnns(true); })),
                                fieldBox('Icon', icons),
                                fieldBox('Show on', pillsOf(TARGETS, a.target || 'panel', function (k) { a.target = k; saveAnns(true); }), a.target === 'nodes' ? 'Shown when someone opens a server on one of these nodes:' : null),
                                nodesBox,
                                h('div', { class: 'ann-row' }, fieldBox('Button text', btnText), fieldBox('Button link', url)),
                                h('div', { class: 'ann-row' }, fieldBox('Show from', starts), fieldBox('Show until', ends)),
                                h('div', { class: 'ann-row' },
                                    h('label', { class: 'ann-check' }, dis, h('span', { text: 'People can close it' })),
                                    h('span', { class: 'ann-color' }, color, h('button', { type: 'button', class: 'btn small', text: 'Reset', title: 'Use the colour of the type', onclick: function () { a.color = ''; saveAnns(true); } }))
                                )
                            ));
                        }
                        annWrap.appendChild(item);
                    });
                    if (!anns.length) annWrap.appendChild(h('div', { class: 'links-ed-empty', text: 'No announcements yet. Start from a template or a blank one.' }));
                    var quick = h('div', { class: 'links-ed-quick' });
                    TEMPLATES.forEach(function (tp) {
                        var b = h('button', { type: 'button', class: 'links-ed-chip', disabled: anns.length >= 20 ? 'disabled' : false, html: '<i class="fa-solid fa-' + tp.icon + '"></i><span>' + esc2(tp.title) + '</span>' });
                        b.addEventListener('click', function () {
                            var n = JSON.parse(JSON.stringify(tp)); n.id = uid(); n.enabled = true; n.dismissible = true; n.nodes = []; n.button = n.button || ''; n.url = n.url || '';
                            anns.unshift(n); openId = n.id; saveAnns(true);
                        });
                        quick.appendChild(b);
                    });
                    var blank = h('button', { type: 'button', class: 'links-ed-chip is-custom', disabled: anns.length >= 20 ? 'disabled' : false, html: '<i class="fa-solid fa-plus"></i><span>Blank</span>' });
                    blank.addEventListener('click', function () {
                        var n = { id: uid(), enabled: true, title: 'New announcement', message: '', type: 'info', style: 'card', icon: '', color: '', target: 'panel', nodes: [], button: '', url: '', dismissible: true, starts: '', ends: '' };
                        anns.unshift(n); openId = n.id; saveAnns(true);
                    });
                    quick.appendChild(blank);
                    annWrap.insertBefore(h('div', { class: 'links-ed-add' }, h('span', { class: 'links-ed-add-title', text: 'New announcement · ' + anns.length + ' / 20' }), quick), annWrap.firstChild);
                };
                drawAnns();
                return h('div', { class: 'field' }, annWrap,
                    h('p', { class: 'help', text: 'Click an announcement to edit it. Changes show in the preview right away; press Save Changes to publish.' }));

            case 'preloaderpreview':
                return preloaderStage();

            case 'loadbarpreview':
                return loadbarStage();

            case 'conpreview':
                return conPreview();

            case 'websiteeditor':
                return websiteEditor();

            case 'animstudio':
                return animStudio(field);

            case 'animrules':
                return animRules(field, value);

            case 'helpcenter':
                return helpCenter(field);

            case 'kbarticles':
                return kbEditor(field, value);

            case 'planwizard':
                return planWizardField();


            case 'sbpreview':
                return sbPreview();

            case 'capreview':
                return capPreview();

            case 'adplaces':
                return adPlacesField(field);

            case 'adpages':
                return adPagesField(field);

            case 'preloaderpages':
                return adPagesField(field, PRELOADER_PAGES, 'Only these pages show the loading screen. Pick none and it is never shown.');

            case 'authpresets':
                return authPresets(field);

            case 'conpresets':
                return conPresets(field);

            case 'choice':
                if (field.gallery === 'preloader') return preloaderGallery(field, value, needsRerender ? rerender : null);
                if (field.gallery === 'loadbar') return loadbarGallery(field, value, needsRerender ? rerender : null);
                if (field.gallery === 'pattern') return patternGallery(field, value, needsRerender ? rerender : null);
                var sbTiles = SB_TILES.indexOf(key) !== -1;
                var optCount = Object.keys(field.options).length;
                var grid2 = h('div', { class: 'choices' + (sbTiles ? ' is-sb' : optCount === 4 ? ' is-2col' : optCount === 7 || optCount === 8 ? ' is-4col' : '') });
                // 1.60.1: sidebar pictures are tall and sit in even rows (6 -> 3 + 3, 4 -> one row, 5 -> one row).
                if (sbTiles) grid2.style.setProperty('--n', String(optCount <= 5 ? optCount : Math.ceil(optCount / 2)));
                Object.keys(field.options).forEach(function (opt) {
                    var tile = h('button', { type: 'button', class: 'choice' + (opt === value ? ' active' : ''), 'aria-pressed': opt === value ? 'true' : 'false' },
                        h('span', { class: 'choice-art', html: sbTiles ? sbTileArt(key, opt, optCount) : miniPreview(field.preview || field.key, opt) }),
                        h('span', { class: 'choice-label', text: String(field.options[opt]).split(' – ')[0] })
                    );
                    tile.title = field.options[opt];
                    tile.addEventListener('click', function () {
                        set(key, opt);
                        grid2.querySelectorAll('.choice').forEach(function (c) { c.classList.remove('active'); c.setAttribute('aria-pressed', 'false'); });
                        tile.classList.add('active'); tile.setAttribute('aria-pressed', 'true');
                        var d = grid2.parentNode && grid2.parentNode.querySelector('.choice-desc');
                        if (d) d.textContent = field.options[opt];
                        if (needsRerender) rerender();
                    });
                    grid2.appendChild(tile);
                });
                return h('div', { class: 'field' },
                    h('label', { text: field.label }),
                    grid2,
                    h('p', { class: 'choice-desc', text: field.options[value] || '' }),
                    field.help ? h('p', { class: 'help', text: field.help }) : null
                );

            case 'steps':
                var ol = h('ol', { class: 'steps' });
                (field.items || []).forEach(function (step, i) {
                    ol.appendChild(h('li', {}, h('span', { class: 'step-n', text: String(i + 1) }), h('span', { text: step })));
                });
                return h('div', { class: 'field' }, h('p', { class: 'steps-title', text: 'How to set it up' }), ol);

            case 'download':
                // 1.8.40: a file to download from the theme (e.g. the Nexora Storage egg).
                var dl = h('a', { class: 'dl-btn', href: field.href, download: '' },
                    h('span', { class: 'dl-ico', html: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></svg>' }),
                    h('span', { class: 'dl-text' },
                        h('strong', { text: field.label }),
                        h('small', { text: String(field.href || '').split('/').pop() })
                    )
                );
                return h('div', { class: 'field' }, dl, field.help ? h('p', { class: 'help', text: field.help }) : null);

            case 'eggpicker':
                var KINDS = {
                    plugin_installer_eggs: [/paper|spigot|bukkit|purpur|folia|pufferfish|mohist|arclight|magma|leaf|plugin/i, 'Plugins', 'Paper / Spigot / Purpur / Folia / Bukkit'],
                    mod_installer_eggs: [/fabric|forge|quilt|mohist|arclight|magma|modded|modpack|curseforge|ftb/i, 'Mods', 'Fabric / Forge / NeoForge / Quilt'],
                    software_eggs: [/minecraft|paper|spigot|bukkit|purpur|folia|pufferfish|fabric|forge|quilt|vanilla|velocity|bungee|waterfall|mohist|arclight|magma|sponge|leaf/i, 'MC', 'Minecraft'],
                    fivem_eggs: [/five\s*m|red\s*m|fxserver|cfx|gta|rdr/i, 'FXServer', 'FiveM / RedM'],
                    hytale_eggs: [/hytale/i, 'Hytale', 'Hytale'],
                    rust_eggs: [/\brust\b|oxide|carbon|umod/i, 'Rust', 'Rust (Oxide / Carbon)'],
                    dayz_eggs: [/day\s*z/i, 'DayZ', 'DayZ'],
                    free_eggs: [/./, '', 'any game'],
                    world_eggs: [/minecraft|paper|spigot|bukkit|purpur|folia|pufferfish|fabric|forge|quilt|vanilla|mohist|arclight|magma|sponge|leaf/i, 'Java', 'Minecraft Java'],
                    egg_switch_from: [/./, '', 'any game'],
                    storage_eggs: [/storage|sftp|backup|drive|cloud/i, 'Storage', 'Nexora Storage'],
                    egg_switch_to: [/./, '', 'any game'],
                    subdomains_eggs: [/./, '', 'any game'],
                    db_fivem_eggs: [/five\s*m|red\s*m|fxserver|cfx|gta|rdr|txadmin/i, 'FXServer', 'FiveM / RedM'],
                    subdomains_srv_eggs: [/minecraft|paper|spigot|bukkit|purpur|folia|pufferfish|fabric|forge|quilt|vanilla|velocity|bungee|waterfall|mohist|arclight|magma|sponge|leaf/i, 'Java', 'Minecraft Java'],
                    minecraft_eggs: [/minecraft|paper|spigot|bukkit|purpur|folia|pufferfish|fabric|forge|quilt|vanilla|mohist|arclight|magma|sponge|leaf/i, 'Java', 'Minecraft Java']
                };
                var kindDef = KINDS[field.key] || KINDS.plugin_installer_eggs;
                var NOT = (field.key === 'fivem_eggs' || field.key === 'software_eggs' || field.key === 'hytale_eggs' || field.key === 'rust_eggs' || field.key === 'dayz_eggs' || field.key === 'free_eggs' || field.key === 'egg_switch_from' || field.key === 'egg_switch_to' || field.key === 'subdomains_eggs' || field.key === 'db_fivem_eggs') ? /$^/ : field.key === 'subdomains_srv_eggs' ? /bedrock|pocketmine|nukkit/i : /bungee|velocity|waterfall|bedrock|pocketmine|nukkit|geyser/i;
                var MC = { test: function (t) { return kindDef[0].test(t) && !NOT.test(t); } };
                var picked = String(value || '').split(',').filter(Boolean);
                var disabled = (field.key === 'plugin_installer_eggs' && state.values.plugin_installer !== '1') || (field.key === 'mod_installer_eggs' && state.values.mod_installer !== '1') || (field.key === 'fivem_eggs' && state.values.fivem_artifacts !== '1') || (field.key === 'software_eggs' && state.values.software_installer !== '1') || (field.key === 'hytale_eggs' && state.values.hytale_plugins !== '1') || (field.key === 'rust_eggs' && state.values.rust_mods !== '1' && state.values.rust_wipe !== '1' && state.values.rust_players !== '1') || (field.key === 'dayz_eggs' && state.values.dayz_mods !== '1') || (field.key === 'free_eggs' && state.values.free_servers !== '1') || ((field.key === 'egg_switch_from' || field.key === 'egg_switch_to') && state.values.egg_switch !== '1') || (field.key === 'world_eggs' && state.values.world_installer !== '1') || ((field.key === 'subdomains_eggs' || field.key === 'subdomains_srv_eggs') && state.values.subdomains_enabled !== '1');
                var box = h('div', { class: 'eggpick' + (disabled ? ' is-disabled' : '') });
                var count = h('span', { class: 'eggpick-count' });
                var filter = h('input', { type: 'search', placeholder: 'Filter eggs...', class: 'eggpick-filter' });
                var listEl = h('div', { class: 'eggpick-list' });

                function save() {
                    count.textContent = picked.length ? picked.length + ' selected' : 'None selected';
                    set(key, picked.slice().sort(function (a, b) { return a - b; }).join(','));
                }
                function draw() {
                    listEl.innerHTML = '';
                    var q = filter.value.trim().toLowerCase();
                    var shown = 0;
                    E.eggs.forEach(function (egg) {
                        var id = String(egg.id);
                        if (q && (egg.name + ' ' + (egg.nest || '')).toLowerCase().indexOf(q) === -1) return;
                        shown++;
                        var on = picked.indexOf(id) !== -1;
                        var item = h('button', { type: 'button', class: 'eggpick-item' + (on ? ' on' : ''), 'aria-pressed': on ? 'true' : 'false' },
                            h('span', { class: 'eggpick-check', html: on ? '&#10003;' : '' }),
                            h('span', { class: 'eggpick-name' },
                                h('strong', { text: egg.name }),
                                h('small', { text: (egg.nest ? egg.nest + ' · ' : '') + 'Egg #' + egg.id })
                            ),
                            kindDef[1] && MC.test(egg.name + ' ' + (egg.nest || '')) ? h('span', { class: 'eggpick-tag', text: kindDef[1] }) : null
                        );
                        item.addEventListener('click', function () {
                            var i = picked.indexOf(id);
                            if (i === -1) picked.push(id); else picked.splice(i, 1);
                            save(); draw();
                        });
                        listEl.appendChild(item);
                    });
                    if (!E.eggs.length) listEl.appendChild(h('p', { class: 'help', text: 'No eggs found.' }));
                    else if (!shown) listEl.appendChild(h('p', { class: 'help', text: 'No eggs match.' }));
                }
                filter.addEventListener('input', draw);
                count.textContent = picked.length ? picked.length + ' selected' : 'None selected';
                box.appendChild(h('div', { class: 'eggpick-bar' },
                    filter,
                    h('button', { type: 'button', class: 'btn small', text: 'Auto-select', title: 'Select eggs that look like ' + kindDef[2], onclick: function () {
                        E.eggs.forEach(function (egg) { if (MC.test(egg.name + ' ' + (egg.nest || '')) && picked.indexOf(String(egg.id)) === -1) picked.push(String(egg.id)); });
                        save(); draw();
                    } }),
                    h('button', { type: 'button', class: 'btn small', text: 'Clear', onclick: function () { picked = []; save(); draw(); } })
                ));
                box.appendChild(listEl);
                box.appendChild(h('div', { class: 'eggpick-foot' }, count));
                draw();
                return h('div', { class: 'field' },
                    h('label', { text: field.label }),
                    disabled ? h('p', { class: 'note', text: 'Turn on the addon above to use this.' }) : null,
                    box,
                    field.help ? h('p', { class: 'help', text: field.help }) : null
                );

            case 'locationpicker':
                var lpPicked = String(value || '').split(',').filter(Boolean);
                var lpDisabled = field.key === 'free_locations' && state.values.free_servers !== '1';
                var lpBox = h('div', { class: 'eggpick locpick' + (lpDisabled ? ' is-disabled' : '') });
                var lpCount = h('span', { class: 'eggpick-count' });
                var lpList = h('div', { class: 'eggpick-list' });
                var LOCS = E.locations || [];
                function lpCountText() { return lpPicked.length ? lpPicked.length + ' selected' : 'None selected: every location with nodes'; }
                function lpSave() {
                    lpCount.textContent = lpCountText();
                    set(key, lpPicked.slice().sort(function (a, b) { return a - b; }).join(','));
                }
                function lpDraw() {
                    lpList.innerHTML = '';
                    LOCS.forEach(function (loc) {
                        var id = String(loc.id);
                        var on = lpPicked.indexOf(id) !== -1;
                        var flag = h('img', { class: 'locpick-flag', alt: '', src: '/nexora/flags/' + (loc.country || 'xx') + '.svg' });
                        flag.addEventListener('error', function () { flag.src = '/nexora/flags/xx.svg'; });
                        var item = h('button', { type: 'button', class: 'eggpick-item' + (on ? ' on' : ''), 'aria-pressed': on ? 'true' : 'false' },
                            h('span', { class: 'eggpick-check', html: on ? '&#10003;' : '' }),
                            flag,
                            h('span', { class: 'eggpick-name' },
                                h('strong', { text: loc.long || loc.short }),
                                h('small', { text: loc.short + ' · ' + loc.nodes + ' node' + (loc.nodes === 1 ? '' : 's') })
                            ),
                            loc.nodes ? null : h('span', { class: 'eggpick-tag is-warn', text: 'No nodes' })
                        );
                        item.addEventListener('click', function () {
                            var i = lpPicked.indexOf(id);
                            if (i === -1) lpPicked.push(id); else lpPicked.splice(i, 1);
                            lpSave(); lpDraw();
                        });
                        lpList.appendChild(item);
                    });
                    if (!LOCS.length) lpList.appendChild(h('p', { class: 'help', text: 'No locations found. Create one in Admin → Locations.' }));
                }
                lpCount.textContent = lpCountText();
                lpBox.appendChild(h('div', { class: 'eggpick-bar' },
                    h('button', { type: 'button', class: 'btn small', text: 'Select all', onclick: function () { lpPicked = LOCS.map(function (l) { return String(l.id); }); lpSave(); lpDraw(); } }),
                    h('button', { type: 'button', class: 'btn small', text: 'Clear', onclick: function () { lpPicked = []; lpSave(); lpDraw(); } })
                ));
                lpBox.appendChild(lpList);
                lpBox.appendChild(h('div', { class: 'eggpick-foot' }, lpCount));
                lpDraw();
                return h('div', { class: 'field' },
                    h('label', { text: field.label }),
                    lpDisabled ? h('p', { class: 'note', text: 'Turn on the addon above to use this.' }) : null,
                    lpBox,
                    field.help ? h('p', { class: 'help', text: field.help }) : null
                );

            case 'eggs':
                return eggsEditor(rerender);

            case 'studio':
                return studio(rerender);

            case 'aidesigner':
                return aiDesigner();

            case 'languages':
                return languagesEditor(field, rerender);
        }

        return h('div');
    }

    /* ======================================================= Brand Studio */

    // Settings that make up "the design" (what a preset carries): every colour, size, style and
    // on/off of the look sections. Texts, links, uploads, secrets and addon setup stay out, so a
    // preset can be shared with another panel without touching its content.
    var DESIGN_DENY = ['register_enabled', 'admin_in_sidebar', 'admin_stats', 'language_switcher', 'mode_switcher', 'topbar_enabled', 'welcome_enabled',
        'promo_enabled', 'sidebar_links_place', 'sidebar_links_server', 'default_language', 'look_preset', 'preset', 'custom_presets',
        'ov_user_move', 'ov_user_hide', 'ov_user_resize', 'ip_blur', 'ip_blur_reveal', 'dash_activity', 'dash_activity_count', 'sidebar_address', 'sidebar_power', 'sidebar_power_style', 'sidebar_search', 'sidebar_reorder', 'sidebar_back'];
    var DESIGN_TYPES = ['toggle', 'color', 'range', 'select', 'choice', 'ovlayout'];
    var DESIGN_SECTIONS = ['theme', 'layout', 'sidebar', 'server', 'background', 'look', 'auth', 'dashboard', 'eggs'];
    var SECTION_OF = {};
    var DESIGN_KEYS = [];
    E.sections.forEach(function (sec) {
        var all = sec.fields.slice();
        (sec.addons || []).forEach(function (a) { all = all.concat(a.fields); });
        all.forEach(function (f) {
            if (!f.key) return;
            if (!SECTION_OF[f.key]) SECTION_OF[f.key] = sec.title;
            if (DESIGN_SECTIONS.indexOf(sec.id) !== -1 && !f.hidden && DESIGN_TYPES.indexOf(f.type) !== -1 && DESIGN_DENY.indexOf(f.key) === -1 && DESIGN_KEYS.indexOf(f.key) === -1) {
                DESIGN_KEYS.push(f.key);
            }
        });
    });

    function designValues(withCss) {
        var out = {};
        DESIGN_KEYS.forEach(function (k) { if (state.values[k] !== undefined) out[k] = String(state.values[k]); });
        if (withCss && state.values.custom_css) out.custom_css = state.values.custom_css;
        return out;
    }

    /** Values that may be imported: known settings and egg looks, never secrets. */
    function importable(values) {
        var out = {};
        Object.keys(values || {}).forEach(function (k) {
            if (/_client_secret$/.test(k) || k === 'custom_presets') return;
            if (k in E.defaults || /^egg_(image|logo|kind)\.\d+$/.test(k)) out[k] = String(values[k] == null ? '' : values[k]);
        });
        return out;
    }

    /** Applies a set of values in one step (one undo step, one preview refresh). */
    function applyValues(values, extra) {
        Object.keys(values).forEach(function (k) { state.values[k] = values[k]; });
        Object.keys(extra || {}).forEach(function (k) { state.values[k] = extra[k]; });
        state.dirty = true;
        commitHistory();
        schedulePreview();
        render();
        paintSave();
    }

    function myPresets() {
        try { var list = JSON.parse(state.values.custom_presets || '[]'); return Array.isArray(list) ? list : []; } catch (e) { return []; }
    }

    /** My presets are stored right away (not with Save Changes), so they are never lost. */
    function storePresets(list, message) {
        var json = JSON.stringify(list);
        state.values.custom_presets = json;
        return api('/nexora/api/save', { values: { custom_presets: json } }).then(function () {
            E.values.custom_presets = json;
            try { var snap = JSON.parse(history.saved); snap.custom_presets = json; history.saved = JSON.stringify(snap); } catch (e) { /* ignore */ }
            if (message) toast(message);
            render();
        }).catch(function (e) { toast(e.message, true); });
    }

    function uid() { return Math.random().toString(36).slice(2, 12); }
    function today() { return new Date().toISOString().slice(0, 10); }

    function download(name, data) {
        var a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })), download: name });
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    }
    function fileSlug(name) { return String(name || 'preset').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'preset'; }

    /* Share codes: "ELY1." + base64 JSON, easy to paste in Discord or a forum. */
    function shareCode(name, values) {
        return 'ELY1.' + btoa(unescape(encodeURIComponent(JSON.stringify({ n: name, v: values }))));
    }
    function readShareCode(code) {
        var m = String(code || '').trim().match(/^ELY1\.([A-Za-z0-9+/=\s]+)$/);
        if (!m) return null;
        try {
            var data = JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/\s+/g, '')))));
            return data && data.v ? { kind: 'preset', name: data.n || 'Shared preset', values: data.v } : null;
        } catch (e) { return null; }
    }

    /** Understands Nexora presets, full backups and the old flat export. */
    function parseImport(text) {
        var code = readShareCode(text);
        if (code) return code;
        var data = JSON.parse(text);
        if (!data || typeof data !== 'object') throw new Error('Not a theme file.');
        if (data.nexora === 'preset' && data.values) return { kind: 'preset', name: data.name || 'Imported preset', values: data.values };
        if (data.nexora === 'backup' && data.values) return { kind: 'backup', name: 'Backup ' + (data.exported || '').slice(0, 10), values: data.values, presets: data.presets };
        if (Array.isArray(data) && data[0] && data[0].values) return { kind: 'presets', name: 'Preset pack', list: data };
        return { kind: 'backup', name: 'Theme settings', values: data };
    }

    /* Generic modal used by the studio. */
    function modal(opts) {
        var wrap = h('div', { class: 'edlg-wrap' });
        var foot = h('div', { class: 'edlg-foot' });
        var box = h('div', { class: 'edlg edlg-wide', role: 'dialog', 'aria-modal': 'true' },
            h('div', { class: 'edlg-head' },
                h('span', { class: 'edlg-icon', html: '<i class="fa-solid fa-' + (opts.icon || 'wand-magic-sparkles') + '"></i>' }),
                h('div', {}, h('strong', { text: opts.title }), opts.text ? h('p', { text: opts.text }) : null)
            ),
            opts.body ? h('div', { class: 'edlg-body' }, opts.body) : null,
            foot
        );
        function close() { document.removeEventListener('keydown', key, true); wrap.classList.add('out'); setTimeout(function () { wrap.remove(); }, 130); }
        function key(e) { if (e.key === 'Escape') { e.preventDefault(); close(); } }
        (opts.buttons || []).forEach(function (b) {
            foot.appendChild(h('button', { type: 'button', class: 'btn ' + (b.cls || ''), text: b.text, onclick: function () { if (b.run && b.run() === false) return; close(); } }));
        });
        foot.insertBefore(h('button', { type: 'button', class: 'btn', text: opts.cancel || 'Cancel', onclick: close }), foot.firstChild);
        wrap.appendChild(box);
        wrap.addEventListener('mousedown', function (e) { if (e.target === wrap) close(); });
        document.addEventListener('keydown', key, true);
        document.body.appendChild(wrap);
        setTimeout(function () { var f = box.querySelector('input,textarea,.btn.primary'); if (f) f.focus(); }, 30);
        return close;
    }

    /* ---------------------------------------------------- mock previews */

    /** A small drawing of the panel in the given values: sidebar, cards, chart and button. */
    var mockSeq = 0;
    function mock(v, wide) {
        var gid = 'edg' + (++mockSeq);
        var light = v.default_mode === 'light';
        var bg = light ? v.light_background : v.color_background, card = light ? v.light_card : v.color_card;
        var line = light ? v.light_border : v.color_border, fg = light ? v.light_foreground : v.color_foreground;
        var pri = v.color_primary, acc = v.color_accent;
        var r = Math.min(9, Math.round(parseInt(v.radius || '8', 10) / 2));
        var W = wide ? 320 : 200, H = wide ? 150 : 112;
        var o = '<rect width="' + W + '" height="' + H + '" fill="' + bg + '"/>';
        if (v.glass_glow === '1') {
            var st = Math.max(0.15, Math.min(0.9, (parseInt(v.bg_glow_strength || '100', 10) / 100) * 0.45));
            if (v.bg_glow_style === 'aurora') o += '<ellipse cx="' + W * 0.55 + '" cy="0" rx="' + W * 0.6 + '" ry="' + H * 0.32 + '" fill="' + pri + '" opacity="' + st + '"/><ellipse cx="' + W * 0.8 + '" cy="4" rx="' + W * 0.3 + '" ry="' + H * 0.2 + '" fill="' + acc + '" opacity="' + st * 0.8 + '"/>';
            else if (v.bg_glow_style === 'spot') o += '<ellipse cx="' + W * 0.55 + '" cy="-6" rx="' + W * 0.3 + '" ry="' + H * 0.4 + '" fill="' + pri + '" opacity="' + st + '"/>';
            else o += '<circle cx="' + W + '" cy="0" r="' + H * 0.55 + '" fill="' + pri + '" opacity="' + st + '"/><circle cx="0" cy="' + H + '" r="' + H * 0.45 + '" fill="' + acc + '" opacity="' + st * 0.75 + '"/>';
        }
        if (v.bg_pattern && v.bg_pattern !== 'none' && typeof patternFill === 'function') {
            var pc = v.bg_pattern_color === 'accent' ? acc : v.bg_pattern_color === 'foreground' ? fg : pri;
            var pf = patternFill(v.bg_pattern, pc, 0.3 * (parseInt(v.bg_pattern_size || '100', 10) / 100));
            if (pf) o += '<defs>' + pf[0] + '</defs><rect width="' + W + '" height="' + H + '" fill="' + pf[1] + '" opacity="' + Math.min(0.9, (parseInt(v.bg_pattern_opacity || '6', 10) / 100) * 4).toFixed(2) + '"/>';
        }
        var glass = v.cards_style === 'glass', outline = v.cards_style === 'outline';
        var cardFill = outline ? 'none' : glass ? (light ? '#ffffff' : '#ffffff') : card;
        var cardAttr = (glass ? ' fill-opacity="' + (light ? 0.55 : 0.07) + '"' : '') + ' stroke="' + (glass ? '#ffffff' : line) + '"' + (glass ? ' stroke-opacity=".22"' : '');
        var R = function (x, y, w, hh, fill, rr, extra) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + hh + '" rx="' + rr + '" fill="' + fill + '"' + (extra || '') + '/>'; };
        var sbW = W * 0.22, attached = v.sidebar_style === 'attached';
        var sx = attached ? 0 : 6, sy = attached ? 0 : 6, sh = attached ? H : H - 12;
        o += R(sx, sy, sbW, sh, card, attached ? 0 : Math.min(12, parseInt(v.sidebar_radius || '18', 10) / 2), ' stroke="' + line + '"');
        o += R(sx + 7, sy + 8, 10, 10, pri, 3) + R(sx + 21, sy + 11, sbW * 0.4, 4, fg, 2, ' opacity=".7"');
        var act = v.sb_active_style || 'filled', ay = sy + 28;
        var actFill = act === 'filled' ? pri : act === 'gradient' ? 'url(#' + gid + ')' : (act === 'text' || act === 'outline') ? 'none' : pri;
        var actOp = (act === 'soft' || act === 'glow' || act === 'bar') ? ' fill-opacity=".22"' : '';
        var actStroke = act === 'outline' || act === 'glow' ? ' stroke="' + pri + '"' : '';
        o += '<defs><linearGradient id="' + gid + '" x1="0" x2="1"><stop offset="0" stop-color="' + pri + '"/><stop offset="1" stop-color="' + (v.sb_active_custom === '1' ? v.sb_active_color2 || acc : acc) + '"/></linearGradient></defs>';
        o += R(sx + 5, ay, sbW - 10, 11, actFill, 3, actOp + actStroke) + (act === 'bar' ? R(sx + 5, ay, 2, 11, pri, 1) : '');
        for (var i = 1; i < 5; i++) o += R(sx + 9, ay + 4 + i * 14, sbW * (0.45 + (i % 2) * 0.15), 3.5, fg, 2, ' opacity=".35"');
        var cx = (attached ? sbW : sbW + 6) + 8, cw = W - cx - 8;
        o += R(cx, 10, cw * 0.5, 6, fg, 3, ' opacity=".85"') + R(cx, 20, cw * 0.32, 4, fg, 2, ' opacity=".35"');
        var half = (cw - 6) / 2;
        o += R(cx, 32, half, H * 0.3, cardFill, r, cardAttr) + R(cx + half + 6, 32, half, H * 0.3, cardFill, r, cardAttr);
        o += R(cx + 6, 39, half * 0.4, 4, fg, 2, ' opacity=".55"') + R(cx + 6, 47, half * 0.6, 6, fg, 2, ' opacity=".85"');
        o += R(cx + half + 12, 39, half * 0.4, 4, fg, 2, ' opacity=".55"') + R(cx + half + 12, 47, half * 0.5, 6, fg, 2, ' opacity=".85"');
        var by = 32 + H * 0.3 + 6, bh = H - by - 8;
        o += R(cx, by, cw, bh, cardFill, r, cardAttr);
        var pts = [], n = 7;
        for (var j = 0; j <= n; j++) pts.push((cx + 6 + (cw - 40) * j / n).toFixed(1) + ',' + (by + bh - 6 - (bh - 14) * [0.2, 0.45, 0.35, 0.7, 0.5, 0.85, 0.6, 0.9][j]).toFixed(1));
        if (v.chart_style === 'bars') pts.forEach(function (p, k) { var xy = p.split(','); o += R(+xy[0] - 2, +xy[1], 4, by + bh - 6 - xy[1], pri, 1); });
        else {
            if (v.chart_style !== 'line') o += '<polygon points="' + pts.join(' ') + ' ' + (cx + 6 + (cw - 40)) + ',' + (by + bh - 6) + ' ' + (cx + 6) + ',' + (by + bh - 6) + '" fill="' + pri + '" opacity=".22"/>';
            o += '<polyline points="' + pts.join(' ') + '" fill="none" stroke="' + pri + '" stroke-width="2" stroke-linejoin="round"/>';
        }
        o += R(cx + cw - 30, by + 6, 24, 9, pri, Math.min(4.5, r)) + '<circle cx="' + (cx + cw - 36) + '" cy="' + (by + 10.5) + '" r="2.4" fill="' + acc + '"/>';
        return '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid slice" aria-hidden="true" style="font-family:' + (FONT_FAMILY[v.font] || 'inherit') + '">' + o + '</svg>';
    }

    function swatches(v) {
        var keys = ['color_primary', 'color_accent', 'color_background', 'color_card', 'color_border', 'color_foreground'];
        var el = h('span', { class: 'sw-row' });
        keys.forEach(function (k) { if (v[k]) el.appendChild(h('i', { style: 'background:' + v[k], title: k.replace('color_', '') + ' ' + v[k] })); });
        return el;
    }

    /** The values a preset would produce (preset values on top of the current ones). */
    function merged(values) { return Object.assign({}, state.values, values); }

    /* ------------------------------------------------------- brand kit */

    var kit = { brand: '', accent: 'analogous', surface: 'deep', contrast: 'normal', style: 'keep', font: 'keep', corners: 'keep' };

    function buildKit(k) {
        var base = hexToHsl(k.brand), hh = base[0], ss = Math.max(0.35, base[1]), ll = base[2];
        var accent;
        if (k.accent === 'complement') accent = hslToHex(hh + 180, ss, Math.min(0.66, Math.max(0.5, ll)));
        else if (k.accent === 'triad') accent = hslToHex(hh + 120, ss, Math.min(0.66, Math.max(0.5, ll)));
        else if (k.accent === 'mono') accent = hslToHex(hh, ss * 0.9, Math.min(0.78, ll + 0.16));
        else accent = hslToHex(hh + 32, ss, Math.min(0.7, Math.max(0.52, ll + 0.06)));
        var tint = k.surface === 'neutral' ? 0.04 : k.surface === 'tinted' ? Math.min(0.45, ss * 0.45) : Math.min(0.28, ss * 0.25);
        var L = k.contrast === 'soft' ? [0.075, 0.105, 0.145, 0.215] : k.contrast === 'high' ? [0.012, 0.04, 0.075, 0.14] : [0.035, 0.065, 0.1, 0.17];
        var out = {
            color_primary: k.brand,
            color_accent: accent,
            color_background: hslToHex(hh, tint, L[0]),
            color_card: hslToHex(hh, tint, L[1]),
            color_popover: hslToHex(hh, tint, L[2]),
            color_border: hslToHex(hh, tint * 0.9, L[3]),
            color_foreground: hslToHex(hh, 0.12, k.contrast === 'soft' ? 0.9 : 0.955),
            color_muted: hslToHex(hh, 0.1, k.contrast === 'high' ? 0.64 : 0.58),
            light_background: hslToHex(hh, Math.min(0.4, tint * 1.6 + 0.08), 0.965),
            light_card: '#ffffff',
            light_popover: hslToHex(hh, Math.min(0.35, tint * 1.4 + 0.06), 0.935),
            light_border: hslToHex(hh, Math.min(0.3, tint + 0.08), 0.87),
            light_foreground: hslToHex(hh, 0.22, 0.09),
            light_muted: hslToHex(hh, 0.1, 0.4),
            bg_glow_theme: '1', sb_active_custom: '0', console_loader_custom: '0',
            chart_custom_colors: '1', chart_color_cpu: k.brand, chart_color_memory: accent,
            chart_color_disk: hslToHex(hh + 70, 0.85, 0.6), chart_color_rx: '#22c55e', chart_color_tx: hslToHex(hh + 200, 0.8, 0.62),
            console_prompt_color: accent, preset: 'Custom', look_preset: '',
            default_mode: k.surface === 'light' ? 'light' : (state.values.default_mode === 'light' ? 'dark' : state.values.default_mode)
        };
        if (k.style === 'flat') Object.assign(out, { cards_style: 'solid', glass_glow: '0', cards_hover: '0', sb_active_style: 'filled', toast_style: 'solid' });
        if (k.style === 'glass') Object.assign(out, { cards_style: 'glass', glass_glow: '1', bg_glow_style: 'aurora', sb_active_style: 'gradient', toast_style: 'glass', auth_form_style: 'glass' });
        if (k.style === 'outline') Object.assign(out, { cards_style: 'outline', glass_glow: '1', bg_glow_style: 'spot', sb_active_style: 'glow', toast_style: 'accent' });
        if (k.style === 'bold') Object.assign(out, { cards_style: 'solid', glass_glow: '1', bg_glow_style: 'corners', bg_glow_strength: '170', sb_active_style: 'glow', toast_style: 'colored', card_status_glow: '90' });
        if (k.corners !== 'keep') Object.assign(out, { radius: k.corners, sb_item_radius: String(Math.min(20, Math.round(+k.corners * 0.9) + 2)), sidebar_radius: String(Math.min(32, +k.corners * 1.6 + 4)) });
        if (k.font !== 'keep') out.font = k.font;
        return out;
    }

    /** Most eye-catching colour of an image (the logo): saturated, not too dark or light. */
    function logoColour(url, done) {
        var img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = function () {
            try {
                var c = document.createElement('canvas'); c.width = c.height = 64;
                var x = c.getContext('2d'); x.drawImage(img, 0, 0, 64, 64);
                var d = x.getImageData(0, 0, 64, 64).data, buckets = {};
                for (var i = 0; i < d.length; i += 4) {
                    if (d[i + 3] < 140) continue;
                    var hex = rgbToHex(d[i], d[i + 1], d[i + 2]), hs = hexToHsl(hex);
                    if (hs[1] < 0.28 || hs[2] < 0.14 || hs[2] > 0.9) continue;
                    var key = Math.round(hs[0] / 12) + ':' + Math.round(hs[2] * 5);
                    var b = buckets[key] || (buckets[key] = { n: 0, r: 0, g: 0, b: 0, w: 0 });
                    var w = 0.4 + hs[1];
                    b.n++; b.w += w; b.r += d[i] * w; b.g += d[i + 1] * w; b.b += d[i + 2] * w;
                }
                var best = null;
                Object.keys(buckets).forEach(function (k) { if (!best || buckets[k].w > best.w) best = buckets[k]; });
                done(best ? rgbToHex(best.r / best.w, best.g / best.w, best.b / best.w) : null);
            } catch (e) { done(null); }
        };
        img.onerror = function () { done(null); };
        img.src = url;
    }

    /* ---------------------------------------------------------- import */

    function analyse(data) {
        var values = importable(data.values || {});
        var changes = {}, count = 0;
        Object.keys(values).forEach(function (k) {
            if (String(state.values[k] == null ? '' : state.values[k]) === values[k]) return;
            var sec = /^egg_/.test(k) ? 'Eggs' : (SECTION_OF[k] || 'Other');
            changes[sec] = (changes[sec] || 0) + 1; count++;
        });
        return { values: values, changes: changes, count: count };
    }

    function openImport(data) {
        if (data.kind === 'presets') {
            var list = myPresets(), added = 0;
            data.list.forEach(function (p) { if (p && p.values) { list.push({ id: uid(), name: String(p.name || 'Imported preset').slice(0, 40), created: today(), values: importable(p.values) }); added++; } });
            storePresets(list.slice(-40), added + ' presets added to My Presets.');
            return;
        }
        var a = analyse(data);
        if (!a.count) { toast('Nothing to change: this ' + (data.kind === 'preset' ? 'preset' : 'file') + ' matches your current settings.'); return; }
        var preview = merged(a.values);
        var body = h('div', { class: 'imp' },
            h('div', { class: 'imp-art', html: mock(preview, true) }),
            h('div', { class: 'imp-side' },
                h('p', { class: 'imp-kind', text: data.kind === 'preset' ? 'Design preset' : 'Theme backup' }),
                h('strong', { text: data.name }),
                swatches(preview),
                h('ul', { class: 'imp-list' }, Object.keys(a.changes).map(function (sec) {
                    return h('li', {}, h('span', { text: sec }), h('b', { text: String(a.changes[sec]) }));
                }).reduce(function (frag, li) { frag.appendChild(li); return frag; }, document.createDocumentFragment()))
            )
        );
        var extra = Array.isArray(data.presets) ? data.presets.filter(function (p) { return p && p.id && p.values && !myPresets().some(function (m) { return m.id === p.id; }); }) : [];
        var buttons = [{ text: 'Apply ' + a.count + ' changes', cls: 'primary', run: function () {
            applyValues(a.values, data.kind === 'preset' ? { preset: 'Custom', look_preset: '' } : {});
            if (extra.length) storePresets(myPresets().concat(extra).slice(-40), extra.length + ' presets from the backup restored.');
            toast('Imported. Check the preview, then press Save Changes.');
        } }];
        if (data.kind === 'preset') {
            buttons.unshift({ text: 'Save to My Presets', run: function () {
                var list = myPresets();
                list.push({ id: uid(), name: String(data.name).slice(0, 40), created: today(), values: a.values });
                storePresets(list.slice(-40), 'Saved to My Presets.');
            } });
        }
        modal({ title: 'Import ' + (data.kind === 'preset' ? 'preset' : 'theme settings'), text: a.count + ' settings will change. Nothing is saved until you press Save Changes.', icon: 'file-import', body: body, buttons: buttons });
    }

    function importFile(file) {
        if (!file) return;
        if (file.size > 3 * 1024 * 1024) { toast('That file is too big for a theme preset.', true); return; }
        var reader = new FileReader();
        reader.onload = function () {
            try { openImport(parseImport(String(reader.result))); }
            catch (err) { toast('That file is not an Nexora theme or preset.', true); }
        };
        reader.readAsText(file);
    }

    function pasteCode() {
        var ta = h('textarea', { class: 'plain', rows: 4, placeholder: 'ELY1.eyJu…' });
        modal({ title: 'Paste a share code', text: 'Share codes start with ELY1. Anyone with the Nexora theme can paste one here.', icon: 'paste', body: ta, buttons: [{ text: 'Continue', cls: 'primary', run: function () {
            var data = readShareCode(ta.value);
            if (!data) { toast('That is not a valid share code.', true); return false; }
            setTimeout(function () { openImport(data); }, 150);
        } }] });
    }

    function exportMenu() {
        var css = h('input', { type: 'checkbox' });
        var name = h('input', { type: 'text', value: (state.values.site_name || 'My') + ' look', maxlength: 40 });
        var body = h('div', { class: 'exp' },
            h('label', { class: 'exp-field' }, h('span', { text: 'Name' }), name),
            h('label', { class: 'exp-check' }, css, h('span', { text: 'Include Custom CSS' })),
            h('div', { class: 'exp-cards' },
                h('div', { class: 'exp-card' }, h('i', { class: 'fa-solid fa-palette' }), h('b', { text: 'Design preset' }), h('small', { text: 'Colours, shapes, layout and effects only. Safe to share or sell; no texts, links or keys.' })),
                h('div', { class: 'exp-card' }, h('i', { class: 'fa-solid fa-box-archive' }), h('b', { text: 'Full backup' }), h('small', { text: 'Every setting except secret keys: texts, links, addons and egg images. To move or restore this panel.' }))
            )
        );
        modal({ title: 'Export', text: 'Download your theme as a file, or copy a short share code.', icon: 'file-export', body: body, cancel: 'Close', buttons: [
            { text: 'Copy share code', run: function () { copyText(shareCode(name.value, designValues(css.checked)), 'Share code copied.'); } },
            { text: 'Full backup', run: function () {
                var values = {};
                Object.keys(state.values).forEach(function (k) { if (!/_client_secret$/.test(k) && k !== 'custom_presets') values[k] = state.values[k]; });
                download('nexora-backup-' + today() + '.json', { nexora: 'backup', version: E.version, exported: new Date().toISOString(), values: values, presets: myPresets() });
            } },
            { text: 'Design preset', cls: 'primary', run: function () {
                download('nexora-preset-' + fileSlug(name.value) + '.json', { nexora: 'preset', version: E.version, name: name.value || 'Preset', created: today(), values: designValues(css.checked) });
            } }
        ] });
    }

    function copyText(text, message) {
        var done = function () { toast(message || 'Copied.'); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
        function fallback() {
            var t = h('textarea', {}, text); document.body.appendChild(t); t.select();
            try { document.execCommand('copy'); done(); } catch (e) { toast('Could not copy.', true); }
            t.remove();
        }
    }

    function pickImportFile() {
        var input = h('input', { type: 'file', accept: 'application/json,.json,.txt', hidden: true });
        input.addEventListener('change', function () { importFile(input.files[0]); input.remove(); });
        document.body.appendChild(input);
        input.click();
    }

    /* ---------------------------------------------------------- studio UI */

    var lookFilter = 'hosting';

    function studio(rerender) {
        var root = h('div', { class: 'studio' });
        var v = state.values;

        // Hero: what the panel looks like right now + the main actions.
        root.appendChild(h('section', { class: 'st-hero' },
            h('div', { class: 'st-hero-art', html: mock(v, true) }),
            h('div', { class: 'st-hero-body' },
                h('span', { class: 'st-kicker', text: v.look_preset ? 'Look: ' + v.look_preset : 'Your design' }),
                h('strong', { text: 'Make it yours' }),
                h('p', { text: 'Start from a look or your brand colour, then fine-tune anything in the other sections. Every change shows live on the right.' }),
                swatches(v),
                h('div', { class: 'st-hero-btns' },
                    h('button', { type: 'button', class: 'btn small', html: svg('download') + 'Export', onclick: exportMenu }),
                    h('button', { type: 'button', class: 'btn small', html: svg('upload') + 'Import', onclick: pickImportFile }),
                    h('button', { type: 'button', class: 'btn small', html: '<i class="fa-solid fa-paste"></i>Code', onclick: pasteCode }),
                    E.ai ? h('button', { type: 'button', class: 'btn small aid-hero-btn', html: svg('wand') + 'AI Designer', onclick: function () { openSection('ai'); } }) : null
                )
            )
        ));

        if (!DEMO) root.appendChild(quickStart());
        root.appendChild(lookGallery());
        root.appendChild(brandKit());
        root.appendChild(presetsPanel());
        root.appendChild(dropZone());
        return root;
    }

    function lookGallery() {
        var LOOKS = E.looks || {};
        var tags = { hosting: 'Game Hosting', all: 'All', dark: 'Dark', light: 'Light', glass: 'Glass', minimal: 'Minimal', bold: 'Bold', gaming: 'Gaming' };
        var box = h('section', { class: 'group st-looks' },
            h('div', { class: 'group-head' }, h('h3', { text: 'Theme Looks' }), h('p', { class: 'help', text: 'One click restyles the whole panel: colours, light mode, corners, cards, sidebar, glow, font, charts, notifications and the sign in page.' })));
        var chips = h('div', { class: 'st-chips' });
        Object.keys(tags).forEach(function (t) {
            chips.appendChild(h('button', { type: 'button', class: 'st-chip' + (lookFilter === t ? ' on' : ''), text: tags[t], onclick: function () { lookFilter = t; render(); } }));
        });
        box.appendChild(chips);
        var grid = h('div', { class: 'st-grid' });
        Object.keys(LOOKS).forEach(function (name) {
            var L = LOOKS[name];
            if (lookFilter !== 'all' && (L.tags || []).indexOf(lookFilter) === -1) return;
            var active = state.values.look_preset === name;
            var tile = h('button', { type: 'button', class: 'st-tile' + (active ? ' active' : ''), title: L.description },
                h('span', { class: 'st-tile-art', html: mock(merged(L.values)) }),
                h('span', { class: 'st-tile-name' }, h('b', { text: name }), active ? h('em', { text: 'Active' }) : null),
                h('span', { class: 'st-tile-desc', text: L.description })
            );
            tile.addEventListener('click', function () {
                var vals = {};
                (E.lookKeys || []).forEach(function (k) { if (k in E.defaults) vals[k] = E.defaults[k]; });
                Object.assign(vals, L.values);
                applyValues(vals, { look_preset: name, preset: 'Custom' });
                toast('Look applied: ' + name + '. Ctrl+Z to undo.');
            });
            grid.appendChild(tile);
        });
        box.appendChild(grid);
        return box;
    }

    function brandKit() {
        if (!kit.brand) kit.brand = state.values.color_primary || '#4a63ff';
        var box = h('section', { class: 'group st-kit' },
            h('div', { class: 'group-head' }, h('h3', { text: 'Brand Kit' }), h('p', { class: 'help', text: 'Pick your brand colour (or take it from your logo). A full matching palette for dark and light mode, charts and glows is made from it.' })));
        var preview = h('div', { class: 'kit-preview' });
        var picker = h('input', { type: 'color', value: kit.brand });
        var hex = h('input', { type: 'text', class: 'hex', value: kit.brand, maxlength: 7 });
        function setBrand(c) { if (!/^#[0-9a-f]{6}$/i.test(c)) return; kit.brand = c.toLowerCase(); picker.value = kit.brand; hex.value = kit.brand; paint(); }
        picker.addEventListener('input', function () { setBrand(picker.value); });
        hex.addEventListener('input', function () { setBrand(hex.value); });
        var logoBtn = h('button', { type: 'button', class: 'btn small', html: '<i class="fa-solid fa-eye-dropper"></i> From logo', title: 'Use the strongest colour of your logo (Brand → Logo)', onclick: function () {
            var url = state.values.logo_dark || '/nexora/logo.png';
            logoColour(url, function (c) { if (c) { setBrand(c); toast('Colour taken from your logo.'); } else toast('No strong colour found in the logo. Pick one by hand.', true); });
        } });
        var dice = h('button', { type: 'button', class: 'btn small icon', html: '<i class="fa-solid fa-dice"></i>', title: 'Surprise me', onclick: function () {
            setBrand(hslToHex(Math.random() * 360, 0.7 + Math.random() * 0.25, 0.5 + Math.random() * 0.12));
        } });
        var quick = h('div', { class: 'kit-quick' });
        ['#4a63ff', '#7c3aed', '#ec4899', '#ef4444', '#f97316', '#eab308', '#22c55e', '#14b8a6', '#06b6d4', '#0ea5e9', '#d4a72c', '#64748b'].forEach(function (c) {
            quick.appendChild(h('button', { type: 'button', class: 'kit-dot', style: 'background:' + c, title: c, onclick: function () { setBrand(c); } }));
        });
        box.appendChild(h('div', { class: 'kit-row' }, h('div', { class: 'colorrow' }, picker, hex), logoBtn, dice));
        box.appendChild(quick);

        function seg(label, key, opts) {
            var wrap = h('div', { class: 'kit-seg' }, h('span', { text: label }));
            var row = h('div', { class: 'pills wrap' });
            Object.keys(opts).forEach(function (o) {
                row.appendChild(h('button', { type: 'button', class: 'pill' + (kit[key] === o ? ' active' : ''), text: opts[o], onclick: function () {
                    kit[key] = o;
                    row.querySelectorAll('.pill').forEach(function (b) { b.classList.toggle('active', b.textContent === opts[o]); });
                    paint();
                } }));
            });
            wrap.appendChild(row);
            return wrap;
        }
        box.appendChild(seg('Accent', 'accent', { analogous: 'Neighbour', complement: 'Opposite', triad: 'Triad', mono: 'Same hue' }));
        box.appendChild(seg('Background', 'surface', { neutral: 'Neutral', deep: 'Brand tint', tinted: 'Strong tint', light: 'Light first' }));
        box.appendChild(seg('Contrast', 'contrast', { soft: 'Soft', normal: 'Normal', high: 'High' }));
        box.appendChild(seg('Style', 'style', { keep: 'Keep mine', flat: 'Flat', glass: 'Glass', outline: 'Outline', bold: 'Bold' }));
        box.appendChild(seg('Corners', 'corners', { keep: 'Keep', '0': 'Square', '6': 'Small', '12': 'Round', '20': 'Pill' }));
        box.appendChild(seg('Font', 'font', { keep: 'Keep', jakarta: 'Jakarta', inter: 'Inter', outfit: 'Outfit', manrope: 'Manrope', lexend: 'Lexend' }));
        box.appendChild(preview);

        function paint() {
            var gen = buildKit(kit), all = merged(gen);
            preview.innerHTML = '';
            var ratio = contrast('#ffffff', gen.color_primary), text = contrast(gen.color_foreground, gen.color_background);
            var chips = h('div', { class: 'kit-swatches' });
            [['Primary', 'color_primary'], ['Accent', 'color_accent'], ['Background', 'color_background'], ['Card', 'color_card'], ['Raised', 'color_popover'], ['Border', 'color_border'], ['Text', 'color_foreground'], ['Muted', 'color_muted']].forEach(function (p) {
                chips.appendChild(h('span', { class: 'kit-sw' }, h('i', { style: 'background:' + gen[p[1]] }), h('small', { text: p[0] }), h('code', { text: gen[p[1]] })));
            });
            var lights = h('div', { class: 'kit-light' }, h('small', { text: 'Light mode' }));
            ['light_background', 'light_card', 'light_popover', 'light_border', 'light_foreground', 'light_muted'].forEach(function (k) { lights.appendChild(h('i', { style: 'background:' + gen[k], title: k + ' ' + gen[k] })); });
            preview.appendChild(h('div', { class: 'kit-art', html: mock(all, true) }));
            preview.appendChild(chips);
            preview.appendChild(lights);
            preview.appendChild(h('p', { class: 'kit-check ' + (ratio >= 3 ? 'ok' : 'warn') },
                h('i', { class: 'fa-solid ' + (ratio >= 3 ? 'fa-circle-check' : 'fa-triangle-exclamation') }),
                h('span', { text: ratio >= 3 ? 'Button text is easy to read (' + ratio.toFixed(1) + ':1). Text contrast ' + text.toFixed(1) + ':1.' : 'Your colour is very light: white button text is hard to read (' + ratio.toFixed(1) + ':1).' }),
                ratio < 3 ? h('button', { type: 'button', class: 'btn small', text: 'Darken it', onclick: function () {
                    var hs = hexToHsl(kit.brand), c = kit.brand;
                    for (var i = 0; i < 30 && contrast('#ffffff', c) < 3.2; i++) { hs[2] -= 0.02; c = hslToHex(hs[0], hs[1], hs[2]); }
                    setBrand(c);
                } }) : null
            ));
        }
        paint();

        box.appendChild(h('div', { class: 'kit-actions' },
            h('button', { type: 'button', class: 'btn', html: '<i class="fa-solid fa-bookmark"></i> Save as preset', onclick: function () {
                askName('Save brand kit as a preset', 'Brand ' + kit.brand, function (name) {
                    var list = myPresets();
                    list.push({ id: uid(), name: name, created: today(), values: Object.assign(designValues(false), buildKit(kit)) });
                    storePresets(list.slice(-40), 'Saved "' + name + '" to My Presets.');
                });
            } }),
            h('button', { type: 'button', class: 'btn primary', html: '<i class="fa-solid fa-wand-magic-sparkles"></i> Apply brand kit', onclick: function () {
                applyValues(buildKit(kit));
                toast('Brand kit applied. Ctrl+Z to undo.');
            } })
        ));
        return box;
    }

    function askName(title, value, onOk) {
        var input = h('input', { type: 'text', value: value || '', maxlength: 40 });
        modal({ title: title, icon: 'bookmark', body: h('label', { class: 'exp-field' }, h('span', { text: 'Name' }), input), buttons: [{ text: 'Save', cls: 'primary', run: function () {
            var name = input.value.trim();
            if (!name) { input.focus(); return false; }
            onOk(name.slice(0, 40));
        } }] });
        input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); input.closest('.edlg').querySelector('.btn.primary').click(); } });
    }

    function presetsPanel() {
        var list = myPresets();
        var box = h('section', { class: 'group st-mine' },
            h('div', { class: 'group-head' }, h('h3', { text: 'My Presets' }), h('p', { class: 'help', text: 'Save your design to switch between versions, try seasonal looks or share them. Saved right away, separate from Save Changes.' })));
        box.appendChild(h('div', { class: 'mine-bar' },
            h('button', { type: 'button', class: 'btn primary small', html: '<i class="fa-solid fa-plus"></i> Save current design', onclick: function () {
                askName('Save current design', (state.values.look_preset || state.values.site_name || 'My') + ' ' + (list.length + 1), function (name) {
                    var l = myPresets();
                    l.push({ id: uid(), name: name, created: today(), values: designValues(false) });
                    storePresets(l.slice(-40), 'Saved "' + name + '".');
                });
            } }),
            h('button', { type: 'button', class: 'btn small', html: svg('upload') + 'Import', onclick: pickImportFile }),
            list.length ? h('button', { type: 'button', class: 'btn small', html: svg('download') + 'Export all', onclick: function () {
                download('nexora-presets-' + today() + '.json', myPresets().map(function (p) { return { nexora: 'preset', name: p.name, created: p.created, values: p.values }; }));
            } }) : null
        ));
        if (!list.length) {
            box.appendChild(h('div', { class: 'mine-empty' }, h('i', { class: 'fa-regular fa-bookmark' }), h('span', { text: 'No presets yet. Make the panel look the way you like and press "Save current design".' })));
            return box;
        }
        var grid = h('div', { class: 'st-grid' });
        list.slice().reverse().forEach(function (p) {
            var tile = h('div', { class: 'st-tile is-mine' },
                h('button', { type: 'button', class: 'st-tile-art', title: 'Apply "' + p.name + '"', html: mock(merged(p.values)), onclick: function () {
                    applyValues(importable(p.values), { preset: 'Custom', look_preset: '' });
                    toast('Preset applied: ' + p.name + '. Ctrl+Z to undo.');
                } }),
                h('span', { class: 'st-tile-name' }, h('b', { text: p.name }), h('small', { text: p.created || '' })),
                h('span', { class: 'mine-tools' },
                    h('button', { type: 'button', class: 'btn small', text: 'Apply', onclick: function () { applyValues(importable(p.values), { preset: 'Custom', look_preset: '' }); toast('Preset applied: ' + p.name); } }),
                    h('button', { type: 'button', class: 'btn small icon', title: 'Update with the current design', html: '<i class="fa-solid fa-arrows-rotate"></i>', onclick: function () {
                        ask({ title: 'Update "' + p.name + '"?', text: 'The preset is replaced with the design you see now.', icon: 'arrows-rotate', confirm: 'Update' }, function () {
                            var l = myPresets(); l.forEach(function (x) { if (x.id === p.id) { x.values = designValues(false); x.created = today(); } });
                            storePresets(l, 'Preset updated.');
                        });
                    } }),
                    h('button', { type: 'button', class: 'btn small icon', title: 'Rename', html: '<i class="fa-solid fa-pen"></i>', onclick: function () {
                        askName('Rename preset', p.name, function (name) { var l = myPresets(); l.forEach(function (x) { if (x.id === p.id) x.name = name; }); storePresets(l, 'Renamed.'); });
                    } }),
                    h('button', { type: 'button', class: 'btn small icon', title: 'Download as file', html: '<i class="fa-solid fa-download"></i>', onclick: function () {
                        download('nexora-preset-' + fileSlug(p.name) + '.json', { nexora: 'preset', version: E.version, name: p.name, created: p.created, values: p.values });
                    } }),
                    h('button', { type: 'button', class: 'btn small icon', title: 'Copy share code', html: '<i class="fa-solid fa-share-nodes"></i>', onclick: function () { copyText(shareCode(p.name, p.values), 'Share code copied.'); } }),
                    h('button', { type: 'button', class: 'btn small icon danger', title: 'Delete', html: '<i class="fa-solid fa-trash-can"></i>', onclick: function () {
                        ask({ title: 'Delete "' + p.name + '"?', danger: true, icon: 'trash-can', confirm: 'Delete' }, function () { storePresets(myPresets().filter(function (x) { return x.id !== p.id; }), 'Preset deleted.'); });
                    } })
                )
            );
            grid.appendChild(tile);
        });
        box.appendChild(grid);
        return box;
    }

    function dropZone() {
        var zone = h('section', { class: 'st-drop', tabindex: '0', role: 'button' },
            h('i', { class: 'fa-solid fa-file-import' }),
            h('strong', { text: 'Drop a preset, backup or share code' }),
            h('span', { text: '.json files from Export, older Nexora exports, or click to choose a file.' })
        );
        zone.addEventListener('click', pickImportFile);
        zone.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pickImportFile(); } });
        zone.addEventListener('dragover', function (e) { e.preventDefault(); zone.classList.add('over'); });
        zone.addEventListener('dragleave', function () { zone.classList.remove('over'); });
        zone.addEventListener('drop', function (e) {
            e.preventDefault(); zone.classList.remove('over');
            var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
            if (f) { importFile(f); return; }
            var text = e.dataTransfer && e.dataTransfer.getData('text');
            if (text) { var d = readShareCode(text); if (d) openImport(d); else toast('That is not a valid share code.', true); }
        });
        return zone;
    }

    /* ------------------------------------------------------- languages */

    var LANGS = [
        ['en', 'English', 'English', 'gb'], ['sr', 'Srpski', 'Serbian', 'rs'], ['hr', 'Hrvatski', 'Croatian', 'hr'],
        ['de', 'Deutsch', 'German', 'de'], ['es', 'Español', 'Spanish', 'es'], ['fr', 'Français', 'French', 'fr'], ['ru', 'Русский', 'Russian', 'ru'],
        ['it', 'Italiano', 'Italian', 'it'], ['pt', 'Português', 'Portuguese', 'pt'], ['pl', 'Polski', 'Polish', 'pl'], ['tr', 'Türkçe', 'Turkish', 'tr'], ['nl', 'Nederlands', 'Dutch', 'nl'], ['ro', 'Română', 'Romanian', 'ro'], ['bg', 'Български', 'Bulgarian', 'bg'], ['uk', 'Українська', 'Ukrainian', 'ua'], ['cs', 'Čeština', 'Czech', 'cz'], ['hu', 'Magyar', 'Hungarian', 'hu'],
        ['zh', '简体中文', 'Chinese (Simplified)', 'cn'],
        ['zh-tw', '繁體中文', 'Chinese (Traditional)', 'tw'],
        ['hi', 'हिन्दी', 'Hindi', 'in'],
        ['bn', 'বাংলা', 'Bengali', 'bd'],
        ['ta', 'தமிழ்', 'Tamil', 'in'],
        ['te', 'తెలుగు', 'Telugu', 'in'],
        ['ur', 'اردو', 'Urdu', 'pk'],
        ['ar', 'العربية', 'Arabic', 'sa'],
        ['he', 'עברית', 'Hebrew', 'il'],
        ['fa', 'فارسی', 'Persian', 'ir'],
        ['ja', '日本語', 'Japanese', 'jp'],
        ['ko', '한국어', 'Korean', 'kr'],
        ['id', 'Bahasa Indonesia', 'Indonesian', 'id'],
        ['ms', 'Bahasa Melayu', 'Malay', 'my'],
        ['th', 'ไทย', 'Thai', 'th'],
        ['vi', 'Tiếng Việt', 'Vietnamese', 'vn'],
        ['fil', 'Filipino', 'Filipino', 'ph'],
        ['el', 'Ελληνικά', 'Greek', 'gr'],
        ['sv', 'Svenska', 'Swedish', 'se'],
        ['no', 'Norsk', 'Norwegian', 'no'],
        ['da', 'Dansk', 'Danish', 'dk'],
        ['fi', 'Suomi', 'Finnish', 'fi'],
        ['sk', 'Slovenčina', 'Slovak', 'sk'],
        ['sl', 'Slovenščina', 'Slovenian', 'si']
    ];
    function languagesEditor(field, rerender) {
        var box = h('div', { class: 'langs' });
        var switcherOff = state.values.language_switcher !== '1';
        function enabled() {
            var saved = String(state.values.languages_enabled || '');
            // The list saved before the extra languages existed counts as "all on" (same rule as the server).
            if (saved === 'en,sr,hr,de,es,fr,ru,it,pt,pl,tr,nl,ro,bg,uk,cs,hu') saved = '';
            var list = saved.split(',').filter(Boolean);
            return list.length ? list : LANGS.map(function (l) { return l[0]; });
        }
        function draw() {
            box.innerHTML = '';
            var on = enabled(), def = state.values.default_language || 'en';
            if (on.indexOf(def) === -1) on.unshift(def);
            LANGS.forEach(function (l) {
                var code = l[0], isOn = on.indexOf(code) !== -1, isDef = code === def;
                var star = h('button', { type: 'button', class: 'lang-star' + (isDef ? ' on' : ''), title: isDef ? 'Default language' : 'Make this the default', 'aria-pressed': isDef ? 'true' : 'false', html: isDef ? '&#9733;' : '&#9734;' });
                star.addEventListener('click', function () {
                    set('default_language', code);
                    if (on.indexOf(code) === -1) { on.push(code); set('languages_enabled', order(on)); }
                    draw();
                });
                var sw = h('button', { type: 'button', class: 'lang-switch' + (isOn ? ' on' : ''), role: 'switch', 'aria-checked': isOn ? 'true' : 'false', title: isDef ? 'The default language is always on' : (isOn ? 'Turn off' : 'Turn on') }, h('span'));
                if (isDef) sw.disabled = true;
                sw.addEventListener('click', function () {
                    var i = on.indexOf(code);
                    if (i === -1) on.push(code); else on.splice(i, 1);
                    set('languages_enabled', order(on));
                    draw();
                });
                box.appendChild(h('div', { class: 'lang-row' + (isOn ? '' : ' off') + (isDef ? ' is-default' : '') },
                    h('img', { class: 'lang-flag', src: '/nexora/flags/' + l[3] + '.svg', alt: '' }),
                    h('div', { class: 'lang-name' }, h('strong', { text: l[1] }), h('small', { text: l[2] + ' · ' + code.toUpperCase() })),
                    isDef ? h('span', { class: 'lang-badge', text: 'Default' }) : null,
                    star, sw
                ));
            });
            count.textContent = on.length + ' of ' + LANGS.length + ' on';
        }
        function order(list) {
            return LANGS.map(function (l) { return l[0]; }).filter(function (c) { return list.indexOf(c) !== -1; }).join(',');
        }
        var count = h('span', { class: 'langs-count' });
        var bar = h('div', { class: 'langs-bar' }, count,
            h('button', { type: 'button', class: 'btn small', text: 'All on', onclick: function () { set('languages_enabled', LANGS.map(function (l) { return l[0]; }).join(',')); draw(); } }),
            h('button', { type: 'button', class: 'btn small', text: 'Only default', onclick: function () { set('languages_enabled', state.values.default_language || 'en'); draw(); } })
        );
        draw();
        return h('div', { class: 'field' },
            h('label', { text: field.label }),
            switcherOff ? h('p', { class: 'note', text: 'The Language Switcher is off: everyone sees the default language (the star).' }) : null,
            bar, box,
            field.help ? h('p', { class: 'help', text: field.help }) : null
        );
    }

    /* ------------------------------------------------------- egg logos & backgrounds */

    function kindOf(egg) {
        var K = E.kinds || {};
        return K[state.values['egg_kind.' + egg.id] || egg.kind || 'server'] || K.server || { id: 'server', label: 'Server', icon: 'server', brand: false, from: '#94a3b8', to: '#334155' };
    }
    function kindVars(k) { return '--k-from:' + k.from + ';--k-to:' + k.to; }
    function faHtml(k, cls) { return '<i class="' + (k.brand ? 'fa-brands' : 'fa-solid') + ' fa-' + esc(k.icon) + (cls ? ' ' + cls : '') + '"></i>'; }
    function officialOn() { return state.values.card_official_logos !== '0'; }
    // Real software logo (MCJars icon set) when the kind has one; the coloured tile if it fails to load.
    function kindTile(k, force) {
        var off = k.official && (force || officialOn());
        return '<span class="ktile' + (off ? ' kofficial' + (k.officialWide ? ' kwide' : '') : '') + '" style="' + kindVars(k) + '">' + faHtml(k)
            + (off ? '<img src="' + esc(k.official) + '" alt="" loading="lazy" onerror="this.parentNode.classList.remove(\'kofficial\');this.remove()">' : '') + '</span>';
    }

    function eggsEditor(rerender) {
        var wrap = h('div', { class: 'eggs2' });
        var filter = h('input', { type: 'search', class: 'eggpick-filter', placeholder: 'Filter eggs...' });
        var summary = h('span', { class: 'eggs2-sum' });
        var list = h('div', { class: 'eggs2-list' });
        var openPicker = null;
        wrap.appendChild(h('div', { class: 'eggs2-bar' }, filter, summary));
        wrap.appendChild(list);

        function draw() {
            list.innerHTML = '';
            var q = filter.value.trim().toLowerCase(), custom = 0, shown = 0;
            E.eggs.forEach(function (egg) {
                var id = egg.id, kLogo = 'egg_logo.' + id, kImg = 'egg_image.' + id, kKind = 'egg_kind.' + id;
                if (state.values[kLogo] || state.values[kImg]) custom++;
                var kind = kindOf(egg);
                if (q && (egg.name + ' ' + (egg.nest || '') + ' ' + kind.label).toLowerCase().indexOf(q) === -1) return;
                shown++;
                var logo = state.values[kLogo] || '', img = state.values[kImg] || '';
                var artOn = state.values.card_art !== '0';

                // Mini server card, exactly like the dashboard draws it.
                var prev = h('div', { class: 'eggprev' + (img ? ' has-img' : (artOn ? ' has-art' : '')), title: 'Click to upload a background' });
                if (img) prev.style.backgroundImage = 'url("' + img + '")';
                else if (artOn) prev.innerHTML = '<span class="kart" style="' + kindVars(kind) + '">' + (kind.official && officialOn()
                    ? '<img class="kart-g kart-img" src="' + esc(kind.official) + '" alt="" loading="lazy" onerror="this.style.display=\'none\'">'
                    : faHtml(kind, 'kart-g')) + '</span>';
                var logoBox = h('button', { type: 'button', class: 'eggprev-logo', title: 'Click to upload a logo' });
                if (logo) logoBox.innerHTML = '<img src="' + esc(logo) + '" alt="">';
                else if (state.values.card_logos !== '0') logoBox.innerHTML = kindTile(kind);
                else logoBox.innerHTML = '<i class="fa-solid fa-server"></i>';
                logoBox.addEventListener('click', function (e) { e.stopPropagation(); uploadImage(kLogo, draw); });
                prev.addEventListener('click', function () { uploadImage(kImg, draw); });
                prev.appendChild(h('div', { class: 'eggprev-row' },
                    h('span', { class: 'eggprev-dot' }),
                    logoBox,
                    h('div', { class: 'eggprev-text' }, h('strong', { text: egg.name }), h('small', { text: '203.0.113.10:25565' }))
                ));

                function row(label, value, key, what) {
                    return h('div', { class: 'eggrow' },
                        h('span', { class: 'eggrow-label', text: label }),
                        h('span', { class: 'eggrow-value' + (value ? ' is-custom' : ''), text: value ? 'Custom ' + what : 'Built-in' }),
                        h('button', { type: 'button', class: 'btn small', text: value ? 'Replace' : 'Upload', onclick: function () { uploadImage(key, draw); } }),
                        value ? h('button', { type: 'button', class: 'btn small danger', text: '\u2715', title: 'Remove - use the built-in ' + what, onclick: function () { set(key, ''); draw(); } }) : null
                    );
                }

                var auto = !state.values[kKind];
                var styleBtn = h('button', { type: 'button', class: 'kchip', title: 'Change the built-in look' });
                styleBtn.innerHTML = kindTile(kind) + '<span>' + esc(kind.label) + '</span>' + (auto ? '<em>auto</em>' : '<em class="is-set">set</em>') + '<i class="fa-solid fa-chevron-down"></i>';

                var card = h('div', { class: 'eggcard' },
                    prev,
                    h('div', { class: 'eggcard-body' },
                        h('div', { class: 'eggcard-title' }, h('strong', { text: egg.name }), h('small', { text: (egg.nest ? egg.nest + ' \u00b7 ' : '') + 'Egg #' + id })),
                        row('Logo', logo, kLogo, 'logo'),
                        row('Background', img, kImg, 'background'),
                        h('div', { class: 'eggrow' }, h('span', { class: 'eggrow-label', text: 'Style' }), styleBtn)
                    )
                );

                var picker = null;
                styleBtn.addEventListener('click', function () {
                    if (openPicker && openPicker !== picker) openPicker.remove();
                    if (picker && picker.parentNode) { picker.remove(); openPicker = null; return; }
                    picker = h('div', { class: 'kpicker' });
                    var detected = (E.kinds || {})[egg.kind] || kind;
                    var autoBtn = h('button', { type: 'button', class: 'kopt' + (auto ? ' on' : '') });
                    autoBtn.innerHTML = kindTile(detected) + '<span>Auto<small>' + esc(detected.label) + '</small></span>';
                    autoBtn.addEventListener('click', function () { set(kKind, ''); openPicker = null; draw(); });
                    picker.appendChild(autoBtn);
                    Object.keys(E.kinds || {}).forEach(function (kid) {
                        var k = E.kinds[kid];
                        var b = h('button', { type: 'button', class: 'kopt' + (!auto && kind.id === kid ? ' on' : ''), title: k.label });
                        b.innerHTML = kindTile(k) + '<span>' + esc(k.label) + '</span>';
                        b.addEventListener('click', function () { set(kKind, kid); openPicker = null; draw(); });
                        picker.appendChild(b);
                    });
                    card.appendChild(picker);
                    openPicker = picker;
                });
                list.appendChild(card);
            });
            if (!E.eggs.length) list.appendChild(h('p', { class: 'help', text: 'No eggs found.' }));
            else if (!shown) list.appendChild(h('p', { class: 'help', text: 'No eggs match.' }));
            summary.textContent = E.eggs.length + ' eggs \u00b7 ' + custom + ' customised';
        }
        filter.addEventListener('input', draw);
        draw();
        return wrap;
    }

    /* ------------------------------------------------------- mini previews */

    function col(key, fallback) {
        var v = state.values[key];
        return /^#[0-9a-fA-F]{6}$/.test(v || '') ? v : fallback;
    }

    function R(x, y, w, hh, fill, r, extra) {
        return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + hh + '" rx="' + (r || 0) + '" fill="' + fill + '"' + (extra || '') + '/>';
    }

    function wall(x, y, w, hh) {
        var c = ['#e67e22', '#2ecc71', '#9b59b6', '#3498db', '#e74c3c', '#f1c40f', '#1abc9c', '#34495e'];
        var out = '', bw = (w - 6) / 3, bh = (hh - 4) / 2;
        for (var i = 0; i < 6; i++) {
            out += R(x + 1 + (i % 3) * (bw + 2), y + 1 + Math.floor(i / 3) * (bh + 2), bw, bh, c[i], 2, ' opacity=".85"');
        }
        return out;
    }

    /* ------------------------------------------------- Google AdSense (1.62.0) */

    var AD_PLACES = [
        ['top', 'Top of the page', 'A wide banner above the page content.'],
        ['bottom', 'Bottom of the page', 'A wide banner at the end of every page.'],
        ['sidebar', 'Sidebar', 'A box in the sidebar above the account. Computers only.'],
        ['list', 'Server list', 'Under the servers on the dashboard.'],
        ['auth', 'Sign in page', 'Under the sign in / sign up form.']
    ];
    var AD_SIZES = [['728x90', '728 × 90 Leaderboard'], ['970x90', '970 × 90 Large leaderboard'], ['970x250', '970 × 250 Billboard'], ['468x60', '468 × 60 Banner'],
        ['320x50', '320 × 50 Mobile banner'], ['320x100', '320 × 100 Large mobile'], ['300x250', '300 × 250 Rectangle'], ['336x280', '336 × 280 Large rectangle'],
        ['300x600', '300 × 600 Half page'], ['160x600', '160 × 600 Skyscraper'], ['160x300', '160 × 300 Small skyscraper'], ['responsive', 'Responsive / native (full width)']];
    var AD_PLACE_SIZE = { top: '728x90', bottom: '728x90', sidebar: '300x250', list: '728x90', auth: '300x250' };
    var AD_PAGES = [
        ['dashboard', 'Dashboard', 'house'], ['server', 'Server pages', 'server'], ['account', 'Account', 'user'],
        ['forum', 'Community Forum', 'comments'], ['tickets', 'Support Tickets', 'life-ring'], ['billing', 'Store & Billing', 'cart-shopping'],
        ['free', 'Free Servers', 'gift'], ['notifications', 'Notifications', 'bell'], ['vps', 'VPS pages', 'cloud'], ['auth', 'Sign in & sign up', 'right-to-bracket']
    ];

    /** 1.68.4: the pages the Preloader can be limited to (same keys as NexoraSettings::PRELOADER_PAGES). */
    var PRELOADER_PAGES = [
        ['home', 'Home page (/home)', 'house'], ['site', 'Website pages', 'globe'], ['dashboard', 'Dashboard', 'table-columns'],
        ['server', 'Server pages', 'server'], ['account', 'Account', 'user'], ['auth', 'Sign in & sign up', 'right-to-bracket'],
        ['forum', 'Community Forum', 'comments'], ['tickets', 'Support Tickets', 'life-ring'], ['billing', 'Store & Billing', 'cart-shopping'],
        ['free', 'Free Servers', 'gift'], ['notifications', 'Notifications', 'bell'], ['vps', 'VPS pages', 'cloud']
    ];

    /** 1.65.0: the Cookie Consent styles. */
    function consentArt(v) {
        var bg = col('color_background', '#0e0e10'), card = col('color_card', '#151517'), line = col('color_border', '#26262b');
        var pri = col('color_primary', '#4a63ff'), fg = col('color_muted', '#8b8b96');
        var o = R(0, 0, 120, 76, bg, 0) + R(8, 6, 104, 8, card, 3) + R(8, 18, 66, 22, card, 4) + R(78, 18, 34, 22, card, 4) + R(8, 44, 104, 26, card, 4);
        var box = function (x, y, w, hh, row) {
            var t = R(x, y, w, hh, col('color_popover', '#1d1d21'), row ? 0 : 5, ' stroke="' + line + '"')
                + '<circle cx="' + (x + 7) + '" cy="' + (y + 7) + '" r="3.2" fill="' + pri + '" opacity=".8"/>' + R(x + 13, y + 5, 22, 3, '#fff', 1.5, ' opacity=".85"')
                + R(x + 5, y + 13, w - 10 - (row ? 40 : 0), 2.2, fg, 1.1, ' opacity=".7"') + R(x + 5, y + 17, (w - 10) * .7 - (row ? 30 : 0), 2.2, fg, 1.1, ' opacity=".5"');
            var bx = row ? x + w - 38 : x + 5, by = row ? y + hh / 2 - 3.5 : y + hh - 10;
            t += R(bx, by, 15, 7, 'none', 2, ' stroke="' + fg + '"') + R(bx + 18, by, 15, 7, pri, 2);
            return t;
        };
        if (v === 'card') o += box(6, 38, 52, 32);
        else if (v === 'bar') o += box(0, 58, 120, 18, true);
        else o += R(0, 0, 120, 76, '#000', 0, ' opacity=".55"') + box(30, 20, 60, 36);
        return o;
    }

    /** 1.64.0: pictures of the Free Servers choices (what happens when the timer runs out, timer style). */
    function freeArt(name, v) {
        var bg = col('color_background', '#0e0e10'), card = col('color_card', '#151517'), line = col('color_border', '#26262b');
        var fg = col('color_muted', '#8b8b96'), acc = col('free_accent', '#22c55e'), red = '#ef4444';
        var o = R(0, 0, 120, 76, bg, 0);
        if (name === 'free_expire_action') {
            // a server card that is off, with a power icon (and a lock for "suspend")
            o += R(10, 12, 100, 52, card, 7, ' stroke="' + line + '"') + R(18, 20, 16, 16, line, 4)
                + R(40, 21, 40, 4, col('color_foreground', '#e6e6ea'), 2, ' opacity=".8"') + R(40, 29, 26, 3, fg, 1.5, ' opacity=".6"')
                + '<circle cx="23" cy="47" r="3" fill="' + red + '"/>' + R(30, 45.5, 30, 3, fg, 1.5, ' opacity=".55"');
            o += R(66, 41, 36, 14, acc, 4) + '<path d="M78 45.5v3.5M75.6 46.7a3.6 3.6 0 1 0 4.8 0" fill="none" stroke="#fff" stroke-width="1.3" stroke-linecap="round"/>' + R(84, 46.5, 13, 3, '#fff', 1.5);
            o += '<g transform="translate(92 14)"><circle cx="8" cy="8" r="8" fill="' + red + '"/><path d="M8 4v4M5.3 5.3a4 4 0 1 0 5.4 0" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/></g>';
            if (v === 'suspend') o += '<g transform="translate(74 13)"><circle cx="8" cy="8" r="8" fill="#f59e0b"/><rect x="4.7" y="7.4" width="6.6" height="5" rx="1" fill="#1a1205"/><path d="M5.9 7.4V6a2.1 2.1 0 0 1 4.2 0v1.4" fill="none" stroke="#1a1205" stroke-width="1.3"/></g>';
            return o;
        }
        // the Renew button next to Start / Restart / Stop
        o += R(8, 26, 18, 22, '#22c55e', 5, ' fill-opacity=".2" stroke="#22c55e" stroke-opacity=".6"') + R(30, 26, 18, 22, '#f59e0b', 5, ' fill-opacity=".2" stroke="#f59e0b" stroke-opacity=".6"');
        o += R(53, 22, 60, 30, acc, 7);
        if (v === 'ring') {
            var c = 2 * Math.PI * 8;
            o += '<circle cx="67" cy="37" r="8" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="2.6"/>'
                + '<circle cx="67" cy="37" r="8" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="' + (c * 0.62).toFixed(1) + ' ' + c.toFixed(1) + '" transform="rotate(-90 67 37)"/>'
                + R(65.6, 33.5, 2.8, 4.6, '#fff', 1);
        } else {
            o += '<path d="M63 31h7M63 43h7M64 31c0 4 5 4 5 6s-5 2-5 6M69 31c0 4-5 4-5 6s5 2 5 6" fill="none" stroke="#fff" stroke-width="1.2" stroke-linecap="round"/>';
        }
        o += R(80, 30, 18, 2.6, '#fff', 1.3, ' opacity=".75"') + R(80, 36, 26, 5, '#fff', 2);
        if (v === 'progress') o += R(53, 49, 60, 3, '#000', 0, ' opacity=".25"') + R(53, 49, 38, 3, '#fff', 1.5);
        return o;
    }

    /** Picture of an ad network choice: its initials in its colour on a banner (no logos). */
    var AD_NETS = {
        adsense: ['G', '#4285f4', '#fbbc05', 'AdSense'], adsterra: ['AS', '#1e6bff', '#ff6b2c', 'Adsterra'], monetag: ['M', '#7c3aed', '#22d3ee', 'Monetag'],
        propeller: ['P', '#00a4e4', '#1b2a4a', 'PropellerAds'], aads: ['A', '#f7931a', '#4d3b1f', 'A-ADS'], medianet: ['m.', '#1f6feb', '#0ea5e9', 'Media.net'],
        ezoic: ['E', '#5fb336', '#2d6a1f', 'Ezoic'], custom: ['</>', '#71717a', '#3f3f46', 'Any code']
    };
    function adNetworkArt(n) {
        var d = AD_NETS[n] || AD_NETS.custom, bg = col('color_background', '#0e0e10'), card = col('color_card', '#151517'), line = col('color_border', '#26262b');
        var id = 'an' + n;
        return '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + d[1] + '"/><stop offset="1" stop-color="' + d[2] + '"/></linearGradient></defs>'
            + R(0, 0, 120, 76, bg, 0) + R(10, 10, 100, 56, card, 8, ' stroke="' + line + '"')
            + R(20, 18, 30, 30, 'url(#' + id + ')', 9)
            + '<text x="35" y="' + (d[0].length > 2 ? 37 : 38.5) + '" text-anchor="middle" font-family="system-ui,sans-serif" font-size="' + (d[0].length > 2 ? 10 : 15) + '" font-weight="800" fill="#fff">' + d[0].replace('<', '&lt;').replace('>', '&gt;') + '</text>'
            + R(57, 22, 44, 5, d[1], 2.5) + R(57, 31, 34, 3.5, col('color_muted', '#8b8b96'), 1.7, ' opacity=".55"') + R(57, 38, 40, 3.5, col('color_muted', '#8b8b96'), 1.7, ' opacity=".4"')
            + R(20, 54, 81, 6, d[1], 3, ' fill-opacity=".25" stroke="' + d[1] + '" stroke-opacity=".6" stroke-dasharray="3 2"');
    }

    /** Mini picture of the panel with one ad spot marked. */
    function adArt(place, on) {
        var bg = col('color_background', '#0e0e10'), card = col('color_card', '#151517'), line = col('color_border', '#26262b');
        var pri = col('color_primary', '#4a63ff'), fg = col('color_muted', '#8b8b96');
        var gold = on ? '#f5b942' : '#6b6b76';
        var ad = function (x, y, w, hh) {
            return R(x, y, w, hh, gold, 2.5, ' fill-opacity=".22" stroke="' + gold + '" stroke-width="1" stroke-dasharray="3 2"')
                + '<text x="' + (x + w / 2) + '" y="' + (y + hh / 2 + 2.6) + '" text-anchor="middle" font-family="system-ui,sans-serif" font-size="7.5" font-weight="800" fill="' + gold + '">AD</text>';
        };
        var bar = function (x, y, w) { return R(x, y, w, 2.6, fg, 1.3, ' opacity=".55"'); };
        var o = R(0, 0, 120, 76, bg, 0);
        if (place === 'auth') {
            o += R(0, 0, 54, 76, pri, 0, ' opacity=".28"') + R(62, 8, 50, 60, card, 5, ' stroke="' + line + '"')
                + R(80, 13, 14, 5, pri, 2.5) + R(68, 23, 38, 6, bg, 2, ' stroke="' + line + '"') + R(68, 32, 38, 6, bg, 2, ' stroke="' + line + '"') + R(68, 41, 38, 6, pri, 2)
                + ad(68, 51, 38, 13);
            return '<svg viewBox="0 0 120 76" aria-hidden="true">' + o + '</svg>';
        }
        // sidebar + page
        o += R(4, 4, 26, 68, card, 5, ' stroke="' + line + '"') + R(8, 9, 12, 3.5, pri, 1.7);
        for (var i = 0; i < 4; i++) o += R(8, 17 + i * 6.5, i === 0 ? 18 : 14, 3, i === 0 ? pri : fg, 1.5, i === 0 ? '' : ' opacity=".55"');
        if (place === 'sidebar') o += ad(7, 44, 20, 15);
        o += '<circle cx="11" cy="66" r="2.6" fill="' + pri + '"/>' + bar(15, 65, 11);
        var x = 35, w = 81, y = 5;
        o += R(x + w - 26, y, 26, 6, card, 3, ' stroke="' + line + '"') + R(x, y, 30, 6, card, 3, ' stroke="' + line + '"');
        y = 15;
        if (place === 'top') { o += ad(x, y, w, 11); y += 15; }
        o += bar(x, y, 34); y += 6;
        var rows = place === 'list' ? 2 : (place === 'top' || place === 'bottom' ? 3 : 4);
        for (var r = 0; r < rows; r++) {
            o += R(x, y, w, 8, card, 2.5, ' stroke="' + line + '"') + '<circle cx="' + (x + 4.5) + '" cy="' + (y + 4) + '" r="1.6" fill="#22c55e"/>' + bar(x + 9, y + 2.7, 24) + R(x + w - 14, y + 2, 11, 4, pri, 1.5);
            y += 10;
        }
        if (place === 'list') { y += 1; o += ad(x, y, w, 13); y += 16; o += R(x, y, w, 8, card, 2.5, ' stroke="' + line + '" opacity=".5"'); }
        if (place === 'bottom') { y = 59; o += ad(x, y, w, 12); }
        return '<svg viewBox="0 0 120 76" aria-hidden="true">' + o + '</svg>';
    }

    function adPlacesValue(raw) {
        var v = {};
        try { v = JSON.parse(raw || '{}') || {}; } catch (e) { v = {}; }
        AD_PLACES.forEach(function (p) {
            var it = v[p[0]] && typeof v[p[0]] === 'object' ? v[p[0]] : {};
            v[p[0]] = {
                on: it.on === true || it.on === '1' || it.on === 'true', slot: String(it.slot || '').replace(/\D+/g, '').slice(0, 20),
                code: String(it.code || ''), size: AD_SIZES.some(function (z) { return z[0] === it.size; }) ? it.size : AD_PLACE_SIZE[p[0]]
            };
        });
        return v;
    }

    function adPlacesField(field) {
        var key = field.key;
        var wrap = h('div', { class: 'ad-places' + ((state.values.ads_network || 'adsense') !== 'adsense' ? ' is-code' : '') });
        var draw = function () {
            var v = adPlacesValue(state.values[key]);
            wrap.innerHTML = '';
            AD_PLACES.forEach(function (p) {
                var it = v[p[0]];
                var tile = h('div', { class: 'ad-place' + (it.on ? ' is-on' : '') });
                var pick = h('button', { type: 'button', class: 'ad-place-pick', 'aria-pressed': it.on ? 'true' : 'false', title: p[2] },
                    h('span', { class: 'ad-place-art', html: adArt(p[0], it.on) }),
                    h('span', { class: 'ad-place-head' },
                        h('span', { class: 'ad-place-name', text: p[1] }),
                        h('span', { class: 'ad-switch' + (it.on ? ' is-on' : ''), html: '<i></i>' })));
                pick.addEventListener('click', function () {
                    var now = adPlacesValue(state.values[key]);
                    now[p[0]].on = !now[p[0]].on;
                    set(key, JSON.stringify(now));
                    draw();
                });
                tile.appendChild(pick);
                if (it.on && (state.values.ads_network || 'adsense') !== 'adsense') {
                    // 1.63.0: other networks - the ad code and the size of its box.
                    var size = h('select', { class: 'ad-size', 'aria-label': 'Banner size' });
                    AD_SIZES.forEach(function (sz) {
                        var o = h('option', { value: sz[0], text: sz[1] });
                        if (sz[0] === it.size) o.selected = true;
                        size.appendChild(o);
                    });
                    size.addEventListener('change', function () {
                        var now = adPlacesValue(state.values[key]);
                        now[p[0]].size = size.value;
                        set(key, JSON.stringify(now));
                    });
                    var code = h('textarea', { class: 'ad-code', rows: '4', spellcheck: 'false', placeholder: 'Paste the ad code of ' + ((AD_NETS[state.values.ads_network] || AD_NETS.custom)[3]) + ' here' }, it.code);
                    code.addEventListener('input', function () {
                        var now = adPlacesValue(state.values[key]);
                        now[p[0]].code = code.value.slice(0, 6000);
                        set(key, JSON.stringify(now));
                        tile.classList.toggle('needs-slot', !code.value.trim());
                    });
                    tile.appendChild(size);
                    tile.appendChild(code);
                    if (!it.code.trim()) tile.classList.add('needs-slot');
                } else if (it.on) {
                    var input = h('input', { type: 'text', inputmode: 'numeric', class: 'ad-slot', value: it.slot, placeholder: 'Slot number', maxlength: '20' });
                    input.addEventListener('input', function () {
                        var now = adPlacesValue(state.values[key]);
                        input.value = input.value.replace(/\D+/g, '');
                        now[p[0]].slot = input.value;
                        set(key, JSON.stringify(now));
                        tile.classList.toggle('needs-slot', !input.value);
                    });
                    tile.appendChild(input);
                    if (!it.slot) tile.classList.add('needs-slot');
                }
                tile.appendChild(h('p', { class: 'ad-place-help', text: p[2] }));
                wrap.appendChild(tile);
            });
        };
        draw();
        watchers.push(function (k) { if (/^color_/.test(k) && wrap.isConnected) draw(); });
        return h('div', { class: 'field' }, wrap,
            h('p', { class: 'help', text: (state.values.ads_network || 'adsense') === 'adsense'
                ? 'Every spot needs its own ad unit: AdSense -> Ads -> By ad unit -> Display ads -> create, then copy the number from data-ad-slot="…". Without a number the spot only shows in this preview.'
                : 'Create one banner per spot at your network (pick the same size here) and paste its whole code. It runs in a closed box of that size, so it can not touch the panel. Wide banners are scaled down on phones. Without code the spot only shows in this preview.' }));
    }

    function adPagesField(field, pages, note) {
        var key = field.key;
        // The Ads addon uses AD_PAGES; the Preloader (1.68.4) passes its own list.
        var list = pages || AD_PAGES;
        var order = function (now) { return list.map(function (x) { return x[0]; }).filter(function (x) { return now.indexOf(x) !== -1; }).join(','); };
        var wrap = h('div', { class: 'ad-pages' });
        var draw = function () {
            var on = String(state.values[key] || '').split(',').filter(Boolean);
            wrap.innerHTML = '';
            list.forEach(function (p) {
                var active = on.indexOf(p[0]) !== -1;
                var b = h('button', { type: 'button', class: 'ad-page' + (active ? ' is-on' : ''), 'aria-pressed': active ? 'true' : 'false' },
                    h('i', { class: 'fa-solid fa-' + p[2] }), h('span', { text: p[1] }), h('span', { class: 'ad-switch' + (active ? ' is-on' : ''), html: '<i></i>' }));
                b.title = p[1];
                b.addEventListener('click', function () {
                    var now = String(state.values[key] || '').split(',').filter(Boolean);
                    var at = now.indexOf(p[0]);
                    if (at === -1) now.push(p[0]); else now.splice(at, 1);
                    set(key, order(now));
                    draw();
                    if (key === 'preloader_pages') refreshPreloaderWhere();
                });
                wrap.appendChild(b);
            });
        };
        draw();
        var all = h('div', { class: 'ad-pages-all' },
            h('button', { type: 'button', class: 'btn', text: 'All pages', onclick: function () { set(key, list.map(function (x) { return x[0]; }).join(',')); draw(); if (key === 'preloader_pages') refreshPreloaderWhere(); } }),
            h('button', { type: 'button', class: 'btn', text: 'None', onclick: function () { set(key, ''); draw(); if (key === 'preloader_pages') refreshPreloaderWhere(); } }));
        return h('div', { class: 'field' }, field.label && pages ? h('label', { text: field.label }) : null, wrap, all,
            h('p', { class: 'help', text: note || 'The admin area, the Theme Editor and the website (/home) never show these ads.' }),
            pages && field.help ? h('p', { class: 'help', text: field.help }) : null);
    }

    /* ------------------------------------------------- sidebar pictures (1.60.1) */

    /** Choices drawn as tall sidebar pictures in even rows. */
    var SB_TILES = ['sidebar_style', 'sb_bg', 'sb_edge', 'sb_density', 'sb_titles', 'sb_icons', 'sb_user'];
    var sbSeq = 0;

    /** Colours of the theme for the sidebar pictures. */
    function sbColors() {
        var custom = state.values.sb_active_custom === '1';
        var pri = col('color_primary', '#4a63ff');
        return {
            bg: col('color_background', '#0e0e10'), card: col('color_card', '#151517'), line: col('color_border', '#26262b'),
            pri: pri, fg: col('color_muted', '#8b8b96'), text: col('color_foreground', '#f2f2f4'),
            act: custom ? col('sb_active_color', pri) : pri, act2: custom ? col('sb_active_color2', '#a855f7') : col('color_accent', '#a855f7')
        };
    }

    /** Current sidebar settings, with one option swapped in (the picture of a choice). */
    function sbState(over) {
        var v = state.values, num = function (k, d, lo, hi) { var n = parseFloat(v[k]); return isNaN(n) ? d : Math.max(lo, Math.min(hi, n)); };
        var st = {
            style: v.sidebar_style === 'attached' ? 'attached' : 'floating',
            bg: v.sb_bg || 'theme', edge: v.sb_edge || 'line', density: v.sb_density || 'normal',
            titles: v.sb_titles || 'caps', icons: v.sb_icons || 'plain', user: v.sb_user || 'flat',
            active: v.sb_active_style || 'filled', marker: v.sb_active_indicator !== '0', iconbox: v.sb_active_iconbox === '1',
            radius: num('sidebar_radius', 18, 0, 32), gap: num('sidebar_gap', 12, 0, 28), width: num('sb_width', 248, 210, 320),
            font: num('sb_font_size', 13.5, 12, 16), item: num('sb_item_radius', 10, 0, 20)
        };
        if (over) {
            var k = over[0].replace(/^sb_|^sidebar_/, '');
            st[k] = over[1];
        }
        return st;
    }

    /**
     * One sidebar in its own coordinates (0..W, 0..H, about 48 x 92 at the normal width): background,
     * edge, logo, two groups with titles, icons and the active item, and the account box.
     */
    function drawSidebar(st, c, W, H, id) {
        var o = '', fl = st.style === 'floating';
        var r = fl ? Math.min(10, st.radius * 0.32) : 0;
        var defs = '<defs><linearGradient id="' + id + 'g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + c.pri + '" stop-opacity=".42"/><stop offset=".5" stop-color="' + c.card + '"/><stop offset="1" stop-color="' + c.card + '"/></linearGradient>'
            + '<linearGradient id="' + id + 'a" x1="0" x2="1"><stop offset="0" stop-color="' + c.act + '"/><stop offset="1" stop-color="' + (st.active === 'gradient' ? c.act2 : c.act) + '" stop-opacity="' + (st.active === 'bar' ? 0 : 1) + '"/></linearGradient>'
            + '<filter id="' + id + 'f" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="2.6"/></filter></defs>';
        o += defs;
        // glow behind the frame
        if (st.edge === 'glow') o += R(-1, -1, W + 2, H + 2, c.pri, r + 1, ' opacity=".55" filter="url(#' + id + 'f)"');
        // background
        var stroke = ' stroke="' + c.line + '" stroke-width=".8"';
        if (st.edge === 'none' && st.bg !== 'outline') stroke = '';
        if (st.edge === 'accent') stroke = ' stroke="' + c.pri + '" stroke-width="1.4"';
        if (st.edge === 'glow') stroke = ' stroke="' + c.pri + '" stroke-opacity=".75" stroke-width=".9"';
        if (st.bg === 'transparent' && st.edge === 'line') stroke = '';
        var fill = c.card, fop = '';
        if (st.bg === 'glass') { fill = c.card; fop = ' fill-opacity=".5"'; }
        if (st.bg === 'gradient') fill = 'url(#' + id + 'g)';
        if (st.bg === 'deep') { fill = '#000'; fop = ' fill-opacity=".55"'; }
        if (st.bg === 'transparent' || st.bg === 'outline') fill = 'none';
        if (st.bg === 'outline' && st.edge === 'none') stroke = ' stroke="' + c.line + '" stroke-width=".8"';
        if (st.bg === 'deep') o += R(0, 0, W, H, c.bg, r);
        if (st.bg === 'glass') o += R(0, 0, W, H, '#ffffff', r, ' opacity=".04"');
        if (!fl && stroke) {
            // attached: only the right edge has a line
            o += R(0, 0, W, H, fill, 0, fop);
            o += R(W - (st.edge === 'accent' ? 1.4 : .8), 0, st.edge === 'accent' ? 1.4 : .8, H, st.edge === 'line' || st.bg === 'outline' ? c.line : c.pri, 0);
        } else {
            o += R(0, 0, W, H, fill, r, fop + stroke);
        }
        if (st.bg === 'glass') o += R(1, 1, W - 2, 10, '#ffffff', Math.max(0, r - 1), ' opacity=".05"');

        // logo
        o += R(6, 6.5, 5, 5, c.pri, 1.6) + R(13, 7.8, 16, 2.4, c.text, 1.2, ' opacity=".85"');

        var dens = { compact: [6, .7], normal: [7.4, 1.1], roomy: [9.2, 1.8] }[st.density] || [7.4, 1.1];
        var ih = dens[0], gap = dens[1], tb = 1.55 * st.font / 13.5;
        var ir = Math.min(ih / 2, st.item * 0.3);
        var y = 17, bottom = H - 17, item = 0;
        var widths = [20, 15, 18, 14, 19, 16];
        for (var g = 0; g < 2 && y < bottom; g++) {
            // group title
            if (st.titles === 'hidden') {
                if (g > 0) { o += R(5, y + .5, W - 10, .6, c.line, 0); y += 3; }
            } else if (st.titles === 'pill') {
                o += R(5, y, 15, 4.4, c.pri, 2.2, ' opacity=".22"') + R(7.5, y + 1.6, 10, 1.2, c.pri, .6); y += 6.6;
            } else if (st.titles === 'line') {
                o += R(6, y + 1.3, 9, 1.2, c.fg, .6, ' opacity=".75"') + R(17.5, y + 1.75, W - 23.5, .45, c.line, 0, ' opacity="1"') + ''; y += 5.4;
            } else if (st.titles === 'plain') {
                o += R(6, y + 1, 14, 1.8, c.fg, .9, ' opacity=".8"'); y += 5.4;
            } else {
                o += R(6, y + 1.2, 11, 1.1, c.fg, .55, ' opacity=".6"'); y += 5.2;
            }
            for (var k = 0; k < 3; k++, item++) {
                if (y + ih > bottom) break;
                var on = item === 1;
                var tc = c.fg, ic = st.icons === 'tinted' ? c.pri : c.fg, top = '';
                if (on) {
                    var a = st.active, ac = c.act;
                    if (a === 'filled') top = R(3, y, W - 6, ih, ac, ir);
                    else if (a === 'gradient') top = R(3, y, W - 6, ih, 'url(#' + id + 'a)', ir);
                    else if (a === 'soft') top = R(3, y, W - 6, ih, ac, ir, ' opacity=".2"');
                    else if (a === 'glow') top = R(3, y, W - 6, ih, ac, ir, ' opacity=".26" stroke="' + ac + '" stroke-width=".7"') + R(2, y - 1, W - 4, ih + 2, ac, ir + 1, ' opacity=".18" filter="url(#' + id + 'f)"');
                    else if (a === 'outline') top = R(3.3, y + .3, W - 6.6, ih - .6, 'none', ir, ' stroke="' + ac + '" stroke-width=".8"');
                    else if (a === 'bar') top = R(3, y, W - 6, ih, 'url(#' + id + 'a)', ir, ' opacity=".4"') + R(3, y, 1.4, ih, ac, .7);
                    o += top;
                    if (st.marker) o += R(fl ? .2 : 0, y + ih * .2, 1.2, ih * .6, ac, .6);
                    var solid = a === 'filled' || a === 'gradient';
                    tc = solid ? '#ffffff' : (a === 'text' || a === 'soft' || a === 'outline') ? ac : c.text;
                    ic = solid ? '#ffffff' : ac;
                }
                var x = 7, cy = y + ih / 2;
                if (st.icons !== 'none') {
                    var box = (st.icons === 'boxed' || st.icons === 'circle') && !on;
                    if (box) o += R(x - 1.3, cy - 2.9, 5.8, 5.8, c.text, st.icons === 'circle' ? 2.9 : 1.5, ' opacity=".09" stroke="' + c.line + '" stroke-width=".5"');
                    if (on && st.iconbox) o += R(x - 1.3, cy - 2.9, 5.8, 5.8, '#ffffff', 1.5, ' opacity=".25"');
                    o += R(x, cy - 1.6, 3.2, 3.2, ic, st.icons === 'circle' ? 1.6 : .8, on ? '' : ' opacity=".9"');
                    x += 7.6;
                }
                o += R(x, cy - tb / 2, Math.min(widths[item % 6] * (st.font / 13.5), W - x - 5), tb, tc, tb / 2, on ? '' : ' opacity=".7"');
                y += ih + gap;
            }
            y += st.density === 'roomy' ? 3.4 : st.density === 'compact' ? 1.6 : 2.4;
        }

        // account box
        var uy = H - 13.5;
        if (st.edge !== 'none' && st.bg !== 'transparent') o += R(4, uy - 2.5, W - 8, .45, c.line, 0);
        if (st.user === 'card') o += R(3.5, uy - .5, W - 7, 11, c.text, 2.6, ' fill-opacity=".05" stroke="' + c.line + '" stroke-width=".6"');
        if (st.user === 'accent') o += R(3.5, uy - .5, W - 7, 11, c.pri, 2.6, ' fill-opacity=".22" stroke="' + c.pri + '" stroke-opacity=".55" stroke-width=".6"');
        o += '<circle cx="' + 10 + '" cy="' + (uy + 5) + '" r="3.1" fill="' + c.pri + '" stroke="' + c.card + '" stroke-width=".6"/>';
        o += R(15.5, uy + 2.6, 15, 1.7, c.text, .85, ' opacity=".85"') + R(15.5, uy + 5.8, 11, 1.3, c.fg, .65, ' opacity=".6"');
        return o;
    }

    /** The page next to the sidebar: background glow and a few cards. */
    function sbPage(c, x0, w, h, id, big) {
        var o = '<defs><radialGradient id="' + id + 'w" cx=".15" cy=".2" r=".75"><stop offset="0" stop-color="' + c.pri + '" stop-opacity=".5"/><stop offset="1" stop-color="' + c.pri + '" stop-opacity="0"/></radialGradient></defs>';
        o += R(-200, -200, w + 400, h + 400, c.bg, 0) + R(0, 0, w, h, 'url(#' + id + 'w)', 0);
        // colour behind the sidebar: hidden by a solid sidebar, seen through Glass and Clear
        o += '<filter id="' + id + 'b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="' + (h * .05) + '"/></filter>'
            + '<g filter="url(#' + id + 'b)"><circle cx="' + (h * .22) + '" cy="' + (h * .64) + '" r="' + (h * .17) + '" fill="' + c.act2 + '" opacity=".35"/><circle cx="' + (h * .12) + '" cy="' + (h * .22) + '" r="' + (h * .15) + '" fill="' + c.pri + '" opacity=".5"/></g>';
        if (w - x0 < 8) return o;
        var cw = w - x0 - 6;
        if (big) {
            o += R(x0, 8, cw * .4, 4, c.text, 2, ' opacity=".8"') + R(x0 + cw - 34, 7, 10, 6, c.card, 3, ' stroke="' + c.line + '" stroke-width=".5"') + R(x0 + cw - 22, 7, 10, 6, c.card, 3, ' stroke="' + c.line + '" stroke-width=".5"') + R(x0 + cw - 10, 7, 10, 6, c.pri, 3);
            var colW = (cw - 6) / 2;
            for (var i = 0; i < 4; i++) {
                var cx = x0 + (i % 2) * (colW + 6), cy = 22 + Math.floor(i / 2) * 38;
                o += R(cx, cy, colW, 32, c.card, 4, ' stroke="' + c.line + '" stroke-width=".6"');
                o += '<circle cx="' + (cx + 7) + '" cy="' + (cy + 8) + '" r="2" fill="' + (i === 2 ? '#71717a' : '#22c55e') + '"/>' + R(cx + 12, cy + 6.5, colW * .45, 3, c.text, 1.5, ' opacity=".8"');
                o += R(cx + 6, cy + 16, colW * .7, 2, c.fg, 1, ' opacity=".5"') + R(cx + 6, cy + 22, colW - 30, 4, c.line, 2) + R(cx + colW - 20, cy + 21, 14, 6, c.pri, 2);
            }
            o += R(x0, 100, cw, 50, c.card, 4, ' stroke="' + c.line + '" stroke-width=".6"');
            o += '<path d="M' + (x0 + 6) + ' 140 ' + (x0 + cw * .25) + ' 126 ' + (x0 + cw * .45) + ' 132 ' + (x0 + cw * .7) + ' 114 ' + (x0 + cw - 6) + ' 120" fill="none" stroke="' + c.pri + '" stroke-width="1.6" stroke-linecap="round"/>';
            o += R(x0 + 6, 106, cw * .3, 2.6, c.text, 1.3, ' opacity=".7"');
        } else {
            for (var j = 0; j < 4; j++) o += R(x0, 8 + j * 23, cw, 18, c.card, 3, ' stroke="' + c.line + '" stroke-width=".5"') + R(x0 + 4, 14 + j * 23, Math.max(4, cw * .5), 2.2, c.fg, 1.1, ' opacity=".6"');
        }
        return o;
    }

    /** Picture of one sidebar choice: the sidebar as it is now with this option, and a bit of the page. */
    function sbTileArt(key, value, count) {
        var c = sbColors(), st = sbState([key, value]), id = 'sbt' + (++sbSeq);
        // Fewer tiles in a row are wider: the sidebar is drawn bigger there.
        var k = count >= 5 ? 1 : 1.2, vh = 120, vw = count === 2 ? 170 : 110, fl = st.style === 'floating';
        var pad = fl ? 5 : 0, W = 50, H = (vh - 2 * pad) / k;
        return '<svg viewBox="0 0 ' + vw + ' ' + vh + '" preserveAspectRatio="xMinYMid slice" aria-hidden="true">'
            + sbPage(c, pad + W * k + 5, vw, vh, id, false)
            + '<g transform="translate(' + pad + ' ' + pad + ') scale(' + k + ')">' + drawSidebar(st, c, W, H, id) + '</g></svg>';
    }

    /** Big live preview at the top of the Sidebar section: every sidebar setting together. */
    function sbPreview() {
        var box = h('div', { class: 'sbp-wrap' });
        paintSbPreview(box);
        var pinned = storeGet('nexora:sbp-pin', '1') === '1';
        var pin = h('button', { type: 'button', class: 'cp-pin', title: pinned ? 'Unpin: scroll the preview away' : 'Pin: keep the preview on top while you scroll', html: '<i class="fa-solid fa-thumbtack"></i>' + (pinned ? ' Pinned' : ' Pin') });
        pin.addEventListener('click', function () { storeSet('nexora:sbp-pin', pinned ? '0' : '1'); render(); });
        return h('div', { class: 'field cp-field sbp-field' + (pinned ? ' is-pinned' : '') },
            h('div', { class: 'cp-head' }, h('span', { html: '<i class="fa-solid fa-eye"></i> Live preview' }), pin), box);
    }
    function paintSbPreview(box) {
        box = box || document.querySelector('.sbp-wrap');
        if (!box) return;
        var c = sbColors(), st = sbState(null), id = 'sbp' + (++sbSeq);
        var vw = 240, vh = 156, k = 1.55, fl = st.style === 'floating';
        var g = fl ? 3 + st.gap * .35 : 0;
        var W = 48 * st.width / 248, H = (vh - 2 * g) / k;
        var mini = state.values.sidebar_collapse === 'icons' || state.values.sidebar_collapse === 'collapsed';
        var side = drawSidebar(st, c, W, H, id);
        box.innerHTML = '<svg viewBox="0 0 ' + vw + ' ' + vh + '" aria-hidden="true">' + sbPage(c, g + W * k + 10, vw, vh, id, true)
            + '<g transform="translate(' + g + ' ' + g + ') scale(' + k + ')">' + side + '</g></svg>'
            + '<p class="sbp-note">' + esc(st.width + ' px wide · text ' + st.font + ' px' + (mini ? ' · starts collapsed (icons only)' : '')) + '</p>';
    }
    watchers.push(function (key) {
        if (!/^(sb_|sidebar_|color_)/.test(key)) return;
        clearTimeout(paintSbPreview.t);
        paintSbPreview.t = setTimeout(function () { paintSbPreview(); }, 40);
    });

    /** 1.67.0: Nexora Captcha – the real captcha page in a frame, fed with the unsaved values. */
    var capShow = 'check';
    function capValues() {
        var out = {};
        Object.keys(state.values).forEach(function (k) { if (/^captcha_/.test(k) || k === 'logo_dark' || k === 'site_name') out[k] = String(state.values[k] == null ? '' : state.values[k]); });
        return out;
    }
    function capSend() {
        var msg = { type: 'nx-captcha-preview', values: capValues(), show: capShow };
        var targets = [];
        if (previewMode === 'captcha') targets.push(document.getElementById('frame'));
        var inline = document.querySelector('.capv-frame');
        if (inline) targets.push(inline);
        targets.forEach(function (f) {
            if (!f || !f.contentWindow) return;
            try { f.contentWindow.postMessage(msg, window.location.origin); } catch (e) { /* not loaded yet */ }
        });
    }
    function capPreview() {
        var frame = h('iframe', { class: 'capv-frame', src: '/nexora-captcha/preview', title: 'Nexora Captcha preview', loading: 'lazy',
            style: 'display:block;width:100%;height:540px;border:0;border-radius:12px;background:#07090f' });
        frame.addEventListener('load', function () { setTimeout(capSend, 30); });
        var tabs = h('div', { style: 'display:flex;gap:6px' });
        [['check', 'Check'], ['blocked', 'Blocked']].forEach(function (t) {
            var b = h('button', { type: 'button', class: 'cp-pin' + (capShow === t[0] ? ' is-on' : ''), text: t[1] });
            if (capShow === t[0]) b.style.cssText = 'background:var(--ed-accent,#4a63ff);color:#fff;border-color:transparent';
            b.addEventListener('click', function () {
                capShow = t[0];
                Array.prototype.forEach.call(tabs.children, function (x) { x.style.cssText = ''; });
                b.style.cssText = 'background:var(--ed-accent,#4a63ff);color:#fff;border-color:transparent';
                paintCapPages();
                capSend();
            });
            tabs.appendChild(b);
        });
        return h('div', { class: 'field cp-field capv-field' },
            h('div', { class: 'cp-head' }, h('span', { html: '<i class="fa-solid fa-eye"></i> Live preview' }), tabs), frame,
            h('p', { class: 'help', text: 'The real captcha page with your unsaved settings. Tick the box to see the picture step (in the preview nothing is checked).' }));
    }
    /* Check / Blocked switch in the toolbar above the side preview. */
    function paintCapPages() {
        document.querySelectorAll('#cap-pages button').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-cap') === capShow); });
    }
    function initCapPages() {
        document.querySelectorAll('#cap-pages button').forEach(function (b) {
            b.addEventListener('click', function () { capShow = b.getAttribute('data-cap'); paintCapPages(); capSend(); render(); });
        });
        paintCapPages();
    }
    window.addEventListener('message', function (e) {
        if (e.origin === window.location.origin && e.data && e.data.type === 'nx-captcha-ready') capSend();
    });
    watchers.push(function (key) {
        if (!/^(captcha_|logo_dark$|site_name$)/.test(key)) return;
        clearTimeout(capSend.t);
        capSend.t = setTimeout(capSend, 120);
    });

    /** 1.67.0: pictures of the Nexora Captcha choices. */
    function captchaArt(name, v) {
        var bg = col('color_background', '#0e0e10'), card = col('color_card', '#151517'), line = col('color_border', '#26262b');
        var pri = state.values.captcha_accent_custom === '1' ? col('captcha_accent', '#7c5cff') : col('color_primary', '#4a63ff'), fg = col('color_muted', '#8b8b96');
        var ok = '#22c55e', o = R(0, 0, 120, 76, bg, 0);
        var widget = function (x, y, w, checked) {
            return R(x, y, w, 16, card, 4, ' stroke="' + line + '"') + R(x + 4, y + 4, 8, 8, checked ? ok : 'none', 2, ' stroke="' + (checked ? ok : fg) + '"')
                + R(x + 16, y + 6.5, w * .42, 3, '#fff', 1.5, ' opacity=".8"') + '<path d="M' + (x + w - 9) + ' ' + (y + 4) + 'l4 1.5v3c0 2.4-1.6 4.4-4 5-2.4-.6-4-2.6-4-5v-3z" fill="' + pri + '" opacity=".85"/>';
        };
        var grid = function (x, y, s, pick) {
            var t = '';
            for (var i = 0; i < 9; i++) {
                var cx = x + (i % 3) * s, cy = y + Math.floor(i / 3) * s;
                t += R(cx + .5, cy + .5, s - 1, s - 1, line, 1.5);
                var shape = [0, 4, 7].indexOf(i) !== -1;
                t += shape ? '<circle cx="' + (cx + s / 2) + '" cy="' + (cy + s / 2) + '" r="' + s * .26 + '" fill="#fbbf24"/>' : R(cx + s * .28, cy + s * .28, s * .44, s * .44, '#60a5fa', 1);
                if (pick && shape) t += R(cx + .5, cy + .5, s - 1, s - 1, 'none', 1.5, ' stroke="' + pri + '" stroke-width="1.4"');
            }
            return t;
        };
        if (name === 'captcha_style') {
            if (v === 'split') {
                o += '<defs><linearGradient id="cps" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + pri + '"/><stop offset="1" stop-color="#05060c"/></linearGradient></defs>' + R(0, 0, 54, 76, 'url(#cps)', 0)
                    + R(8, 10, 8, 8, '#fff', 2, ' opacity=".9"') + R(8, 32, 34, 5, '#fff', 2) + R(8, 40, 26, 5, '#fff', 2) + R(8, 50, 36, 2.5, '#fff', 1, ' opacity=".6"')
                    + R(62, 22, 34, 4, '#fff', 2, ' opacity=".85"') + R(62, 30, 46, 2.5, fg, 1, ' opacity=".7"') + widget(60, 40, 52, false);
            } else if (v === 'minimal') {
                o += R(56, 14, 8, 8, pri, 2) + R(40, 27, 40, 4, '#fff', 2, ' opacity=".85"') + widget(28, 38, 64, false);
            } else {
                o += '<circle cx="18" cy="12" r="22" fill="' + pri + '" opacity=".25"/>' + R(22, 8, 76, 60, card, 6, ' stroke="' + line + '"') + R(30, 15, 7, 7, pri, 2)
                    + R(30, 27, 44, 4, '#fff', 2, ' opacity=".85"') + R(30, 34, 56, 2.5, fg, 1, ' opacity=".7"') + widget(30, 43, 60, false);
            }
            return o;
        }
        if (name === 'captcha_bg') {
            if (v === 'aurora') o += '<circle cx="18" cy="10" r="30" fill="' + pri + '" opacity=".45"/><circle cx="108" cy="72" r="28" fill="#22d3ee" opacity=".3"/><circle cx="70" cy="50" r="16" fill="#ec4899" opacity=".22"/>';
            else if (v === 'grid') { for (var gx = 0; gx <= 120; gx += 10) o += '<path d="M' + gx + ' 0V76" stroke="#fff" stroke-opacity=".07"/>'; for (var gy = 0; gy <= 76; gy += 10) o += '<path d="M0 ' + gy + 'H120" stroke="#fff" stroke-opacity=".07"/>'; o += '<circle cx="60" cy="30" r="26" fill="' + pri + '" opacity=".2"/>'; }
            else if (v === 'image') o += '<defs><linearGradient id="cpi" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b5b8a"/><stop offset="1" stop-color="#1f2a19"/></linearGradient></defs>' + R(0, 0, 120, 76, 'url(#cpi)', 0) + '<path d="M0 60 30 38 52 54 78 30 120 58V76H0z" fill="#0b1310" opacity=".8"/><circle cx="96" cy="16" r="6" fill="#fde68a" opacity=".8"/>' + R(0, 0, 120, 76, bg, 0, ' opacity=".45"');
            return o + R(30, 22, 60, 34, card, 5, ' stroke="' + line + '" opacity=".95"') + widget(36, 33, 48, false);
        }
        if (name === 'captcha_level') {
            o += R(6, 8, 50, 16, card, 4, ' stroke="' + line + '"') + widget(6, 8, 50, v === 'easy');
            if (v === 'easy') return o + '<text x="62" y="20" font-size="9" fill="' + ok + '" font-family="sans-serif" font-weight="700">1 tick</text>' + R(6, 34, 108, 34, card, 5, ' stroke="' + line + '" opacity=".35"');
            o += grid(66, 8, 16, v === 'strict');
            o += R(6, 30, 50, 2.5, fg, 1, ' opacity=".6"') + R(6, 36, 40, 2.5, fg, 1, ' opacity=".45"');
            if (v === 'strict') o += R(6, 46, 50, 14, pri, 4) + R(18, 51.5, 26, 3, '#fff', 1.5);
            return o;
        }
        if (name === 'captcha_who') {
            var person = function (x, y, c) { return '<circle cx="' + x + '" cy="' + y + '" r="5" fill="' + c + '"/><path d="M' + (x - 8) + ' ' + (y + 16) + 'a8 8 0 0 1 16 0z" fill="' + c + '"/>'; };
            o += person(32, 26, '#94a3b8') + person(88, 26, v === 'everyone' ? '#94a3b8' : fg);
            o += widget(14, 50, 38, false) + (v === 'everyone' ? widget(70, 50, 38, false) : R(70, 50, 38, 16, card, 4, ' stroke="' + line + '" opacity=".4"') + '<path d="M84 58l3 3 6-6" stroke="' + ok + '" stroke-width="2" fill="none" stroke-linecap="round"/>');
            return o + '<path d="M84 18l3 0" stroke="' + pri + '"/>' + (v === 'everyone' ? '' : R(80, 8, 16, 7, pri, 3) + R(83, 10.5, 10, 2, '#fff', 1));
        }
        return o;
    }

    /* ------------------------------------------------------------------
     * 1.8.14: pictures for the Sidebar options that were plain text lists
     * (top bar, search, hover, links, power buttons, server navigation bar)
     * and for the Console layout presets. Same 120x76 frame as every tile.
     * ------------------------------------------------------------------ */
    var EXTRA_ART = ['sidebar_power_style', 'sb_active_text', 'sb_hover', 'sidebar_links_place', 'topbar_style', 'topbar_bg', 'topbar_profile',
        'topbar_buttons', 'topbar_search', 'search_style', 'search_size', 'server_tabs_mode', 'server_tabs_layout', 'server_tabs_style',
        'server_tabs_place', 'server_tabs_show', 'server_tabs_align', 'server_tabs_mobile',
        'card_style', 'con_layout', 'con_tile_style', 'con_power_look', 'con_power_shape', 'con_power_pos', 'con_head_style', 'con_card_style',
        'con_power_case', 'con_power_hover', 'con_anim_enter', 'con_anim_lines', 'con_address_style', 'con_hub_charts', 'con_hub_chart_look', 'con_hub_order'];
    function extraArt(name, v) {
        var bg = col('color_background', '#0e0e10'), card = col('color_card', '#151517'), line = col('color_border', '#26262b');
        var pri = col('color_primary', '#4a63ff'), fg = col('color_muted', '#8b8b96'), hi = '#e6e6ea';
        var o = '', i;
        var bar = function (x, y, w, c, op) { return R(x, y, w, 3, c || fg, 1.5, ' opacity="' + (op || '.55') + '"'); };
        var dot = function (x, y, r, c, extra) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + c + '"' + (extra || '') + '/>'; };
        var glass = function (x, y, w, hh, r) { return R(x, y, w, hh, card, r, ' opacity=".62" stroke="#ffffff" stroke-opacity=".14"'); };
        var lens = function (x, y, c) { return '<circle cx="' + x + '" cy="' + y + '" r="2.4" fill="none" stroke="' + (c || fg) + '" stroke-width="1.2"/><path d="M' + (x + 1.8) + ' ' + (y + 1.8) + 'l2 2" stroke="' + (c || fg) + '" stroke-width="1.2" stroke-linecap="round"/>'; };
        var cursor = function (x, y) { return '<path d="M' + x + ' ' + y + 'l0 9 2.4-2.2 1.7 3.6 1.6-.8-1.7-3.5 3.3-.2z" fill="#fff" stroke="#000" stroke-opacity=".5" stroke-width=".6"/>'; };
        var miniSide = function (w) { return R(0, 0, w, 76, card, 0) + R(w, 0, .8, 76, line) + R(5, 6, 9, 9, pri, 2.5) + bar(5, 22, w - 10) + bar(5, 29, w - 14) + bar(5, 36, w - 10); };
        var page = function (x, y) { return R(x, y, 120 - x - 6, 18, card, 3, ' opacity=".7"') + R(x, y + 22, 120 - x - 6, 18, card, 3, ' opacity=".7"'); };
        // server banner with a picture (mountains), used by the navigation bar pictures
        var banner = function (x, y, w, hh, id) {
            return '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2b3a55"/><stop offset="1" stop-color="' + pri + '" stop-opacity=".55"/></linearGradient></defs>'
                + R(x, y, w, hh, 'url(#' + id + ')', 5) + '<path d="M' + x + ' ' + (y + hh - 6) + ' L' + (x + w * .3) + ' ' + (y + hh * .45) + ' L' + (x + w * .48) + ' ' + (y + hh * .7) + ' L' + (x + w * .7) + ' ' + (y + hh * .35) + ' L' + (x + w) + ' ' + (y + hh - 8) + ' L' + (x + w) + ' ' + (y + hh) + ' L' + x + ' ' + (y + hh) + 'Z" fill="#000" opacity=".28"/>'
                + R(x + 6, y + 6, 10, 10, card, 3) + R(x + 8, y + 8, 6, 6, pri, 2) + R(x + 20, y + 8, 30, 3.5, '#fff', 1.5, ' opacity=".9"') + bar(x + 20, y + 14, 18, '#fff', '.6');
        };
        var tabs = function (x, y, w, n, opts) {
            opts = opts || {};
            var out = '', gap = 3, tw = opts.stretch ? (w - gap * (n - 1)) / n : (opts.tw || 15), total = tw * n + gap * (n - 1);
            var sx = opts.align === 'center' ? x + (w - total) / 2 : x;
            for (var t = 0; t < n; t++) {
                var tx = sx + t * (tw + gap), on = t === 0;
                if (opts.style === 'pills') out += R(tx, y, tw, 8, on ? pri : '#ffffff', 4, on ? '' : ' opacity=".12"');
                else if (opts.style === 'underline') out += on ? R(tx, y + 7, tw, 1.4, pri, .7) : '';
                else if (opts.style === 'solid') out += on ? R(tx, y, tw, 8, pri, 2) : '';
                else out += on ? R(tx, y, tw, 8, '#ffffff', 2, ' opacity=".2"') : '';
                var show = opts.show || 'both', tc = on && opts.style !== 'underline' && opts.style !== 'glass' ? '#fff' : on ? hi : '#cfd3dc';
                if (show !== 'text') out += R(tx + (show === 'icons' ? tw / 2 - 1.6 : 2.2), y + 2.4, 3.2, 3.2, tc, 1);
                if (show !== 'icons') out += R(tx + (show === 'text' ? 2.5 : 7), y + 3.2, Math.max(3, tw - (show === 'text' ? 5 : 9.5)), 1.6, tc, .8, on ? '' : ' opacity=".75"');
                if (opts.menus && t >= n - opts.menus) out += '<path d="M' + (tx + tw - 3.4) + ' ' + (y + 3.4) + 'l1.4 1.4 1.4-1.4" stroke="' + tc + '" stroke-width=".9" fill="none"/>';
            }
            return out;
        };
        var tabBar = function (x, y, w, style) {
            if (style === 'solid') return R(x, y, w, 12, card, 3, ' stroke="' + line + '"');
            if (style === 'pills' || style === 'underline') return '';
            return R(x, y, w, 12, '#000', 3, ' opacity=".3" stroke="#ffffff" stroke-opacity=".12"');
        };
        var sv = state.values;
        switch (name) {
            /* ---- 1.8.18: Hub side column ---- */
            case 'con_hub_charts':
            case 'con_hub_chart_look':
            case 'con_hub_order':
                var hcSet = name === 'con_hub_charts' ? v : (sv.con_hub_charts || 'cpu_mem');
                var hcLook = name === 'con_hub_chart_look' ? v : (sv.con_hub_chart_look || 'cards');
                var hcFirst = (name === 'con_hub_order' ? v : (sv.con_hub_order || 'info')) === 'charts';
                var keys = { none: [], cpu: [0], cpu_mem: [0, 1], cpu_mem_net: [0, 1, 3], all: [0, 1, 2, 3] }[hcSet] || [0, 1];
                var colsC = [pri, '#a78bfa', '#f59e0b', '#22c55e'];
                o = R(52, 6, 62, 64, '#0b0b0d', 4, ' stroke="' + line + '"');
                for (i = 0; i < 7; i++) o += R(56, 11 + i * 8, [44, 36, 50, 30, 42, 26, 38][i], 2.2, ['#facc15', '#e4e4e7', '#60a5fa', '#e4e4e7', '#4ade80', '#e4e4e7', '#e4e4e7'][i], 1.1, ' opacity=".75"');
                var infoH = 20, gap = 3, avail = 64 - infoH - gap, chH = keys.length ? (avail - (keys.length - 1) * (hcLook === 'stack' ? 0 : gap)) / keys.length : 0;
                if (!keys.length) infoH = 64;
                var infoY = hcFirst && keys.length ? 6 + avail + gap : 6, chY = hcFirst ? 6 : 6 + infoH + gap;
                o += R(6, infoY, 42, infoH, card, 3, ' stroke="' + line + '"') + R(9, infoY + 3, 20, 2.6, hi, 1.3);
                for (var ir = 0; ir < Math.min(keys.length ? 2 : 6, 6); ir++) o += R(9, infoY + 8 + ir * 5, 2.2, 2.2, pri, .8) + R(13, infoY + 8 + ir * 5, 18 + (ir % 2) * 6, 2, fg, 1, ' opacity=".5"');
                if (keys.length && hcLook === 'stack') o += R(6, chY, 42, avail, card, 3, ' stroke="' + line + '"');
                keys.forEach(function (k, ki) {
                    var yy = chY + ki * (chH + (hcLook === 'stack' ? 0 : gap)), c = colsC[k];
                    if (hcLook === 'cards') o += R(6, yy, 42, chH, card, 3, ' stroke="' + line + '"');
                    if (hcLook === 'stack' && ki) o += R(6, yy, 42, .7, line);
                    o += R(9, yy + 2.5, 10, 2, fg, 1, ' opacity=".6"') + R(36, yy + 2.5, 9, 2.2, hi, 1);
                    var base = yy + chH - 2.5, top = yy + 7;
                    o += '<path d="M8 ' + base + ' L14 ' + (base - (base - top) * .4) + ' L21 ' + (base - (base - top) * .25) + ' L28 ' + (base - (base - top) * .7) + ' L35 ' + (base - (base - top) * .5) + ' L46 ' + top + ' L46 ' + base + 'Z" fill="' + c + '" opacity=".2"/><path d="M8 ' + base + ' L14 ' + (base - (base - top) * .4) + ' L21 ' + (base - (base - top) * .25) + ' L28 ' + (base - (base - top) * .7) + ' L35 ' + (base - (base - top) * .5) + ' L46 ' + top + '" fill="none" stroke="' + c + '" stroke-width="1.2"/>';
                });
                return o;
            /* ---- 1.8.17: modern address styles (older styles keep their pictures) ---- */
            case 'con_address_style':
                if (v === 'tile') o = R(8, 20, 104, 36, card, 6, ' stroke="' + line + '"') + R(14, 26, 24, 24, pri, 6, ' opacity=".18"') + '<circle cx="26" cy="38" r="6" fill="none" stroke="' + pri + '" stroke-width="1.6"/><path d="M20 38h12M26 32c-3 3-3 9 0 12M26 32c3 3 3 9 0 12" stroke="' + pri + '" stroke-width="1" fill="none"/>' + R(44, 28, 30, 3, fg, 1.5, ' opacity=".6"') + R(44, 35, 36, 7, hi, 2) + R(82, 35, 14, 7, pri, 2, ' opacity=".35"') + R(100, 32, 9, 9, line, 2.5);
                else if (v === 'pill') o = R(8, 28, 104, 20, bg, 10, ' stroke="' + line + '"') + '<circle cx="18" cy="38" r="2.6" fill="#22c55e"/>' + R(25, 35, 40, 6, hi, 2) + R(68, 35, 12, 6, pri, 2) + R(86, 31, 23, 14, line, 7) + R(92, 36.5, 11, 3, fg, 1.5);
                else if (v === 'connect') { o = R(8, 10, 104, 56, card, 6, ' stroke="' + line + '"') + R(14, 16, 18, 18, pri, 5, ' opacity=".18"') + R(19, 21, 8, 8, pri, 2) + R(37, 18, 26, 3, fg, 1.5, ' opacity=".6"') + R(37, 25, 34, 6, hi, 2) + R(74, 25, 12, 6, pri, 2, ' opacity=".35"'); o += R(14, 44, 20, 14, line, 3) + R(37, 44, 24, 14, line, 3) + R(64, 44, 42, 14, pri, 3) + R(72, 49.5, 26, 3, '#fff', 1.5); }
                else return null;
                return o;
            /* ---- 1.8.15: button details and console animations ---- */
            case 'con_power_case':
                o = R(6, 20, 108, 36, card, 6, ' stroke="' + line + '"');
                ['#22c55e', '#f59e0b', '#ef4444'].forEach(function (c, k) {
                    var x = 12 + k * 33;
                    o += R(x, 30, 30, 16, c, 3) + R(x + 4, 36, 4, 4, '#fff', 1);
                    o += v === 'upper' ? R(x + 11, 35.5, 15, 5, '#fff', .6) : R(x + 11, 36.5, 13, 3, '#fff', 1.5);
                });
                return o;
            case 'con_power_hover':
                o = R(6, 14, 108, 48, card, 6, ' stroke="' + line + '"');
                var hx = 34, hy = v === 'lift' ? 27 : 30, hw = v === 'grow' ? 56 : 52, hh2 = v === 'grow' ? 18 : 16;
                if (v === 'grow') { hx = 32; hy = 29; }
                if (v === 'lift') o += R(hx + 2, 47, 48, 3, '#000', 1.5, ' opacity=".25"');
                o += '<clipPath id="hv' + v + '"><rect x="' + hx + '" y="' + hy + '" width="' + hw + '" height="' + hh2 + '" rx="4"/></clipPath>';
                o += R(hx, hy, hw, hh2, v === 'fill' ? bg : '#22c55e', 4, v === 'fill' ? ' stroke="#22c55e"' : '');
                if (v === 'fill') o += '<g clip-path="url(#hv' + v + ')">' + R(hx, hy, hw * .6, hh2, '#22c55e', 0, ' opacity=".3"') + '</g>';
                if (v === 'shine') o += '<g clip-path="url(#hv' + v + ')"><path d="M' + (hx + 22) + ' ' + hy + 'h9l-8 ' + hh2 + 'h-9z" fill="#fff" opacity=".45"/></g>';
                var tcol = v === 'fill' ? '#22c55e' : '#fff';
                o += '<path d="M' + (hx + 8) + ' ' + (hy + 5) + 'l5 3-5 3z" fill="' + tcol + '"/>' + R(hx + 17, hy + hh2 / 2 - 1.5, 26, 3, tcol, 1.5);
                if (v === 'lift') o += '<path d="M60 22v-6m-3 3 3-3 3 3" stroke="' + fg + '" stroke-width="1.2" fill="none" stroke-linecap="round"/>';
                if (v === 'grow') o += R(hx - 3, hy - 3, hw + 6, hh2 + 6, 'none', 6, ' stroke="' + fg + '" stroke-dasharray="2 2" opacity=".6"');
                if (v === 'press') o += '<circle cx="' + (hx + 40) + '" cy="' + (hy + 8) + '" r="6" fill="none" stroke="#fff" stroke-opacity=".5"/><circle cx="' + (hx + 40) + '" cy="' + (hy + 8) + '" r="2" fill="#fff"/>';
                if (v !== 'none' && v !== 'press') o += cursor(hx + hw - 12, hy + 8);
                return o;
            case 'con_anim_enter':
                var op = [1, .6, .3], dy = v === 'rise' ? [0, 4, 8] : [0, 0, 0], dx = v === 'slide' ? [0, -5, -10] : [0, 0, 0], sc = v === 'zoom' ? [1, .94, .88] : [1, 1, 1];
                if (v === 'none') op = [1, 1, 1];
                [[6, 6, 108, 14], [6, 24, 108, 14], [6, 42, 108, 28]].forEach(function (b, k) {
                    var cxm = b[0] + b[2] / 2, cym = b[1] + b[3] / 2;
                    o += '<g opacity="' + op[k] + '" transform="translate(' + dx[k] + ' ' + dy[k] + ') translate(' + cxm + ' ' + cym + ') scale(' + sc[k] + ') translate(' + (-cxm) + ' ' + (-cym) + ')">' + R(b[0], b[1], b[2], b[3], k === 2 ? '#0b0b0d' : card, 3, ' stroke="' + line + '"') + bar(b[0] + 5, b[1] + 5, k === 2 ? 50 : 30) + '</g>';
                });
                if (v !== 'none') o += '<path d="M116 30v26" stroke="' + pri + '" stroke-width="1.2" stroke-dasharray="2 2"/>';
                return o;
            case 'con_anim_lines':
                o = R(6, 6, 108, 64, '#0b0b0d', 5, ' stroke="' + line + '"');
                for (i = 0; i < 6; i++) {
                    var last = i === 5, lx = 12 + (last && v === 'slide' ? -4 : 0), lop = last && v === 'fade' ? .4 : 1;
                    if (last && v === 'flash') o += R(8, 12 + i * 9 - 2, 104, 7, pri, 1.5, ' opacity=".28"');
                    o += R(lx, 12 + i * 9, [60, 80, 46, 70, 54, 66][i], 3, ['#4ade80', '#e4e4e7', '#60a5fa', '#e4e4e7', '#facc15', '#e4e4e7'][i], 1.5, ' opacity="' + (lop * .85) + '"');
                }
                if (v === 'slide') o += '<path d="M90 59h10m-3-2.5 3 2.5-3 2.5" stroke="' + pri + '" stroke-width="1" fill="none"/>';
                return o;
            /* ---- 1.8.15: server cards (gaming styles) ---- */
            case 'card_style':
                if (v === 'showcase') {
                    [6, 62].forEach(function (x) {
                        o += R(x, 5, 52, 66, card, 5, ' stroke="' + line + '"') + wall(x, 5, 52, 28) + R(x, 22, 52, 11, card, 0, ' opacity=".55"');
                        o += R(x + 4, 24, 13, 13, card, 3.5, ' stroke="' + line + '"') + R(x + 7, 27, 7, 7, pri, 2) + R(x + 20, 27, 22, 3.5, hi, 1.5) + R(x + 20, 33, 13, 2.6, '#22c55e', 1.3, ' opacity=".8"');
                        for (i = 0; i < 3; i++) o += R(x + 4 + i * 15, 42, 13, 11, bg, 2.5, ' stroke="' + line + '"') + R(x + 6 + i * 15, 49, 9, 1.6, pri, .8);
                        o += R(x + 4, 57, 44, 9, pri, 3);
                    });
                } else if (v === 'poster') {
                    [5, 44, 83].forEach(function (x) {
                        o += wall(x, 5, 32, 66) + '<rect x="' + x + '" y="30" width="32" height="41" fill="#04060c" opacity=".78"/>' + R(x, 5, 32, 66, 'none', 4, ' stroke="#ffffff" stroke-opacity=".12"');
                        o += R(x + 3, 35, 9, 9, '#000', 2.5, ' opacity=".5" stroke="#ffffff" stroke-opacity=".2"') + R(x + 14, 36, 15, 3, '#fff', 1.5) + R(x + 14, 41, 9, 2.4, '#22c55e', 1.2);
                        o += R(x + 3, 48, 26, 7, '#000', 2, ' opacity=".45"') + R(x + 3, 59, 26, 8, pri, 2.5);
                    });
                } else if (v === 'hud') {
                    [6, 62].forEach(function (x, k) {
                        var hc = k ? '#f59e0b' : '#22c55e', y = 8, w = 52, hh = 60;
                        o += R(x, y, w, hh, card, 1.5, ' stroke="' + line + '"');
                        o += '<path d="M' + x + ' ' + (y + 7) + 'V' + y + 'h7M' + (x + w - 7) + ' ' + y + 'h7v7M' + x + ' ' + (y + hh - 7) + 'v7h7M' + (x + w - 7) + ' ' + (y + hh) + 'h7v-7" stroke="' + hc + '" stroke-width="1.6" fill="none"/>' + R(x + w / 2 - 9, y, 18, 2, hc, 1);
                        o += '<path d="M' + (x + 8) + ' ' + (y + 6) + 'h8l3 3v8h-8l-3-3z" fill="' + line + '"/>' + R(x + 22, y + 9, 22, 3, hi, 1) + R(x + 22, y + 15, 12, 2.4, hc, 1, ' opacity=".8"');
                        for (var r = 0; r < 3; r++) for (var sg = 0; sg < 8; sg++) o += R(x + 6 + sg * 5.2, y + 28 + r * 9, 4, 3.4, sg < 6 - r * 2 ? hc : fg, .5, sg < 6 - r * 2 ? '' : ' opacity=".25"');
                    });
                } else if (v === 'arena') {
                    [6, 41].forEach(function (y) {
                        o += R(6, y, 108, 30, card, 4, ' stroke="' + line + '"') + '<clipPath id="arc' + y + '"><path d="M6 ' + y + 'h40l-8 30H6z"/></clipPath><g clip-path="url(#arc' + y + ')">' + wall(6, y, 42, 30) + '</g>';
                        o += R(48, y + 5, 9, 9, line, 2.5) + R(60, y + 6, 26, 3.2, hi, 1.5) + R(60, y + 11, 14, 2.4, '#22c55e', 1.2) + R(96, y + 5, 14, 7, pri, 2.5);
                        for (i = 0; i < 3; i++) o += R(48 + i * 21, y + 19, 19, 7, bg, 2, ' stroke="' + line + '"') + R(50 + i * 21, y + 23.5, 10 - i * 2, 1.4, pri, .7);
                    });
                } else if (v === 'table') {
                    // 1.8.30: header row + rows with columns
                    o += R(6, 6, 108, 64, card, 4, ' stroke="' + line + '"') + R(6, 6, 108, 10, bg, 4) + R(12, 10, 18, 2.4, fg, 1) + R(52, 10, 12, 2.4, fg, 1) + R(72, 10, 10, 2.4, fg, 1) + R(90, 10, 10, 2.4, fg, 1);
                    [20, 33, 46, 59].forEach(function (y, k) {
                        o += R(6, y - 2, 108, .8, line) + R(10, y + 2, 3, 3, k === 2 ? fg : '#22c55e', 1.5) + R(16, y, 7, 7, line, 2) + R(26, y + 1.5, 20, 2.8, hi, 1.2);
                        o += R(52, y + 2, 14, 2.4, fg, 1) + R(72, y + 2, 12, 2.4, pri, 1) + R(90, y + 2, 10, 2.4, fg, 1);
                    });
                } else if (v === 'tile') {
                    [[6, 6], [44, 6], [82, 6], [6, 41], [44, 41], [82, 41]].forEach(function (p, k) {
                        o += R(p[0], p[1], 32, 30, card, 5, ' stroke="' + line + '"') + R(p[0] + 10, p[1] + 5, 12, 12, k % 3 === 1 ? pri : line, 3.5);
                        o += R(p[0] + 6, p[1] + 20, 20, 2.6, hi, 1.2) + R(p[0] + 6, p[1] + 25, 20, 1.6, bg, .8) + R(p[0] + 6, p[1] + 25, 6 + k * 2, 1.6, pri, .8) + R(p[0] + 3, p[1] + 3, 3, 3, k === 4 ? fg : '#22c55e', 1.5);
                    });
                } else if (v === 'split') {
                    [8, 42].forEach(function (y) {
                        o += R(6, y, 108, 28, card, 5, ' stroke="' + line + '"') + R(11, y + 6, 10, 10, line, 3) + R(25, y + 7, 22, 3.2, hi, 1.5) + R(25, y + 13, 14, 2.4, '#22c55e', 1.2) + R(11, y + 20, 36, 3, bg, 1.5);
                        o += R(54, y + 4, .8, 20, line);
                        for (i = 0; i < 3; i++) o += R(59 + i * 17, y + 6, 10, 3.2, hi, 1.5) + R(59 + i * 17, y + 13, 13, 9, bg, 1.5) + R(59 + i * 17, y + 22 - (3 + i * 2), 13, 3 + i * 2, pri, 1.5);
                    });
                } else if (v === 'minimal') {
                    [10, 24, 38, 52].forEach(function (y, k) {
                        o += R(10, y + 3, 3, 3, k === 3 ? fg : '#22c55e', 1.5) + R(18, y + 1, 30, 3.2, hi, 1.5) + R(18, y + 6.5, 18, 2.2, fg, 1) + R(76, y + 3, 26, 2.4, fg, 1) + R(106, y + 2, 4, 4, fg, 1) + R(8, y + 12, 104, .7, line);
                    });
                } else return null;
                return o;

            /* ---- 1.8.15: console page layout, stat tiles and buttons ---- */
            case 'con_layout':
                return conLayoutArt({ id: 'cl' + v, v: { con_layout: v, con_head_style: v === 'stage' ? 'banner' : 'minimal', con_side: 'left', con_graph: 'small', con_tile_style: sv.con_tile_style || 'badge', con_head_show: sv.con_head_show || '1' } }).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
            case 'con_tile_style':
                o = R(6, 14, 108, 48, card, 6, ' stroke="' + line + '"');
                if (v === 'badge') o += R(14, 24, 28, 28, pri, 7) + '<rect x="21" y="31" width="14" height="14" rx="2" fill="none" stroke="#fff" stroke-width="1.6"/><rect x="25" y="35" width="6" height="6" rx="1" fill="#fff"/>' + R(50, 28, 34, 3.4, fg, 1.7, ' opacity=".6"') + R(50, 36, 30, 6, hi, 2) + R(83, 37, 20, 4, fg, 2, ' opacity=".5"');
                else if (v === 'watermark') o += '<g opacity=".14" transform="translate(12 22) rotate(-10)"><rect width="30" height="30" rx="6" fill="' + pri + '"/><rect x="8" y="8" width="14" height="14" rx="2" fill="' + bg + '"/></g>' + R(64, 27, 42, 8, hi, 2.5) + R(84, 40, 22, 3, fg, 1.5, ' opacity=".6"') + R(6, 59, 108, 3, line) + R(6, 59, 62, 3, pri);
                else if (v === 'spark') o += R(14, 21, 30, 3, fg, 1.5, ' opacity=".6"') + R(14, 28, 40, 8, hi, 2.5) + '<path d="M6 60 L20 50 L34 54 L50 42 L64 47 L80 36 L96 41 L114 30 L114 62 L6 62Z" fill="' + pri + '" opacity=".22"/><path d="M6 60 L20 50 L34 54 L50 42 L64 47 L80 36 L96 41 L114 30" fill="none" stroke="' + pri + '" stroke-width="1.6"/>';
                else if (v === 'meter') { o += R(14, 21, 30, 3, fg, 1.5, ' opacity=".6"') + R(14, 28, 40, 8, hi, 2.5) + R(14, 40, 22, 3, fg, 1.5, ' opacity=".5"'); for (i = 0; i < 16; i++) o += R(14 + i * 5.8, 49, 4.4, 6, i < 10 ? pri : fg, 1, i < 10 ? '' : ' opacity=".2"'); }
                else o += '<circle cx="32" cy="38" r="14" fill="none" stroke="' + line + '" stroke-width="5"/><circle cx="32" cy="38" r="14" fill="none" stroke="' + pri + '" stroke-width="5" stroke-linecap="round" stroke-dasharray="58 99" transform="rotate(-90 32 38)"/>' + R(26, 36, 12, 4, hi, 2) + R(56, 27, 30, 3, fg, 1.5, ' opacity=".6"') + R(56, 34, 42, 8, hi, 2.5) + R(56, 46, 24, 3, fg, 1.5, ' opacity=".5"');
                return o;
            case 'con_power_look':
            case 'con_power_shape':
            case 'con_power_pos':
                var lk = name === 'con_power_look' ? v : (sv.con_power_look || 'glass');
                var shp = name === 'con_power_shape' ? v : (sv.con_power_shape || 'rounded');
                if (lk === 'same') lk = sv.power_look || 'classic';
                if (shp === 'same') shp = sv.power_shape || 'rounded';
                var bottom = name === 'con_power_pos' ? v === 'bottom' : sv.con_power_pos === 'bottom';
                var labels = name === 'con_power_shape' && v === 'circle' ? false : sv.con_power_labels !== '0';
                var PCL = ['#22c55e', '#f59e0b', '#ef4444'];
                var bw = shp === 'circle' && !labels ? 16 : labels ? 24 : 16, bh = 16, gx = lk === 'segmented' ? 0 : 3;
                var total = bw * 3 + gx * 2, bx0 = bottom ? 10 : 116 - 6 - total, by = bottom ? 40 : 17;
                var nameW = bottom ? 34 : Math.max(0, bx0 - 32);
                o = R(4, 10, 112, 56, card, 6, ' stroke="' + line + '"') + R(10, 18, 13, 13, line, 3.5);
                if (nameW >= 6) o += R(26, 19, nameW, 4, hi, 2) + R(26, 26, nameW * .65, 3, fg, 1.5, ' opacity=".55"');
                if (!bottom) o += R(10, 40, 70, 3, fg, 1.5, ' opacity=".3"') + R(10, 47, 50, 3, fg, 1.5, ' opacity=".2"');
                var brr = shp === 'pill' || shp === 'circle' ? 6 : shp === 'square' ? 1 : 3;
                if (lk === 'segmented') o += R(bx0 - 2, by - 2, total + 4, bh + 4, bg, brr + 1, ' stroke="' + line + '"');
                for (i = 0; i < 3; i++) {
                    var c3 = PCL[i], px2 = bx0 + i * (bw + gx), fill2 = c3, ex2 = '', tc2 = '#fff';
                    if (lk === 'soft' || lk === 'glass') { ex2 = ' opacity=".22"'; tc2 = c3; }
                    if (lk === 'outline') { fill2 = 'none'; ex2 = ' stroke="' + c3 + '" stroke-width="1.2"'; tc2 = c3; }
                    if (lk === 'segmented' || lk === 'text') { fill2 = 'none'; tc2 = c3; }
                    if (lk === 'bordered') { fill2 = bg; ex2 = ' stroke="' + line + '"'; tc2 = hi; }
                    if (lk === 'classic') { fill2 = i === 2 ? c3 : bg; ex2 = i === 2 ? '' : ' stroke="' + line + '"'; tc2 = i === 2 ? '#fff' : c3; }
                    o += R(px2, by, bw, bh, fill2, lk === 'segmented' ? 0 : brr, ex2);
                    if (lk === 'block') o += R(px2, by + bh - 1.5, bw, 1.5, '#000', 0, ' opacity=".25"');
                    if (lk === 'bordered') o += R(px2, by, 2, bh, c3, 0);
                    if (lk === 'segmented' && i) o += R(px2, by, .8, bh, line);
                    o += R(px2 + (labels ? 4 : bw / 2 - 2.5), by + 5.5, 5, 5, lk === 'bordered' ? c3 : tc2, 1.2);
                    if (labels) o += R(px2 + 11, by + 6.8, bw - 14, 2.6, tc2, 1.2, lk === 'text' ? ' opacity=".9"' : '');
                }
                return o;
            case 'con_head_style':
                if (v === 'banner') o = wall(6, 10, 108, 56) + '<rect x="6" y="10" width="108" height="56" rx="5" fill="' + card + '" opacity=".45"/>' + R(14, 22, 18, 18, card, 4) + R(17, 25, 12, 12, pri, 3) + R(36, 24, 36, 5, '#fff', 2) + R(36, 33, 24, 3, '#fff', 1.5, ' opacity=".7"');
                else if (v === 'compact') o = R(6, 22, 108, 30, card, 5, ' stroke="' + line + '"') + R(12, 28, 18, 18, line, 4) + R(15, 31, 12, 12, pri, 3) + R(36, 30, 34, 4.5, hi, 2) + R(36, 38, 22, 3, fg, 1.5, ' opacity=".55"');
                else o = R(6, 28, 108, 20, card, 4, ' stroke="' + line + '"') + R(11, 32, 12, 12, line, 3) + R(13, 34, 8, 8, pri, 2) + R(27, 33, 30, 4, hi, 2) + R(27, 40, 40, 2.6, fg, 1.3, ' opacity=".5"');
                o += R(80, v === 'banner' ? 26 : v === 'compact' ? 32 : 34, 9, 8, '#22c55e', 2) + R(91, v === 'banner' ? 26 : v === 'compact' ? 32 : 34, 9, 8, '#f59e0b', 2) + R(102, v === 'banner' ? 26 : v === 'compact' ? 32 : 34, 8, 8, '#ef4444', 2);
                return o;
            case 'con_card_style':
                [12, 40].forEach(function (y, k) {
                    if (v === 'boxed') o += R(10, y, 100, 24, card, 5, ' stroke="' + line + '"') + R(16, y + 5, 22, 3, fg, 1.5, ' opacity=".6"') + R(16, y + 11, 34, 7, hi, 2) + '<path d="M60 ' + (y + 19) + ' L72 ' + (y + 13) + ' L84 ' + (y + 15) + ' L104 ' + (y + 7) + '" fill="none" stroke="' + (k ? '#a78bfa' : pri) + '" stroke-width="1.5"/>';
                    else o += R(10, y, 100, 22, card, 3, ' opacity=".5"') + R(16, y + 5, 16, 2.4, fg, 1.2, ' opacity=".6"') + R(16, y + 10, 26, 5, hi, 2) + R(10, y + 21, 100, 1, line) + R(10, y + 21, 40 + k * 20, 1, k ? '#a78bfa' : pri) + '<path d="M60 ' + (y + 17) + ' L72 ' + (y + 12) + ' L84 ' + (y + 14) + ' L104 ' + (y + 8) + '" fill="none" stroke="' + (k ? '#a78bfa' : pri) + '" stroke-width="1"/>';
                });
                return o;
            case 'topbar_style':
                o = miniSide(26);
                if (v === 'classic') o += lens(36, 11) + R(33, 6, 44, 10, '#ffffff', 5, ' opacity=".05"') + R(84, 6, 9, 10, card, 2.5, ' opacity=".8"') + R(96, 6, 9, 10, card, 2.5, ' opacity=".8"') + dot(110, 11, 4.2, pri);
                else if (v === 'floating') o += R(31, 4, 85, 15, card, 5, ' stroke="' + line + '"') + R(35, 7.5, 38, 8, bg, 4) + lens(39, 11.5) + R(84, 7.5, 8, 8, bg, 2) + R(95, 7.5, 8, 8, bg, 2) + dot(109, 11.5, 3.8, pri);
                else o += R(26.8, 0, 93.2, 18, card, 0) + R(26.8, 18, 93.2, .8, line) + R(32, 5, 38, 8, bg, 4) + lens(36, 9) + R(84, 5, 8, 8, bg, 2) + R(95, 5, 8, 8, bg, 2) + dot(109, 9, 3.8, pri);
                o += page(32, v === 'floating' ? 24 : 24);
                return o;
            case 'topbar_bg':
                o = miniSide(26) + '<defs><linearGradient id="tbg' + v + '" x1="0" x2="1"><stop offset="0" stop-color="' + pri + '" stop-opacity=".55"/><stop offset="1" stop-color="' + card + '"/></linearGradient></defs>';
                o += R(34, 2, 30, 24, pri, 3, ' opacity=".5"') + R(70, 2, 40, 24, '#2b3a55', 3);
                var tb = v === 'glass' ? glass(31, 5, 85, 16, 5) : v === 'card' ? R(31, 5, 85, 16, card, 5, ' stroke="' + line + '"') : v === 'gradient' ? R(31, 5, 85, 16, 'url(#tbg' + v + ')', 5) : R(31, 5, 85, 16, pri, 5, ' opacity=".22" stroke="' + pri + '" stroke-opacity=".4"');
                o += tb + R(35, 9, 36, 8, '#000', 4, ' opacity=".22"') + lens(39, 13, '#cfd3dc') + R(86, 9, 8, 8, '#000', 2, ' opacity=".22"') + dot(106, 13, 4, pri) + page(32, 28);
                return o;
            case 'topbar_profile':
                o = miniSide(26) + R(31, 5, 85, 16, card, 5, ' stroke="' + line + '"') + R(35, 9, 30, 8, bg, 4) + lens(39, 13);
                if (v === 'full' || v === 'auto') o += dot(82, 13, 4.5, pri) + R(89, 10, 20, 3, hi, 1.5) + bar(89, 15, 13);
                else if (v === 'avatar') o += dot(108, 13, 4.5, pri);
                else o += R(102, 8.5, 9, 9, bg, 2.5, ' stroke="' + line + '"') + '<path d="M105 13h4m-1.5-2 2 2-2 2" stroke="' + fg + '" stroke-width="1" fill="none" stroke-linecap="round"/>';
                if (v === 'auto') o += R(37, 50, 46, 12, pri, 6, ' opacity=".16"') + R(41, 54.5, 38, 3, pri, 1.5);
                o += page(32, 26).replace(/height="18"/g, 'height="14"');
                if (v === 'full' || v === 'avatar') o += R(78, 24, 38, 30, card, 4, ' stroke="' + line + '"') + bar(83, 30, 24, hi) + bar(83, 37, 18) + bar(83, 44, 22);
                return o;
            case 'topbar_buttons':
                o = miniSide(26) + R(31, 5, 85, 16, card, 5, ' stroke="' + line + '"') + R(35, 9, 30, 8, bg, 4) + lens(39, 13);
                for (i = 0; i < 3; i++) {
                    var bx = 77 + i * 12;
                    if (v === 'boxed') o += R(bx, 8, 10, 10, bg, 2.5, ' stroke="' + line + '"');
                    else if (v === 'round') o += dot(bx + 5, 13, 5, bg, ' stroke="' + line + '"');
                    o += R(bx + 3, 11, 4, 4, i === 2 ? pri : fg, 1.2);
                }
                o += dot(113, 13, 2.6, pri) + page(32, 28);
                return o;
            case 'topbar_search':
                o = miniSide(26) + R(31, 5, 85, 16, card, 5, ' stroke="' + line + '"') + R(92, 9, 8, 8, bg, 2) + dot(108, 13, 4, pri);
                if (v === 'full') o += R(35, 8.5, 50, 9, bg, 4.5, ' stroke="' + line + '"') + lens(40, 13) + bar(45, 11.5, 22);
                else if (v === 'compact') o += R(35, 8.5, 9, 9, bg, 2.5, ' stroke="' + line + '"') + lens(38.5, 12.5);
                o += page(32, 27);
                if (v === 'full') o += R(35, 19, 50, 30, card, 3, ' stroke="' + line + '"') + [0, 1, 2].map(function (k) { return dot(40, 26 + k * 8, 1.6, k === 1 ? '#f59e0b' : '#22c55e') + bar(44, 24.5 + k * 8, 26 + (k % 2) * 6); }).join('');
                return o;
            case 'search_style':
            case 'search_size':
                var hh = name === 'search_size' ? { small: 12, medium: 16, large: 21 }[v] || 16 : 16;
                var st = name === 'search_style' ? v : (sv.search_style || 'soft');
                var sy = 30 - hh / 2, rr = Math.min(hh / 2, parseInt(sv.search_radius || '14', 10) * hh / 34);
                o = R(8, 10, 104, 40, card, 6, ' opacity=".45"');
                if (st === 'soft') o += R(14, sy, 92, hh, '#ffffff', rr, ' opacity=".07"');
                else if (st === 'outline') o += R(14, sy, 92, hh, 'none', rr, ' stroke="' + fg + '" stroke-opacity=".6"');
                else if (st === 'filled') o += R(14, sy, 92, hh, card, rr, ' stroke="' + line + '"');
                else if (st === 'glass') o += R(14, sy, 92, hh, '#ffffff', rr, ' opacity=".1" stroke="#ffffff" stroke-opacity=".22"');
                else o += R(14, sy + hh - 1.2, 92, 1.2, fg, .6, ' opacity=".8"');
                var k2 = hh / 16;
                o += '<g transform="translate(' + (22) + ' ' + 30 + ') scale(' + k2 + ')"><circle r="3" fill="none" stroke="' + fg + '" stroke-width="1.3"/><path d="M2.2 2.2l2.4 2.4" stroke="' + fg + '" stroke-width="1.3" stroke-linecap="round"/></g>';
                o += R(30, 30 - 1.5 * k2, 38 * Math.min(1.15, k2), 3 * k2, fg, 1.5, ' opacity=".55"') + R(86, 30 - 3.5 * k2, 14 * k2, 7 * k2, '#ffffff', 2, ' opacity=".08"');
                o += bar(14, 60, 40) + bar(14, 66, 28);
                return o;
            case 'sb_hover':
                o = R(6, 4, 108, 68, card, 6, ' stroke="' + line + '"');
                for (i = 0; i < 4; i++) {
                    var hy = 9 + i * 15, isAct = i === 0, isHov = i === 2, dx = isHov && v === 'slide' ? 4 : 0;
                    if (isAct) o += R(12, hy, 96, 12, pri, 3);
                    if (isHov && v === 'soft') o += R(12, hy, 96, 12, '#ffffff', 3, ' opacity=".09"');
                    if (isHov && (v === 'tint' || v === 'slide')) o += R(12 + dx, hy, 96 - dx, 12, pri, 3, ' opacity=".2"');
                    var tcol = isAct ? '#fff' : isHov ? (v === 'tint' || v === 'slide' ? hi : v === 'none' ? '#fff' : hi) : fg;
                    o += R(17 + dx, hy + 3.5, 5, 5, tcol, 1.5, isAct || isHov ? '' : ' opacity=".6"') + R(26 + dx, hy + 4.5, 30 + (i % 2) * 8, 3, tcol, 1.5, isAct || isHov ? '' : ' opacity=".55"');
                    if (isHov) o += cursor(76, hy + 3);
                }
                return o;
            case 'sb_active_text':
                var stl = sv.sb_active_style || 'filled';
                var solid = stl === 'filled' || stl === 'gradient';
                o = R(6, 4, 108, 68, card, 6, ' stroke="' + line + '"');
                for (i = 0; i < 4; i++) {
                    var ty = 9 + i * 15, act = i === 1;
                    var tcl = fg;
                    if (act) {
                        o += solid ? R(12, ty, 96, 12, pri, 3) : R(12, ty, 96, 12, pri, 3, ' opacity=".22"');
                        tcl = v === 'white' ? '#fff' : v === 'color' ? (solid ? '#fff' : pri) : v === 'normal' ? hi : (solid ? '#fff' : pri);
                        if (v === 'color' && solid) tcl = col('color_accent', '#c7d2fe');
                    }
                    o += R(17, ty + 3.5, 5, 5, tcl, 1.5, act ? '' : ' opacity=".6"') + R(26, ty + 4.5, act ? 40 : 30 + (i % 2) * 8, 3, tcl, 1.5, act ? '' : ' opacity=".55"');
                }
                return o;
            case 'sidebar_links_place':
                o = R(4, 4, 46, 68, card, 6, ' stroke="' + line + '"') + R(9, 9, 12, 5, pri, 2) + page(56, 6) + R(56, 50, 58, 20, card, 3, ' opacity=".7"');
                var link = function (y) { return R(9, y, 4, 4, '#5865f2', 1.2) + bar(15, y + .5, 22, hi, '.7'); };
                var navItem = function (y, on) { return R(9, y, 4, 4, on ? pri : fg, 1.2) + bar(15, y + .5, 24); };
                o += bar(9, 19, 14, fg, '.4') + navItem(25, true) + navItem(31) + navItem(37);
                if (v === 'navigation') o += link(43) + link(49);
                else if (v === 'group') o += bar(9, 45, 12, fg, '.4') + link(51) + link(57);
                else o += link(50) + link(56);
                o += R(8, 62, 38, 7, bg, 3) + dot(12, 65.5, 2.2, pri) + bar(17, 64, 18);
                if (v !== 'navigation') o += R(6.5, v === 'group' ? 43 : 48, 41, v === 'group' ? 19 : 13, 'none', 3, ' stroke="' + pri + '" stroke-dasharray="2 1.5" stroke-opacity=".8"');
                else o += R(6.5, 41.5, 41, 13, 'none', 3, ' stroke="' + pri + '" stroke-dasharray="2 1.5" stroke-opacity=".8"');
                return o;
            case 'sidebar_power_style':
                o = R(4, 4, 112, 68, card, 6, ' stroke="' + line + '"') + R(10, 10, 100, 22, bg, 5, ' stroke="' + line + '"') + dot(17, 21, 2.6, '#22c55e') + R(23, 15, 11, 11, line, 3) + R(25, 17, 7, 7, pri, 2) + R(38, 16, 40, 4, hi, 2) + bar(38, 23, 24);
                var PC = ['#22c55e', '#f59e0b', '#ef4444'];
                if (v === 'compact') { for (i = 0; i < 3; i++) o += R(10 + i * 34.5, 38, 31, 10, PC[i], 3, ' opacity=".16"') + R(22.5 + i * 34.5, 41, 5, 4, PC[i], 1.2); }
                else if (v === 'labels') { for (i = 0; i < 3; i++) o += R(10 + i * 34.5, 37, 31, 12, PC[i], 3, ' opacity=".16" stroke="' + PC[i] + '" stroke-opacity=".35"') + R(14 + i * 34.5, 41, 4, 4, PC[i], 1.2) + R(20 + i * 34.5, 42, 16, 2.4, PC[i], 1.2); }
                else {
                    var look = sv.power_look || 'classic', shape = sv.power_shape || 'rounded', prr = shape === 'pill' || shape === 'circle' ? 7 : shape === 'square' ? 1 : 3.5;
                    for (i = 0; i < 3; i++) {
                        var px = 10 + i * 34.5, fill = look === 'outline' ? 'none' : PC[i], opac = look === 'soft' || look === 'glass' ? ' opacity=".22"' : '';
                        o += R(px, 36, 31, 14, fill, prr, opac + (look === 'outline' || look === 'glass' ? ' stroke="' + PC[i] + '"' : ''));
                        o += R(px + 5, 41, 4, 4, look === 'solid' || look === 'gradient' || look === 'classic' ? '#fff' : PC[i], 1.2) + (sv.power_labels === '1' || look !== 'classic' ? R(px + 11, 42, 14, 2.4, look === 'solid' || look === 'gradient' || look === 'classic' ? '#fff' : PC[i], 1.2) : '');
                    }
                }
                o += R(10, 56, 3, 3, pri, 1) + bar(16, 56, 26) + R(10, 63, 3, 3, fg, 1) + bar(16, 63, 20);
                return o;
            case 'server_tabs_mode':
                o = R(0, 0, 30, 76, card, 0) + R(30, 0, .8, 76, line) + R(5, 6, 9, 9, pri, 2.5);
                if (v === 'both') { o += R(4, 20, 22, 9, bg, 2.5) + dot(8, 24.5, 1.8, '#22c55e') + bar(11, 23, 12); for (i = 0; i < 5; i++) o += R(5, 34 + i * 7, 3, 3, i === 1 ? pri : fg, 1) + bar(10, 34 + i * 7, 14); }
                else { for (i = 0; i < 5; i++) o += R(5, 22 + i * 8, 3, 3, i === 0 ? pri : fg, 1) + bar(10, 22 + i * 8, 14); }
                o += banner(35, 5, 80, 30, 'tm' + v) + tabBar(38, 20, 74, 'glass') + tabs(40, 22, 70, 4, { tw: 15, show: 'icons' }) + R(35, 40, 80, 31, card, 4, ' opacity=".7"');
                return o;
            case 'server_tabs_layout':
                o = banner(6, 6, 108, 40, 'tl' + v) + tabBar(9, 30, 102, 'glass');
                if (v === 'smart') o += tabs(11, 32, 98, 7, { tw: 12.2, menus: 2 });
                else if (v === 'groups') o += tabs(11, 32, 98, 4, { tw: 22, menus: 4 });
                else o += tabs(11, 32, 98, 10, { tw: 7, show: 'icons' });
                o += R(6, 50, 108, 20, card, 4, ' opacity=".7"') + bar(11, 56, 50) + bar(11, 62, 34);
                if (v !== 'flat') o += R(v === 'smart' ? 76 : 36, 43, 34, 22, card, 3, ' stroke="' + line + '"') + bar(v === 'smart' ? 80 : 40, 48, 22, hi) + bar(v === 'smart' ? 80 : 40, 54, 18) + bar(v === 'smart' ? 80 : 40, 60, 24);
                return o;
            case 'server_tabs_style':
                o = banner(6, 6, 108, 44, 'ts' + v) + tabBar(10, 33, 100, v) + tabs(13, 35, 94, 5, { tw: 16.5, style: v }) + R(6, 54, 108, 16, card, 4, ' opacity=".7"') + bar(11, 60, 50);
                return o;
            case 'server_tabs_place':
                if (v === 'inside') o = banner(6, 6, 108, 46, 'tp' + v) + tabBar(10, 36, 100, 'glass') + tabs(13, 38, 94, 5, { tw: 16.5 }) + R(6, 56, 108, 14, card, 4, ' opacity=".7"');
                else o = banner(6, 6, 108, 34, 'tp' + v).replace(/rx="5"/, 'rx="5"') + R(6, 38, 108, 14, card, 0, ' stroke="' + line + '"') + R(6, 50, 108, 2, card, 0) + tabs(11, 41, 98, 5, { tw: 17, style: 'solid' }) + R(6, 56, 108, 14, card, 4, ' opacity=".7"');
                return o;
            case 'server_tabs_show':
                o = banner(6, 6, 108, 44, 'tw' + v) + tabBar(10, 33, 100, 'glass') + tabs(13, 35, 94, 5, { tw: v === 'icons' ? 10 : 17, show: v }) + R(6, 54, 108, 16, card, 4, ' opacity=".7"') + bar(11, 60, 50);
                return o;
            case 'server_tabs_align':
                o = banner(6, 6, 108, 44, 'ta' + v) + tabBar(10, 33, 100, 'glass') + tabs(13, 35, 94, 4, { tw: 15, align: v === 'center' ? 'center' : 'start', stretch: v === 'stretch' }) + R(6, 54, 108, 16, card, 4, ' opacity=".7"') + bar(11, 60, 50);
                return o;
            case 'server_tabs_mobile':
                o = R(0, 0, 120, 76, bg) + R(38, 3, 44, 73, card, 7, ' stroke="' + line + '"') + R(41, 7, 38, 20, '#2b3a55', 3) + R(44, 10, 6, 6, pri, 2) + R(52, 11, 18, 3, '#fff', 1.5, ' opacity=".9"');
                if (v === 'scroll') {
                    o += '<defs><linearGradient id="tmf" x1="0" x2="1"><stop offset=".7" stop-color="' + card + '" stop-opacity="0"/><stop offset="1" stop-color="' + card + '"/></linearGradient></defs>';
                    for (i = 0; i < 4; i++) o += R(41 + i * 12.5, 30, 11, 8, i === 0 ? pri : '#ffffff', 3, i === 0 ? '' : ' opacity=".1"');
                    o += R(41, 29, 38, 10, 'url(#tmf)', 0) + '<path d="M58 44h8m-2-2 2 2-2 2" stroke="' + fg + '" stroke-width="1" fill="none"/>';
                    o += R(41, 50, 38, 8, bg, 2) + R(41, 61, 38, 8, bg, 2);
                } else {
                    o += R(41, 30, 38, 9, pri, 3) + R(45, 33, 3, 3, '#fff', 1) + R(50, 33.5, 16, 2, '#fff', 1) + '<path d="M72 33.5l1.4 1.4 1.4-1.4" stroke="#fff" stroke-width=".9" fill="none"/>';
                    o += R(38, 46, 44, 30, bg, 7, ' stroke="' + line + '"') + R(56, 48.5, 8, 1.6, fg, .8) + bar(43, 54, 22, hi) + bar(43, 60, 28) + bar(43, 66, 18);
                }
                return o;
        }
        return null;
    }

    /* 1.8.15: Hub and Stage layouts drawn for the presets and the Layout tiles. */
    function hubLayoutArt(p, a, card, line, pri, fg, term) {
        var o = '', stage = a.con_layout === 'stage', ts = a.con_tile_style || 'badge', lay = a.con_layout, headOff = a.con_head_show === '0';
        var bar = function (x, y, w, c, op) { return R(x, y, w, 2.6, c || fg, 1.3, ' opacity="' + (op || '.55') + '"'); };
        var PC = ['#22c55e', '#f59e0b', '#ef4444'], look = a.con_power_look || 'block';
        var btns = function (x, y, h) {
            var out = '';
            for (var i = 0; i < 3; i++) {
                var bx = x + i * 10.5;
                if (look === 'segmented' || look === 'text') out += R(bx, y, 9.5, h, 'none', 1.5, look === 'segmented' ? ' stroke="' + line + '"' : '') + R(bx + 2.5, y + h / 2 - 1, 4.5, 2, PC[i], 1);
                else if (look === 'bordered') out += R(bx, y, 9.5, h, card, 1.5, ' stroke="' + line + '"') + R(bx, y, 1.6, h, PC[i], 0);
                else out += R(bx, y, 9.5, h, i === 0 ? pri : PC[i], 1.5, look === 'soft' || look === 'glass' ? ' opacity=".35"' : '');
            }
            return out;
        };
        var btnsTb = function (yy) { return R(7, yy + 2.5, 14, 4, pri, 1.5, ' opacity=".35"') + R(23, yy + 2.5, 10, 4, '#ef4444', 1.5, ' opacity=".35"') + btns(81, yy + 2, 5); };
        var y = 4, hh = headOff ? 0 : stage ? 26 : 15;
        if (headOff) { /* no header */ }
        else if (stage) {
            o += '<defs><linearGradient id="hlb' + p.id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2b3a55"/><stop offset="1" stop-color="' + pri + '" stop-opacity=".6"/></linearGradient></defs>';
            o += R(4, y, 112, hh, 'url(#hlb' + p.id + ')', 4) + '<path d="M4 ' + (y + hh - 4) + ' L30 ' + (y + 9) + ' L50 ' + (y + 15) + ' L80 ' + (y + 6) + ' L116 ' + (y + hh - 6) + ' L116 ' + (y + hh) + ' L4 ' + (y + hh) + 'Z" fill="#000" opacity=".25"/>';
            o += R(9, y + 5, 30, 3.4, '#fff', 1.6) + bar(9, y + 11, 46, '#fff', '.55') + btns(84, y + 4, 6);
        } else {
            o += R(4, y, 112, hh, card, 3, ' stroke="' + line + '"') + R(8, y + 3, 30, 3.2, '#e6e6ea', 1.5) + bar(8, y + 8, 42, fg, '.45') + R(8, y + 12, 5, 1.6, '#f59e0b', .8) + R(15, y + 12, 14, 1.6, fg, .8, ' opacity=".5"') + R(31, y + 12, 9, 1.6, fg, .8, ' opacity=".5"') + btns(84, y + 4, 7);
        }
        // tiles (Dock: one slim bar)
        if (lay === 'dock') {
            var dy = headOff ? y : y + hh + 3.5;
            o += R(4, dy, 112, 10, card, 3, ' stroke="' + line + '"');
            for (var di = 0; di < 4; di++) { var ddx = 6 + di * 22.5; o += R(ddx, dy + 2, 20.5, 6, '#ffffff', 2, ' opacity=".04"') + R(ddx + 1.5, dy + 3.2, 3.6, 3.6, [pri, '#a78bfa', '#f59e0b', '#22c55e'][di], 1) + R(ddx + 7, dy + 4.2, 10, 1.8, '#e6e6ea', .9); }
            o += R(96, dy + 2, 18, 6, col('color_background', '#0e0e10'), 3, ' stroke="' + line + '"') + R(98.5, dy + 4.2, 1.6, 1.6, '#22c55e', .8) + R(101.5, dy + 4.2, 10, 1.6, '#e6e6ea', .8);
            var dby = dy + 13.5, dbh = 72 - dby;
            o += R(4, dby, 112, dbh, term, 3, ' stroke="' + line + '"');
            if (headOff) o += btnsTb(dby);
            var dlc = p.ansi || ['#facc15', '#e4e4e7', '#e4e4e7', '#60a5fa', '#e4e4e7', '#4ade80'];
            for (var dL = 0, dly = dby + (headOff ? 10 : 4); dly + 3 < dby + dbh - 6 && dL < 10; dL++, dly += 4.4) o += R(7, dly, 104 * [.55, .8, .45, .7, .6, .38, .66, .5, .72, .4][dL], 1.8, dlc[dL % dlc.length], .9, ' opacity=".8"');
            o += R(6, dby + dbh - 5.5, 108, 4, '#ffffff', 1.5, ' opacity=".06"');
            return '<svg viewBox="0 0 120 76" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' + R(0, 0, 120, 76, col('color_background', '#0e0e10')) + o + '</svg>';
        }
        var n = stage || a.con_tile_network === '1' ? 4 : 3, ty = stage && !headOff ? y + hh - 8 : headOff ? y : y + hh + 3.5, th = 15, tw = (112 - (n - 1) * 3) / n;
        var cols = [pri, '#a78bfa', '#f59e0b', '#22c55e'];
        for (var k = 0; k < n; k++) {
            var tx = 4 + k * (tw + 3), c = cols[k];
            o += R(tx, ty, tw, th, card, 3, ' stroke="' + line + '"' + (stage ? ' opacity=".96"' : ''));
            if (ts === 'badge') o += R(tx + 3, ty + 3, 9, 9, c, 2.2) + R(tx + 15, ty + 4, Math.min(16, tw - 18), 2.2, fg, 1.1, ' opacity=".6"') + R(tx + 15, ty + 8.5, Math.min(20, tw - 18), 3, '#e6e6ea', 1.4);
            else if (ts === 'watermark') o += '<g opacity=".16" transform="translate(' + (tx + 3) + ' ' + (ty + 3) + ') rotate(-10)"><rect width="9" height="9" rx="2" fill="' + c + '"/></g>' + R(tx + tw - 18, ty + 4, 15, 3.6, '#e6e6ea', 1.6) + R(tx + tw - 11, ty + 10, 8, 2, fg, 1, ' opacity=".6"');
            else if (ts === 'spark') o += R(tx + 3, ty + 3, 13, 3.2, '#e6e6ea', 1.5) + '<path d="M' + tx + ' ' + (ty + th - 1) + ' L' + (tx + tw * .3) + ' ' + (ty + th - 5) + ' L' + (tx + tw * .55) + ' ' + (ty + th - 3) + ' L' + (tx + tw) + ' ' + (ty + th - 8) + '" fill="none" stroke="' + c + '" stroke-width="1.2"/>';
            else if (ts === 'meter') { o += R(tx + 3, ty + 3, 13, 3.2, '#e6e6ea', 1.5); for (var sg = 0; sg < 8; sg++) o += R(tx + 3 + sg * ((tw - 6) / 8), ty + 10, (tw - 6) / 8 - 1, 2.6, sg < 5 - (k % 3) ? c : fg, .5, sg < 5 - (k % 3) ? '' : ' opacity=".25"'); }
            else o += '<circle cx="' + (tx + 8) + '" cy="' + (ty + th / 2) + '" r="4.2" fill="none" stroke="' + line + '" stroke-width="1.8"/><circle cx="' + (tx + 8) + '" cy="' + (ty + th / 2) + '" r="4.2" fill="none" stroke="' + c + '" stroke-width="1.8" stroke-dasharray="16 99" transform="rotate(-90 ' + (tx + 8) + ' ' + (ty + th / 2) + ')"/>' + R(tx + 15, ty + 5, 12, 3.4, '#e6e6ea', 1.5);
        }
        // body
        var by = ty + th + 3.5, bh = 72 - by, info = lay === 'hub' && a.con_hub_info !== '0', sw = info ? 30 : 0;
        if (info) {
            var hasCh = (a.con_hub_charts || 'cpu_mem') !== 'none', ih = hasCh ? bh * .5 : bh;
            o += R(4, by, sw, ih, card, 3, ' stroke="' + line + '"') + R(7, by + 3, 18, 2.8, '#e6e6ea', 1.3);
            for (var r = 0; r < (hasCh ? 3 : 5); r++) o += R(7, by + 9 + r * 5, 2.4, 2.4, r === 0 ? '#f59e0b' : pri, .8) + bar(11, by + 9 + r * 5, 14 + (r % 2) * 4, fg, '.5');
            if (hasCh) {
                var cy0 = by + ih + 3, chh = bh - ih - 3;
                o += R(4, cy0, sw, chh, card, 3, ' stroke="' + line + '"') + R(7, cy0 + 3, 10, 2, fg, 1, ' opacity=".6"');
                o += '<path d="M6 ' + (cy0 + chh - 3) + ' L12 ' + (cy0 + chh - 7) + ' L18 ' + (cy0 + chh - 5) + ' L25 ' + (cy0 + 8) + ' L32 ' + (cy0 + chh - 9) + '" fill="none" stroke="' + pri + '" stroke-width="1.2"/>';
            }
        }
        var cx = 4 + (info ? sw + 4 : 0), cw = 112 - (info ? sw + 4 : 0);
        o += R(cx, by, cw, bh, term, 3, ' stroke="' + line + '"');
        if (headOff) o += btnsTb(by);
        var lc = p.ansi || ['#facc15', '#e4e4e7', '#e4e4e7', '#60a5fa', '#e4e4e7', '#4ade80'];
        for (var L = 0, ly = by + 4; ly + 3 < by + bh - 6 && L < 8; L++, ly += 4.4) o += R(cx + 3, ly, Math.max(10, (cw - 8) * [.55, .8, .45, .7, .6, .38, .66, .5][L]), 1.8, lc[L % lc.length], .9, ' opacity=".8"');
        o += R(cx + 2, by + bh - 5.5, cw - 4, 4, '#ffffff', 1.5, ' opacity=".06"');
        return '<svg viewBox="0 0 120 76" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' + R(0, 0, 120, 76, col('color_background', '#0e0e10')) + o + '</svg>';
    }

    /* Console layout pictures: banner, cards and console window placed like the real page. */
    function conLayoutArt(p) {
        var card = col('color_card', '#151517'), line = col('color_border', '#26262b'), pri = col('color_primary', '#4a63ff'), fg = col('color_muted', '#8b8b96');
        var term = p.term || '#0b0b0d', o = '', a = p.v || {};
        var bar = function (x, y, w, c, op) { return R(x, y, w, 2.6, c || fg, 1.3, ' opacity="' + (op || '.55') + '"'); };
        if (a.con_layout === 'hub' || a.con_layout === 'stage' || a.con_layout === 'deck' || a.con_layout === 'dock') return hubLayoutArt(p, a, card, line, pri, fg, term);
        var head = a.con_head_style || 'minimal', side = a.con_side || 'left', ring = a.con_graph_type === 'ring' || a.con_graph_type === 'both';
        var graph = a.con_graph !== 'none', boxed = a.con_card_style === 'boxed', win = a.con_window || 'modern';
        var hh = head === 'banner' ? 20 : head === 'compact' ? 11 : 9, y0 = 4;
        // header
        if (head === 'banner') {
            o += '<defs><linearGradient id="clb' + p.id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2b3a55"/><stop offset="1" stop-color="' + pri + '" stop-opacity=".6"/></linearGradient></defs>';
            o += R(4, y0, 112, hh, 'url(#clb' + p.id + ')', 4) + '<path d="M4 ' + (y0 + hh - 3) + ' L34 ' + (y0 + 8) + ' L52 ' + (y0 + 13) + ' L78 ' + (y0 + 5) + ' L116 ' + (y0 + hh - 5) + ' L116 ' + (y0 + hh) + ' L4 ' + (y0 + hh) + 'Z" fill="#000" opacity=".25"/>';
            o += R(8, y0 + 5, 9, 9, card, 3) + R(10, y0 + 7, 5, 5, pri, 1.5) + R(20, y0 + 6, 26, 3, '#fff', 1.5) + bar(20, y0 + 12, 16, '#fff', '.6');
        } else {
            o += R(4, y0, 112, hh, card, 3, ' stroke="' + line + '"');
            if (head === 'compact') o += R(7, y0 + 2.5, 6, 6, pri, 2);
            o += R(head === 'compact' ? 16 : 8, y0 + (hh - 3) / 2, 26, 3, '#e6e6ea', 1.5);
        }
        var PC = ['#22c55e', '#f59e0b', '#ef4444'];
        var pb = a.con_power_pos === 'bottom' && head === 'banner';
        for (var i = 0; i < 3; i++) o += pb ? R(50 + i * 9, y0 + hh - 6.5, 7, 4, PC[i], 1.5) : R(116 - 4 - (3 - i) * 8.5, y0 + (hh - 5) / 2, 7, 5, PC[i], 1.5, ' opacity=".9"');
        // cards + console
        var top = y0 + hh + 4, bottom = 72, sw = side === 'left' || side === 'right' ? (a.con_side_width ? 24 + (parseInt(a.con_side_width, 10) - 220) / 16 : 30) : 0;
        var cardBox = function (x, y, w, hgt, k) {
            var c2 = k % 2 ? '#a78bfa' : pri, out = boxed ? R(x, y, w, hgt, card, 2.5, ' stroke="' + line + '"') : R(x, y, w, hgt, card, 2, ' opacity=".55"');
            out += bar(x + 2.5, y + 2.5, Math.min(12, w - 5), fg, '.6');
            if (ring && hgt >= 11) { var r = Math.min(hgt, w) / 2 - 3.2; out += '<circle cx="' + (x + w - r - 3) + '" cy="' + (y + hgt / 2 + 1) + '" r="' + r + '" fill="none" stroke="' + line + '" stroke-width="1.6"/><circle cx="' + (x + w - r - 3) + '" cy="' + (y + hgt / 2 + 1) + '" r="' + r + '" fill="none" stroke="' + c2 + '" stroke-width="1.6" stroke-dasharray="' + (r * 4.2) + ' 99" transform="rotate(-90 ' + (x + w - r - 3) + ' ' + (y + hgt / 2 + 1) + ')"/>'; }
            if (graph && (!ring || a.con_graph_type === 'both') && hgt >= 9) out += '<path d="M' + (x + 2) + ' ' + (y + hgt - 2.5) + ' L' + (x + w * .3) + ' ' + (y + hgt - 5.5) + ' L' + (x + w * .5) + ' ' + (y + hgt - 4) + ' L' + (x + w * (ring ? .55 : .75)) + ' ' + (y + hgt - 7) + '" fill="none" stroke="' + c2 + '" stroke-width="1.1"/>';
            if (!graph && !ring) out += R(x + 2.5, y + hgt - 4, w - 5, 1.6, line, .8) + R(x + 2.5, y + hgt - 4, (w - 5) * (.3 + .15 * k), 1.6, c2, .8);
            return out;
        };
        var cx, cy, cw, ch;
        if (sw) {
            var sx = side === 'left' ? 4 : 116 - sw, n = 4, gh = (bottom - top - (n - 1) * 2.5) / n;
            for (var k = 0; k < n; k++) o += k === 0 && a.con_address_style ? R(sx, top, sw, gh, a.con_address_style === 'classic' || a.con_address_style === 'aurora' ? pri : card, 2.5, a.con_address_style === 'classic' || a.con_address_style === 'aurora' ? ' opacity=".85"' : ' stroke="' + line + '"') + bar(sx + 3, top + gh / 2 - 1, sw - 10, '#e6e6ea', '.8') : cardBox(sx, top + k * (gh + 2.5), sw, gh, k);
            cx = side === 'left' ? 4 + sw + 4 : 4; cy = top; cw = 112 - sw - 4; ch = bottom - top;
        } else {
            var rowH = ring ? 15 : 12, ry = side === 'top' ? top : bottom - rowH;
            for (var q = 0; q < 4; q++) o += cardBox(4 + q * 28.5, ry, 26.5, rowH, q);
            cx = 4; cy = side === 'top' ? top + rowH + 3.5 : top; cw = 112; ch = bottom - top - rowH - 3.5;
        }
        // console window
        o += R(cx, cy, cw, ch, term, win === 'minimal' ? 2 : 3.5, ' stroke="' + line + '"');
        var ly = cy + 4;
        if (win !== 'minimal') {
            o += R(cx, cy, cw, 7, '#ffffff', 3.5, ' opacity=".04"');
            if (win === 'mac') o += '<circle cx="' + (cx + 4) + '" cy="' + (cy + 3.5) + '" r="1.3" fill="#ff5f57"/><circle cx="' + (cx + 8) + '" cy="' + (cy + 3.5) + '" r="1.3" fill="#febc2e"/><circle cx="' + (cx + 12) + '" cy="' + (cy + 3.5) + '" r="1.3" fill="#28c840"/>';
            else o += '<circle cx="' + (cx + 4) + '" cy="' + (cy + 3.5) + '" r="1.3" fill="#22c55e"/>' + bar(cx + 7, cy + 2.4, 18, fg, '.5');
            ly = cy + 10;
        }
        var cols = p.ansi || ['#4ade80', '#e4e4e7', '#60a5fa', '#facc15', '#e4e4e7', '#f87171'];
        for (var L = 0; ly + 3 < cy + ch - 7 && L < 9; L++, ly += 5) o += R(cx + 3, ly, Math.max(10, (cw - 8) * [.62, .8, .45, .7, .55, .38, .66, .5, .74][L]), 2, cols[L % cols.length], 1, ' opacity=".8"');
        o += R(cx + 2, cy + ch - 6, cw - 4, 4.5, '#ffffff', 1.5, ' opacity=".06"') + R(cx + 4, cy + ch - 4.5, 2, 1.6, p.accent || pri, .8);
        return '<svg viewBox="0 0 120 76" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' + R(0, 0, 120, 76, col('color_background', '#0e0e10')) + o + '</svg>';
    }

    function miniPreview(name, v) {
        if (EXTRA_ART.indexOf(name) !== -1) { var ex = extraArt(name, v); if (ex !== null) return '<svg viewBox="0 0 120 76" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' + R(0, 0, 120, 76, col('color_background', '#0e0e10')) + ex + '</svg>'; }
        if (name === 'con_window') return '<svg viewBox="0 0 120 76" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' + conWindowArt(v) + '</svg>';
        var bg = col('color_background', '#0e0e10'), card = col('color_card', '#151517'), line = col('color_border', '#26262b');
        var pri = col('color_primary', '#4a63ff'), fg = col('color_muted', '#8b8b96');
        var light = { bg: col('light_background', '#f3f4f8'), card: col('light_card', '#ffffff'), line: col('light_border', '#dde0e8') };
        var o = '';
        var bar = function (x, y, w) { return R(x, y, w, 3, fg, 1.5, ' opacity=".55"'); };
        var field = function (x, y, w) { return R(x, y, w, 7, card, 2, ' stroke="' + line + '"'); };
        var btn = function (x, y, w) { return R(x, y, w, 7, pri, 2); };
        switch (name + ':' + v) {
            // 1.8.48 Admin Area
            case 'admin_width:normal': case 'admin_width:wide': case 'admin_width:full':
                var aw = { normal: 64, wide: 88, full: 108 }[v], ax = (120 - aw) / 2;
                o = R(0, 0, 120, 9, card, 0) + R(4, 3, 10, 3, pri, 1.5) + R(ax, 15, aw, 8, fg, 2, ' opacity=".35"') +
                    R(ax, 27, aw * .31, 18, card, 3, ' stroke="' + line + '"') + R(ax + aw * .345, 27, aw * .31, 18, card, 3, ' stroke="' + line + '"') + R(ax + aw * .69, 27, aw * .31, 18, card, 3, ' stroke="' + line + '"') +
                    R(ax, 49, aw, 22, card, 3, ' stroke="' + line + '"'); break;
            case 'admin_density:comfortable': case 'admin_density:compact':
                var dn = v === 'compact' ? 7 : 4, dh = v === 'compact' ? 8 : 13;
                o = R(8, 6, 104, 64, card, 4, ' stroke="' + line + '"');
                for (var di = 0; di < dn; di++) o += R(14, 12 + di * dh, 8, Math.min(6, dh - 3), pri, 1.5, ' opacity=".6"') + bar(26, 13 + di * dh, 38) + bar(84, 13 + di * dh, 20);
                break;
            case 'admin_tables:lines': case 'admin_tables:striped': case 'admin_tables:boxed':
                o = v === 'boxed' ? '' : R(8, 6, 104, 64, card, 4, ' stroke="' + line + '"');
                o += R(v === 'boxed' ? 8 : 9, 7, v === 'boxed' ? 104 : 102, 9, fg, 2, ' opacity=".18"');
                for (var ti = 0; ti < 4; ti++) {
                    var ty = 20 + ti * 12.5;
                    if (v === 'boxed') o += R(8, ty - 1, 104, 10.5, card, 3, ' stroke="' + line + '"');
                    else if (v === 'striped' && ti % 2) o += R(9, ty - 1.5, 102, 12, fg, 0, ' opacity=".1"');
                    else if (v === 'lines' && ti) o += R(9, ty - 2, 102, .8, line, 0);
                    o += R(14, ty + 2, 6, 5, pri, 1.5, ' opacity=".7"') + bar(24, ty + 3, 36) + bar(80, ty + 3, 22);
                }
                break;
            // 1.8.45 Dashboard -> Welcome Header -> Header Style
            case 'welcome_style:classic':
                o = R(8, 10, 54, 6, col('color_foreground', '#e7e9ee'), 2) + bar(8, 20, 40) + R(8, 30, 34, 16, card, 3, ' stroke="' + line + '"') + R(45, 30, 34, 16, card, 3, ' stroke="' + line + '"') + R(82, 30, 30, 16, card, 3, ' stroke="' + line + '"') + R(8, 52, 104, 9, card, 3) + R(8, 64, 104, 8, card, 3); break;
            case 'welcome_style:hero':
                o = R(6, 8, 70, 40, pri, 6) + '<circle cx="66" cy="10" r="16" fill="#fff" opacity=".16"/><circle cx="50" cy="52" r="11" fill="#fff" opacity=".12"/>' +
                    R(11, 15, 14, 2, '#fff', 1, ' opacity=".7"') + R(11, 21, 30, 5, '#fff', 2) + R(11, 29, 22, 2.5, '#fff', 1, ' opacity=".7"') + R(11, 36, 22, 6, 'none', 2, ' stroke="#fff" stroke-opacity=".6"') +
                    R(54, 26, 17, 6, '#fff', 2, ' opacity=".9"') + R(57, 35, 14, 2, '#fff', 1, ' opacity=".7"') +
                    R(80, 8, 34, 40, card, 6, ' stroke="' + line + '"') + R(84, 13, 6, 6, pri, 2, ' opacity=".5"') + bar(93, 15, 16) + bar(84, 25, 26) + bar(84, 31, 20) +
                    R(6, 54, 108, 8, card, 3) + R(6, 65, 108, 7, card, 3); break;
            case 'layout_style:sidebar':
                o = R(4, 4, 28, 68, card, 4) + R(8, 10, 16, 4, pri, 2) + bar(8, 20, 18) + bar(8, 27, 14) + bar(8, 34, 16) + R(38, 4, 78, 10, card, 3) + R(38, 18, 78, 16, card, 3) + R(38, 38, 78, 16, card, 3) + R(38, 58, 78, 14, card, 3); break;
            case 'layout_style:navbar':
                o = R(0, 0, 120, 12, card, 0) + R(6, 4, 14, 4, pri, 2) + bar(80, 5, 12) + bar(96, 5, 16) + R(10, 18, 100, 16, card, 3) + R(10, 38, 100, 16, card, 3) + R(10, 58, 100, 14, card, 3); break;
            case 'files_view:list':
                o = R(6, 6, 108, 64, card, 5, ' stroke="' + line + '"');
                for (var fi = 0; fi < 5; fi++) { o += R(12, 12 + fi * 11, 7, 7, fi < 2 ? '#f5b942' : ['#a78bfa', '#60a5fa', '#f87171'][fi - 2], 2) + bar(24, 14 + fi * 11, 40) + bar(80, 14 + fi * 11, 12) + bar(98, 14 + fi * 11, 10); }
                break;
            case 'files_view:grid':
                o = R(6, 6, 108, 64, card, 5, ' stroke="' + line + '"');
                for (var gi = 0; gi < 8; gi++) { var gx = 13 + (gi % 4) * 25, gy = 13 + Math.floor(gi / 4) * 28; o += R(gx, gy, 18, 14, gi < 3 ? '#f5b942' : ['#a78bfa', '#60a5fa', '#f87171', '#34d399', '#fbbf24'][gi - 3], 3) + bar(gx, gy + 18, 18); }
                break;
            case 'bg_glow_style:corners':
            case 'bg_glow_style:aurora':
            case 'bg_glow_style:spot':
                var g1 = state.values.bg_glow_theme === '0' ? col('bg_glow_color1', pri) : pri;
                var g2 = state.values.bg_glow_theme === '0' ? col('bg_glow_color2', '#22d3ee') : col('color_accent', '#22d3ee');
                var g3 = state.values.bg_glow_theme === '0' ? col('bg_glow_color3', '#a855f7') : '#a855f7';
                var gid = 'g' + v;
                o = '<defs>' +
                    '<radialGradient id="' + gid + 'a"><stop offset="0" stop-color="' + g1 + '" stop-opacity=".75"/><stop offset="1" stop-color="' + g1 + '" stop-opacity="0"/></radialGradient>' +
                    '<radialGradient id="' + gid + 'b"><stop offset="0" stop-color="' + g2 + '" stop-opacity=".6"/><stop offset="1" stop-color="' + g2 + '" stop-opacity="0"/></radialGradient>' +
                    '<radialGradient id="' + gid + 'c"><stop offset="0" stop-color="' + g3 + '" stop-opacity=".55"/><stop offset="1" stop-color="' + g3 + '" stop-opacity="0"/></radialGradient></defs>' + R(0, 0, 120, 76, bg, 0);
                if (v === 'corners') o += '<circle cx="102" cy="8" r="42" fill="url(#' + gid + 'a)"/><circle cx="12" cy="70" r="38" fill="url(#' + gid + 'b)"/><circle cx="60" cy="38" r="28" fill="url(#' + gid + 'c)"/>';
                else if (v === 'aurora') o += '<ellipse cx="25" cy="0" rx="50" ry="22" fill="url(#' + gid + 'a)"/><ellipse cx="70" cy="-2" rx="46" ry="20" fill="url(#' + gid + 'c)"/><ellipse cx="112" cy="0" rx="40" ry="20" fill="url(#' + gid + 'b)"/>';
                else o += '<ellipse cx="60" cy="-6" rx="62" ry="40" fill="url(#' + gid + 'a)"/><ellipse cx="60" cy="-2" rx="30" ry="22" fill="url(#' + gid + 'c)"/>';
                o += R(30, 26, 60, 12, card, 3, ' opacity=".85"') + R(30, 42, 60, 12, card, 3, ' opacity=".85"');
                break;
            case 'bg_image_size:cover':
                o = R(6, 6, 108, 64, '#2b3a55', 4) + '<path d="M6 58 34 34 52 48 74 26 114 60 114 70 6 70Z" fill="#4a63ff" opacity=".7"/><circle cx="92" cy="20" r="7" fill="#fbbf24"/>'; break;
            case 'bg_image_size:contain':
                o = R(6, 6, 108, 64, bg, 4, ' stroke="' + line + '"') + R(30, 12, 60, 52, '#2b3a55', 3) + '<path d="M30 56 46 42 56 50 68 38 90 58 90 64 30 64Z" fill="#4a63ff" opacity=".7"/><circle cx="78" cy="22" r="5" fill="#fbbf24"/>'; break;
            case 'bg_image_size:tile':
                o = R(6, 6, 108, 64, bg, 4);
                for (var ti = 0; ti < 12; ti++) o += R(10 + (ti % 4) * 26, 10 + Math.floor(ti / 4) * 20, 22, 16, ti % 2 ? '#4a63ff' : '#2b3a55', 3, ' opacity=".8"');
                break;
            case 'sidebar_collapse:off':
            case 'sidebar_collapse:expanded':
            case 'sidebar_collapse:collapsed':
            case 'sidebar_collapse:icons':
                var slim = v === 'icons' || v === 'collapsed';
                var sw2 = slim ? 18 : 34;
                o = R(4, 4, sw2, 68, card, 6, ' stroke="' + line + '"');
                if (slim) { for (var si = 0; si < 5; si++) o += R(8, 10 + si * 12, 10, 9, si === 1 ? pri : line, 3); }
                else { o += R(9, 10, 14, 4, pri, 2); for (var sj = 0; sj < 5; sj++) o += R(9, 20 + sj * 9, 3, 3, sj === 1 ? pri : fg, 1) + bar(15, 20 + sj * 9, 16); }
                if (v === 'expanded' || v === 'collapsed') o += R(slim ? 10 : 30, slim ? 62 : 7, 6, 5, fg, 1.5, ' opacity=".8"');
                o += R(sw2 + 10, 4, 112 - sw2 - 6, 12, card, 3) + R(sw2 + 10, 20, 112 - sw2 - 6, 24, card, 3) + R(sw2 + 10, 48, 112 - sw2 - 6, 24, card, 3);
                break;
            case 'sb_active_style:filled':
            case 'sb_active_style:gradient':
            case 'sb_active_style:soft':
            case 'sb_active_style:glow':
            case 'sb_active_style:outline':
            case 'sb_active_style:bar':
            case 'sb_active_style:text':
                var ac = state.values.sb_active_custom === '1' ? col('sb_active_color', pri) : pri;
                var ac2 = state.values.sb_active_custom === '1' ? col('sb_active_color2', '#a855f7') : '#a855f7';
                o = '<defs><linearGradient id="sbg' + v + '" x1="0" x2="1"><stop offset="0" stop-color="' + ac + '"/><stop offset="1" stop-color="' + (v === 'gradient' ? ac2 : ac) + '" stop-opacity="' + (v === 'bar' ? 0 : 1) + '"/></linearGradient></defs>';
                o += R(6, 4, 108, 68, card, 6, ' stroke="' + line + '"');
                for (var ai = 0; ai < 4; ai++) {
                    var ay = 10 + ai * 15, on = ai === 1, tc = fg, ic = fg;
                    if (on) {
                        if (v === 'filled') o += R(12, ay, 96, 12, ac, 3);
                        else if (v === 'gradient') o += R(12, ay, 96, 12, 'url(#sbg' + v + ')', 3);
                        else if (v === 'soft') o += R(12, ay, 96, 12, ac, 3, ' opacity=".22"');
                        else if (v === 'glow') o += R(12, ay, 96, 12, ac, 3, ' opacity=".28" stroke="' + ac + '" stroke-width="1"') + R(10, ay - 2, 100, 16, 'none', 5, ' stroke="' + ac + '" stroke-opacity=".35" stroke-width="2"');
                        else if (v === 'outline') o += R(12, ay, 96, 12, 'none', 3, ' stroke="' + ac + '" stroke-width="1.3"');
                        else if (v === 'bar') o += R(12, ay, 96, 12, 'url(#sbg' + v + ')', 3, ' opacity=".45"') + R(12, ay, 2.5, 12, ac, 1);
                        tc = (v === 'filled' || v === 'gradient') ? '#fff' : (v === 'text' || v === 'soft' || v === 'outline') ? ac : '#e6e6ea';
                        ic = (v === 'filled' || v === 'gradient') ? '#fff' : ac;
                        if (state.values.sb_active_indicator !== '0') o += R(6, ay + 2, 2, 8, ac, 1);
                    }
                    o += R(17, ay + 3.5, 5, 5, ic, 1.5, on ? '' : ' opacity=".6"') + R(26, ay + 4.5, on ? 34 : 26 + (ai % 2) * 8, 3, tc, 1.5, on ? '' : ' opacity=".55"');
                }
                break;
            case 'card_status_style:full':
            case 'card_status_style:start':
            case 'card_status_style:dot':
                var gc = col('card_status_running', '#22c55e');
                o = R(0, 0, 120, 76, bg, 0);
                for (var ci = 0; ci < 3; ci++) {
                    var cy = 8 + ci * 22, cc = [gc, col('card_status_off', '#71717a'), col('card_status_suspended', '#ef4444')][ci];
                    var extra = v === 'full' ? ' stroke="' + cc + '" stroke-width="1.2"' : ' stroke="' + line + '"';
                    o += R(8, cy, 104, 18, card, 4, extra);
                    if (v === 'start') o += R(8, cy, 3, 18, cc, 1.5);
                    o += '<circle cx="18" cy="' + (cy + 9) + '" r="2.6" fill="' + cc + '"/>' + R(26, cy + 5, 34, 3, fg, 1.5, ' opacity=".6"') + R(26, cy + 11, 22, 2.5, fg, 1.2, ' opacity=".35"') + R(92, cy + 5, 14, 8, pri, 2);
                }
                break;
            case 'sb_server_style:compact':
                o = R(4, 4, 112, 68, card, 6, ' stroke="' + line + '"') + bar(10, 9, 22) +
                    '<circle cx="13" cy="24" r="2.6" fill="#22c55e"/>' + R(19, 18, 12, 12, line, 3) + R(21, 20, 8, 8, pri, 2) +
                    R(35, 19, 46, 4, '#e6e6ea', 2) + R(35, 26, 7, 4.5, '#3b82f6', 1) + R(35, 26, 7, 1.5, '#fff', 0, ' opacity=".8"') + bar(45, 27, 20) +
                    R(10, 36, 100, 9, bg, 3, ' stroke="' + line + '"') + '<circle cx="15.5" cy="40.5" r="2" fill="none" stroke="' + fg + '"/>' + bar(21, 39, 30) +
                    R(10, 51, 3, 3, pri, 1) + bar(16, 51, 26) + R(10, 59, 3, 3, fg, 1) + bar(16, 59, 20) + R(10, 66, 3, 3, fg, 1) + bar(16, 66, 30);
                break;
            case 'sb_server_style:card':
                o = R(4, 4, 112, 68, card, 6, ' stroke="' + line + '"') + R(10, 10, 100, 34, bg, 5, ' stroke="' + line + '"') +
                    R(15, 15, 40, 4, '#e6e6ea', 2) + R(80, 14, 24, 7, '#22c55e', 3, ' opacity=".25"') + '<circle cx="85" cy="17.5" r="1.6" fill="#22c55e"/>' +
                    R(15, 24, 90, 7, card, 2) + bar(19, 26, 34) + R(15, 34, 28, 6, line, 2) + R(46, 34, 28, 6, line, 2) + R(77, 34, 28, 6, line, 2) +
                    R(10, 51, 3, 3, pri, 1) + bar(16, 51, 26) + R(10, 59, 3, 3, fg, 1) + bar(16, 59, 20) + R(10, 66, 3, 3, fg, 1) + bar(16, 66, 30);
                break;
            case 'captcha_style:card': case 'captcha_style:split': case 'captcha_style:minimal':
            case 'captcha_bg:aurora': case 'captcha_bg:grid': case 'captcha_bg:theme': case 'captcha_bg:image':
            case 'captcha_level:easy': case 'captcha_level:normal': case 'captcha_level:strict':
            case 'captcha_who:everyone': case 'captcha_who:guests':
                return '<svg viewBox="0 0 120 76" aria-hidden="true">' + captchaArt(name, v) + '</svg>';
            case 'consent_style:card': case 'consent_style:bar': case 'consent_style:modal':
                return '<svg viewBox="0 0 120 76" aria-hidden="true">' + consentArt(v) + '</svg>';
            case 'free_expire_action:stop': case 'free_expire_action:suspend':
            case 'free_timer_style:button': case 'free_timer_style:progress': case 'free_timer_style:ring':
                return '<svg viewBox="0 0 120 76" aria-hidden="true">' + freeArt(name, v) + '</svg>';
            case 'ads_network:adsense': case 'ads_network:adsterra': case 'ads_network:monetag': case 'ads_network:propeller':
            case 'ads_network:aads': case 'ads_network:medianet': case 'ads_network:ezoic': case 'ads_network:custom':
                return '<svg viewBox="0 0 120 76" aria-hidden="true">' + adNetworkArt(v) + '</svg>';
            case 'sb_bg:theme': case 'sb_bg:glass': case 'sb_bg:gradient': case 'sb_bg:deep': case 'sb_bg:transparent': case 'sb_bg:outline':
            case 'sb_edge:line': case 'sb_edge:none': case 'sb_edge:glow': case 'sb_edge:accent':
            case 'sb_density:compact': case 'sb_density:normal': case 'sb_density:roomy':
            case 'sb_titles:caps': case 'sb_titles:plain': case 'sb_titles:line': case 'sb_titles:pill': case 'sb_titles:hidden':
            case 'sb_icons:plain': case 'sb_icons:boxed': case 'sb_icons:circle': case 'sb_icons:tinted': case 'sb_icons:none':
            case 'sb_user:flat': case 'sb_user:card': case 'sb_user:accent':
                return sbTileArt(name, v);
            case 'sidebar_style:floating':
                o = R(5, 5, 30, 66, card, 8, ' stroke="' + line + '"') + R(10, 12, 14, 4, pri, 2) + bar(10, 22, 18) + bar(10, 29, 14) + bar(10, 36, 18) + R(42, 6, 72, 64, card, 4, ' opacity=".55"'); break;
            case 'sidebar_style:attached':
                o = R(0, 0, 34, 76, card, 0) + R(34, 0, 1, 76, line) + R(6, 8, 14, 4, pri, 2) + bar(6, 18, 18) + bar(6, 25, 14) + bar(6, 32, 18) + R(42, 6, 72, 64, card, 4, ' opacity=".55"'); break;
            case 'dashboard_style:nexora':
                o = bar(8, 6, 26) + R(8, 13, 104, 14, card, 3) + R(12, 17, 6, 6, pri, 2) + bar(22, 19, 30) + R(96, 17, 12, 6, pri, 2) + bar(8, 33, 22) + R(8, 40, 104, 14, card, 3) + R(12, 44, 6, 6, pri, 2) + bar(22, 46, 36) + R(8, 58, 104, 14, card, 3) + R(12, 62, 6, 6, pri, 2) + bar(22, 64, 26); break;
            case 'dashboard_style:original':
                o = R(8, 8, 104, 18, card, 2) + bar(14, 15, 40) + R(8, 30, 104, 18, card, 2) + bar(14, 37, 34) + R(8, 52, 104, 18, card, 2) + bar(14, 59, 44); break;
            case 'card_style:row':
                [8, 30, 52].forEach(function (y) { o += R(6, y, 108, 18, card, 4, ' stroke="' + line + '"') + R(10, y + 7, 4, 4, '#22c55e', 2) + R(17, y + 4, 10, 10, line, 3) + bar(31, y + 5, 22) + bar(31, y + 11, 14) + bar(62, y + 8, 12) + bar(77, y + 8, 12) + R(94, y + 5, 16, 8, pri, 3); }); break;
            case 'card_style:grid':
                [[6, 6], [62, 6], [6, 41], [62, 41]].forEach(function (p) { o += R(p[0], p[1], 52, 31, card, 4, ' stroke="' + line + '"') + R(p[0] + 4, p[1] + 4, 9, 9, line, 3) + bar(p[0] + 16, p[1] + 5, 20) + R(p[0] + 40, p[1] + 4, 8, 8, pri, 2) + R(p[0] + 4, p[1] + 21, 13, 2, pri, 1) + R(p[0] + 20, p[1] + 21, 13, 2, fg, 1) + R(p[0] + 36, p[1] + 21, 12, 2, fg, 1); }); break;
            case 'card_style:banner':
                [6, 62].forEach(function (x) { o += R(x, 6, 52, 64, card, 5, ' stroke="' + line + '"') + wall(x, 6, 52, 22) + R(x + 4, 22, 12, 12, card, 3, ' stroke="' + line + '"') + bar(x + 4, 38, 30) + R(x + 4, 45, 13, 9, line, 2) + R(x + 19, 45, 13, 9, line, 2) + R(x + 34, 45, 13, 9, line, 2) + R(x + 4, 58, 44, 8, pri, 3); }); break;
            case 'card_style:compact':
                [6, 19, 32, 45, 58].forEach(function (y) { o += R(6, y, 108, 10, card, 3, ' stroke="' + line + '"') + R(9, y + 4, 3, 3, '#22c55e', 1.5) + bar(16, y + 4, 24) + bar(56, y + 4, 10) + bar(70, y + 4, 10) + R(98, y + 2, 13, 6, pri, 2); }); break;
            case 'cards_style:solid':
                o = R(0, 0, 120, 76, bg) + R(8, 8, 50, 28, card, 5, ' stroke="' + line + '"') + R(62, 8, 50, 28, card, 5, ' stroke="' + line + '"') + R(8, 40, 104, 28, card, 5, ' stroke="' + line + '"') + bar(14, 16, 22) + bar(68, 16, 22) + bar(14, 48, 40); break;
            case 'cards_style:glass':
                o = R(0, 0, 120, 76, bg) + '<circle cx="96" cy="14" r="26" fill="' + pri + '" opacity=".55"/><circle cx="20" cy="70" r="22" fill="#a855f7" opacity=".4"/>' +
                    R(8, 8, 50, 28, '#ffffff', 5, ' opacity=".09" stroke="#ffffff" stroke-opacity=".25"') + R(62, 8, 50, 28, '#ffffff', 5, ' opacity=".09" stroke="#ffffff" stroke-opacity=".25"') + R(8, 40, 104, 28, '#ffffff', 5, ' opacity=".09" stroke="#ffffff" stroke-opacity=".25"') + bar(14, 16, 22) + bar(68, 16, 22) + bar(14, 48, 40); break;
            case 'cards_style:outline':
                o = R(0, 0, 120, 76, bg) + R(8, 8, 50, 28, 'none', 5, ' stroke="' + fg + '" stroke-opacity=".6"') + R(62, 8, 50, 28, 'none', 5, ' stroke="' + fg + '" stroke-opacity=".6"') + R(8, 40, 104, 28, 'none', 5, ' stroke="' + fg + '" stroke-opacity=".6"') + bar(14, 16, 22) + bar(68, 16, 22) + bar(14, 48, 40); break;
            case 'toast_style:glass':
                o = R(0, 0, 120, 76, bg) + '<circle cx="86" cy="30" r="24" fill="' + pri + '" opacity=".5"/>' + R(14, 22, 92, 32, '#ffffff', 7, ' opacity=".1" stroke="#ffffff" stroke-opacity=".25"') + R(20, 30, 14, 14, '#22c55e', 4, ' opacity=".35"') + bar(40, 31, 40) + bar(40, 39, 52); break;
            case 'toast_style:solid':
                o = R(0, 0, 120, 76, bg) + R(14, 22, 92, 32, card, 7, ' stroke="' + line + '"') + R(20, 30, 14, 14, '#22c55e', 4, ' opacity=".35"') + bar(40, 31, 40) + bar(40, 39, 52); break;
            case 'toast_style:accent':
                o = R(0, 0, 120, 76, bg) + R(14, 22, 92, 32, card, 5, ' stroke="' + line + '"') + R(14, 22, 4, 32, '#22c55e', 2) + R(24, 30, 14, 14, '#22c55e', 4, ' opacity=".35"') + bar(44, 31, 40) + bar(44, 39, 48); break;
            case 'toast_style:colored':
                o = R(0, 0, 120, 76, bg) + R(14, 22, 92, 32, '#15803d', 7) + R(20, 30, 14, 14, '#ffffff', 4, ' opacity=".3"') + R(40, 31, 40, 3, '#ffffff', 1.5, ' opacity=".9"') + R(40, 39, 52, 3, '#ffffff', 1.5, ' opacity=".6"'); break;
            case 'chart_style:area':
                o = R(6, 6, 108, 64, card, 4) + '<path d="M10 58 L24 48 L38 52 L52 34 L66 40 L80 24 L94 30 L110 18 L110 66 L10 66 Z" fill="' + pri + '" opacity=".25"/><path d="M10 58 L24 48 L38 52 L52 34 L66 40 L80 24 L94 30 L110 18" fill="none" stroke="' + pri + '" stroke-width="2"/>'; break;
            case 'chart_style:line':
                o = R(6, 6, 108, 64, card, 4) + '<path d="M10 58 L24 48 L38 52 L52 34 L66 40 L80 24 L94 30 L110 18" fill="none" stroke="' + pri + '" stroke-width="2"/>'; break;
            case 'chart_style:bars':
                o = R(6, 6, 108, 64, card, 4);
                [12, 22, 18, 32, 26, 42, 36, 48].forEach(function (hgt, i) { o += R(12 + i * 12.5, 66 - hgt, 8, hgt, pri, 1.5); }); break;
            case 'con_graph:none':
                o = R(6, 6, 34, 64, card, 3) + bar(10, 12, 16) + R(10, 20, 20, 5, fg, 2) + R(10, 30, 26, 2, pri, 1) + bar(10, 40, 16) + R(10, 48, 20, 5, fg, 2) + R(10, 58, 26, 2, pri, 1) + R(44, 6, 70, 64, '#0b0b0d', 3); break;
            case 'con_graph:small':
                o = R(6, 6, 34, 64, card, 3) + bar(10, 10, 16) + R(10, 16, 20, 5, fg, 2) + '<path d="M10 32 L16 28 L22 30 L28 24 L36 26" fill="none" stroke="' + pri + '" stroke-width="1.5"/>' + bar(10, 40, 16) + R(10, 46, 20, 5, fg, 2) + '<path d="M10 64 L16 60 L22 62 L28 56 L36 58" fill="none" stroke="' + pri + '" stroke-width="1.5"/>' + R(44, 6, 70, 64, '#0b0b0d', 3); break;
            case 'con_graph:large':
                o = R(6, 6, 34, 64, card, 3) + bar(10, 10, 16) + '<path d="M10 34 L16 24 L22 28 L28 16 L36 20 L36 34 Z" fill="' + pri + '" opacity=".3"/><path d="M10 34 L16 24 L22 28 L28 16 L36 20" fill="none" stroke="' + pri + '" stroke-width="1.5"/>' + bar(10, 40, 16) + '<path d="M10 66 L16 56 L22 60 L28 48 L36 52 L36 66 Z" fill="' + pri + '" opacity=".3"/><path d="M10 66 L16 56 L22 60 L28 48 L36 52" fill="none" stroke="' + pri + '" stroke-width="1.5"/>' + R(44, 6, 70, 64, '#0b0b0d', 3); break;
            case 'con_side:left':
                o = R(6, 6, 30, 64, card, 3) + R(9, 10, 24, 10, pri, 2, ' opacity=\".85\"') + R(9, 24, 24, 12, card, 2, ' stroke=\"' + line + '\"') + '<path d=\"M10 34 L16 29 L22 31 L28 25 L33 27\" fill=\"none\" stroke=\"' + pri + '\" stroke-width=\"1.4\"/>' + R(9, 40, 24, 12, card, 2, ' stroke=\"' + line + '\"') + '<path d=\"M10 50 L16 45 L22 47 L28 42 L33 44\" fill=\"none\" stroke=\"#a78bfa\" stroke-width=\"1.4\"/>' + R(9, 56, 24, 10, card, 2, ' stroke=\"' + line + '\"') + R(40, 6, 74, 64, '#0b0b0d', 3) + bar(45, 12, 40) + bar(45, 19, 52) + bar(45, 26, 30); break;
            case 'con_side:right':
                o = R(84, 6, 30, 64, card, 3) + R(87, 10, 24, 10, pri, 2, ' opacity=\".85\"') + R(87, 24, 24, 12, card, 2, ' stroke=\"' + line + '\"') + '<path d=\"M88 34 L94 29 L100 31 L106 25 L111 27\" fill=\"none\" stroke=\"' + pri + '\" stroke-width=\"1.4\"/>' + R(87, 40, 24, 12, card, 2, ' stroke=\"' + line + '\"') + '<path d=\"M88 50 L94 45 L100 47 L106 42 L111 44\" fill=\"none\" stroke=\"#a78bfa\" stroke-width=\"1.4\"/>' + R(87, 56, 24, 10, card, 2, ' stroke=\"' + line + '\"') + R(6, 6, 74, 64, '#0b0b0d', 3) + bar(11, 12, 40) + bar(11, 19, 52) + bar(11, 26, 30); break;
            case 'con_side:top':
                o = R(6, 6, 108, 22, card, 3) + [0, 1, 2, 3].map(function (i) { var x = 9 + i * 26; return R(x, 9, 23, 16, card, 2, ' stroke=\"' + line + '\"') + '<path d=\"M' + (x + 2) + ' 22 L' + (x + 8) + ' 17 L' + (x + 14) + ' 19 L' + (x + 21) + ' 13\" fill=\"none\" stroke=\"' + (i % 2 ? '#a78bfa' : pri) + '\" stroke-width=\"1.3\"/>'; }).join('') + R(6, 32, 108, 38, '#0b0b0d', 3) + bar(11, 38, 40) + bar(11, 45, 56) + bar(11, 52, 30); break;
            case 'con_side:bottom':
                o = R(6, 6, 108, 38, '#0b0b0d', 3) + bar(11, 12, 40) + bar(11, 19, 56) + bar(11, 26, 30) + R(6, 48, 108, 22, card, 3) + [0, 1, 2, 3].map(function (i) { var x = 9 + i * 26; return R(x, 51, 23, 16, card, 2, ' stroke=\"' + line + '\"') + '<path d=\"M' + (x + 2) + ' 64 L' + (x + 8) + ' 59 L' + (x + 14) + ' 61 L' + (x + 21) + ' 55\" fill=\"none\" stroke=\"' + (i % 2 ? '#a78bfa' : pri) + '\" stroke-width=\"1.3\"/>'; }).join(''); break;
            case 'con_address_style:minimal':
                o = R(8, 22, 104, 32, card, 6, ' stroke=\"' + line + '\"') + R(15, 29, 30, 2.5, fg, 1.2, ' opacity=\".5\"') + R(15, 38, 52, 6, '#e6e6ea', 2) + R(70, 38, 16, 6, pri, 2) + R(96, 38, 9, 6, fg, 2, ' opacity=\".4\"'); break;
            case 'con_address_style:classic':
                o = R(8, 14, 104, 48, pri, 7) + R(14, 21, 44, 3, '#ffffff', 1.5, ' opacity=\".8\"') + R(14, 31, 74, 7, '#ffffff', 2) + R(14, 45, 56, 2.5, '#ffffff', 1.2, ' opacity=\".65\"') + '<circle cx=\"104\" cy=\"16\" r=\"14\" fill=\"#ffffff\" opacity=\".18\"/>'; break;
            case 'con_address_style:modern':
                o = R(8, 8, 104, 60, card, 6, ' stroke=\"' + line + '\"') + R(14, 14, 12, 12, pri, 3, ' opacity=\".3\"') + bar(30, 17, 36) + R(14, 31, 62, 14, bg, 3, ' stroke=\"' + line + '\"') + bar(18, 36, 40) + R(80, 31, 26, 14, bg, 3, ' stroke=\"' + line + '\"') + R(85, 36, 16, 4, pri, 2) + R(14, 50, 92, 12, pri, 3, ' opacity=\".2\" stroke=\"' + pri + '\" stroke-opacity=\".5\"'); break;
            case 'con_address_style:compact':
                o = R(8, 26, 104, 24, card, 6, ' stroke=\"' + line + '\"') + R(14, 31, 14, 14, pri, 3, ' opacity=\".3\"') + R(34, 32, 22, 3, fg, 1.5, ' opacity=\".55\"') + R(34, 39, 52, 5, '#e6e6ea', 2) + R(94, 34, 11, 9, fg, 2, ' opacity=\".5\"'); break;
            case 'con_address_style:aurora':
                o = R(8, 8, 104, 60, card, 8, ' stroke=\"' + pri + '\" stroke-opacity=\".7\"') + '<circle cx=\"20\" cy=\"14\" r=\"26\" fill=\"' + pri + '\" opacity=\".3\"/><circle cx=\"104\" cy=\"62\" r=\"24\" fill=\"#22d3ee\" opacity=\".2\"/>' + bar(15, 16, 34) + R(15, 28, 70, 11, '#e6e6ea', 3) + R(89, 31, 16, 6, pri, 2) + R(15, 48, 90, 12, pri, 4, ' opacity=\".22\"'); break;
            case 'con_address_style:terminal':
                o = R(8, 8, 104, 60, '#0b0f17', 6, ' stroke=\"' + line + '\"') + R(8, 8, 104, 12, '#ffffff', 6, ' opacity=\".06\"') + '<circle cx=\"16\" cy=\"14\" r=\"2\" fill=\"#ff5f57\"/><circle cx=\"23\" cy=\"14\" r=\"2\" fill=\"#febc2e\"/><circle cx=\"30\" cy=\"14\" r=\"2\" fill=\"#28c840\"/>' + R(15, 31, 6, 5, pri, 1.5) + R(25, 31, 26, 4, '#9aa0ae', 2, ' opacity=\".8\"') + R(55, 30, 38, 6, '#f4f4f5', 2) + R(97, 29, 4, 9, pri, 1) + R(15, 54, 44, 3, '#71717a', 1.5); break;
            case 'con_graph_type:chart':
                o = R(6, 6, 108, 64, card, 4) + bar(14, 14, 26) + R(14, 22, 30, 6, '#e6e6ea', 2) + '<path d=\"M12 62 L26 52 L40 56 L54 42 L68 47 L82 34 L96 38 L108 28 L108 66 L12 66 Z\" fill=\"' + pri + '\" opacity=\".25\"/><path d=\"M12 62 L26 52 L40 56 L54 42 L68 47 L82 34 L96 38 L108 28\" fill=\"none\" stroke=\"' + pri + '\" stroke-width=\"1.8\"/>'; break;
            case 'con_graph_type:ring':
                o = R(6, 6, 108, 64, card, 4) + '<circle cx=\"34\" cy=\"38\" r=\"19\" fill=\"none\" stroke=\"' + line + '\" stroke-width=\"7\"/><circle cx=\"34\" cy=\"38\" r=\"19\" fill=\"none\" stroke=\"' + pri + '\" stroke-width=\"7\" stroke-linecap=\"round\" stroke-dasharray=\"72 120\" transform=\"rotate(-90 34 38)\"/>' + R(27, 35, 14, 5, '#e6e6ea', 2) + R(62, 28, 38, 6, '#e6e6ea', 2) + bar(62, 40, 28); break;
            case 'con_graph_type:both':
                o = R(6, 6, 108, 64, card, 4) + '<circle cx=\"28\" cy=\"28\" r=\"13\" fill=\"none\" stroke=\"' + line + '\" stroke-width=\"5\"/><circle cx=\"28\" cy=\"28\" r=\"13\" fill=\"none\" stroke=\"' + pri + '\" stroke-width=\"5\" stroke-linecap=\"round\" stroke-dasharray=\"52 90\" transform=\"rotate(-90 28 28)\"/>' + R(52, 20, 38, 6, '#e6e6ea', 2) + bar(52, 32, 28) + '<path d=\"M12 64 L26 58 L40 61 L54 52 L68 55 L82 47 L96 50 L108 44 L108 66 L12 66 Z\" fill=\"' + pri + '\" opacity=\".25\"/><path d=\"M12 64 L26 58 L40 61 L54 52 L68 55 L82 47 L96 50 L108 44\" fill=\"none\" stroke=\"' + pri + '\" stroke-width=\"1.6\"/>'; break;
            case 'con_graph_style:same':
                o = R(6, 6, 108, 64, card, 4) + '<path d=\"M10 58 L24 48 L38 52 L52 34 L66 40 L80 24 L94 30 L110 18\" fill=\"none\" stroke=\"' + pri + '\" stroke-width=\"2\" stroke-dasharray=\"4 3\"/>' + R(10, 10, 30, 3, fg, 1.5, ' opacity=\".55\"'); break;
            case 'con_graph_style:area':
                o = R(6, 6, 108, 64, card, 4) + '<path d=\"M10 58 L24 48 L38 52 L52 34 L66 40 L80 24 L94 30 L110 18 L110 66 L10 66 Z\" fill=\"' + pri + '\" opacity=\".25\"/><path d=\"M10 58 L24 48 L38 52 L52 34 L66 40 L80 24 L94 30 L110 18\" fill=\"none\" stroke=\"' + pri + '\" stroke-width=\"2\"/>'; break;
            case 'con_graph_style:line':
                o = R(6, 6, 108, 64, card, 4) + '<path d=\"M10 58 L24 48 L38 52 L52 34 L66 40 L80 24 L94 30 L110 18\" fill=\"none\" stroke=\"' + pri + '\" stroke-width=\"2\"/>'; break;
            case 'con_graph_style:bars':
                o = R(6, 6, 108, 64, card, 4);
                [12, 22, 18, 32, 26, 42, 36, 48].forEach(function (hgt, i) { o += R(12 + i * 12.5, 66 - hgt, 8, hgt, pri, 1.5); }); break;
            case 'console_style:nexora':
                o = R(6, 6, 108, 14, card, 3) + R(10, 10, 6, 6, pri, 2) + bar(19, 11, 24) + R(80, 10, 8, 6, '#22c55e', 2) + R(91, 10, 8, 6, '#f59e0b', 2) + R(102, 10, 8, 6, '#ef4444', 2) + R(6, 24, 28, 46, card, 3) + R(38, 24, 76, 46, '#0b0b0d', 3) + bar(42, 30, 40) + bar(42, 36, 54) + bar(42, 42, 30); break;
            case 'console_style:original':
                o = R(6, 6, 108, 52, '#0b0b0d', 2) + bar(10, 12, 40) + bar(10, 18, 54) + bar(10, 24, 30) + R(6, 62, 108, 8, card, 2); break;
            case 'server_landing:overview':
                o = R(6, 6, 108, 14, card, 3) + R(6, 24, 34, 20, card, 3) + R(43, 24, 34, 20, card, 3) + R(80, 24, 34, 20, card, 3) + '<polyline points="8,64 22,56 36,60 50,50 64,54 78,46 92,52 112,44" fill="none" stroke="' + pri + '" stroke-width="2"/>' + R(6, 48, 108, 22, 'none', 3, ' stroke="' + line + '"'); break;
            case 'server_landing:console':
                o = R(6, 6, 108, 64, '#0b0b0d', 3) + bar(10, 12, 40) + bar(10, 18, 60) + bar(10, 24, 34) + bar(10, 30, 50) + R(10, 60, 100, 6, card, 2); break;
            case 'default_mode:dark':
                o = R(0, 0, 120, 76, bg) + R(10, 10, 100, 56, card, 5) + bar(18, 20, 40) + btn(18, 50, 30); break;
            case 'default_mode:light':
                o = R(0, 0, 120, 76, light.bg) + R(10, 10, 100, 56, light.card, 5, ' stroke="' + light.line + '"') + R(18, 20, 40, 3, '#9aa0ae', 1.5) + btn(18, 50, 30); break;
            case 'default_mode:system':
                o = R(0, 0, 60, 76, bg) + R(60, 0, 60, 76, light.bg) + R(10, 10, 50, 56, card, 5) + R(60, 10, 50, 56, light.card, 5) + btn(18, 50, 30); break;
            case 'auth_layout:split':
                o = wall(52, 0, 68, 76) + R(52, 0, 30, 76, bg, 0, ' opacity=".55"') + bar(10, 14, 20) + field(10, 24, 36) + field(10, 35, 36) + btn(10, 48, 36); break;
            case 'auth_layout:split-reverse':
                o = wall(0, 0, 68, 76) + R(38, 0, 30, 76, bg, 0, ' opacity=".55"') + bar(76, 14, 20) + field(76, 24, 36) + field(76, 35, 36) + btn(76, 48, 36); break;
            case 'auth_layout:float':
                o = R(0, 0, 120, 76, bg) + R(4, 4, 46, 68, card, 8, ' stroke="' + line + '"') + bar(11, 16, 20) + field(11, 27, 32) + field(11, 38, 32) + btn(11, 51, 32) +
                    R(54, 4, 62, 68, '#1d1d22', 8) + wall(58, 8, 54, 60); break;
            case 'auth_layout:float-reverse':
                o = R(0, 0, 120, 76, bg) + R(70, 4, 46, 68, card, 8, ' stroke="' + line + '"') + bar(77, 16, 20) + field(77, 27, 32) + field(77, 38, 32) + btn(77, 51, 32) +
                    R(4, 4, 62, 68, '#1d1d22', 8) + wall(8, 8, 54, 60); break;
            case 'auth_glow_position:auto':
            case 'auth_glow_position:left':
            case 'auth_glow_position:right':
            case 'auth_glow_position:sides':
            case 'auth_glow_position:top':
            case 'auth_glow_position:bottom':
            case 'auth_glow_position:around':
            case 'auth_glow_position:behind':
                var gp = v;
                var gl = function (cx, cy, rx, ry) { return '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '" fill="url(#nxgl)"/>'; };
                o = R(0, 0, 120, 76, bg) + '<defs><radialGradient id="nxgl"><stop offset="0" stop-color="' + pri + '" stop-opacity=".85"/><stop offset="1" stop-color="' + pri + '" stop-opacity="0"/></radialGradient></defs>';
                if (gp === 'auto') o += gl(14, 14, 38, 40);
                if (gp === 'left' || gp === 'sides') o += gl(4, 38, 38, 46);
                if (gp === 'right' || gp === 'sides') o += gl(116, 38, 38, 46);
                if (gp === 'top') o += gl(60, 2, 56, 30);
                if (gp === 'bottom') o += gl(60, 74, 56, 30);
                if (gp === 'behind') o += gl(60, 38, 44, 40);
                if (gp === 'around') o += R(2, 2, 116, 72, 'none', 5, ' stroke="' + pri + '" stroke-width="5" opacity=".4"');
                o += R(36, 12, 48, 52, card, 6, ' stroke="' + line + '"') + bar(42, 20, 20) + field(42, 30, 36) + field(42, 41, 36) + btn(42, 53, 36); break;
            case 'auth_layout:panel':
                o = wall(44, 0, 76, 76) + R(0, 0, 44, 76, card) + R(44, 0, 1, 76, line) + bar(7, 14, 20) + field(7, 24, 30) + field(7, 35, 30) + btn(7, 48, 30); break;
            case 'auth_layout:glass':
                o = wall(0, 0, 120, 76) + R(0, 0, 120, 76, '#000', 0, ' opacity=".25"') + R(8, 10, 46, 56, '#ffffff', 6, ' opacity=".16" stroke="#ffffff" stroke-opacity=".3"') + bar(14, 18, 20) + field(14, 28, 34) + field(14, 39, 34) + btn(14, 52, 34); break;
            case 'auth_layout:spotlight':
                o = wall(0, 0, 120, 76) + '<rect width="120" height="76" fill="#000" opacity=".3"/>' + R(8, 50, 34, 5, '#fff', 2) + R(8, 58, 24, 3, '#fff', 1.5, ' opacity=".6"') + R(66, 10, 46, 56, card, 6, ' stroke="' + line + '"') + bar(72, 18, 20) + field(72, 28, 34) + field(72, 39, 34) + btn(72, 52, 34); break;
            case 'auth_layout:frame':
                o = R(0, 0, 120, 76, bg) + '<g>' + wall(4, 4, 112, 68) + '</g>' + R(4, 4, 112, 68, 'none', 6, ' stroke="' + line + '"') + '<rect x="4" y="4" width="112" height="68" rx="6" fill="#000" opacity=".25"/>' + R(10, 12, 44, 52, card, 5, ' stroke="' + line + '"') + bar(15, 19, 18) + field(15, 28, 34) + field(15, 39, 34) + btn(15, 51, 34) + R(78, 54, 30, 4, '#fff', 2) + R(88, 61, 20, 2.6, '#fff', 1.3, ' opacity=".6"'); break;
            case 'auth_layout:hero':
                o = R(0, 0, 120, 76, bg) + wall(0, 0, 120, 40) + '<rect width="120" height="40" fill="#000" opacity=".3"/>' + R(34, 12, 52, 5, '#fff', 2) + R(44, 20, 32, 3, '#fff', 1.5, ' opacity=".6"') + R(34, 32, 52, 42, card, 6, ' stroke="' + line + '"') + field(40, 40, 40) + field(40, 50, 40) + btn(40, 61, 40); break;
            case 'auth_layout:duo':
                o = R(0, 0, 120, 76, bg) + '<clipPath id="duoc"><path d="M14 8h46v60H14a5 5 0 0 1-5-5V13a5 5 0 0 1 5-5z"/></clipPath><g clip-path="url(#duoc)">' + wall(9, 8, 51, 60) + '<rect x="9" y="38" width="51" height="30" fill="#000" opacity=".55"/></g>' + R(14, 52, 28, 4, '#fff', 2) + R(14, 59, 20, 2.6, '#fff', 1.3, ' opacity=".6"') + '<path d="M60 8h46a5 5 0 0 1 5 5v50a5 5 0 0 1-5 5H60z" fill="' + card + '" stroke="' + line + '"/>' + bar(66, 17, 20) + field(66, 27, 38) + field(66, 38, 38) + btn(66, 51, 38); break;
            case 'auth_layout:banner':
                o = R(0, 0, 120, 76, bg) + wall(0, 0, 120, 30) + R(30, 18, 60, 54, card, 6, ' stroke="' + line + '"') + bar(37, 26, 20) + field(37, 35, 46) + field(37, 46, 46) + btn(37, 58, 46); break;
            case 'auth_input_style:soft':
                o = R(0, 0, 120, 76, bg) + R(14, 16, 92, 16, card, 5, ' stroke="' + line + '"') + R(14, 42, 92, 16, card, 5, ' stroke="' + line + '"'); break;
            case 'auth_input_style:outline':
                o = R(0, 0, 120, 76, bg) + R(14, 16, 92, 16, 'none', 5, ' stroke="#8b8b96" stroke-width="1.5"') + R(14, 42, 92, 16, 'none', 5, ' stroke="#8b8b96" stroke-width="1.5"'); break;
            case 'auth_input_style:filled':
                o = R(0, 0, 120, 76, bg) + R(14, 16, 92, 16, '#2a2a33', 5) + R(14, 42, 92, 16, '#2a2a33', 5); break;
            case 'auth_input_style:underline':
                o = R(0, 0, 120, 76, bg) + bar(16, 21, 30) + R(14, 31, 92, 1.5, '#8b8b96') + bar(16, 47, 30) + R(14, 57, 92, 1.5, pri); break;
            case 'auth_button_style:solid':
                o = R(0, 0, 120, 76, bg) + R(20, 28, 80, 20, pri, 5); break;
            case 'auth_button_style:gradient':
                o = '<defs><linearGradient id="bg1" x1="0" x2="1"><stop offset="0" stop-color="' + pri + '"/><stop offset="1" stop-color="#22d3ee"/></linearGradient></defs>' + R(0, 0, 120, 76, bg) + R(20, 28, 80, 20, 'url(#bg1)', 5); break;
            case 'auth_button_style:outline':
                o = R(0, 0, 120, 76, bg) + R(20, 28, 80, 20, 'none', 5, ' stroke="' + pri + '" stroke-width="2"'); break;
            case 'auth_button_style:pill':
                o = R(0, 0, 120, 76, bg) + R(20, 28, 80, 20, pri, 10); break;
            case 'auth_layout:center':
                o = wall(0, 0, 120, 76) + R(0, 0, 120, 76, '#000', 0, ' opacity=".35"') + R(36, 10, 48, 56, card, 6, ' opacity=".92"') + bar(42, 18, 20) + field(42, 28, 36) + field(42, 39, 36) + btn(42, 52, 36); break;
            case 'auth_layout:minimal':
                o = R(36, 10, 48, 56, 'none', 6) + bar(42, 16, 20) + field(42, 26, 36) + field(42, 37, 36) + btn(42, 50, 36); break;
            case 'auth_background:image':
                o = wall(0, 0, 120, 76) + R(0, 0, 120, 76, '#000', 0, ' opacity=".25"'); break;
            case 'auth_background:video':
                o = wall(0, 0, 120, 76) + R(0, 0, 120, 76, '#000', 0, ' opacity=".35"') + '<path d="M52 28 L72 38 L52 48 Z" fill="#fff" opacity=".9"/>' + R(10, 64, 100, 3, '#ff0033', 1.5, ' opacity=".9"'); break;
            case 'auth_background:gradient':
                o = '<defs><radialGradient id="g1" cx="80%" cy="20%" r="80%"><stop offset="0" stop-color="' + pri + '"/><stop offset="1" stop-color="' + bg + '"/></radialGradient></defs>' + R(0, 0, 120, 76, 'url(#g1)'); break;
            case 'auth_background:none':
                o = R(0, 0, 120, 76, bg) + R(40, 26, 40, 24, 'none', 4, ' stroke="' + line + '" stroke-dasharray="3 3"'); break;
            case 'auth_form_style:clean':
                o = bar(30, 12, 26) + field(30, 22, 60) + field(30, 34, 60) + btn(30, 48, 60); break;
            case 'auth_form_style:card':
                o = R(22, 6, 76, 64, card, 7, ' stroke="' + line + '"') + bar(30, 12, 26) + field(30, 22, 60) + field(30, 34, 60) + btn(30, 48, 60); break;
            case 'auth_form_style:glass':
                o = wall(0, 0, 120, 76) + R(22, 6, 76, 64, card, 7, ' opacity=".6" stroke="#ffffff33"') + bar(30, 12, 26) + field(30, 22, 60) + field(30, 34, 60) + btn(30, 48, 60); break;
            case 'auth_social_position:top':
                o = R(30, 8, 60, 8, card, 3, ' stroke="' + line + '"') + R(30, 19, 60, 8, card, 3, ' stroke="' + line + '"') + R(30, 31, 60, 1, line) + field(30, 36, 60) + field(30, 46, 60) + btn(30, 58, 60); break;
            case 'auth_social_position:bottom':
                o = field(30, 8, 60) + field(30, 18, 60) + btn(30, 30, 60) + R(30, 43, 60, 1, line) + R(30, 48, 60, 8, card, 3, ' stroke="' + line + '"') + R(30, 59, 60, 8, card, 3, ' stroke="' + line + '"'); break;
            default:
                o = R(10, 10, 100, 56, card, 5) + bar(18, 20, 40);
        }
        return '<svg viewBox="0 0 120 76" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' + R(0, 0, 120, 76, bg) + o + '</svg>';
    }

    var LOGOS = {
        // 1.8.6: real logos (Apple, GitLab and Facebook from the bundled Font Awesome brands, Microsoft's four squares).
        apple: '<i class="fa-brands fa-apple" style="font-size:25px;line-height:1;color:currentColor" width="26" height="26"></i>',
        microsoft: '<svg viewBox="0 0 23 23" width="26" height="26"><path fill="#F25022" d="M1 1h10v10H1z"/><path fill="#7FBA00" d="M12 1h10v10H12z"/><path fill="#00A4EF" d="M1 12h10v10H1z"/><path fill="#FFB900" d="M12 12h10v10H12z"/></svg>',
        gitlab: '<i class="fa-brands fa-gitlab" style="font-size:24px;line-height:1;color:#FC6D26" width="26" height="26"></i>',
        facebook: '<i class="fa-brands fa-facebook" style="font-size:25px;line-height:1;color:#0866FF" width="26" height="26"></i>',
        google: '<svg viewBox="0 0 48 48" width="26" height="26"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.5 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z"/><path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg>',
        github: '<svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor"><path d="M12 .5a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2.1c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1.1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1.1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.3-5.5-5.9 0-1.3.5-2.4 1.2-3.2-.1-.3-.5-1.5.1-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0C17.3 4.7 18.3 5 18.3 5c.7 1.7.3 2.9.1 3.2.8.8 1.2 1.9 1.2 3.2 0 4.6-2.8 5.6-5.5 5.9.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .5z"/></svg>',
        whmcs: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="#7fb03f" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6l3.2 12L12 7l5.8 11L21 6"/></svg>',
        discord: '<svg viewBox="0 0 24 24" width="26" height="26" fill="#5865F2"><path d="M20.32 4.37A19.8 19.8 0 0 0 15.39 2.8a13.8 13.8 0 0 0-.63 1.29 18.4 18.4 0 0 0-5.52 0 13.8 13.8 0 0 0-.64-1.29 19.7 19.7 0 0 0-4.93 1.53C.53 9.05-.32 13.62.1 18.13a19.9 19.9 0 0 0 6.04 3.05c.49-.66.92-1.36 1.29-2.1a12.9 12.9 0 0 1-2.03-.97l.5-.39a14.2 14.2 0 0 0 12.2 0l.5.39c-.65.39-1.33.71-2.04.98.37.73.8 1.43 1.29 2.09a19.8 19.8 0 0 0 6.04-3.05c.5-5.23-.84-9.76-3.57-13.76zM8.02 15.33c-1.18 0-2.16-1.09-2.16-2.42 0-1.33.95-2.42 2.16-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.33-.95 2.42-2.16 2.42zm7.96 0c-1.18 0-2.15-1.09-2.15-2.42 0-1.33.95-2.42 2.15-2.42 1.22 0 2.18 1.1 2.16 2.42 0 1.33-.94 2.42-2.16 2.42z"/></svg>',
        cloudflare: '<svg viewBox="0 0 64 32" width="34" height="20"><path fill="#F38020" d="M43.6 27.8l.6-2.1c.7-2.5.5-4.8-.7-6.4-1.1-1.5-2.9-2.3-5.1-2.4l-21.2-.3c-.1 0-.3-.1-.3-.2-.1-.1-.1-.2 0-.4.1-.2.3-.4.5-.4l21.4-.3c2.5-.1 5.3-2.2 6.2-4.7l1.2-3.2c.1-.1.1-.3 0-.4C45 3 39.4-1 32.9-1c-6 0-11.1 3.9-12.9 9.3-1.2-.9-2.7-1.3-4.3-1.2-2.9.3-5.2 2.6-5.5 5.5-.1.7 0 1.5.1 2.2C5.5 15 1.6 19 1.6 24c0 .4 0 .9.1 1.3 0 .2.2.4.4.4h41.1c.2 0 .4-.2.4-.4z"/><path fill="#FAAE40" d="M51 12.3h-.6c-.1 0-.3.1-.3.3l-.9 3c-.7 2.5-.5 4.8.7 6.4 1.1 1.5 2.9 2.3 5.1 2.4l4.5.3c.1 0 .3.1.3.2.1.1.1.2 0 .4-.1.2-.3.4-.5.4l-4.7.3c-2.5.1-5.3 2.2-6.2 4.7l-.3.9c-.1.2.1.4.3.4h16.1c.2 0 .4-.1.4-.3.3-1 .4-2.1.4-3.2 0-6.4-5.2-11.6-11.6-11.6z"/></svg>',
        gdrive: '<svg viewBox="0 0 87.3 78" width="28" height="25"><path fill="#0066da" d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z"/><path fill="#00ac47" d="m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44a9.06 9.06 0 0 0-1.2 4.5h27.5z"/><path fill="#ea4335" d="m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.5l5.85 11.5z"/><path fill="#00832d" d="m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z"/><path fill="#2684fc" d="m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z"/><path fill="#ffba00" d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z"/></svg>',
        eggswitch: '<i class="ad-ico" style="--c:#a855f7">&#x21C4;</i>',
        transfer: '<i class="ad-ico" style="--c:#06b6d4">&#x21E9;</i>',
        resalerts: '<i class="ad-ico" style="--c:#f59e0b">&#x26A0;</i>',
        recycle: '<i class="ad-ico" style="--c:#14b8a6">&#x267B;</i>',
        world: '<i class="ad-ico" style="--c:#22c55e">&#x25D4;</i>',
        app: '<i class="ad-ico" style="--c:#4f7cff">&#x25A3;</i>',
        plugin: '<i class="ad-ico" style="--c:#22c55e">&#x2756;</i>',
        players: '<i class="ad-ico" style="--c:#38bdf8">&#x263A;</i>',
        properties: '<i class="ad-ico" style="--c:#f59e0b">&#x2699;</i>'
    };
    // Game addons show the game (the voxel block for Minecraft, FXServer for FiveM) with a
    // small badge for what the addon does.
    var GAME_ADDONS = {
        plugin: ['minecraft', 'puzzle-piece'], mods: ['minecraft', 'cubes'], software: ['minecraft', 'code-branch'], players: ['minecraft', 'user-group'],
        world: ['minecraft', 'earth-europe'], properties: ['minecraft', 'sliders'], motd: ['minecraft', 'font'], map: ['minecraft', 'map-location-dot'],
        fivem: ['fivem', 'sliders'], hytale: ['hytale', 'puzzle-piece'], rust: ['rust', 'puzzle-piece'],
        rustwipes: ['rust', 'broom'], rustplayers: ['rust', 'user-group'], dayz: ['dayz', 'cubes']
    };
    /**
     * 1.77.0 The real logo of a game (Theme Editor -> Eggs -> Game Logos): uploaded, included (Minecraft, FiveM)
     * or the official Steam logo (Rust, DayZ). Without one: a plain icon, never a made-up logo.
     */
    function gameLogoSrc(game) {
        var own = state.values['game_logo_' + game];
        if (own) return { src: own, wide: false };
        var g = (E.gameLogos || {})[game];
        return g && g.src ? g : null;
    }
    function gameLogo(game, badge) {
        var logo = gameLogoSrc(game);
        var art = logo
            ? '<span class="glogo is-img' + (logo.wide ? ' is-wide' : '') + '"><img src="' + String(logo.src).replace(/"/g, '&quot;') + '" alt="" onerror="this.parentNode.className=\'glogo is-plain\';this.outerHTML=\'<i class=&quot;fa-solid fa-gamepad&quot;></i>\'"></span>'
            : '<span class="glogo is-plain"><i class="fa-solid fa-gamepad"></i></span>';
        return art + '<span class="glogo-badge"><i class="fa-solid fa-' + badge + '"></i></span>';
    }
    function addonLogo(name) {
        if (GAME_ADDONS[name]) return gameLogo(GAME_ADDONS[name][0], GAME_ADDONS[name][1]);
        if (name === 'plugin') return svgIcon('plugin', '#22c55e');
        if (name === 'players') return svgIcon('players', '#38bdf8');
        if (name === 'properties') return svgIcon('properties', '#f59e0b');
        if (name === 'mods') return svgIcon('mods', '#a78bfa');
        if (name === 'motd') return svgIcon('motd', '#f472b6');
        if (name === 'map') return svgIcon('map', '#34d399');
        if (name === 'databases') return svgIcon('databases', '#2dd4bf');
        if (name === 'files') return svgIcon('files', '#f5b942');
        if (name === 'shop') return svgIcon('shop', '#4ade80');
        if (name === 'website') return svgIcon('website', '#a78bfa');
        if (name === 'billing') return svgIcon('billing', '#facc15');
        if (name === 'activity') return svgIcon('activity', '#fb923c');
        if (name === 'tickets') return svgIcon('tickets', '#38bdf8');
        if (name === 'free') return svgIcon('free', '#22d3ee');
        if (name === 'fivem') return svgIcon('fivem', '#f97316');
        if (name === 'pools') return svgIcon('pools', '#60a5fa');
        if (name === 'subdomains') return svgIcon('subdomains', '#f38020');
        if (name === 'proxmox') return svgIcon('proxmox', '#e57000');
        if (name === 'forum') return svgIcon('forum', '#0095f6');
        if (name === 'ai') return svgIcon('ai', '#a78bfa');
        if (name === 'ads') return svgIcon('ads', '#f5b942');
        if (name === 'cookie') return svgIcon('cookie', '#d4a373');
        // 1.8.29
        if (name === 'watchdog') return svgIcon('watchdog', '#22c55e');
        if (name === 'storage') return svgIcon('storage', '#38bdf8');
        if (name === 'premium') return svgIcon('premium', '#9a9aa6');
        if (name === 'statuspage') return svgIcon('statuspage', '#38bdf8');
        if (name === 'logdoctor') return svgIcon('logdoctor', '#f472b6');
        if (name === 'helpcenter') return svgIcon('helpcenter', '#34d399');
        return LOGOS[name] || svg('puzzle');
    }
    function svgIcon(kind, c) {
        var paths = {
            premium: '<path d="M6 3h12l4 6-10 12L2 9z"/><path d="M2 9h20"/><path d="m12 21-4-12 4-6 4 6z"/>',
            storage: '<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01"/><path d="M7 16.5h.01"/><path d="M11 7.5h6"/><path d="M11 16.5h6"/>',
            free: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
            helpcenter: '<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/>',
            tickets: '<path d="M3 9a2 2 0 0 0 0 6v3a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-3a2 2 0 0 1 0-6V6a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1z"/><path d="M14 5v14" stroke-dasharray="2 3"/>',
            plugin: '<path d="M12 22v-5"/><path d="M9 8V2"/><path d="M15 8V2"/><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/>',
            fivem: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5"/><path d="M12 13v8"/><path d="m16 5.5-8 4.5"/>',
            players: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9" r="2.6"/><path d="M15.5 14.2A5 5 0 0 1 21.5 19"/>',
            properties: '<path d="M4 6h10"/><path d="M18 6h2"/><circle cx="16" cy="6" r="2"/><path d="M4 12h3"/><path d="M11 12h9"/><circle cx="9" cy="12" r="2"/><path d="M4 18h12"/><path d="M20 18h0"/><circle cx="18" cy="18" r="2"/>',
            website: '<rect x="2" y="3" width="20" height="18" rx="2"/><path d="M2 8h20"/><circle cx="5" cy="5.5" r=".6"/><circle cx="7.5" cy="5.5" r=".6"/><path d="M6 12h7M6 15.5h10"/>',
            shop: '<circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2.5 3h2.6l2.4 11.2a1.8 1.8 0 0 0 1.8 1.4h8.4a1.8 1.8 0 0 0 1.8-1.4L21 7H6.1"/><path d="M11 10.5h6"/>',
            billing: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/><path d="M6 15h4"/>',
            databases: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14a9 3 0 0 0 18 0V5"/><path d="M3 12a9 3 0 0 0 18 0"/>',
            activity: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
            files: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9l-.8-1.2A2 2 0 0 0 7.9 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
            mods: '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
            motd: '<path d="M4 7V5h16v2"/><path d="M9 19h6"/><path d="M12 5v14"/><path d="m18 14 2 2-2 2"/>',
            subdomains: '<circle cx="12" cy="12" r="9.5"/><path d="M2.5 12h19"/><path d="M12 2.5a14.5 14.5 0 0 1 0 19"/><path d="M12 2.5a14.5 14.5 0 0 0 0 19"/>',
            proxmox: '<path d="M3 4.5 8.5 12 3 19.5"/><path d="M21 4.5 15.5 12 21 19.5"/><path d="M8 3h8"/><path d="M8 21h8"/><circle cx="12" cy="12" r="1.6"/>',
            ai: '<path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9z"/><path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z"/><path d="M5 16l.6 1.4L7 18l-1.4.6L5 20l-.6-1.4L3 18l1.4-.6z"/>',
            captcha: '<path d="M12 2.8 4.5 5.6v6.1c0 4.6 3.1 8.6 7.5 9.7 4.4-1.1 7.5-5.1 7.5-9.7V5.6z"/><path d="m8.6 12.2 2.4 2.4 4.5-4.6"/>',
            cookie: '<path d="M12 2a10 10 0 1 0 10 10 4 4 0 0 1-5-5 4 4 0 0 1-5-5"/><path d="M8.5 8.5v.01"/><path d="M16 15.5v.01"/><path d="M12 12v.01"/><path d="M11 17v.01"/><path d="M7 14v.01"/>',
            ads: '<rect x="2" y="4" width="20" height="16" rx="2.5"/><path d="M6.5 15.5 9 8.5l2.5 7"/><path d="M7.4 13h3.2"/><path d="M14 8.5v7h1.6a3.5 3.5 0 0 0 0-7z"/>',
            watchdog: '<path d="M12 21s-7.5-4.6-9.3-9.2C1.4 8.4 3.4 4.5 7 4.5c2 0 3.4 1.1 5 3 1.6-1.9 3-3 5-3 3.6 0 5.6 3.9 4.3 7.3C19.5 16.4 12 21 12 21z"/><path d="M3.5 12h4l2-3 3 6 2-3h6"/>',
            statuspage: '<rect x="2.5" y="4" width="19" height="16" rx="2.5"/><path d="M6 15V12"/><path d="M9.5 15V9"/><path d="M13 15v-4"/><path d="M16.5 15V8"/>',
            logdoctor: '<path d="M5 3v6a5 5 0 0 0 10 0V3"/><path d="M3.5 3H6.5"/><path d="M13.5 3h3"/><path d="M10 14v2a5 5 0 0 0 10 0v-2"/><circle cx="20" cy="12" r="2"/>',
            forum: '<path d="M14 9a2 2 0 0 1-2 2H6l-4 4V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2z"/><path d="M18 9h2a2 2 0 0 1 2 2v11l-4-4h-6a2 2 0 0 1-2-2v-1"/>',
            routes: '<circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="5" r="2.5"/><path d="M8.5 19H16a3.5 3.5 0 0 0 0-7H8a3.5 3.5 0 0 1 0-7h7.5"/>',
            pools: '<rect x="2" y="3" width="20" height="7" rx="2"/><rect x="2" y="14" width="20" height="7" rx="2"/><path d="M6 6.5h.01M6 17.5h.01"/><path d="M11 6.5h7M11 17.5h3"/><path d="m16 15.5 2 2-2 2"/>',
            map: '<path d="M14.1 6.3 9.9 4.1a2 2 0 0 0-1.8 0L3.6 6.4A1 1 0 0 0 3 7.3v12.1a1 1 0 0 0 1.4.9l3.7-1.9a2 2 0 0 1 1.8 0l4.2 2.2a2 2 0 0 0 1.8 0l4.5-2.3a1 1 0 0 0 .6-.9V5.3a1 1 0 0 0-1.4-.9l-3.7 1.9a2 2 0 0 1-1.8 0z"/><path d="M15 6.8v14"/><path d="M9 3.2v14"/>'
        };
        return '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="' + c + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + paths[kind] + '</svg>';
    }

    /* ---------------------------------------------------- sidebar link icons */

    var BRAND_ICONS = ['discord', 'youtube', 'x-twitter', 'twitter', 'telegram', 'github', 'gitlab', 'instagram', 'tiktok', 'twitch', 'reddit',
        'facebook', 'patreon', 'paypal', 'steam', 'spotify', 'whatsapp', 'linkedin', 'kickstarter', 'trello', 'stripe', 'bitcoin',
        'cloudflare', 'docker', 'linux', 'windows', 'apple', 'android', 'google', 'microsoft', 'slack', 'threads', 'bluesky', 'mastodon'];
    var LINK_ICONS = ['discord', 'credit-card', 'globe', 'cart-shopping', 'store', 'headset', 'life-ring', 'ticket', 'book', 'book-open', 'circle-question',
        'signal', 'chart-line', 'server', 'cloud', 'shield-halved', 'scale-balanced', 'gavel', 'thumbs-up', 'star', 'heart', 'gift', 'crown', 'gem',
        'trophy', 'users', 'user-plus', 'comments', 'envelope', 'bullhorn', 'newspaper', 'bolt', 'rocket', 'fire', 'map', 'map-location-dot',
        'gamepad', 'cube', 'house', 'link', 'wallet', 'receipt', 'file-invoice-dollar', 'percent', 'tag', 'download', 'code', 'terminal', 'wrench',
        'youtube', 'x-twitter', 'telegram', 'github', 'instagram', 'tiktok', 'twitch', 'reddit', 'facebook', 'patreon', 'paypal', 'steam', 'whatsapp'];
    var LINK_PRESETS = [
        { label: 'Discord', icon: 'discord', url: 'https://discord.gg/', color: '#5865f2' },
        { label: 'Billing', icon: 'credit-card', url: 'https://' },
        { label: 'Website', icon: 'globe', url: 'https://' },
        { label: 'Store', icon: 'cart-shopping', url: 'https://' },
        { label: 'Support', icon: 'headset', url: 'https://' },
        { label: 'Status', icon: 'signal', url: 'https://' },
        { label: 'Docs', icon: 'book', url: 'https://' },
        { label: 'Vote', icon: 'thumbs-up', url: 'https://' },
        { label: 'YouTube', icon: 'youtube', url: 'https://youtube.com/', color: '#ff0033' }
    ];
    function faIcon(name) {
        var brand = BRAND_ICONS.indexOf(name) !== -1;
        return '<i class="' + (brand ? 'fa-brands' : 'fa-solid') + ' fa-' + String(name).replace(/[^a-z0-9-]/g, '') + '" aria-hidden="true"></i>';
    }

    /* ---------------------------------------------- sign in page live preview */

    var previewMode = 'panel';
    var authPage = 'login';
    var lastCss = '';

    function esc(t) {
        return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
    }

    /* 1.68.1: Addons -> Nexora Captcha shows the real captcha page on the right while you change the settings. */
    function wantsCaptchaPreview() {
        return pageMode === 'auto' && state.section === 'addons' && state.addon === 'captcha';
    }
    function wantsAuthPreview() {
        if (pageMode === 'login' || pageMode === 'register') return true;
        if (pageMode !== 'auto') return false;
        return state.section === 'auth' || (state.section === 'addons' && ['google', 'apple', 'microsoft', 'discord', 'github', 'gitlab', 'facebook', 'whmcs', 'turnstile', 'signincaptcha', 'recaptcha'].indexOf(state.addon) !== -1);
    }

    function authInput(label, icon, type, error) {
        var v = state.values;
        return '<div class="nx-ai"><label class="nx-ai-label">' + esc(label) + '</label><div class="nx-ai-box"' + (error ? ' data-error' : '') + '>' +
            (v.auth_input_icons === '1' ? '<i class="fa-solid fa-' + icon + ' nx-fa nx-ai-icon"></i>' : '') +
            '<input type="' + type + '" tabindex="-1">' + (type === 'password' ? '<button type="button" class="nx-ai-eye" tabindex="-1"><i class="fa-solid fa-eye nx-fa"></i></button>' : '') +
            '</div></div>';
    }

    /* 1.68.5: runs inside the sign in preview (same rules as the real page): the video is visible only while YouTube
       plays it, hidden at once otherwise (never a play button), and restarted by itself shortly before the end. */
    var YT_WATCH = function () {
        var O = 'https://www.youtube-nocookie.com', heard = false, frame = null, playing = false, looping = false, showT = 0, bufT = 0;
        var send = function (d) { d.id = 'nx-auth'; d.channel = 'widget'; try { frame.contentWindow.postMessage(JSON.stringify(d), O); } catch (e) { /* gone */ } };
        var cur = function () { return document.querySelector('.nx-auth-video iframe'); };
        var begin = function () { return Number(frame.getAttribute('data-start')) || 0; };
        var play = function () { send({ event: 'command', func: 'playVideo', args: [] }); };
        var restart = function () { send({ event: 'command', func: 'seekTo', args: [begin(), true] }); play(); };
        var on = function () {
            if (showT) return;
            showT = setTimeout(function () { var f = cur(); if (f) f.parentNode.setAttribute('data-ready', ''); }, 350);
        };
        var off = function () {
            clearTimeout(showT); showT = 0; playing = false;
            var f = cur(); if (f) f.parentNode.removeAttribute('data-ready');
        };
        window.addEventListener('message', function (e) {
            frame = cur();
            if (!frame || e.source !== frame.contentWindow || typeof e.data !== 'string') return;
            var m; try { m = JSON.parse(e.data); } catch (x) { return; }
            if (!heard) { heard = true; send({ event: 'command', func: 'addEventListener', args: ['onStateChange'] }); }
            if (m.event !== 'onStateChange' && m.event !== 'infoDelivery') return;
            var i = m.info;
            if (i && typeof i === 'object' && typeof i.currentTime === 'number' && typeof i.duration === 'number' && i.duration > 2) {
                if (i.currentTime >= i.duration - 0.7) { if (!looping) { looping = true; restart(); } }
                else if (i.currentTime < i.duration - 2) { looping = false; }
            }
            var st = typeof i === 'number' ? i : (i && typeof i === 'object' ? i.playerState : undefined);
            if (st === undefined) return;
            if (st === 3) { if (!bufT) bufT = setTimeout(off, 800); return; }
            clearTimeout(bufT); bufT = 0;
            if (st === 1) { playing = true; on(); return; }
            off();
            if (st === 0) restart(); else play();
        });
        var n = 0, t = setInterval(function () { frame = cur(); if (heard || ++n > 60) { clearInterval(t); return; } if (frame) send({ event: 'listening' }); }, 250);
        var k = 0, nudge = setInterval(function () { frame = cur(); if (playing) return; if (++k > 20) { clearInterval(nudge); return; } if (heard && frame) play(); }, 1500);
    };

    /**
     * 1.55.0: "YouTube Video ID" with a live check. Shows the video (picture, title, channel) once
     * YouTube confirms it, or says plainly why the sign in page would stay without video:
     * not a valid link, no such / private video, or embedding turned off by the video's owner.
     */
    function youtubeField(field, value) {
        var card = h('div', { class: 'yt-check', 'data-state': 'empty' });
        var seq = 0, timer = null;
        var paint = function (state, data) {
            data = data || {};
            card.setAttribute('data-state', state);
            card.innerHTML = '';
            var icon = { ok: '&#10003;', blocked: '!', missing: '?', invalid: '?', unknown: 'i', loading: '' }[state];
            var head = {
                ok: 'Video found - embedding allowed',
                blocked: 'Embedding is turned off for this video',
                missing: 'Video not found (deleted or private)',
                invalid: 'Not a YouTube link or video ID',
                unknown: 'Could not ask YouTube from the panel',
                loading: 'Checking the video...'
            }[state];
            var text = {
                ok: data.title ? data.title + (data.author ? ' \u00b7 ' + data.author : '') : '',
                blocked: 'Its owner only allows it on YouTube itself, so the sign in page would show an error instead. Pick another video (music videos are often blocked).',
                missing: 'Check the link. Unlisted videos work, private ones do not.',
                invalid: 'Paste a link like youtube.com/watch?v=..., youtu.be/..., a Shorts link, or the 11 character ID.',
                unknown: 'The panel server cannot reach YouTube right now. The video may still work: save and open the sign in page to see it.',
                loading: ''
            }[state];
            if (data.thumb && (state === 'ok' || state === 'unknown')) {
                card.appendChild(h('img', { class: 'yt-thumb', src: data.thumb, alt: '', loading: 'lazy' }));
            } else {
                card.appendChild(h('span', { class: 'yt-icon', html: state === 'loading' ? '<i class="yt-spin"></i>' : icon }));
            }
            card.appendChild(h('div', { class: 'yt-body' }, h('strong', { text: head }), text ? h('span', { text: text }) : null));
        };
        var check = function (raw) {
            clearTimeout(timer);
            var my = ++seq;
            if (!String(raw || '').trim()) { card.setAttribute('data-state', 'empty'); card.innerHTML = ''; return; }
            if (!youtubeId(raw)) { paint('invalid'); return; }
            paint('loading');
            timer = setTimeout(function () {
                api('/nexora/api/youtube', { value: raw }).then(function (data) {
                    if (my === seq) paint(data.state || 'unknown', data);
                }).catch(function () {
                    if (my === seq) paint('unknown', { thumb: 'https://i.ytimg.com/vi/' + youtubeId(raw) + '/mqdefault.jpg' });
                });
            }, 450);
        };
        var input = h('input', {
            type: 'text', value: value, placeholder: 'youtube.com/watch?v=... or the video ID', spellcheck: 'false',
            oninput: function (e) { set(field.key, e.target.value); check(e.target.value); }
        });
        check(value);
        return fieldWrap(field, h('div', { class: 'yt-field' }, input, card));
    }

    /** YouTube id from an id or a link (same rules as NexoraSettings::youtubeId). */
    function youtubeId(value) {
        value = String(value || '').trim();
        if (/^[A-Za-z0-9_-]{11}$/.test(value)) return value;
        var m = value.match(/(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/|v\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i);
        return m ? m[1] : '';
    }

    function buildAuthDoc(css) {
        var v = state.values;
        var layout = v.auth_layout || 'split', bgMode = v.auth_background || 'image';
        var img = v.login_image || '/nexora/auth-bg.webp';
        var media = layout !== 'minimal' && bgMode !== 'none';
        // Background "YouTube video": the same muted, control-less loop as the real page.
        var ytId = bgMode === 'video' ? youtubeId(v.auth_youtube || '') : '';
        var ytZoom = Math.min(160, Math.max(100, parseInt(v.auth_youtube_zoom, 10) || 115)) / 100;
        var ytStart = Math.min(600, Math.max(0, parseInt(v.auth_youtube_start, 10) || 0));
        // 1.55.1: same as the real page - fades in only when YouTube plays, loops without the end screen,
        // and the CSS crops off YouTube's title, logo and buttons.
        var ytOrigin = encodeURIComponent(location.origin);
        var video = ytId ? '<div class="nx-auth-video" data-mobile style="--nx-auth-zoom:' + ytZoom + '"><iframe src="https://www.youtube-nocookie.com/embed/' + ytId +
            '?autoplay=1&mute=1&loop=1&playlist=' + ytId + '&controls=0&disablekb=1&fs=0&iv_load_policy=3&cc_load_policy=0&modestbranding=1&playsinline=1&rel=0&enablejsapi=1&origin=' + ytOrigin + '&widget_referrer=' + ytOrigin + (ytStart ? '&start=' + ytStart : '') +
            '" allow="autoplay; encrypted-media" referrerpolicy="strict-origin-when-cross-origin" tabindex="-1" title="Background video" data-start="' + ytStart + '"></iframe></div>' : '';
        var ytScript = ytId ? '<script>(' + YT_WATCH + ')();<\/script>' : '';
        var reg = authPage === 'register';
        var title = reg ? (v.auth_register_title || 'Create account') : (v.auth_login_title || 'Sign in');
        var sub = reg ? (v.auth_register_subtitle || '') : (v.auth_login_subtitle || '');
        var social = '';
        var g = v.google_enabled === '1', d = v.discord_enabled === '1', gh = v.github_enabled === '1', wh = v.whmcs_enabled === '1';
        var ap = v.apple_enabled === '1', ms = v.microsoft_enabled === '1', gl = v.gitlab_enabled === '1', fb = v.facebook_enabled === '1';
        var small = function (k) { return LOGOS[k].replace('width="26" height="26"', 'width="18" height="18"').replace(/font-size:2\dpx/, 'font-size:17px'); };
        var orLine = '<div class="nx-auth-or"><span>or</span></div>';
        if (g || d || gh || wh || ap || ms || gl || fb) {
            social = '<div class="nx-social">' +
                (g ? '<a class="nx-social-btn" data-provider="google">' + LOGOS.google.replace('width="26" height="26"', 'width="18" height="18"') + '<span>Continue with Google</span></a>' : '') +
                (ap ? '<a class="nx-social-btn" data-provider="apple">' + small('apple') + '<span>Continue with Apple</span></a>' : '') +
                (ms ? '<a class="nx-social-btn" data-provider="microsoft">' + small('microsoft') + '<span>Continue with Microsoft</span></a>' : '') +
                (d ? '<a class="nx-social-btn" data-provider="discord">' + LOGOS.discord.replace('width="26" height="26"', 'width="19" height="19"') + '<span>Continue with Discord</span></a>' : '') +
                (gh ? '<a class="nx-social-btn" data-provider="github">' + LOGOS.github.replace('width="26" height="26"', 'width="18" height="18"') + '<span>Continue with GitHub</span></a>' : '') +
                (gl ? '<a class="nx-social-btn" data-provider="gitlab">' + small('gitlab') + '<span>Continue with GitLab</span></a>' : '') +
                (fb ? '<a class="nx-social-btn" data-provider="facebook">' + small('facebook') + '<span>Continue with Facebook</span></a>' : '') +
                (wh ? '<a class="nx-social-btn" data-provider="whmcs">' + LOGOS.whmcs.replace('width="26" height="26"', 'width="18" height="18"') + '<span>Continue with ' + esc(v.whmcs_name || 'WHMCS') + '</span></a>' : '') + '</div>';
        }
        var top = v.auth_social_position !== 'bottom';
        // 1.55.0: sign up with names, country and the password strength meter (as set under Sign Up).
        var names = v.register_names || 'required', opt = names === 'optional' ? ' (optional)' : '';
        var countryBox = v.register_country !== '0'
            ? '<div class="nx-ai nx-cs"><label class="nx-ai-label">Country</label><div class="nx-ai-box nx-cs-button"><img class="nx-cs-flag" src="/nexora/flags/rs.svg" alt=""><span class="nx-cs-value">Serbia</span><i class="fa-solid fa-chevron-down nx-fa nx-cs-caret"></i></div>' +
                (v.register_country_lang !== '0' ? '<p class="nx-cs-hint"><img src="/nexora/flags/rs.svg" alt=""><span>Panel language: Srpski \u00b7 you can change it any time</span></p>' : '') + '</div>'
            : '';
        var meter = '<div class="nx-pw" data-score="3" data-ok><div class="nx-pw-head"><div class="nx-pw-bars"><span data-on></span><span data-on></span><span data-on></span><span></span></div>' +
            '<span class="nx-pw-label">Good <i class="fa-solid fa-shield-halved nx-fa nx-pw-shield"></i></span></div><ul class="nx-pw-rules">' +
            '<li data-ok><i class="fa-solid fa-circle-check nx-fa"></i>8+ characters</li><li data-ok><i class="fa-solid fa-circle-check nx-fa"></i>Upper &amp; lower case</li>' +
            '<li data-ok><i class="fa-solid fa-circle-check nx-fa"></i>A number</li><li><i class="fa-solid fa-circle nx-fa"></i>A symbol</li></ul></div>';
        var fields = reg
            ? (names !== 'off' ? '<div class="nx-auth-row">' + authInput('First name' + opt, 'id-card', 'text') + authInput('Last name' + opt, 'id-card', 'text') + '</div>' : '') +
                authInput('Username', 'user', 'text') + authInput('Email', 'envelope', 'email') + countryBox +
                '<div class="nx-auth-pw"><div class="nx-auth-row">' + authInput('Password', 'key', 'password') + authInput('Confirm password', 'lock', 'password') + '</div>' + meter + '</div>'
            : authInput('Username or email', 'at', 'text') + authInput('Password', 'key', 'password');
        var turnstile = v.turnstile_enabled === '1'
            ? '<div class="nx-turnstile"><div style="height:65px;border:1px solid #3a3a3a;background:#232323;display:flex;align-items:center;gap:10px;padding:0 14px;color:#ddd;font:14px system-ui"><span style="width:22px;height:22px;border-radius:50%;background:#16a34a;display:grid;place-items:center;color:#fff;font-size:13px">&#10003;</span>Success!<span style="margin-left:auto;font-size:10px;color:#f38020;font-weight:800;letter-spacing:.05em">CLOUDFLARE</span></div></div>' + (v.turnstile_site_key ? '' : '<p style="margin:-8px 0 0;font-size:11px;color:#f59e0b">Turnstile needs the Site Key and Secret Key (Addons) to show on the real page.</p>')
            : '';
        var credits = [];
        if (v.watermark_pterodactyl === '1') credits.push('<a>Pterodactyl&reg; &copy; 2015 - ' + new Date().getFullYear() + '</a>');
        if (v.watermark_nexora === '1') credits.push('<a class="nx-credits-theme">Nexora Theme v' + esc(E.version || 'dev') + (v.watermark_beta === '1' ? '<span class="nx-credits-beta">BETA</span>' : '') + '</a>');
        var switches = v.auth_switchers === '1' && (v.language_switcher === '1' || v.mode_switcher === '1')
            ? '<div class="nx-auth-switch">' + (v.language_switcher === '1' ? '<button class="nx-tb-pill"><img class="nx-tb-flag" src="https://flagcdn.com/w40/gb.png" alt=""><span>EN</span><i class="fa-solid fa-chevron-down nx-fa nx-tb-caret"></i></button>' : '') + (v.mode_switcher === '1' ? '<button class="nx-tb-icon"><i class="fa-solid fa-sun nx-fa"></i></button>' : '') + '</div>'
            : '';
        var links = reg
            ? '<div class="nx-auth-links"><p>Already have an account? <a>Sign in</a></p></div>'
            : '<div class="nx-auth-links"><a>Forgot your password?</a>' + (v.register_enabled === '1' ? '<p>New here? <a>Create account</a></p>' : '') + '</div>';
        var glowOn = v.auth_glow === '1';
        var nm = function (x, d, lo, hi) { x = parseInt(x, 10); return Math.min(hi, Math.max(lo, isNaN(x) ? d : x)); };
        var glowPos = ['auto', 'left', 'right', 'sides', 'top', 'bottom', 'around', 'behind'].indexOf(v.auth_glow_position) >= 0 ? v.auth_glow_position : 'auto';
        var authVars = '--nx-auth-radius:' + nm(v.auth_radius, 24, 0, 48) + 'px;--nx-auth-gap:' + nm(v.auth_gap, 16, 0, 48) + 'px;--nx-auth-form-w:' + nm(v.auth_form_width, 448, 340, 560) + 'px;' +
            '--nx-auth-glow-size:' + nm(v.auth_glow_size, 75, 30, 150) + ';--nx-auth-glow-op:' + nm(v.auth_glow_strength, 60, 5, 100) + ';' +
            (v.auth_glow_custom === '1' && /^#[0-9a-fA-F]{6}$/.test(v.auth_glow_color || '') ? '--nx-auth-glow:' + v.auth_glow_color + ';' : '') +
            '--nx-auth-logo:' + nm(v.auth_logo_size, 48, 28, 96) + 'px;--nx-auth-title:' + nm(v.auth_title_size, 32, 22, 44) + 'px;--nx-auth-field-r:' + nm(v.auth_field_radius, 14, 0, 26) + 'px;';
        // 1.8.7: image side extras, notice and links - the same as the real page.
        var besideForm = ['center', 'glass', 'banner', 'minimal'].indexOf(layout) === -1;
        var feats = String(v.auth_features || '').split(/\r?\n/).map(function (l) {
            var p = l.split('|'), icon = (p.length > 1 ? p[0] : 'check').trim().toLowerCase(), text = (p.length > 1 ? p.slice(1).join('|') : p[0]).trim();
            return text ? { icon: /^[a-z0-9-]{1,40}$/.test(icon) ? icon : 'check', text: text.slice(0, 80) } : null;
        }).filter(Boolean).slice(0, 4);
        var stats = v.auth_stats === '1' ? [['servers', 'Servers', '1,284'], ['users', 'Users', '3,902'], ['locations', 'Locations', '6']].filter(function (x) { return v['auth_stats_' + x[0]] !== '0'; }) : [];
        var extras = (feats.length ? '<ul class="nx-auth-feats">' + feats.map(function (f) { return '<li><span><i class="fa-solid fa-' + esc(f.icon) + ' nx-fa"></i></span>' + esc(f.text) + '</li>'; }).join('') + '</ul>' : '') +
            (stats.length ? '<div class="nx-auth-stats">' + stats.map(function (x) { return '<div><strong>' + x[2] + '</strong><span>' + x[1] + '</span></div>'; }).join('') + '</div>' : '') +
            (v.auth_quote ? '<figure class="nx-auth-quote"><blockquote>\u201c' + esc(v.auth_quote) + '\u201d</blockquote>' + (v.auth_quote_author ? '<figcaption>' + esc(v.auth_quote_author) + '</figcaption>' : '') + '</figure>' : '');
        var noticeType = ['info', 'success', 'warning', 'danger'].indexOf(v.auth_notice_type) >= 0 ? v.auth_notice_type : 'info';
        var notice = v.auth_notice ? '<div class="nx-auth-notice" data-type="' + noticeType + '"><i class="fa-solid fa-' + (noticeType === 'success' ? 'circle-check' : noticeType === 'info' ? 'circle-info' : 'triangle-exclamation') + ' nx-fa"></i><span>' + esc(v.auth_notice) + '</span></div>' : '';
        var footLinks = String(v.auth_links || '').split(/\r?\n/).map(function (l) { var p = l.split('|'); return p.length > 1 && p[0].trim() ? p[0].trim().slice(0, 40) : ''; }).filter(Boolean).slice(0, 5);
        var footHtml = footLinks.length ? '<nav class="nx-auth-footlinks">' + footLinks.map(function (t) { return '<a>' + esc(t) + '</a>'; }).join('') + '</nav>' : '';
        var html = '<div class="nx-auth" data-layout="' + esc(layout) + '" data-bg="' + esc(bgMode) + '" data-form="' + esc(v.auth_form_style || 'clean') + '"' +
            ' data-input="' + esc(v.auth_input_style || 'soft') + '" data-button="' + esc(v.auth_button_style || 'solid') + '" data-align="' + (v.auth_align === 'center' ? 'center' : 'left') + '"' +
            (glowOn ? ' data-glow="' + glowPos + '"' + (v.auth_glow_animate === '1' ? ' data-glow-anim' : '') + (v.auth_card_glow === '1' ? ' data-cardglow' : '') + (v.auth_button_glow !== '0' ? ' data-btnglow' : '') : '') +
            ' style="' + authVars + '--nx-auth-img:' + (bgMode === 'image' || bgMode === 'video' ? 'url(&quot;' + esc(img) + '&quot;)' : 'none') + ';--nx-auth-overlay:' + (Number(v.auth_overlay || 35) / 100) + ';--nx-auth-blur:' + Number(v.auth_blur || 0) + 'px">' +
            (media ? '<div class="nx-auth-media"><div class="nx-auth-img">' + video + '</div>' + (besideForm && (v.auth_headline || v.auth_tagline || extras) ? '<div class="nx-auth-copy">' + (v.auth_headline ? '<h2>' + esc(v.auth_headline) + '</h2>' : '') + (v.auth_tagline ? '<p>' + esc(v.auth_tagline) + '</p>' : '') + extras + '</div>' : '') + '</div>' : '') +
            switches +
            '<main class="nx-auth-panel"><div class="nx-auth-form"><div class="nx-auth-logo"><img src="' + esc(v.logo_dark || '/nexora/logo.png') + '" alt="" style="height:48px;width:auto"></div>' +
            notice + '<h1 class="nx-auth-title">' + esc(title) + '</h1>' + (sub ? '<p class="nx-auth-sub">' + esc(sub) + '</p>' : '') +
            '<form class="nx-auth-fields" onsubmit="return false">' + (top && social ? social + orLine : '') + fields + turnstile +
            '<button type="button" class="nx-auth-submit">' + (reg ? 'Create account' : 'Sign in') + '</button>' + (!top && social ? orLine + social : '') + links + '</form>' + footHtml + '</div>' +
            '<div class="nx-credits nx-auth-credits">' + (v.copyright ? '<span class="nx-credits-custom">' + esc(v.copyright) + '</span>' : '') + (credits.length ? '<span class="nx-credits-line">' + credits.join('<span class="nx-credits-dot">&middot;</span>') + '</span>' : '') + '</div>' +
            '</main></div>';
        return '<!DOCTYPE html><html class="dark" data-nx-mode="dark"><head><meta charset="utf-8"><base href="' + location.origin + '/">' +
            '<link rel="stylesheet" href="/nexora/fontawesome/all.min.css"><link rel="stylesheet" href="/nexora/nexora.css?v=' + Date.now() + '">' +
            '<style>' + css + ' body{margin:0;background:var(--background);color:var(--foreground);font-family:var(--font-sans),system-ui,-apple-system,"Segoe UI",sans-serif}</style></head><body>' + html + ytScript + '</body></html>';
    }

    function renderAuthPreview() {
        api('/nexora/api/css', { values: state.values }).then(function (data) {
            lastCss = data.css;
            showAuthDoc(buildAuthDoc(lastCss));
        }).catch(function () {
            showAuthDoc(buildAuthDoc(lastCss));
        });
    }

    /**
     * 1.55.0: puts the sign in preview into the frame. While a background video plays and stays the
     * same, the page is updated in place around it, so moving a slider or typing a text no longer
     * restarts the video from zero (before, every change reloaded YouTube and the video seemed broken).
     */
    function showAuthDoc(docHtml) {
        var frame = document.getElementById('frame');
        try {
            var cur = frame.getAttribute('srcdoc') ? frame.contentDocument : null;
            var oldVid = cur && cur.readyState === 'complete' ? cur.querySelector('.nx-auth-video iframe') : null;
            if (oldVid) {
                var next = new DOMParser().parseFromString(docHtml, 'text/html');
                var newVid = next.querySelector('.nx-auth-video iframe');
                if (newVid && newVid.getAttribute('src') === oldVid.getAttribute('src')) {
                    var oldStyle = cur.head.querySelector('style'), newStyle = next.head.querySelector('style');
                    if (oldStyle && newStyle) oldStyle.textContent = newStyle.textContent;
                    copyAttrs(next.documentElement, cur.documentElement);
                    var chain = ['.nx-auth', '.nx-auth-media', '.nx-auth-img', '.nx-auth-video'];
                    for (var i = 0; i < chain.length; i++) {
                        var o = cur.querySelector(chain[i]), n = next.querySelector(chain[i]);
                        if (!o || !n) throw new Error('layout changed');
                        var wasReady = i === chain.length - 1 && o.hasAttribute('data-ready');
                        copyAttrs(n, o);
                        if (wasReady) o.setAttribute('data-ready', '');
                        if (i === chain.length - 1) break;
                        keepChild(o, n, cur.querySelector(chain[i + 1]), next.querySelector(chain[i + 1]), cur);
                    }
                    return;
                }
            }
        } catch (e) { /* fall back to a fresh page below */ }
        frame.srcdoc = docHtml;
    }

    function copyAttrs(from, to) {
        Array.prototype.slice.call(to.attributes).forEach(function (a) { if (!from.hasAttribute(a.name)) to.removeAttribute(a.name); });
        Array.prototype.slice.call(from.attributes).forEach(function (a) { if (to.getAttribute(a.name) !== a.value) to.setAttribute(a.name, a.value); });
    }

    /** Replaces the children of `parent` with those of `source`, but leaves `keep` (the path to the video) where it is. */
    function keepChild(parent, source, keep, sourceKeep, doc) {
        if (!keep || !sourceKeep || keep.parentNode !== parent || sourceKeep.parentNode !== source) throw new Error('layout changed');
        Array.prototype.slice.call(parent.childNodes).forEach(function (c) { if (c !== keep) parent.removeChild(c); });
        var before = true;
        Array.prototype.slice.call(source.childNodes).forEach(function (c) {
            if (c === sourceKeep) { before = false; return; }
            var copy = doc.importNode(c, true);
            if (before) parent.insertBefore(copy, keep); else parent.appendChild(copy);
        });
    }

    function syncPreviewMode() {
        var want = wantsCaptchaPreview() ? 'captcha' : (wantsAuthPreview() ? 'auth' : 'panel');
        var frameEl = document.getElementById('frame');
        var pages = document.getElementById('auth-pages');
        var capPages = document.getElementById('cap-pages');
        if (pages) pages.hidden = want !== 'auth';
        if (capPages) capPages.hidden = want !== 'captcha';
        if (want === previewMode) return;
        previewMode = want;
        if (want === 'auth') {
            renderAuthPreview();
        } else if (want === 'captcha') {
            frameEl.removeAttribute('srcdoc');
            showPreviewBusy();
            frameEl.src = '/nexora-captcha/preview'; // capSend() runs when it has loaded
        } else {
            frameEl.removeAttribute('srcdoc');
            frameEl.src = '/';
        }
    }

    /* =====================================================================
       1.28: easier editor - changed markers, addon hub, preview pages,
       preloader preview, background patterns, quick start, demo mode
       ===================================================================== */

    var pageMode = 'auto';

    /* Field decoration: a dot + "back to default" on changed fields, a lock in the demo. */
    var RESETTABLE = ['toggle', 'color', 'range', 'select', 'choice', 'text', 'textarea'];
    function decorateField(el, f) {
        if (!el || el.nodeType !== 1 || !f || !f.key) return el;
        if (demoLocked(f.key)) {
            el.classList.add('is-locked');
            el.setAttribute('title', 'Not available in the demo');
            el.appendChild(h('span', { class: 'lock-badge', html: svg('lock') + '<span>Demo</span>' }));
            return el;
        }
        if (RESETTABLE.indexOf(f.type) === -1 || !(f.key in E.defaults)) return el;
        var def = String(E.defaults[f.key]);
        var cur = String(state.values[f.key] == null ? '' : state.values[f.key]);
        if (cur === def) return el;
        el.classList.add('is-changed');
        el.appendChild(h('button', {
            type: 'button', class: 'field-reset', title: 'Back to the default', 'aria-label': 'Reset ' + (f.label || f.key) + ' to its default', html: svg('reset'),
            onclick: function (e) { e.preventDefault(); e.stopPropagation(); set(f.key, def); render(); toast((f.label || 'Setting') + ' is back to its default.'); }
        }));
        return el;
    }

    /* Save button: how many settings changed since the last save. */
    function changedCount() {
        var saved;
        try { saved = JSON.parse(history.saved); } catch (e) { return 0; }
        var n = 0;
        Object.keys(state.values).forEach(function (k) {
            if (k === 'custom_presets') return;
            if (String(state.values[k] == null ? '' : state.values[k]) !== String(saved[k] == null ? '' : saved[k])) n++;
        });
        return n + (typeof wsDirty === 'function' && wsDirty() ? 1 : 0);
    }
    function paintSave() {
        var b = document.getElementById('btn-save');
        if (!b || b.disabled) return;
        var n = changedCount();
        b.textContent = n ? 'Save ' + n + ' change' + (n === 1 ? '' : 's') : 'Saved';
        b.classList.toggle('is-clean', n === 0);
    }

    /* ------------------------------------------------------- 1.8.38: Animations (Animation Studio + own rules) */
    /* The animation CSS comes from the server (NexoraMotion.php, inside /nexora/api/css between the nxa markers), so
       the stage on the left shows exactly what the panel will do. The stage is its own little page (iframe), redrawn on
       every change, which also replays the entrance animations. */
    var ANIM = { stage: null, css: '', cfg: null, tab: 'panel' };
    function animCssOf(full) {
        var a = String(full || '').indexOf('/*nxa*/'), b = String(full || '').indexOf('/*nxa-end*/');
        return a === -1 || b === -1 ? '' : full.slice(a, b);
    }
    function animFetch() {
        api('/nexora/api/css', { values: state.values }).then(function (d) { animTake(d); }).catch(function () { /* best effort */ });
    }
    /** Called with every live preview answer (updatePreview) and on the first draw of the studio. */
    function animTake(d) {
        if (!d) return;
        ANIM.css = animCssOf(d.css);
        ANIM.cfg = d.config ? { panel: d.config.motion || null, site: d.config.motionSite || null } : ANIM.cfg;
        animPaint();
    }
    function animStageDoc() {
        var c = function (k, f) { return col(k, f); };
        var bg = c('color_background', '#0b0d14'), card = c('color_card', '#11141d'), pop = c('color_popover', '#171b27'), line = c('color_border', '#232838');
        var fg = c('color_foreground', '#eef1f8'), mu = c('color_muted', '#8b93a7'), pri = c('color_primary', '#4f7cff'), acc = c('color_accent', '#22d3ee');
        var r = Math.max(0, Math.min(24, parseInt(state.values.radius || '10', 10) || 10));
        var site = ANIM.tab === 'site';
        var base = ':root{--background:' + bg + ';--card:' + card + ';--popover:' + pop + ';--border:' + line + ';--foreground:' + fg + ';--muted-foreground:' + mu + ';--primary:' + pri + ';--accent:' + acc + ';--primary-foreground:#fff;--r:' + r + 'px}'
            + '*{box-sizing:border-box}html,body{margin:0;height:100%}body{background:var(--background);color:var(--foreground);font:13px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;overflow:hidden}'
            + '#app{display:grid;grid-template-columns:132px 1fr;height:100%}'
            + '.side{display:flex;flex-direction:column;gap:3px;padding:12px 8px;border-right:1px solid var(--border);background:color-mix(in oklab,var(--card) 70%,var(--background))}'
            + '.side b{display:flex;align-items:center;gap:7px;margin:0 6px 10px;font-size:13px}.side b span{width:18px;height:18px;border-radius:6px;background:var(--primary)}'
            + '.nx-sb-link{display:flex;align-items:center;gap:8px;padding:7px 9px;border-radius:calc(var(--r) - 2px);color:var(--muted-foreground);text-decoration:none;font-size:12px;cursor:pointer}'
            + '.nx-sb-link.on{background:color-mix(in oklab,var(--primary) 16%,transparent);color:var(--foreground)}.nx-sb-link i{width:14px;text-align:center}'
            + '.main{padding:14px;display:flex;flex-direction:column;gap:12px;overflow:hidden}'
            + '.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}'
            + '.nx-btn{display:inline-flex;align-items:center;gap:7px;height:34px;padding:0 13px;border:1px solid var(--border);border-radius:calc(var(--r) - 1px);background:var(--card);color:var(--foreground);font:inherit;font-weight:600;font-size:12px;cursor:pointer}'
            + '.nx-btn-primary{background:var(--primary);border-color:var(--primary);color:#fff}'
            + '.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}'
            + '.nx-box{padding:11px;border:1px solid var(--border);border-radius:var(--r);background:var(--card)}.nx-box small{color:var(--muted-foreground);font-size:10.5px;text-transform:uppercase;letter-spacing:.05em}.nx-box b{display:block;font-size:17px;margin-top:3px}'
            + '.nx-card{display:flex;align-items:center;gap:10px;padding:10px 12px;border:1px solid var(--border);border-radius:var(--r);background:var(--card)}.nx-card .ic{width:30px;height:30px;border-radius:8px;display:grid;place-items:center;background:color-mix(in oklab,var(--primary) 20%,transparent);color:var(--primary)}'
            + '.nx-card .t{flex:1}.nx-card .t small{display:block;color:var(--muted-foreground);font-size:11px}.dot{width:8px;height:8px;border-radius:50%;background:#22c55e}'
            + '.servers{display:grid;gap:7px}'
            + 'input{width:100%;height:34px;padding:0 11px;border:1px solid var(--border);border-radius:calc(var(--r) - 2px);background:var(--background);color:var(--foreground);font:inherit;outline:none}'
            + 'table{width:100%;border-collapse:collapse;font-size:11.5px}td{padding:6px 8px;border-top:1px solid var(--border);color:var(--muted-foreground)}td:first-child{color:var(--foreground)}'
            + '.toasts{position:fixed;right:12px;bottom:12px;display:grid;gap:6px;z-index:5}'
            + '.nx-toast{display:flex;gap:9px;align-items:center;min-width:210px;padding:10px 12px;border:1px solid var(--border);border-left:3px solid var(--primary);border-radius:12px;background:var(--popover);box-shadow:0 14px 30px -14px #000}'
            + '.nx-modal-wrap{position:fixed;inset:0;display:grid;place-items:center;background:rgb(0 0 0 / .55);z-index:6}'
            + '.nx-modal{width:min(280px,90%);padding:16px;border:1px solid var(--border);border-radius:calc(var(--r) + 4px);background:var(--card);box-shadow:0 30px 70px -20px #000}.nx-modal p{color:var(--muted-foreground);margin:6px 0 12px}'
            + '.nx-menu{position:absolute;margin-top:4px;padding:5px;border:1px solid var(--border);border-radius:10px;background:var(--popover);display:grid;min-width:150px;z-index:4}.nx-menu button{all:unset;padding:6px 9px;border-radius:7px;cursor:pointer;font-size:12px}'
            + '.mwrap{position:relative}'
            /* website stage */
            + '.site{height:100%;overflow:hidden;display:flex;flex-direction:column}'
            + '.site nav{display:flex;align-items:center;gap:16px;padding:12px 18px;border-bottom:1px solid var(--border)}.site nav b{margin-right:auto}.eh-links{display:flex;gap:14px}.eh-links a{color:var(--muted-foreground);text-decoration:none;font-size:12px;padding:2px 0;cursor:pointer}'
            + '.eh-hero-text{padding:22px 18px 10px;text-align:center}.eh-hero-text>*{margin:0 auto 8px}.eh-pill{display:inline-block;padding:3px 10px;border:1px solid var(--border);border-radius:99px;font-size:11px;color:var(--muted-foreground)}'
            + '.eh-hero-text h1{font-size:22px;line-height:1.15;max-width:360px}.eh-hero-text h1 span{color:var(--primary)}.eh-hero-text p{color:var(--muted-foreground);max-width:360px}'
            + '.eh-btn{display:inline-flex;align-items:center;gap:7px;height:34px;padding:0 14px;border:1px solid var(--border);border-radius:calc(var(--r) - 1px);background:var(--card);color:var(--foreground);font-weight:600;font-size:12px;text-decoration:none;cursor:pointer}'
            + '.eh-btn-primary{background:var(--primary);border-color:var(--primary);color:#fff}.cta{display:flex;gap:8px;justify-content:center}'
            + '.feats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;padding:6px 18px}.eh-feature{padding:12px;border:1px solid var(--border);border-radius:var(--r);background:var(--card)}.eh-feature i{color:var(--primary)}.eh-feature b{display:block;margin:6px 0 2px}.eh-feature small{color:var(--muted-foreground)}';
        var fa = '<link rel="stylesheet" href="/nexora/fontawesome/all.min.css?v=6.5.1">';
        var panel = '<div id="app"><aside class="side"><b><span></span>' + esc(state.values.site_name || 'Nexora') + '</b>'
            + '<a class="nx-sb-link on"><i class="fa-solid fa-house"></i>Dashboard</a><a class="nx-sb-link"><i class="fa-solid fa-server"></i>Servers</a>'
            + '<a class="nx-sb-link"><i class="fa-solid fa-file-invoice-dollar"></i>Billing</a><a class="nx-sb-link"><i class="fa-solid fa-life-ring"></i>Support</a><a class="nx-sb-link"><i class="fa-solid fa-gear"></i>Account</a></aside>'
            + '<div class="main"><div class="row"><button class="nx-btn nx-btn-primary" data-act="toast"><i class="fa-solid fa-plus"></i>Create server<i class="fa-solid fa-arrow-right"></i></button>'
            + '<button class="nx-btn" data-act="modal"><i class="fa-solid fa-window-maximize"></i>Open window</button>'
            + '<span class="mwrap"><button class="nx-btn" data-act="menu"><i class="fa-solid fa-ellipsis"></i>Menu</button></span></div>'
            + '<div class="cards"><div class="nx-box"><small>CPU</small><b>38%</b></div><div class="nx-box"><small>Memory</small><b>4.2 GB</b></div><div class="nx-box"><small>Players</small><b>27 / 50</b></div></div>'
            + '<div class="servers"><div class="nx-card"><span class="ic"><i class="fa-solid fa-cube"></i></span><span class="t"><b>Survival</b><small>play.example.net</small></span><i class="dot"></i></div>'
            + '<div class="nx-card"><span class="ic"><i class="fa-solid fa-car-side"></i></span><span class="t"><b>Roleplay City</b><small>fivem.example.net</small></span><i class="dot"></i></div></div>'
            + '<input placeholder="Click to see the focus effect…">'
            + '<table><tbody><tr><td>server.properties</td><td>4 KB</td></tr><tr><td>plugins</td><td>12 files</td></tr><tr><td>world</td><td>210 MB</td></tr></tbody></table>'
            + '</div></div><div class="toasts"></div>';
        var siteHtml = '<div class="site"><nav><b>' + esc(state.values.site_name || 'Nexora') + '</b><span class="eh-links"><a>Features</a><a>Games</a><a>Plans</a><a>FAQ</a></span></nav>'
            + '<div class="eh-hero-text"><span class="eh-pill">All-in-One Game Panel</span><h1>Game servers that <span>just work</span></h1><p>Pick a game, choose a plan and play in about a minute.</p>'
            + '<div class="cta"><a class="eh-btn eh-btn-primary">View plans <i class="fa-solid fa-arrow-right"></i></a><a class="eh-btn"><i class="fa-solid fa-terminal"></i> Game panel</a></div></div>'
            + '<div class="feats"><div class="eh-feature"><i class="fa-solid fa-bolt"></i><b>Instant setup</b><small>Online in a minute.</small></div><div class="eh-feature"><i class="fa-solid fa-shield-halved"></i><b>DDoS protection</b><small>Always on.</small></div><div class="eh-feature"><i class="fa-solid fa-headset"></i><b>Real support</b><small>People who play.</small></div></div></div>';
        var cfg = (ANIM.cfg && (site ? ANIM.cfg.site : ANIM.cfg.panel)) || null;
        var script = '<script>window.NexoraMotion=' + JSON.stringify(cfg).replace(/</g, '\\u003c') + ';'
            + 'document.addEventListener("click",function(e){var b=e.target.closest("[data-act]");if(!b)return;var a=b.getAttribute("data-act");'
            + 'if(a==="toast"){var t=document.createElement("div");t.className="nx-toast";t.innerHTML="<i class=\\"fa-solid fa-circle-check\\" style=\\"color:#22c55e\\"></i><span><b>Server created</b><br><small>It is starting now.</small></span>";document.querySelector(".toasts").appendChild(t);setTimeout(function(){t.remove();},2600);}'
            + 'if(a==="modal"){var w=document.createElement("div");w.className="nx-modal-wrap";w.innerHTML="<div class=\\"nx-modal\\"><b>Delete backup?</b><p>This can not be undone.</p><button class=\\"nx-btn nx-btn-primary\\">Got it</button></div>";w.addEventListener("click",function(ev){if(ev.target===w||ev.target.closest(".nx-btn"))w.remove();});document.body.appendChild(w);}'
            + 'if(a==="menu"){var o=document.querySelector(".nx-menu");if(o){o.remove();return;}var m=document.createElement("div");m.className="nx-menu";m.innerHTML="<button>Start</button><button>Restart</button><button>Stop</button>";b.parentNode.appendChild(m);}'
            + '});<\/script><script src="/nexora/motion.js?v=' + Date.now() + '" defer><\/script>';
        return '<!DOCTYPE html><html class="dark"><head><meta charset="utf-8">' + fa + '<style>' + base + '</style><style>' + ANIM.css + '</style></head><body>' + (site ? siteHtml : panel) + script + '</body></html>';
    }
    function animPaint() {
        var f = ANIM.stage;
        if (!f || !f.isConnected) return;
        f.srcdoc = animStageDoc();
    }
    function animPresetOn(p) {
        return Object.keys(p.values).every(function (k) { return String(state.values[k] == null ? '' : state.values[k]) === String(p.values[k]); });
    }
    function animStudio(field) {
        var root = h('div', { class: 'as' });
        var presets = field.presets || {};
        var grid = h('div', { class: 'as-presets' });
        Object.keys(presets).forEach(function (id) {
            var p = presets[id];
            var on = animPresetOn(p);
            var b = h('button', { type: 'button', class: 'as-preset' + (on ? ' on' : ''), 'aria-pressed': on ? 'true' : 'false', 'data-p': id },
                h('span', { class: 'as-preset-art', html: '<i></i><i></i><i></i>' }),
                h('strong', { text: p.name }),
                h('small', { text: p.text }));
            b.addEventListener('click', function () {
                Object.keys(p.values).forEach(function (k) { set(k, p.values[k]); });
                render();
                toast(p.name + ' animations applied. Press Save Changes to publish them.');
            });
            grid.appendChild(b);
        });
        var tabs = h('div', { class: 'as-tabs', role: 'tablist' });
        [['panel', 'Panel', 'gauge-high'], ['site', 'Website', 'globe']].forEach(function (t) {
            var b = h('button', { type: 'button', role: 'tab', class: ANIM.tab === t[0] ? 'on' : '', html: '<i class="fa-solid fa-' + t[2] + '"></i> ' + t[1] });
            b.addEventListener('click', function () { ANIM.tab = t[0]; tabs.querySelectorAll('button').forEach(function (x) { x.className = ''; }); b.className = 'on'; animPaint(); });
            tabs.appendChild(b);
        });
        var frame = h('iframe', { class: 'as-stage', title: 'Animation preview', sandbox: 'allow-scripts allow-same-origin' });
        ANIM.stage = frame;
        var replay = h('button', { type: 'button', class: 'btn small', html: '<i class="fa-solid fa-rotate-right"></i> Replay' });
        replay.addEventListener('click', animPaint);
        root.appendChild(h('div', { class: 'as-head' }, h('strong', { text: 'Animation Studio' }), h('span', { text: 'Pick a style, then fine tune every part below.' })));
        root.appendChild(grid);
        root.appendChild(h('div', { class: 'as-stagebar' }, tabs, replay));
        root.appendChild(h('div', { class: 'as-stagewrap' }, frame));
        root.appendChild(h('p', { class: 'help', text: 'Live stage: hover and click the buttons, cards and links. "Create server" shows a notification, "Open window" a pop-up. The real preview on the right updates too (entrance animations play when a page loads).' }));
        setTimeout(function () { if (ANIM.css || ANIM.cfg) animPaint(); animFetch(); }, 0);
        return root;
    }

    /* ---- your own rules: any element, any animation, on load / scroll / hover / click / loop */
    var ANIM_TEMPLATES = [
        { label: 'Heartbeat on the hero button', selector: '.eh-hero-cta .eh-btn-primary', anim: 'heartbeat', trigger: 'loop', duration: 1800, delay: 0, repeat: 0, icon: 'heart-pulse' },
        { label: 'Plans bounce in on scroll', selector: '.eh-plan', anim: 'bounce', trigger: 'scroll', duration: 700, delay: 0, repeat: 1, icon: 'tags' },
        { label: 'Floating logo', selector: '.nx-brandmark, .eh-brand img', anim: 'float', trigger: 'loop', duration: 3200, delay: 0, repeat: 0, icon: 'feather' },
        { label: 'Jelly when a server is clicked', selector: '.nx-card', anim: 'jello', trigger: 'click', duration: 600, delay: 0, repeat: 1, icon: 'server' },
        { label: 'Spin refresh icons on hover', selector: '.fa-rotate, .fa-arrows-rotate', anim: 'spin', trigger: 'hover', duration: 700, delay: 0, repeat: 1, icon: 'arrows-rotate' },
        { label: 'Glitch on section titles', selector: '.eh-head h2', anim: 'glitch', trigger: 'hover', duration: 400, delay: 0, repeat: 2, icon: 'bolt' }
    ];
    function animRules(field, value) {
        var list;
        try { list = JSON.parse(value || '[]'); } catch (e) { list = []; }
        if (!Array.isArray(list)) list = [];
        var box = h('div', { class: 'ar' });
        var save = function (redraw) { set(field.key, JSON.stringify(list)); if (redraw) draw(); };
        var anims = field.anims || {}, triggers = field.triggers || {};
        var sel = function (opts, cur, onChange) {
            var s = h('select', {});
            Object.keys(opts).forEach(function (k) { var o = h('option', { value: k, text: opts[k] }); if (k === cur) o.selected = true; s.appendChild(o); });
            s.addEventListener('change', function () { onChange(s.value); });
            return s;
        };
        var num = function (cur, min, max, step, onChange) {
            var i = h('input', { type: 'number', min: String(min), max: String(max), step: String(step), value: String(cur) });
            i.addEventListener('input', function () { var v = parseInt(i.value, 10); if (!isNaN(v)) onChange(Math.max(min, Math.min(max, v))); });
            return i;
        };
        function count(selector) {
            try { var doc = document.getElementById('frame').contentDocument; return doc ? doc.querySelectorAll(selector).length : -1; } catch (e) { return -1; }
        }
        function play(r) {
            try {
                var doc = document.getElementById('frame').contentDocument;
                doc.querySelectorAll(r.selector).forEach(function (el) {
                    el.style.animation = 'none'; void el.offsetWidth;
                    el.style.animation = 'nxa-' + r.anim + ' ' + r.duration + 'ms ease ' + (r.delay || 0) + 'ms ' + (r.trigger === 'loop' ? '3' : (r.repeat || 1));
                    setTimeout(function () { el.style.animation = ''; }, (r.duration * (r.trigger === 'loop' ? 3 : (r.repeat || 1))) + (r.delay || 0) + 200);
                });
            } catch (e) { toast('The preview is not ready yet.', true); }
        }
        function draw() {
            box.innerHTML = '';
            list.forEach(function (r, i) {
                var n = count(r.selector || '#__none');
                var info = h('span', { class: 'ar-count' + (r.selector && n === 0 ? ' is-warn' : ''), text: !r.selector ? 'No element yet' : n < 0 ? '' : n === 0 ? 'Not on this page' : n + ' on this page' });
                var input = h('input', { type: 'text', value: r.selector || '', placeholder: '.eh-btn-primary or #my-id', spellcheck: 'false', class: 'ar-sel' });
                input.addEventListener('input', function () { r.selector = input.value; save(false); var c = count(r.selector || '#__none'); info.textContent = !r.selector ? 'No element yet' : c < 0 ? '' : c === 0 ? 'Not on this page' : c + ' on this page'; info.classList.toggle('is-warn', !!r.selector && c === 0); });
                var pick = h('button', { type: 'button', class: 'btn small', html: '<i class="fa-solid fa-crosshairs"></i> Pick', title: 'Click an element in the preview' });
                pick.addEventListener('click', function () { animPick(function (s) { r.selector = s; if (!r.label) r.label = s.slice(0, 40); save(true); }); });
                var onCb = h('input', { type: 'checkbox', role: 'switch', checked: r.on !== false ? 'checked' : false, 'aria-label': 'Rule on' });
                onCb.addEventListener('change', function () { r.on = onCb.checked; save(true); });
                var label = h('input', { type: 'text', value: r.label || '', placeholder: 'Name (only for you)', maxlength: '60', class: 'ar-label' });
                label.addEventListener('input', function () { r.label = label.value; save(false); });
                var card = h('div', { class: 'ar-rule' + (r.on === false ? ' is-off' : '') },
                    h('div', { class: 'ar-top' },
                        h('span', { class: 'ar-n', text: String(i + 1) }), label,
                        h('label', { class: 'addon-switch', title: 'On / off' }, onCb, h('span', { class: 'switch' })),
                        h('button', { type: 'button', class: 'ws-tool', title: 'Play in the preview', html: '<i class="fa-solid fa-play"></i>', onclick: function () { play(r); } }),
                        h('button', { type: 'button', class: 'ws-tool is-danger', title: 'Remove', html: '<i class="fa-solid fa-trash-can"></i>', onclick: function () { list.splice(i, 1); save(true); } })),
                    h('div', { class: 'ar-selrow' }, input, pick), info,
                    h('div', { class: 'ar-grid' },
                        h('label', {}, h('span', { text: 'Animation' }), sel(anims, r.anim || 'rise', function (v) { r.anim = v; save(false); })),
                        h('label', {}, h('span', { text: 'Plays' }), sel(triggers, r.trigger || 'load', function (v) { r.trigger = v; save(true); })),
                        h('label', {}, h('span', { text: 'Duration (ms)' }), num(r.duration || 600, 80, 8000, 50, function (v) { r.duration = v; save(false); })),
                        h('label', {}, h('span', { text: 'Delay (ms)' }), num(r.delay || 0, 0, 8000, 50, function (v) { r.delay = v; save(false); })),
                        r.trigger === 'loop' ? null : h('label', {}, h('span', { text: 'Times (0 = forever)' }), num(r.repeat == null ? 1 : r.repeat, 0, 20, 1, function (v) { r.repeat = v; save(false); }))));
                box.appendChild(card);
            });
            if (!list.length) box.appendChild(h('div', { class: 'links-ed-empty', text: 'No rules yet. Start from an idea below, or add an empty rule and pick an element in the preview.' }));
            var quick = h('div', { class: 'links-ed-quick' });
            ANIM_TEMPLATES.forEach(function (tp) {
                quick.appendChild(h('button', { type: 'button', class: 'links-ed-chip', disabled: list.length >= 40 ? 'disabled' : false, html: '<i class="fa-solid fa-' + tp.icon + '"></i><span>' + esc(tp.label) + '</span>',
                    onclick: function () { var c = JSON.parse(JSON.stringify(tp)); delete c.icon; c.on = true; list.push(c); save(true); } }));
            });
            quick.appendChild(h('button', { type: 'button', class: 'links-ed-chip is-custom', disabled: list.length >= 40 ? 'disabled' : false, html: '<i class="fa-solid fa-plus"></i><span>Empty rule</span>',
                onclick: function () { list.push({ on: true, label: '', selector: '', anim: 'rise', trigger: 'load', duration: 600, delay: 0, repeat: 1 }); save(true); } }));
            box.appendChild(h('div', { class: 'links-ed-add' }, h('span', { class: 'links-ed-add-title', text: 'Add a rule · ' + list.length + ' / 40' }), quick));
        }
        draw();
        return h('div', { class: 'field' }, box, h('p', { class: 'help', text: '"When it appears" plays when the page loads, "When scrolled into view" once the element comes on screen. Tip: the website and the panel share the rules, a selector only works where the element exists.' }));
    }

    /** Lets the admin click an element in the preview; gives back a short, stable CSS selector for it. */
    function animPick(done) {
        var frameEl = document.getElementById('frame');
        var doc;
        try { doc = frameEl.contentDocument; } catch (e) { doc = null; }
        if (!doc || !doc.body) { toast('The preview is not ready yet.', true); return; }
        var box = doc.createElement('div');
        box.setAttribute('style', 'position:fixed;z-index:2147483647;pointer-events:none;border:2px solid #5469ff;background:rgba(84,105,255,.12);border-radius:6px;transition:all .06s;display:none');
        var tag = doc.createElement('div');
        tag.setAttribute('style', 'position:fixed;z-index:2147483647;pointer-events:none;padding:3px 7px;border-radius:6px;background:#5469ff;color:#fff;font:600 11px/1.3 system-ui,sans-serif;display:none;max-width:70vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis');
        doc.body.appendChild(box); doc.body.appendChild(tag);
        var current = null;
        var okClass = function (c) { return /^[A-Za-z][A-Za-z0-9_-]*$/.test(c) && !/^(is-|has-|active$|on$|open$|show$|nxa-)/.test(c); };
        function selectorFor(el) {
            var parts = [], cur = el, depth = 0;
            while (cur && cur.nodeType === 1 && cur !== doc.body && cur !== doc.documentElement && depth < 4) {
                if (cur.id && /^[A-Za-z][A-Za-z0-9_-]*$/.test(cur.id) && !/\d{4,}/.test(cur.id) && cur.id !== 'app') { parts.unshift('#' + cur.id); break; }
                var cls = Array.prototype.filter.call(cur.classList, okClass);
                var good = cls.filter(function (c) { return /^(nx|eh)-/.test(c); });
                var use = (good.length ? good : cls).slice(0, 2);
                parts.unshift(use.length ? (good.length ? '' : cur.tagName.toLowerCase()) + '.' + use.join('.') : cur.tagName.toLowerCase());
                if (good.length) {
                    var s = parts.join(' ');
                    var n = 0; try { n = doc.querySelectorAll(s).length; } catch (e) { n = 999; }
                    if (n > 0 && n <= 40) break;
                }
                cur = cur.parentElement; depth++;
            }
            return parts.join(' ');
        }
        function move(e) {
            var el = e.target;
            if (!el || el === box || el === tag) return;
            // Text and icons inside a button or link: take the button / link itself.
            while (el.parentElement && el.parentElement !== doc.body && !el.id && !Array.prototype.some.call(el.classList, function (c) { return /^(nx|eh)-/.test(c); })
                && /^(SPAN|I|B|EM|STRONG|SMALL|SVG|PATH|USE|G|CIRCLE|RECT)$/.test(String(el.tagName).toUpperCase())) el = el.parentElement;
            current = el;
            var r = el.getBoundingClientRect();
            box.style.display = tag.style.display = 'block';
            box.style.left = r.left + 'px'; box.style.top = r.top + 'px'; box.style.width = r.width + 'px'; box.style.height = r.height + 'px';
            tag.textContent = selectorFor(el);
            tag.style.left = Math.max(4, r.left) + 'px'; tag.style.top = Math.max(4, r.top - 24) + 'px';
        }
        function stop() {
            doc.removeEventListener('mousemove', move, true);
            doc.removeEventListener('click', click, true);
            doc.removeEventListener('keydown', key, true);
            document.removeEventListener('keydown', key, true);
            box.remove(); tag.remove();
            frameEl.parentNode.classList.remove('is-picking');
        }
        function click(e) {
            e.preventDefault(); e.stopPropagation();
            var s = current ? selectorFor(current) : '';
            stop();
            if (s) { done(s); toast('Picked: ' + s); }
        }
        function key(e) { if (e.key === 'Escape') { e.preventDefault(); stop(); toast('Picking cancelled.'); } }
        doc.addEventListener('mousemove', move, true);
        doc.addEventListener('click', click, true);
        doc.addEventListener('keydown', key, true);
        document.addEventListener('keydown', key, true);
        frameEl.parentNode.classList.add('is-picking');
        toast('Click an element in the preview. Esc cancels.');
    }

    /* ------------------------------------------------------- 1.8.39: Billing Module -> Plan Wizard */
    /* A whole price list for a game in one click. The templates come from PlanWizard.php; the plans are built here,
       live (resources, charm prices for every billing period, add-ons, profit and node capacity), and created on the
       server in one go. */
    var PW = { data: null, loading: false, game: 'minecraft', open: false };
    function pwDefaults(key) {
        var d = PW.data, t = d.templates[key], det = d.detected[key] || {};
        return {
            game: key, egg: det.egg || '', tiers: t.tiers || 4, position: 'balanced', naming: 'themed',
            perGb: +(t.price[1] * d.rate).toFixed(pwDec(t)), minPrice: +(t.price[3] * d.rate).toFixed(d.rate >= 20 ? 0 : 2),
            cycles: { quarterly: true, semiannually: false, annually: true }, disc: { quarterly: 5, semiannually: 8, annually: 15 },
            badge: 'Most popular', topBadge: 'Best value', addons: true, software: (det.software || []).length > 1,
            catMode: d.categories.length ? 'new' : 'new', catId: '', replace: false, catName: t.category.name, catTagline: t.category.tagline,
            nodes: [], coupon: false, couponCode: 'LAUNCH' + (key === 'fivem' ? 'RP' : '') + '20', couponPct: 20, couponDays: 30,
            cost: +((t.unit === 'disk' ? 0.008 : 0.45) * d.rate).toFixed(pwDec(t)), extra: '', over: {}
        };
    }
    // 1.8.40: storage plans are priced per GB of disk (cents), game plans per GB of RAM.
    function pwDec(t) { return PW.data.rate >= 20 ? (t.unit === 'disk' ? 1 : 0) : (t.unit === 'disk' ? 3 : 2); }
    function pwGb(g, unit) { return unit === 'disk' ? (g >= 1000 ? +(g / 1000).toFixed(1) + ' TB' : g + ' GB') : (g < 1 ? Math.round(g * 1024) + ' MB' : g + ' GB'); }
    function pwCharm(x) {
        var d = PW.data;
        if (!(x > 0)) return 0;
        if (d.zero || x >= 1000) return Math.max(1, Math.round(x / 100) * 100 - 1);
        if (x >= 100) return Math.max(1, Math.round(x / 10) * 10 - 1);
        var f = Math.floor(x), r = x - f;
        return r <= 0.49 ? f + 0.49 : f + 0.99;
    }
    function pwMoney(v) {
        var d = PW.data, s = { EUR: '€', USD: '$', GBP: '£' }[d.currency];
        var n = d.zero || v >= 1000 || v % 1 === 0 ? Math.round(v).toLocaleString('en-US') : v.toFixed(2);
        return s ? s + n : n + ' ' + d.currency;
    }
    function pwNice(n) {
        if (n <= 0) return 0;
        if (n < 20) return Math.round(n);
        if (n < 100) return Math.round(n / 5) * 5;
        if (n < 500) return Math.round(n / 10) * 10;
        return Math.round(n / 50) * 50;
    }
    /** The plans for the current choices. */
    function pwBuild(W) {
        var d = PW.data, t = d.templates[W.game], L = t.ram, n = Math.min(W.tiers, L.length), out = [];
        var pos = { budget: 0, balanced: 1, premium: 2 }[W.position];
        var cpuF = [0.85, 1, 1.25][pos], diskF = [0.8, 1, 1.5][pos];
        var hi = n >= 3 ? Math.floor((n - 1) / 2) + (n % 2 === 0 ? 1 : 0) : n - 1;
        var roles = t.roles || d.roles;
        var egg = (d.eggs.filter(function (e) { return e.id === +W.egg; })[0]) || { env: [] };
        // RAM steps spread evenly on a log scale (2, 4, 8, 16, 32 GB...), always from the list of the game.
        var steps = [], used = {};
        for (var s2 = 0; s2 < n; s2++) {
            var target = n === 1 ? L[0] : L[0] * Math.pow(L[L.length - 1] / L[0], s2 / (n - 1));
            var best = null;
            L.forEach(function (g) { if (!used[g] && (best === null || Math.abs(Math.log(g / target)) < Math.abs(Math.log(best / target)))) best = g; });
            used[best] = true; steps.push(best);
        }
        steps.sort(function (a, b) { return a - b; });
        var SLOTS = [8, 10, 12, 16, 20, 24, 32, 48, 64, 96, 128, 200, 256, 512, 1024, 2048];
        for (var k = 0; k < n; k++) {
            var o = W.over[k] || {};
            var ram = o.ram != null ? o.ram : steps[k];
            var store = t.unit === 'disk';
            var per = W.perGb * Math.pow(ram / L[0], store ? -0.12 : -0.07);
            var monthly = o.price != null ? o.price : pwCharm(Math.max(W.minPrice, ram * per));
            if (store) {
                // Storage box: "ram" is the disk in GB; a tiny container, no databases, ports or backups.
                var sRel = n === 1 ? 0 : Math.round(k * (roles.length - 1) / (n - 1));
                var sNames = W.naming === 'ram' ? null : (t.names[W.naming] || t.names.classic);
                var sIdx = sNames ? Math.round(k * (sNames.length - 1) / Math.max(1, n - 1)) : 0;
                var sFill = function (x) { return String(x).replace(/\{disk\}/g, pwGb(ram, 'disk')); };
                var sPrices = { monthly: Math.round(monthly * 100) };
                var sMonths = { quarterly: 3, semiannually: 6, annually: 12 };
                Object.keys(sMonths).forEach(function (c) { if (W.cycles[c]) sPrices[c] = Math.round(pwCharm(monthly * sMonths[c] * (1 - (W.disc[c] || 0) / 100)) * 100); });
                var sAddons = { cpu: { enabled: false }, software: { enabled: false, eggs: [] } };
                if (W.addons) sAddons.disk = { enabled: true, step: 51200, max: Math.max(51200, Math.round(ram * 1024)), price: Math.max(1, Math.round(pwCharm(W.perGb * 50 * 0.9) * 100)) };
                out.push({
                    name: o.name != null ? o.name : (sNames ? sNames[sIdx] : t.short + ' ' + pwGb(ram, 'disk')),
                    subtitle: pwGb(ram, 'disk') + ' of storage', description: roles[sRel] + '.',
                    badge: k === hi && W.badge ? W.badge : (k === n - 1 && n >= 4 && W.topBadge ? W.topBadge : ''),
                    highlight: k === hi,
                    features: t.features.map(sFill).concat(String(W.extra || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean).map(sFill)),
                    prices: sPrices,
                    memory: 256, disk: Math.round(ram * 1024), cpu: t.cpu[0], swap: 0, io: 500,
                    databases: 0, backups: 0, allocations: 0, environment: {}, addons: sAddons,
                    _ram: ram, _monthly: monthly, _players: 0
                });
                continue;
            }
            var cpu = Math.min(t.cpu[2] * (pos === 2 ? 1.25 : 1), Math.round((t.cpu[0] + t.cpu[1] * ram) * cpuF / 25) * 25);
            var disk = Math.max(t.disk[1], Math.min(t.disk[2] * diskF, Math.round(t.disk[0] * ram * diskF / 5) * 5));
            var players = t.players[0] > 0 ? pwNice(t.players[0] * ram) : 0;
            if (players && t.players[1] === 'slots') { var sn = SLOTS[0]; SLOTS.forEach(function (x) { if (x <= players) sn = x; }); players = sn; }
            if (t.players_cap) players = Math.min(players, t.players_cap);
            var bots = W.game === 'discord';
            var dbs = bots ? Math.min(3, 1 + Math.floor(ram / 2)) : Math.min(5, 1 + Math.floor(ram / 6));
            var backups = Math.min(12, [1, 2, 3][pos] + Math.floor(ram / [8, 6, 4][pos]));
            var allocs = bots ? 0 : Math.min(4, Math.floor(ram / 8) + (W.game.indexOf('minecraft') !== -1 || W.game === 'modded' ? 1 : 0));
            var rel = n === 1 ? 0 : Math.round(k * (roles.length - 1) / (n - 1));
            var names = W.naming === 'ram' ? null : (t.names[W.naming] || t.names.classic);
            var nameIdx = names ? Math.round(k * (names.length - 1) / Math.max(1, n - 1)) : 0;
            var vars = { players: players, backups: backups, databases: dbs, cpu: (cpu / 100).toString().replace(/\.0+$/, ''), ram: ram };
            if (t.extra && t.extra.mapsize) { var ms = ''; Object.keys(t.extra.mapsize).forEach(function (g) { if (ram >= +g) ms = t.extra.mapsize[g]; }); vars.mapsize = ms || '3000'; }
            var fill = function (s) { return String(s).replace(/\{(\w+)\}/g, function (m, v) { return vars[v] != null ? vars[v] : m; }); };
            var features = t.features.filter(function (f) { return f.indexOf('{players}') === -1 || players > 0; }).map(fill)
                .concat(String(W.extra || '').split('\n').map(function (s) { return s.trim(); }).filter(Boolean).map(fill));
            var prices = { monthly: Math.round(monthly * 100) };
            var months = { quarterly: 3, semiannually: 6, annually: 12 };
            Object.keys(months).forEach(function (c) {
                if (W.cycles[c]) prices[c] = Math.round(pwCharm(monthly * months[c] * (1 - (W.disc[c] || 0) / 100)) * 100);
            });
            var env = {};
            Object.keys(t.env || {}).forEach(function (key) { if ((egg.env || []).indexOf(key) !== -1) env[key] = fill(t.env[key]); });
            var addons = { cpu: { enabled: false } };
            if (W.addons) {
                var gbCents = Math.round(pwCharm(W.perGb * 0.9) * 100);
                addons.memory = { enabled: true, step: bots ? 512 : 1024, max: Math.round(ram * 1024), price: bots ? Math.round(gbCents / 2) : gbCents };
                addons.backups = { enabled: !bots, max: 10, price: Math.round(pwCharm(0.49 * d.rate) * 100) };
                addons.databases = { enabled: true, max: 5, price: Math.round(pwCharm(0.29 * d.rate) * 100) };
                addons.disk = { enabled: true, step: 10240, max: 102400, price: Math.round(pwCharm(0.99 * d.rate) * 100) };
            }
            addons.software = { enabled: !!W.software && (d.detected[W.game].software || []).length > 1, eggs: d.detected[W.game].software || [] };
            out.push({
                name: o.name != null ? o.name : (names ? names[nameIdx] : t.short + ' ' + (ram < 1 ? Math.round(ram * 1024) + ' MB' : ram + ' GB')),
                subtitle: players > 0 ? 'Up to ' + players + ' ' + t.players[1] : roles[rel],
                description: roles[rel] + '.',
                badge: k === hi && W.badge ? W.badge : (k === n - 1 && n >= 4 && W.topBadge ? W.topBadge : ''),
                highlight: k === hi,
                features: features,
                prices: prices,
                memory: Math.round(ram * 1024), disk: Math.round(disk * 1024), cpu: cpu, swap: 0, io: 500,
                databases: dbs, backups: backups, allocations: allocs, environment: env, addons: addons,
                _ram: ram, _monthly: monthly, _players: players
            });
        }
        return out;
    }
    function pwLoad(done) {
        if (PW.data) { done(); return; }
        PW.loading = true;
        fetch('/nexora/api/admin/billing/wizard', { headers: { 'Accept': 'application/json', 'X-Requested-With': 'XMLHttpRequest' }, credentials: 'same-origin' })
            .then(function (r) { return r.json().catch(function () { return {}; }).then(function (x) { if (!r.ok) throw new Error(x.message || ('Request failed (' + r.status + ')')); return x; }); })
            .then(function (x) { PW.data = x; PW.loading = false; done(); })
            .catch(function (e) { PW.loading = false; toast('Plan Wizard: ' + e.message, true); });
    }

    /** 1.8.40: the real logo of a wizard template (bundled / brand / Steam), the Font Awesome icon if it cannot load. */
    function pwLogoFallback(g) {
        return g.logo === 'storage' ? svgIcon('storage', g.accent) : '<i class="fa-solid fa-' + esc(g.icon) + '" style="color:' + esc(g.accent) + '"></i>';
    }
    function pwLogo(g) {
        if (!g.img) return pwLogoFallback(g);
        return '<img src="' + esc(g.img) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.innerHTML=this.parentNode.getAttribute(\'data-fb\')||\'\'">';
    }
    function planWizardField() {
        var games = [['minecraft', 'Minecraft', '/nexora/games/minecraft.png', '#22c55e'], ['fivem', 'FiveM', '/nexora/games/fivem.png', '#f97316'], ['rust', 'Rust', 'https://cdn.cloudflare.steamstatic.com/steam/apps/252490/logo.png', '#ce422b'], ['storage', 'Storage', '', '#38bdf8']];
        var quick = h('div', { class: 'pw-quick' });
        games.forEach(function (g) {
            var art = g[2] ? '<span class="pw-quick-logo' + (g[0] === 'rust' ? ' is-wide' : '') + '"><img src="' + g[2] + '" alt="" loading="lazy" referrerpolicy="no-referrer"></span>' : '<span class="pw-quick-logo">' + svgIcon('storage', g[3]) + '</span>';
            quick.appendChild(h('button', { type: 'button', class: 'pw-quick-btn', style: '--c:' + g[3], html: art + '<span>' + g[1] + '</span>',
                onclick: function () { pwOpen(g[0]); } }));
        });
        return h('div', { class: 'field pw-card' },
            h('div', { class: 'pw-card-head' }, h('span', { class: 'pw-card-ico', html: '<i class="fa-solid fa-wand-magic-sparkles"></i>' }),
                h('div', {}, h('strong', { text: 'Plan Wizard' }), h('span', { text: 'A complete, optimised price list for a game in one click: resources, prices for every period, add-ons, badges and your profit.' }))),
            quick,
            h('button', { type: 'button', class: 'btn primary pw-open', html: '<i class="fa-solid fa-wand-magic-sparkles"></i> Open the Plan Wizard · 15 templates', onclick: function () { pwOpen(null); } }));
    }
    function pwOpen(game) {
        if (DEMO) { toast('The Plan Wizard is not available in the demo.', true); return; }
        pwLoad(function () {
            var W = pwDefaults(game || PW.game);
            PW.game = W.game;
            var wrap = h('div', { class: 'pw-wrap', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Plan Wizard' });
            var side = h('div', { class: 'pw-side' }), main = h('div', { class: 'pw-main' });
            var close = function () { document.removeEventListener('keydown', key, true); wrap.remove(); };
            var key = function (e) { if (e.key === 'Escape' && !wrap.querySelector('.edlg-wrap')) { e.preventDefault(); close(); } };
            document.addEventListener('keydown', key, true);
            wrap.appendChild(h('div', { class: 'pw' },
                h('header', { class: 'pw-top' }, h('span', { class: 'pw-card-ico', html: '<i class="fa-solid fa-wand-magic-sparkles"></i>' }),
                    h('div', {}, h('strong', { text: 'Plan Wizard' }), h('small', { text: 'Pick a game, tune the strategy, check the preview and create everything at once. Prices in ' + PW.data.currency + '.' })),
                    h('button', { type: 'button', class: 'ws-tool', title: 'Close (Esc)', html: '<i class="fa-solid fa-xmark"></i>', onclick: close })),
                h('div', { class: 'pw-body' }, side, main)));
            document.body.appendChild(wrap);
            var redraw = function (all) { if (all) drawSide(); drawMain(); };
            var row = function () { var r = h('div', { class: 'pw-row' }); for (var i = 0; i < arguments.length; i++) if (arguments[i]) r.appendChild(arguments[i]); return r; };
            var lab = function (text, ctl, help) { return h('label', { class: 'pw-f' }, h('span', { text: text }), ctl, help ? h('small', { text: help }) : null); };
            var num = function (val, step, on) { var i = h('input', { type: 'number', step: String(step), min: '0', value: String(val) }); i.addEventListener('input', function () { var v = parseFloat(i.value); if (!isNaN(v)) on(v); }); return i; };
            var seg = function (opts, cur, on) {
                var s = h('div', { class: 'pw-seg' });
                Object.keys(opts).forEach(function (k) {
                    var b = h('button', { type: 'button', class: k === cur ? 'on' : '', text: opts[k] });
                    b.addEventListener('click', function () { s.querySelectorAll('button').forEach(function (x) { x.className = ''; }); b.className = 'on'; on(k); });
                    s.appendChild(b);
                });
                return s;
            };
            var check = function (text, on, cb) {
                var c = h('input', { type: 'checkbox', checked: on ? 'checked' : false });
                c.addEventListener('change', function () { cb(c.checked); });
                return h('label', { class: 'pw-check' }, c, h('span', { text: text }));
            };
            function drawSide() {
                side.innerHTML = '';
                var d = PW.data, t = d.templates[W.game];
                // games
                var grid = h('div', { class: 'pw-games' });
                Object.keys(d.templates).forEach(function (k) {
                    var g = d.templates[k], found = !!(d.detected[k] || {}).egg;
                    var b = h('button', { type: 'button', class: 'pw-game' + (k === W.game ? ' on' : '') + (found ? '' : ' no-egg'), style: '--c:' + g.accent, title: found ? g.name : g.name + ' – no matching egg found, pick one below' },
                        h('span', { class: 'pw-game-logo' + (g.img_wide ? ' is-wide' : ''), 'data-fb': pwLogoFallback(g), html: pwLogo(g) }), h('span', { text: g.short }), found ? null : h('em', { text: 'no egg' }));
                    b.addEventListener('click', function () { var keep = { cycles: W.cycles, disc: W.disc }; var sameUnit = (d.templates[W.game].unit || 'ram') === (d.templates[k].unit || 'ram'); if (sameUnit) keep.cost = W.cost; W = Object.assign(pwDefaults(k), keep); PW.game = k; redraw(true); });
                    grid.appendChild(b);
                });
                side.appendChild(h('section', { class: 'pw-sec' }, h('h4', { text: '1 · Game' }), grid));
                // egg
                var eggSel = h('select', {});
                eggSel.appendChild(h('option', { value: '', text: '— pick the egg —' }));
                d.eggs.forEach(function (e) { var o = h('option', { value: String(e.id), text: e.name + (e.nest ? '  ·  ' + e.nest : '') }); if (+W.egg === e.id) o.selected = true; eggSel.appendChild(o); });
                eggSel.addEventListener('change', function () { W.egg = eggSel.value; drawMain(); });
                side.appendChild(h('section', { class: 'pw-sec' }, h('h4', { text: '2 · Server software' }),
                    lab('Egg used for the servers', eggSel, (d.detected[W.game] || {}).egg ? 'Found automatically. Change it if you use another one.' : 'No matching egg was found: import the egg in Admin → Nests first, or pick one.'),
                    (d.detected[W.game].software || []).length > 1 ? check('Customers pick the software at checkout (' + d.detected[W.game].software.length + ' eggs: ' + d.eggs.filter(function (e) { return d.detected[W.game].software.indexOf(e.id) !== -1; }).map(function (e) { return e.name; }).slice(0, 4).join(', ') + '…)', W.software, function (v) { W.software = v; drawMain(); }) : null));
                // strategy
                side.appendChild(h('section', { class: 'pw-sec' }, h('h4', { text: '3 · Strategy' }),
                    lab('Market position', seg({ budget: 'Budget', balanced: 'Balanced', premium: 'Premium' }, W.position, function (v) {
                        W.position = v; W.perGb = +(t.price[{ budget: 0, balanced: 1, premium: 2 }[v]] * d.rate).toFixed(pwDec(t)); W.over = {}; redraw(true);
                    }), 'Premium: more CPU, disk and backups for a higher price. Budget: lean plans for low prices.'),
                    row(lab('Plans', seg({ 3: '3', 4: '4', 5: '5', 6: '6' }, String(W.tiers), function (v) { W.tiers = +v; W.over = {}; drawMain(); })),
                        lab('Names', seg({ themed: 'Themed', classic: 'Classic', ram: t.unit === 'disk' ? 'Size' : 'RAM' }, W.naming, function (v) { W.naming = v; Object.keys(W.over).forEach(function (k) { delete W.over[k].name; }); drawMain(); }))),
                    row(lab(t.unit === 'disk' ? 'Price per GB of disk / month' : 'Price per GB / month', num(W.perGb, t.unit === 'disk' ? (d.rate >= 20 ? 0.1 : 0.005) : (d.rate >= 20 ? 1 : 0.05), function (v) { W.perGb = v; drawMain(); })),
                        lab('Lowest price', num(W.minPrice, d.rate >= 20 ? 1 : 0.5, function (v) { W.minPrice = v; drawMain(); }))),
                    h('p', { class: 'pw-hint', html: '<i class="fa-solid fa-lightbulb"></i> Bigger plans get a little cheaper per GB, and every price ends on .49 / .99 (charm pricing).' })));
                // periods
                var per = h('div', { class: 'pw-periods' });
                [['quarterly', '3 months'], ['semiannually', '6 months'], ['annually', '12 months']].forEach(function (c) {
                    per.appendChild(h('div', { class: 'pw-period' }, check(c[1], W.cycles[c[0]], function (v) { W.cycles[c[0]] = v; drawMain(); }),
                        h('span', { class: 'pw-pct' }, num(W.disc[c[0]], 1, function (v) { W.disc[c[0]] = Math.max(0, Math.min(60, v)); drawMain(); }), h('em', { text: '% off' }))));
                });
                side.appendChild(h('section', { class: 'pw-sec' }, h('h4', { text: '4 · Billing periods' }), h('p', { class: 'pw-hint', text: 'Monthly is always on. Longer periods with a discount bring money in earlier and keep customers longer.' }), per));
                // extras
                var badge = h('input', { type: 'text', value: W.badge, maxlength: '30' }); badge.addEventListener('input', function () { W.badge = badge.value; drawMain(); });
                var top = h('input', { type: 'text', value: W.topBadge, maxlength: '30' }); top.addEventListener('input', function () { W.topBadge = top.value; drawMain(); });
                var extra = h('textarea', { rows: '3', placeholder: 'One per line, e.g.\nDDoS protection\nFree subdomain' }); extra.value = W.extra;
                extra.addEventListener('input', function () { W.extra = extra.value; drawMain(); });
                side.appendChild(h('section', { class: 'pw-sec' }, h('h4', { text: '5 · Look & extras' }),
                    row(lab('Badge of the recommended plan', badge), lab('Badge of the biggest plan', top)),
                    lab('Extra feature lines for every plan', extra, 'Only what is true for your hosting. {players}, {backups}, {databases} are filled in.'),
                    check('Add-ons at checkout: extra RAM, disk, backups and databases', W.addons, function (v) { W.addons = v; drawMain(); })));
                // where
                var catSel = h('select', {});
                catSel.appendChild(h('option', { value: '', text: '+ New category: ' + W.catName }));
                d.categories.forEach(function (c) { var o = h('option', { value: String(c.id), text: c.name }); if (String(W.catId) === String(c.id)) o.selected = true; catSel.appendChild(o); });
                catSel.addEventListener('change', function () { W.catId = catSel.value; drawSide(); });
                var cn = h('input', { type: 'text', value: W.catName, maxlength: '80' }); cn.addEventListener('input', function () { W.catName = cn.value; });
                var ct = h('input', { type: 'text', value: W.catTagline, maxlength: '120' }); ct.addEventListener('input', function () { W.catTagline = ct.value; });
                var nodeBox = h('div', { class: 'pw-nodes' });
                d.nodes.forEach(function (nd) {
                    var on = W.nodes.indexOf(nd.id) !== -1;
                    var b = h('button', { type: 'button', class: 'pill' + (on ? ' active' : ''), title: nd.location + ' · ' + Math.round(nd.memory / 1024) + ' GB RAM' }, h('i', { class: 'fa-solid fa-server' }), h('span', { text: nd.name }));
                    b.addEventListener('click', function () { var at = W.nodes.indexOf(nd.id); if (at === -1) W.nodes.push(nd.id); else W.nodes.splice(at, 1); b.classList.toggle('active'); drawMain(); });
                    nodeBox.appendChild(b);
                });
                side.appendChild(h('section', { class: 'pw-sec' }, h('h4', { text: '6 · Where' }),
                    lab('Category', catSel),
                    W.catId ? check('Replace the plans of this category (plans with customers are only hidden)', W.replace, function (v) { W.replace = v; }) : row(lab('Name', cn), lab('Tagline', ct)),
                    lab('Nodes', d.nodes.length ? nodeBox : h('small', { text: 'No nodes yet.' }), 'None picked: every node.')));
                // launch
                var code = h('input', { type: 'text', value: W.couponCode, maxlength: '40' }); code.addEventListener('input', function () { W.couponCode = code.value.replace(/[^A-Za-z0-9_-]/g, '').toUpperCase(); });
                side.appendChild(h('section', { class: 'pw-sec' }, h('h4', { text: '7 · Launch (optional)' }),
                    check('Create a launch coupon for these plans', W.coupon, function (v) { W.coupon = v; drawSide(); }),
                    W.coupon ? row(lab('Code', code), lab('% off first payment', num(W.couponPct, 1, function (v) { W.couponPct = Math.max(1, Math.min(90, Math.round(v))); })), lab('Valid days', num(W.couponDays, 1, function (v) { W.couponDays = Math.max(1, Math.min(365, Math.round(v))); }))) : null));
            }
            function drawMain() {
                main.innerHTML = '';
                var d = PW.data, t = d.templates[W.game], plans = pwBuild(W);
                var ramList = t.ram;
                var cards = h('div', { class: 'pw-cards', style: '--n:' + plans.length });
                plans.forEach(function (p, k) {
                    var name = h('input', { type: 'text', class: 'pw-name', value: p.name, maxlength: '80', 'aria-label': 'Plan name' });
                    name.addEventListener('change', function () { (W.over[k] = W.over[k] || {}).name = name.value; });
                    var ram = h('select', { class: 'pw-ram', 'aria-label': 'Memory' });
                    ramList.concat(ramList.indexOf(p._ram) === -1 ? [p._ram] : []).forEach(function (g) { var o = h('option', { value: String(g), text: pwGb(g, t.unit) + (t.unit === 'disk' ? ' storage' : ' RAM') }); if (g === p._ram) o.selected = true; ram.appendChild(o); });
                    ram.addEventListener('change', function () { var o = W.over[k] = W.over[k] || {}; o.ram = parseFloat(ram.value); delete o.price; drawMain(); });
                    var price = h('input', { type: 'number', class: 'pw-price', step: d.rate >= 20 ? '1' : '0.01', value: String(p._monthly), 'aria-label': 'Monthly price' });
                    price.addEventListener('change', function () { var v = parseFloat(price.value); if (!isNaN(v) && v > 0) { (W.over[k] = W.over[k] || {}).price = v; drawMain(); } });
                    var costM = p._ram * W.cost, margin = p._monthly > 0 ? Math.round((p._monthly - costM) / p._monthly * 100) : 0;
                    var periods = h('div', { class: 'pw-pp' });
                    [['quarterly', '3 mo'], ['semiannually', '6 mo'], ['annually', '12 mo']].forEach(function (c) { if (p.prices[c[0]]) periods.appendChild(h('span', { text: c[1] + ' ' + pwMoney(p.prices[c[0]] / 100) })); });
                    var feats = h('ul', { class: 'pw-feats' });
                    p.features.slice(0, 6).forEach(function (f) { feats.appendChild(h('li', { html: '<i class="fa-solid fa-check"></i>' }, f)); });
                    cards.appendChild(h('article', { class: 'pw-plan' + (p.highlight ? ' is-hi' : ''), style: '--c:' + t.accent },
                        p.badge ? h('span', { class: 'pw-badge', text: p.badge }) : null,
                        name, h('small', { class: 'pw-sub', text: p.subtitle }),
                        h('div', { class: 'pw-pricebox' }, price, h('em', { text: d.currency + ' / mo' })),
                        periods,
                        h('div', { class: 'pw-specs' },
                            ram,
                            t.unit === 'disk' ? h('span', { html: '<i class="fa-solid fa-plug"></i> SFTP + web uploader' }) : h('span', { html: '<i class="fa-solid fa-microchip"></i> ' + (p.cpu / 100) + ' vCore' + (p.cpu === 100 ? '' : 's') }),
                            t.unit === 'disk' ? h('span', { html: '<i class="fa-solid fa-share-nodes"></i> Share links' }) : h('span', { html: '<i class="fa-solid fa-hard-drive"></i> ' + Math.round(p.disk / 1024) + ' GB NVMe' }),
                            t.unit === 'disk' ? null : h('span', { html: '<i class="fa-solid fa-database"></i> ' + p.databases + ' DB · ' + p.backups + ' backups' + (p.allocations ? ' · +' + p.allocations + ' ports' : '') })),
                        feats,
                        h('div', { class: 'pw-margin ' + (margin >= 50 ? 'is-good' : margin >= 25 ? 'is-ok' : 'is-bad'), title: 'Your cost ' + pwMoney(costM) + ' / month' }, h('span', { text: 'Margin' }), h('b', { text: margin + '%' }))));
                });
                // capacity and profit
                var nodes = W.nodes.length ? d.nodes.filter(function (n) { return W.nodes.indexOf(n.id) !== -1; }) : d.nodes;
                var byDisk = t.unit === 'disk';
                var free = nodes.reduce(function (s, n) { return s + (byDisk ? Math.max(0, n.disk - (n.used_disk || 0)) : Math.max(0, n.memory * (1 + Math.max(0, n.over) / 100) - n.used)); }, 0) / 1024;
                var mid = plans[Math.floor((plans.length - 1) / 2)] || plans[0];
                var fits = mid ? Math.floor(free / mid._ram) : 0;
                var avg = plans.reduce(function (s, p) { return s + p._monthly; }, 0) / Math.max(1, plans.length);
                var avgRam = plans.reduce(function (s, p) { return s + p._ram; }, 0) / Math.max(1, plans.length);
                var full = free > 0 ? free / avgRam * avg : 0;
                var cost = h('input', { type: 'number', step: byDisk ? (d.rate >= 20 ? '0.1' : '0.001') : (d.rate >= 20 ? '1' : '0.05'), value: String(W.cost) });
                cost.addEventListener('change', function () { var v = parseFloat(cost.value); if (!isNaN(v) && v >= 0) { W.cost = v; drawMain(); } });
                var biggest = plans.length ? plans[plans.length - 1]._ram : 0, maxNode = nodes.reduce(function (m, n) { return Math.max(m, (byDisk ? n.disk : n.memory) / 1024); }, 0);
                var warn = [];
                if (!W.egg) warn.push('Pick the egg (step 2).');
                if (maxNode && biggest > maxNode) warn.push('The biggest plan (' + pwGb(biggest, t.unit) + ') is larger than your biggest node (' + Math.round(maxNode) + ' GB' + (byDisk ? ' disk' : '') + ').');
                if (t.note) warn.push(t.note);
                main.appendChild(h('div', { class: 'pw-head' },
                    h('div', {}, h('h3', { text: t.category.name }), h('p', { text: plans.length + ' plans · ' + W.position + ' · monthly' + Object.keys(W.cycles).filter(function (c) { return W.cycles[c]; }).map(function (c) { return ', ' + { quarterly: '3', semiannually: '6', annually: '12' }[c] + ' months'; }).join('') })),
                    h('button', { type: 'button', class: 'btn small', html: '<i class="fa-solid fa-rotate-left"></i> Reset edits', onclick: function () { W.over = {}; drawMain(); } })));
                main.appendChild(cards);
                main.appendChild(h('div', { class: 'pw-stats' },
                    h('div', { class: 'pw-stat' }, h('small', { text: byDisk ? 'Your cost per GB of disk / month' : 'Your cost per GB / month' }), h('div', { class: 'pw-cost' }, cost, h('em', { text: d.currency }))),
                    h('div', { class: 'pw-stat' }, h('small', { text: (byDisk ? 'Free disk on ' : 'Free RAM on ') + (W.nodes.length ? 'the picked' : 'all') + ' nodes' }), h('b', { text: free ? Math.round(free) + ' GB' : '—' })),
                    h('div', { class: 'pw-stat' }, h('small', { text: 'Fits about' }), h('b', { text: mid ? fits + ' × ' + mid.name : '—' })),
                    h('div', { class: 'pw-stat' }, h('small', { text: 'Revenue when full' }), h('b', { text: full ? pwMoney(full) + ' / mo' : '—' }))));
                if (warn.length) { var wb = h('div', { class: 'pw-warn' }); warn.forEach(function (w) { wb.appendChild(h('p', { html: '<i class="fa-solid fa-triangle-exclamation"></i> ' }, w)); }); main.appendChild(wb); }
                var go = h('button', { type: 'button', class: 'btn primary pw-go', disabled: !W.egg ? 'disabled' : false, html: '<i class="fa-solid fa-wand-magic-sparkles"></i> Create ' + plans.length + ' plans' + (W.catId ? '' : ' + category') + (W.coupon ? ' + coupon' : '') });
                go.addEventListener('click', function () {
                    go.disabled = true; go.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Creating…';
                    var body = {
                        category: W.catId ? { id: +W.catId } : { name: W.catName, tagline: W.catTagline, description: t.category.description, icon: t.icon, accent: t.accent },
                        egg_id: +W.egg, nodes: W.nodes, replace: !!(W.catId && W.replace),
                        plans: plans.map(function (p) { var c = {}; Object.keys(p).forEach(function (k) { if (k.charAt(0) !== '_') c[k] = p[k]; }); return c; }),
                        coupon: W.coupon ? { code: W.couponCode, percent: W.couponPct, days: W.couponDays } : null
                    };
                    api('/nexora/api/admin/billing/wizard', body).then(function (r) {
                        PW.data = null; // categories changed
                        main.innerHTML = '';
                        main.appendChild(h('div', { class: 'pw-done' },
                            h('span', { class: 'pw-done-ico', html: '<i class="fa-solid fa-check"></i>' }),
                            h('h3', { text: r.created + ' plans created' }),
                            h('p', { text: 'They are live in Billing → Games and on the website.' + (r.coupon ? ' Coupon ' + r.coupon + ' is active.' : '') + ' Fine tune them any time in Admin → Billing Module.' }),
                            h('div', { class: 'pw-done-actions' },
                                h('a', { class: 'btn', href: '/?billing=games&cat=' + r.category, target: '_blank', rel: 'noopener', html: '<i class="fa-solid fa-store"></i> See them in the panel' }),
                                state.values.home_enabled === '1' ? h('a', { class: 'btn', href: '/home#plans', target: '_blank', rel: 'noopener', html: '<i class="fa-solid fa-globe"></i> See them on the website' }) : null,
                                h('button', { type: 'button', class: 'btn primary', text: 'Done', onclick: close }))));
                        toast(r.created + ' plans created.');
                    }).catch(function (e) { toast(e.message, true); go.disabled = false; go.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles"></i> Try again'; });
                });
                main.appendChild(h('div', { class: 'pw-foot' }, h('p', { text: 'Click a name, the RAM or the price on a card to change that plan. Nothing is created until you press the button.' }), go));
            }
            redraw(true);
        });
    }

    /* ------------------------------------------------------- 1.8.38: Help Center (inside the Theme Editor) */
    /* Guides written for the theme, plus one guide per section and per addon built from the settings themselves
       (their steps, every setting with its help text), so the Help Center always matches the installed version. */
    var HC = { q: '', cat: 'start', open: null };
    var HC_CATS = [
        ['start', 'Getting Started', 'rocket'], ['editor', 'Theme Editor', 'sliders'], ['website', 'Website & Home Page', 'globe'],
        ['motion', 'Animations', 'wand-magic-sparkles'], ['addons', 'Addons', 'puzzle-piece'], ['trouble', 'Troubleshooting', 'screwdriver-wrench'],
        ['keys', 'Shortcuts & Commands', 'keyboard']
    ];
    var HC_GUIDES = [
        { id: 'welcome', cat: 'start', icon: 'hand-sparkles', title: 'Welcome to the Theme Editor', summary: 'How the editor is laid out and how changes reach your panel.', blocks: [
            { p: 'The editor has three parts: the rail on the far left (sections), the settings in the middle and a live preview of your panel on the right.' },
            { list: ['Every change shows in the preview right away, but only you see it.', 'Save Changes (bottom) publishes everything at once for all users.', 'Undo / Redo (Ctrl+Z, Ctrl+Shift+Z) walk through every change of this visit.', 'Search ( / ) finds any of the 300+ settings by name or help text.'] },
            { tip: 'Use the Desktop / Tablet / Mobile buttons above the preview to check every screen size before you save.' }
        ] },
        { id: 'first-steps', cat: 'start', icon: 'list-check', title: 'Your first 10 minutes', summary: 'The quickest path to a panel that looks like your brand.', blocks: [
            { steps: ['Brand: upload your logo (dark and light mode) and a favicon, set the Site Name.', 'Brand Studio: pick a Look or generate a brand kit from your logo colours.', 'Sign in: choose a layout and a background for the sign in page.', 'Layout and Dashboard: pick the server card style and what the dashboard shows.', 'Addons: switch on the Billing Module and the All-in-One Website if you sell servers.', 'Animations: pick a style (Subtle is a safe start).', 'Save Changes.'] },
            { go: { section: 'brand', label: 'Open Brand' } }
        ] },
        { id: 'save-publish', cat: 'start', icon: 'floppy-disk', title: 'Saving, presets and backups', summary: 'Publish, undo, export your design and move it to another panel.', blocks: [
            { p: 'Nothing is public until you press Save Changes. Leaving the editor with unsaved changes asks you first.' },
            { list: ['Export (arrow down icon): download a preset (look only), a full backup (every setting) or copy a share code.', 'Import (arrow up icon): load a preset, a backup or a share code. You see it in the preview before you save.', 'Brand Studio → My Presets: keep your own looks and switch between them with one click.', 'Reset (red icon): every setting back to the default. Export a backup first.'] },
            { tip: 'Before a big redesign, export a full backup. Importing it brings back every setting exactly.' }
        ] },
        { id: 'update', cat: 'start', icon: 'cloud-arrow-down', title: 'Updating the theme', summary: 'Install a new version without losing your settings.', blocks: [
            { steps: ['Download the newest Nexora zip from your library on pteromarket.com.', 'Upload it to your panel folder (for example /var/www/pterodactyl).', 'Run: nexora update (or nexora update --zip /path/to/nexora.zip).', 'Open the Theme Editor: new settings start on their defaults, everything you set stays.'] },
            { list: ['nexora status: license, domain and installed version.', 'nexora log: the latest install / update log, if something went wrong.'] }
        ] },
        { id: 'editor-tour', cat: 'editor', icon: 'compass', title: 'Finding any setting', summary: 'Search, jump chips, folding cards and the preview page picker.', blocks: [
            { list: ['Press / anywhere to search every setting of every section and addon.', 'Long sections have "jump to" chips on top; click a chip to scroll to that card.', 'Click a card title to fold it. Fold all / Unfold all is on the chip bar.', 'A small "x changed" badge on a card shows how many of its settings differ from the defaults.', 'The preview follows the section: Website opens /home, Server opens a server page, Errors shows an error page.'] }
        ] },
        { id: 'ai-designer', cat: 'editor', icon: 'wand-magic', title: 'AI Designer', summary: 'Restyle the panel by talking to it, in your own language.', blocks: [
            { p: 'The AI Designer is built into the theme (no API key). Tell it what you want: "make it red and sharp", "use the Rust look", "hide the stats on the dashboard".' },
            { list: ['It changes settings and can add custom CSS.', 'Everything it does is a normal unsaved change: check the preview, undo it, or save it.', 'It learns which styles you keep and suggests in that direction.'] },
            { go: { section: 'ai', label: 'Open AI Designer' } }
        ] },
        { id: 'website-start', cat: 'website', icon: 'globe', title: 'Set up the website (/home)', summary: 'A full hosting website with plans, games, reviews and FAQ, served by the panel itself.', blocks: [
            { steps: ['Addons → Billing Module: switch it on and add categories (games) and plans in Admin → Billing Module.', 'Addons → All-in-One Website: switch it on and save.', 'A new "Home Page" section appears in the rail: Design, Hero, Sections, Content, Menu and Presets.', 'Start with Presets: one click gives the whole site the look of a serious hosting company. Then change texts and images.', 'Pages, legal pages (Terms, Privacy), redirects and reviews: Admin → Manage Website.'] },
            { tip: 'Guests who open your panel address land on /home; signed in users still go to their dashboard.' },
            { go: { section: 'addons', addon: 'website', label: 'Open the Website addon' } }
        ] },
        { id: 'website-presets', cat: 'website', icon: 'swatchbook', title: 'Website presets', summary: 'Complete website designs in one click, from compact budget hosting to premium enterprise.', blocks: [
            { p: 'Home Page → Presets changes the design, hero, order of the sections, the new sections (steps, hardware, panel showcase, support...) and their texts together.' },
            { list: ['"Keep my texts" (on by default) only changes the look and the order: your own titles and texts stay.', 'Every preset can be changed afterwards: it is only a starting point.', 'Nothing is published until you press Save Changes.'] }
        ] },
        { id: 'website-sections', cat: 'website', icon: 'layer-group', title: 'Sections, layouts and backgrounds', summary: 'Turn sections on, change their order, their layout and their background.', blocks: [
            { list: ['Sections tab: switch a section on or off and move it up or down. Click its name to see it in the preview.', 'Every section has its own layout (for example Features: Bento, Grid, List or Icons), its own small label above the title and a background (Plain, Soft, Accent, Image).', 'New sections: Stats band, How it works, Hardware, Panel showcase, Partners, Video, Support, Promo with countdown, Comparison, Text & image and Help Center.'] }
        ] },
        { id: 'plan-wizard', cat: 'start', icon: 'wand-magic-sparkles', title: 'Plan Wizard: all plans in one click', summary: 'A complete, optimised price list for Minecraft, FiveM, Rust and 11 more games.', blocks: [
            { steps: ['Addons → Billing Module: switch it on, then press Open the Plan Wizard (or one of the game buttons).', 'Pick the game. The matching egg is found for you; change it if you use another one.', 'Choose the strategy: Budget, Balanced or Premium, how many plans, the names and the price per GB.', 'Pick the billing periods and their discounts, the badges, the add-ons and the nodes.', 'Check the preview: click a name, the RAM or the price on a card to change it. The margin of every plan and the space on your nodes are shown live.', 'Create. The category, the plans (and a launch coupon if you want) are live right away.'] },
            { tip: 'Enter what one GB of RAM costs you per month: the wizard shows the margin of every plan and what your nodes earn when they are full.' },
            { go: { section: 'addons', addon: 'billingmodule', label: 'Open the Billing Module' } }
        ] },
        { id: 'finder', cat: 'website', icon: 'wand-magic-sparkles', title: 'Plan Finder and Ping Test', summary: 'Two things most hosting sites do not have.', blocks: [
            { p: 'Plan Finder (Home Page → Sections): visitors answer three questions - game, players, mods - and get the right plan with an Order button, plus one size bigger for growth.' },
            { p: 'Ping Test (Home Page → Content → Locations): a "Test my ping" button times every location from the visitor\'s own browser and marks the fastest one.' }
        ] },
        { id: 'knowledge-base', cat: 'website', icon: 'book-open', title: 'Help Center for your customers', summary: 'A public knowledge base on /home/help with categories, articles and search.', blocks: [
            { steps: ['Addons → Help Center: switch it on.', 'Write categories and articles right there (Markdown: **bold**, lists, links, code).', 'Save. The Help Center is on /home/help (and /help). Mark articles as "popular" to show them first.', 'Optional: add the Help Center section to the home page, and a link to the menu.'] },
            { go: { section: 'addons', addon: 'helpcenter', label: 'Open the Help Center addon' } }
        ] },
        { id: 'motion-start', cat: 'motion', icon: 'wand-magic-sparkles', title: 'Animations in 1 minute', summary: 'Pick a style, fine tune every part, add your own rules.', blocks: [
            { steps: ['Open Motion (Animations) in the rail.', 'Pick a style in the Animation Studio: Subtle, Smooth, Snappy, Playful, Esports, Premium or Still.', 'Play with the live stage: hover and click buttons, cards and links. Switch between Panel and Website.', 'Fine tune any part below: buttons, cards, server cards, navigation, pages, pop-ups, notifications, inputs, table rows, hero.', 'Save Changes.'] },
            { tip: '"Theme default" everywhere = the theme exactly as it ships. Respect "Reduce Motion" keeps the panel still for people who turned motion off in their system.' },
            { go: { section: 'animations', label: 'Open Animations' } }
        ] },
        { id: 'motion-rules', cat: 'motion', icon: 'crosshairs', title: 'Animate any element (own rules)', summary: 'Pick an element in the preview and give it any animation.', blocks: [
            { steps: ['Animations → Your Own Rules → Empty rule (or start from an idea).', 'Click Pick, then click the element in the preview on the right. The selector is filled in for you.', 'Choose the animation (24 of them) and when it plays: when it appears, when scrolled into view, on hover, on click, or always.', 'Press the play icon to test it right in the preview.'] },
            { list: ['The count under the selector tells you how many elements of the current page match.', 'Advanced: type any CSS selector yourself, for example .eh-plan.is-featured or #my-banner.'] }
        ] },
        { id: 'motion-fx', cat: 'motion', icon: 'snowflake', title: 'Background effects for events', summary: 'Snow for winter, embers for a launch, confetti for a birthday.', blocks: [
            { p: 'Animations → Background Effects: snow, embers, twinkling stars, bubbles, confetti or autumn leaves, on the website, the panel or both. The effect sits on top of the page but never blocks clicks, and pauses while the tab is hidden.' }
        ] },
        { id: 'trouble-preview', cat: 'trouble', icon: 'eye-slash', title: 'The preview does not change', summary: 'Changes do not show, or the preview stays white.', blocks: [
            { list: ['Press the reload icon above the preview.', 'Entrance animations only play when a page loads: reload the preview or use Replay in the Animation Studio.', 'An addon page shows only while the addon is on (and saved for some addons).', 'Browser extensions that block scripts (ad blockers on strict settings) can stop the preview: allow your panel domain.'] }
        ] },
        { id: 'trouble-500', cat: 'trouble', icon: 'triangle-exclamation', title: 'Error 500 or a blank page after an update', summary: 'What to check first.', blocks: [
            { steps: ['Run nexora log and look at the last lines.', 'Clear the caches: php artisan optimize:clear (in the panel folder).', 'Check the panel log: storage/logs/laravel-<date>.log.', 'Still stuck? Open a ticket on pteromarket.com with the log lines.'] }
        ] },
        { id: 'trouble-mail', cat: 'trouble', icon: 'envelope-circle-check', title: 'E-mails do not arrive', summary: 'Sign up confirmation, invoices and notifications.', blocks: [
            { list: ['Admin → Settings → Mail: the panel must be able to send mail (SMTP or another driver).', 'Send a test mail from that page.', 'Check spam folders, and set SPF / DKIM for your sending domain.'] }
        ] },
        { id: 'trouble-speed', cat: 'trouble', icon: 'gauge-high', title: 'Make the panel faster', summary: 'Server settings that make every page load quicker.', blocks: [
            { list: ['Turn on gzip or brotli for .css and .js in your web server (Nginx: gzip on; gzip_types text/css application/javascript;).', 'Cache the theme files for a long time: they get a new address on every update (?v=...), so a long cache never shows old files. Nginx: location /nexora/ { expires 30d; }', 'Use Redis for the cache and sessions (Pterodactyl supports it out of the box).', 'Animations: Still Mode turns off all motion for very slow computers.'] }
        ] },
        { id: 'keys', cat: 'keys', icon: 'keyboard', title: 'Keyboard shortcuts', summary: 'Work faster in the editor.', blocks: [
            { list: ['/  search every setting', 'Ctrl + S  save changes', 'Ctrl + Z  undo', 'Ctrl + Shift + Z  redo', 'Esc  close a dialog, cancel picking an element'] }
        ] },
        { id: 'cli', cat: 'keys', icon: 'terminal', title: 'Server commands', summary: 'The nexora command on your panel server.', blocks: [
            { list: ['nexora update [--zip FILE]  update the theme', 'nexora status  license, domain and installed version', 'nexora version  installed version', 'nexora log  latest install / update log', 'nexora bot status | restart | logs  the Discord bot addon', 'nexora deactivate  release this domain so the license can be used on another panel'] }
        ] }
    ];
    /** One guide per addon and per section, built from the schema (always matches this version). */
    function hcBuilt() {
        var out = [];
        (E.sections || []).forEach(function (s) {
            if (s.id === 'help') return;
            if (s.addons && s.addons.length) {
                s.addons.forEach(function (a) {
                    var steps = [], settings = [];
                    (a.fields || []).forEach(function (f) {
                        if (f.type === 'steps' && f.items) steps = steps.concat(f.items);
                        else if (f.key && f.label && !f.hidden) settings.push(f.label + (f.help ? ': ' + f.help : ''));
                    });
                    var blocks = [{ p: a.text || '' }];
                    if (steps.length) blocks.push({ steps: steps });
                    if (settings.length) blocks.push({ head: 'Settings' }, { list: settings });
                    blocks.push({ go: { section: s.id, addon: a.id, label: 'Open ' + a.title } });
                    out.push({ id: 'addon-' + a.id, cat: 'addons', icon: 'puzzle-piece', logo: a.logo, title: a.title, summary: a.text || '', tag: a.tag || '', blocks: blocks });
                });
                return;
            }
            var settings = [], heading = '';
            (s.fields || []).forEach(function (f) {
                if (f.type === 'heading') { heading = f.label; return; }
                if (f.key && f.label && !f.hidden) settings.push((heading ? heading + ' › ' : '') + f.label + (f.help ? ': ' + f.help : ''));
            });
            var blocks = [{ p: s.description || '' }];
            if (settings.length) blocks.push({ head: 'Settings' }, { list: settings });
            blocks.push({ go: { section: s.id, label: 'Open ' + s.title } });
            out.push({ id: 'sec-' + s.id, cat: s.id === 'homepage' ? 'website' : s.id === 'animations' ? 'motion' : 'editor', icon: 'sliders', title: s.title, summary: s.description || '', blocks: blocks });
        });
        return out;
    }
    function hcAll() { return HC_GUIDES.concat(hcBuilt()); }
    function hcText(g) {
        var t = g.title + ' ' + g.summary + ' ' + (g.tag || '');
        (g.blocks || []).forEach(function (b) { t += ' ' + (b.p || b.tip || b.head || '') + ' ' + (b.steps || b.list || []).join(' '); });
        return t.toLowerCase();
    }
    function hcGo(go) {
        state.section = go.section; state.addon = go.addon || null; state.query = '';
        document.getElementById('search').value = ''; fieldsEl.scrollTop = 0; render(); goPreview(previewPathFor(go.section));
    }
    /** Opens the Help Center on one guide (from the "Guide" buttons of sections and addons). */
    function hcOpen(id) {
        HC.open = id; HC.q = '';
        state.section = 'help'; state.addon = null; state.query = '';
        document.getElementById('search').value = ''; fieldsEl.scrollTop = 0; render();
    }
    function hcArticle(g, all) {
        var art = h('article', { class: 'hc-art' });
        art.appendChild(h('button', { type: 'button', class: 'back-link', html: '&larr; Help Center', onclick: function () { HC.open = null; fieldsEl.scrollTop = 0; render(); } }));
        art.appendChild(h('div', { class: 'hc-art-head' }, h('span', { class: 'hc-ico', html: g.logo ? addonLogo(g.logo) : '<i class="fa-solid fa-' + g.icon + '"></i>' }),
            h('div', {}, h('small', { text: (HC_CATS.filter(function (c) { return c[0] === g.cat; })[0] || ['', ''])[1] }), h('h2', { text: g.title }))));
        (g.blocks || []).forEach(function (b) {
            if (b.p) art.appendChild(h('p', { class: 'hc-p', text: b.p }));
            if (b.head) art.appendChild(h('h3', { class: 'hc-h', text: b.head }));
            if (b.tip) art.appendChild(h('p', { class: 'hc-tip', html: '<i class="fa-solid fa-lightbulb"></i> ' }, b.tip));
            if (b.steps) { var ol = h('ol', { class: 'hc-steps' }); b.steps.forEach(function (s) { ol.appendChild(h('li', { text: s })); }); art.appendChild(ol); }
            if (b.list) { var ul = h('ul', { class: 'hc-list' }); b.list.forEach(function (s) { var at = s.indexOf(': '); ul.appendChild(at > 0 && at < 70 ? h('li', {}, h('b', { text: s.slice(0, at) }), h('span', { text: s.slice(at + 1) })) : h('li', { text: s })); }); art.appendChild(ul); }
            if (b.go) art.appendChild(h('button', { type: 'button', class: 'btn primary hc-go', html: '<i class="fa-solid fa-arrow-right"></i> ' + esc(b.go.label), onclick: function () { hcGo(b.go); } }));
        });
        var rel = all.filter(function (x) { return x.cat === g.cat && x.id !== g.id; }).slice(0, 4);
        if (rel.length) {
            var rl = h('div', { class: 'hc-rel' }, h('h3', { class: 'hc-h', text: 'More in this topic' }));
            rel.forEach(function (x) { rl.appendChild(h('button', { type: 'button', class: 'hc-row', onclick: function () { HC.open = x.id; fieldsEl.scrollTop = 0; render(); } }, h('i', { class: 'fa-solid fa-' + x.icon }), h('span', { text: x.title }), h('i', { class: 'fa-solid fa-chevron-right hc-go-i' }))); });
            art.appendChild(rl);
        }
        art.appendChild(hcContact());
        return art;
    }
    function hcContact() {
        return h('div', { class: 'hc-contact' }, h('i', { class: 'fa-solid fa-life-ring' }),
            h('div', {}, h('b', { text: 'Still stuck?' }), h('span', { text: 'Open a ticket with the theme team, with a screenshot and the steps.' })),
            h('a', { class: 'btn small', href: 'https://pteromarket.com', target: '_blank', rel: 'noopener', text: 'Get support' }));
    }
    function helpCenter() {
        var root = h('div', { class: 'hc' });
        var all = hcAll();
        if (HC.open) {
            var g = all.filter(function (x) { return x.id === HC.open; })[0];
            if (g) { root.appendChild(hcArticle(g, all)); return root; }
            HC.open = null;
        }
        var q = h('input', { type: 'search', class: 'hc-search', placeholder: 'Search the guides… (e.g. billing, ripple, 500 error)', value: HC.q, 'aria-label': 'Search the Help Center' });
        var chips = h('div', { class: 'ah-chips hc-chips', role: 'tablist' });
        var list = h('div', { class: 'hc-list-wrap' });
        HC_CATS.forEach(function (c) {
            var n = all.filter(function (x) { return x.cat === c[0]; }).length;
            var b = h('button', { type: 'button', role: 'tab', class: 'ah-chip' + (HC.cat === c[0] ? ' on' : '') }, h('i', { class: 'fa-solid fa-' + c[2] }), h('span', { text: c[1] }), h('small', { text: String(n) }));
            b.addEventListener('click', function () { HC.cat = c[0]; HC.q = ''; q.value = ''; chips.querySelectorAll('.ah-chip').forEach(function (x) { x.classList.remove('on'); }); b.classList.add('on'); draw(); });
            chips.appendChild(b);
        });
        function row(g, needle) {
            var el = h('button', { type: 'button', class: 'hc-card' },
                h('span', { class: 'hc-ico', html: g.logo ? addonLogo(g.logo) : '<i class="fa-solid fa-' + g.icon + '"></i>' }),
                h('span', { class: 'hc-card-t' }, h('strong', {}, markText(g.title, needle)), h('small', {}, markText(g.summary, needle))),
                h('i', { class: 'fa-solid fa-chevron-right hc-go-i' }));
            el.addEventListener('click', function () { HC.open = g.id; fieldsEl.scrollTop = 0; render(); });
            return el;
        }
        function draw() {
            list.innerHTML = '';
            var needle = HC.q.trim().toLowerCase();
            var shown = needle ? all.filter(function (g) { return hcText(g).indexOf(needle) !== -1; }) : all.filter(function (g) { return g.cat === HC.cat; });
            chips.hidden = !!needle;
            if (needle) list.appendChild(h('p', { class: 'help', text: shown.length + ' guide' + (shown.length === 1 ? '' : 's') + ' found' }));
            if (!shown.length) list.appendChild(h('div', { class: 'ah-empty' }, h('i', { class: 'fa-solid fa-magnifying-glass' }), h('strong', { text: 'Nothing found' }), h('p', { text: 'Try another word, or ask the AI Designer.' })));
            if (!needle && HC.cat === 'addons') {
                var groups = {};
                shown.forEach(function (g) { var grp = addonGroupOf({ tag: g.tag }); (groups[grp.name] = groups[grp.name] || []).push(g); });
                Object.keys(groups).forEach(function (name) { list.appendChild(h('h3', { class: 'hc-group', text: name + ' · ' + groups[name].length })); groups[name].forEach(function (g) { list.appendChild(row(g, '')); }); });
            } else {
                shown.forEach(function (g) { list.appendChild(row(g, needle)); });
            }
            list.appendChild(hcContact());
        }
        var t = 0;
        q.addEventListener('input', function () { HC.q = q.value; clearTimeout(t); t = setTimeout(draw, 80); });
        root.appendChild(h('div', { class: 'hc-hero' }, h('strong', { text: 'How can we help?' }), h('span', { text: all.length + ' guides: the theme, every section and every addon.' }), q));
        root.appendChild(chips);
        root.appendChild(list);
        draw();
        setTimeout(function () { if (!HC.q) return; q.focus(); }, 0);
        return root;
    }

    /* ------------------------------------------------------- 1.8.38: Help Center addon - categories & articles */
    var KBE = { cat: null, open: null, q: '' };
    function kbEditor(field, value) {
        var kb;
        try { kb = JSON.parse(value || '{}'); } catch (e) { kb = {}; }
        if (!kb || typeof kb !== 'object') kb = {};
        if (!Array.isArray(kb.categories)) kb.categories = [];
        if (!Array.isArray(kb.articles)) kb.articles = [];
        var root = h('div', { class: 'kbe' });
        var save = function (redraw) { set(field.key, JSON.stringify(kb)); if (redraw) draw(); };
        var slugOf = function (t) { return String(t || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'article'; };
        var today = function () { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
        var newId = function (p) { return p + Math.random().toString(36).slice(2, 9); };
        function catName(id) { var c = kb.categories.filter(function (x) { return x.id === id; })[0]; return c ? c.title : 'No category'; }
        function insert(ta, before, after, ph) {
            var a = ta.selectionStart, b = ta.selectionEnd, sel = ta.value.slice(a, b) || ph || '';
            ta.value = ta.value.slice(0, a) + before + sel + (after || '') + ta.value.slice(b);
            ta.focus(); ta.selectionStart = a + before.length; ta.selectionEnd = a + before.length + sel.length;
            ta.dispatchEvent(new Event('input'));
        }
        function articleEditor(a, onTitle) {
            var body = h('div', { class: 'kbe-art-body' });
            var title = h('input', { type: 'text', value: a.title || '', maxlength: '120', placeholder: 'Article title' });
            var slug = h('input', { type: 'text', value: a.slug || '', maxlength: '80', placeholder: 'address-of-the-article', spellcheck: 'false' });
            var autoSlug = !a.slug || a.slug === slugOf(a.title);
            title.addEventListener('input', function () { a.title = title.value; if (autoSlug) { a.slug = slugOf(title.value); slug.value = a.slug; } a.updated = today(); save(false); if (onTitle) onTitle(); });
            slug.addEventListener('input', function () { autoSlug = false; a.slug = slugOf(slug.value); save(false); });
            var cat = h('select', {});
            kb.categories.forEach(function (c) { var o = h('option', { value: c.id, text: c.title }); if (c.id === a.cat) o.selected = true; cat.appendChild(o); });
            cat.addEventListener('change', function () { a.cat = cat.value; save(true); });
            var ta = h('textarea', { rows: '12', class: 'code kbe-md', spellcheck: 'true', placeholder: 'Write in Markdown: **bold**, *italic*, ## heading, - list, [link](https://...), `code`' });
            ta.value = a.body || '';
            var words = h('span', { class: 'kbe-words' });
            var paintWords = function () { var n = (ta.value.match(/\S+/g) || []).length; words.textContent = n + ' words · ' + Math.max(1, Math.round(n / 200)) + ' min read'; };
            ta.addEventListener('input', function () { a.body = ta.value; a.updated = today(); paintWords(); save(false); });
            paintWords();
            var tools = h('div', { class: 'kbe-tools' });
            [['bold', '**', '**', 'bold text'], ['italic', '*', '*', 'italic text'], ['heading', '\n## ', '\n', 'Heading'], ['list-ul', '\n- ', '', 'Item'], ['list-ol', '\n1. ', '', 'Step'],
                ['link', '[', '](https://)', 'link text'], ['code', '`', '`', 'command'], ['quote-left', '\n> ', '\n', 'Note']].forEach(function (t) {
                tools.appendChild(h('button', { type: 'button', class: 'ws-tool', title: t[0], html: '<i class="fa-solid fa-' + t[0] + '"></i>', onclick: function () { insert(ta, t[1], t[2], t[3]); } }));
            });
            tools.appendChild(h('button', { type: 'button', class: 'ws-tool', title: 'Upload an image', html: '<i class="fa-solid fa-image"></i>', onclick: function () {
                if (DEMO) { toast('Uploads are turned off in the demo.', true); return; }
                var input = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif', hidden: true });
                input.addEventListener('change', function () {
                    if (!input.files.length) return;
                    var form = new FormData(); form.append('file', input.files[0]);
                    toast('Uploading...');
                    api('/nexora/api/upload', form, true).then(function (d) { insert(ta, '\n![', '](' + d.url + ')\n', 'picture'); toast('Image added.'); }).catch(function (e) { toast(e.message, true); });
                });
                document.body.appendChild(input); input.click(); setTimeout(function () { input.remove(); }, 60000);
            } }));
            var pop = h('input', { type: 'checkbox', role: 'switch', checked: a.popular ? 'checked' : false });
            pop.addEventListener('change', function () { a.popular = pop.checked; save(true); });
            body.appendChild(wsField('Title', title));
            body.appendChild(h('div', { class: 'ws-row' }, wsField('Category', cat), wsField('Address (/home/help/…)', slug)));
            body.appendChild(h('div', { class: 'field' }, h('label', { text: 'Text' }), tools, ta, words));
            body.appendChild(h('div', { class: 'kbe-foot' },
                h('label', { class: 'kbe-check' }, pop, h('span', { html: '<i class="fa-solid fa-star"></i> Popular – shown first and on the home page' })),
                h('a', { class: 'btn small', href: '/home/help/' + encodeURIComponent(a.slug || ''), target: '_blank', rel: 'noopener', html: '<i class="fa-solid fa-arrow-up-right-from-square"></i> View' })));
            return body;
        }
        function draw() {
            root.innerHTML = '';
            if (!kb.categories.length) KBE.cat = null;
            if (KBE.cat && !kb.categories.some(function (c) { return c.id === KBE.cat; })) KBE.cat = null;
            // ---- categories
            var cats = h('div', { class: 'kbe-cats' });
            var all = h('button', { type: 'button', class: 'ah-chip' + (!KBE.cat ? ' on' : '') }, h('i', { class: 'fa-solid fa-layer-group' }), h('span', { text: 'All' }), h('small', { text: String(kb.articles.length) }));
            all.addEventListener('click', function () { KBE.cat = null; draw(); });
            cats.appendChild(all);
            kb.categories.forEach(function (c) {
                var n = kb.articles.filter(function (a) { return a.cat === c.id; }).length;
                var b = h('button', { type: 'button', class: 'ah-chip' + (KBE.cat === c.id ? ' on' : '') }, h('i', { class: 'fa-solid fa-' + (c.icon || 'book') }), h('span', { text: c.title }), h('small', { text: String(n) }));
                b.addEventListener('click', function () { KBE.cat = c.id; draw(); });
                cats.appendChild(b);
            });
            root.appendChild(cats);
            // ---- the picked category: edit it
            var cur = kb.categories.filter(function (c) { return c.id === KBE.cat; })[0];
            if (cur) {
                var ct = h('input', { type: 'text', value: cur.title, maxlength: '60' });
                ct.addEventListener('input', function () { cur.title = ct.value; save(false); });
                var ci = h('input', { type: 'text', value: cur.icon || 'book', maxlength: '40', placeholder: 'book' });
                ci.addEventListener('input', function () { cur.icon = ci.value.trim().toLowerCase(); save(false); });
                var cx = h('input', { type: 'text', value: cur.text || '', maxlength: '160' });
                cx.addEventListener('input', function () { cur.text = cx.value; save(false); });
                var idx = kb.categories.indexOf(cur);
                root.appendChild(h('div', { class: 'kbe-cat' },
                    h('div', { class: 'ws-row' }, wsField('Category name', ct), wsField('Icon (Font Awesome)', ci)),
                    wsField('Short text', cx),
                    h('div', { class: 'kbe-cat-tools' },
                        h('button', { type: 'button', class: 'btn small', disabled: idx === 0 ? 'disabled' : false, html: '<i class="fa-solid fa-arrow-left"></i> Move', onclick: function () { kb.categories.splice(idx - 1, 0, kb.categories.splice(idx, 1)[0]); save(true); } }),
                        h('button', { type: 'button', class: 'btn small', disabled: idx === kb.categories.length - 1 ? 'disabled' : false, html: 'Move <i class="fa-solid fa-arrow-right"></i>', onclick: function () { kb.categories.splice(idx + 1, 0, kb.categories.splice(idx, 1)[0]); save(true); } }),
                        h('button', { type: 'button', class: 'btn small danger', html: '<i class="fa-solid fa-trash-can"></i> Delete category', onclick: function () {
                            ask({ title: 'Delete "' + cur.title + '"?', text: 'Its articles move to the first other category.', danger: true, confirm: 'Delete' }, function () {
                                kb.categories.splice(idx, 1);
                                var to = kb.categories[0] ? kb.categories[0].id : '';
                                kb.articles.forEach(function (a) { if (a.cat === cur.id) a.cat = to; });
                                KBE.cat = null; save(true);
                            });
                        } }))));
            }
            // ---- search + add
            var q = h('input', { type: 'search', placeholder: 'Search articles…', value: KBE.q });
            q.addEventListener('input', function () { KBE.q = q.value; clearTimeout(q.t); q.t = setTimeout(function () { drawList(); }, 80); });
            root.appendChild(h('div', { class: 'kbe-bar' }, q,
                h('button', { type: 'button', class: 'btn small primary', disabled: kb.articles.length >= 200 || !kb.categories.length ? 'disabled' : false, html: '<i class="fa-solid fa-plus"></i> Article', onclick: function () {
                    var a = { id: newId('a'), cat: KBE.cat || (kb.categories[0] && kb.categories[0].id) || '', title: 'New article', slug: 'new-article-' + (kb.articles.length + 1), body: '', popular: false, updated: today() };
                    kb.articles.unshift(a); KBE.open = a.id; KBE.q = ''; save(true);
                } }),
                h('button', { type: 'button', class: 'btn small', disabled: kb.categories.length >= 24 ? 'disabled' : false, html: '<i class="fa-solid fa-folder-plus"></i> Category', onclick: function () {
                    var c = { id: newId('c'), title: 'New category', icon: 'book', text: '' };
                    kb.categories.push(c); KBE.cat = c.id; save(true);
                } })));
            var listBox = h('div', { class: 'kbe-list' });
            root.appendChild(listBox);
            function drawList() {
                listBox.innerHTML = '';
                var needle = KBE.q.trim().toLowerCase();
                var shown = kb.articles.filter(function (a) {
                    if (KBE.cat && a.cat !== KBE.cat) return false;
                    return !needle || ((a.title || '') + ' ' + (a.body || '')).toLowerCase().indexOf(needle) !== -1;
                });
                if (!shown.length) listBox.appendChild(h('div', { class: 'links-ed-empty', text: kb.categories.length ? 'No articles here yet.' : 'Add a category first, then your articles.' }));
                shown.forEach(function (a) {
                    var i = kb.articles.indexOf(a), open = KBE.open === a.id;
                    var row = h('div', { class: 'kbe-art' + (open ? ' is-open' : '') });
                    var tStrong = h('strong', { text: a.title || 'Untitled' });
                    var head = h('div', { class: 'kbe-art-head' },
                        h('button', { type: 'button', class: 'kbe-art-title', onclick: function () { KBE.open = open ? null : a.id; drawList(); } },
                            a.popular ? h('i', { class: 'fa-solid fa-star kbe-star', title: 'Popular' }) : null,
                            h('span', {}, tStrong, h('small', { text: catName(a.cat) + ' · ' + ((a.body || '').match(/\S+/g) || []).length + ' words' })),
                            h('i', { class: 'fa-solid fa-chevron-down ws-caret' })),
                        h('span', { class: 'ws-li-tools' },
                            h('button', { type: 'button', class: 'ws-tool', title: 'Move up', disabled: i === 0 ? 'disabled' : false, html: '<i class="fa-solid fa-arrow-up"></i>', onclick: function () { kb.articles.splice(i - 1, 0, kb.articles.splice(i, 1)[0]); save(true); } }),
                            h('button', { type: 'button', class: 'ws-tool', title: 'Duplicate', html: '<i class="fa-solid fa-clone"></i>', onclick: function () { var c = JSON.parse(JSON.stringify(a)); c.id = newId('a'); c.title += ' (copy)'; c.slug = slugOf(c.title); kb.articles.splice(i + 1, 0, c); save(true); } }),
                            h('button', { type: 'button', class: 'ws-tool is-danger', title: 'Delete', html: '<i class="fa-solid fa-trash-can"></i>', onclick: function () {
                                ask({ title: 'Delete "' + (a.title || 'this article') + '"?', danger: true, confirm: 'Delete' }, function () { kb.articles.splice(i, 1); save(true); });
                            } })));
                    row.appendChild(head);
                    if (open) row.appendChild(articleEditor(a, function () { tStrong.textContent = a.title || 'Untitled'; }));
                    listBox.appendChild(row);
                });
            }
            drawList();
            root.appendChild(h('p', { class: 'help', text: kb.categories.length + ' categories · ' + kb.articles.length + ' / 200 articles. Press Save Changes to publish. Raw HTML is removed for safety; Markdown images and links work.' }));
        }
        draw();
        return h('div', { class: 'field' }, root);
    }

    /* ------------------------------------------------------- 1.8.20: Home Page (website) editor */
    /* The All-in-One Website right in the Theme Editor. The settings are the website config (Admin -> Manage Website
       uses the same); every change is sent as an unsaved draft and the preview on the right shows /home?nx-preview=1.
       Save Changes publishes it together with the theme settings. Pages, reviews, translations and the Game Slider
       details stay on Manage Website (linked at the top). */
    var WS = { data: null, cfg: null, saved: '', loading: false, error: '', tab: storeGet('nexora:ws-tab', 'design'), timer: 0, root: null, open: {} };
    var WS_SECTION_NAMES = { features: 'Features', games: 'Games', plans: 'Plans & Pricing', news: 'News', reviews: 'Reviews', discord: 'Discord', locations: 'Locations', faq: 'FAQ', cta: 'Call to Action',
        stats: 'Numbers Band', steps: 'How It Works', hardware: 'Hardware', panel: 'Panel Showcase', partners: 'Partners & Logos', video: 'Video', support: 'Support Channels', promo: 'Promo & Countdown', compare: 'Comparison', textimage: 'Text & Picture', help: 'Help Center', finder: 'Plan Finder' };
    function wsDirty() { return !!WS.cfg && JSON.stringify(WS.cfg) !== WS.saved; }
    function wsGet(path) {
        return String(path).split('.').reduce(function (o, k) { return o == null ? undefined : o[k]; }, WS.cfg);
    }
    function wsSet(path, value, anchor) {
        var parts = String(path).split('.'), o = WS.cfg;
        for (var i = 0; i < parts.length - 1; i++) {
            if (o[parts[i]] == null || typeof o[parts[i]] !== 'object') o[parts[i]] = /^\d+$/.test(parts[i + 1]) ? [] : {};
            o = o[parts[i]];
        }
        o[parts[parts.length - 1]] = value;
        wsChanged(anchor);
    }
    function wsFoot() {
        if (!WS.foot) return;
        var d = wsDirty();
        WS.foot.classList.toggle('is-dirty', d);
        WS.foot.innerHTML = d ? '<i class="fa-solid fa-circle"></i> Unsaved website changes: only you see them in the preview. Save Changes publishes them.' : '<i class="fa-solid fa-check"></i> The website is published and up to date.';
    }
    function wsChanged(anchor) {
        state.dirty = true;
        wsFoot();
        clearTimeout(set.t);
        set.t = setTimeout(paintSave, 120);
        clearTimeout(WS.timer);
        WS.timer = setTimeout(function () { wsPush(true, anchor); }, 380);
    }
    /** Sends the draft; reload = also refresh the preview (same scroll position, or the section being edited). */
    function wsPush(reload, anchor) {
        if (!WS.cfg) return;
        api('/nexora/api/admin/website/preview', { config: WS.cfg }).then(function () { if (reload) wsReloadFrame(anchor); })
            .catch(function (e) { toast('Preview: ' + e.message, true); });
    }
    function wsReloadFrame(anchor) {
        if (previewMode !== 'panel' || state.section !== 'homepage') return;
        var f = document.getElementById('frame');
        if (!f) return;
        var y = 0, onHome = false;
        try { onHome = f.contentWindow.location.pathname === '/home'; y = f.contentWindow.scrollY || 0; } catch (e) { /* not loaded */ }
        var url = '/home?nx-preview=1&_=' + Date.now();
        var done = function () {
            f.removeEventListener('load', done);
            try {
                var w = f.contentWindow;
                var el = anchor ? w.document.getElementById(anchor) : null;
                if (el) w.scrollTo({ top: el.getBoundingClientRect().top + w.scrollY - 70, left: 0, behavior: 'instant' });
                else if (onHome) w.scrollTo({ top: y, left: 0, behavior: 'instant' });
            } catch (e) { /* ignore */ }
        };
        f.addEventListener('load', done);
        try { f.contentWindow.location.replace(url); } catch (e) { f.src = url; }
    }
    function wsScrollPreview(anchor) {
        try {
            var w = document.getElementById('frame').contentWindow;
            var el = w.document.getElementById(anchor);
            if (el) w.scrollTo({ top: anchor === 'top' ? 0 : el.getBoundingClientRect().top + w.scrollY - 70, left: 0, behavior: 'smooth' });
            else if (anchor === 'top') w.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
        } catch (e) { /* ignore */ }
    }
    function wsLoad() {
        WS.loading = true; WS.error = '';
        fetch('/nexora/api/admin/website', { headers: { 'Accept': 'application/json', 'X-Requested-With': 'XMLHttpRequest' }, credentials: 'same-origin' })
            .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok) throw new Error(d.message || ('Request failed (' + r.status + ')')); return d; }); })
            .then(function (d) {
                WS.data = d; WS.saved = JSON.stringify(d.config); WS.cfg = JSON.parse(WS.saved); WS.loading = false;
                wsPush(true); // clears an old draft of an earlier visit from the preview
                wsDraw();
            })
            .catch(function (e) { WS.loading = false; WS.error = e.message; wsDraw(); });
    }

    /* ---- small controls (same look as the rest of the editor) */
    function wsField(label, control, help) {
        return h('div', { class: 'field' }, label ? h('label', { text: label }) : null, control, help ? h('p', { class: 'help', text: help }) : null);
    }
    function wsText(path, label, opts) {
        opts = opts || {};
        var v = wsGet(path);
        var el = opts.area
            ? h('textarea', { rows: String(opts.rows || 3), maxlength: opts.max ? String(opts.max) : false, placeholder: opts.ph || false })
            : h('input', { type: 'text', maxlength: opts.max ? String(opts.max) : false, placeholder: opts.ph || false });
        el.value = v == null ? '' : String(v);
        el.addEventListener('input', function () { wsSet(path, el.value, opts.anchor); });
        if (opts.anchor) el.addEventListener('focus', function () { wsScrollPreview(opts.anchor); });
        return wsField(label, el, opts.help);
    }
    function wsToggle(path, label, help, anchor) {
        var on = !!wsGet(path);
        var cb = h('input', { type: 'checkbox', role: 'switch', checked: on ? 'checked' : false });
        var row = h('label', { class: 'switch-row' + (on ? ' on' : '') },
            h('span', { class: 'switch-text' }, h('span', { class: 'switch-label', text: label }), help ? h('span', { class: 'switch-help', text: help }) : null),
            cb, h('span', { class: 'switch', 'aria-hidden': 'true' }));
        cb.addEventListener('change', function () { row.classList.toggle('on', cb.checked); wsSet(path, cb.checked, anchor); });
        return h('div', { class: 'field' }, row);
    }
    function wsRange(path, label, min, max, step, unit, help) {
        var v = wsGet(path);
        var out = h('span', { class: 'rangeval', text: String(v) + (unit || '') });
        var r = h('input', { type: 'range', min: String(min), max: String(max), step: String(step || 1), value: String(v) });
        r.addEventListener('input', function () { out.textContent = r.value + (unit || ''); wsSet(path, parseInt(r.value, 10)); });
        return wsField(label, h('div', { class: 'rangerow' }, r, out), help);
    }
    function wsPills(path, label, options, help, anchor) {
        var v = String(wsGet(path));
        var pills = h('div', { class: 'pills' + (Object.keys(options).length > 3 ? ' wrap' : ''), role: 'radiogroup', 'aria-label': label });
        var desc = h('p', { class: 'pill-desc', text: String(options[v] || '').indexOf(' – ') !== -1 ? options[v] : '' });
        Object.keys(options).forEach(function (k) {
            var b = h('button', { type: 'button', role: 'radio', class: 'pill' + (k === v ? ' active' : ''), 'aria-checked': k === v ? 'true' : 'false', title: options[k] }, h('span', { text: String(options[k]).split(' – ')[0] }));
            b.addEventListener('click', function () {
                pills.querySelectorAll('.pill').forEach(function (x) { x.classList.remove('active'); x.setAttribute('aria-checked', 'false'); });
                b.classList.add('active'); b.setAttribute('aria-checked', 'true');
                desc.textContent = String(options[k]).indexOf(' – ') !== -1 ? options[k] : '';
                wsSet(path, k, anchor);
            });
            pills.appendChild(b);
        });
        return h('div', { class: 'field' }, h('label', { text: label }), pills, desc, help ? h('p', { class: 'help', text: help }) : null);
    }
    function wsChoice(path, label, options, artFn, anchor) {
        var v = String(wsGet(path));
        var n = Object.keys(options).length;
        var grid = h('div', { class: 'choices' + (n === 4 ? ' is-2col' : '') });
        var desc = h('p', { class: 'choice-desc', text: options[v] || '' });
        Object.keys(options).forEach(function (k) {
            var t = h('button', { type: 'button', class: 'choice' + (k === v ? ' active' : ''), 'aria-pressed': k === v ? 'true' : 'false', title: options[k] },
                h('span', { class: 'choice-art', html: '<svg viewBox="0 0 120 76" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' + R(0, 0, 120, 76, col('color_background', '#0e0e10')) + artFn(k) + '</svg>' }),
                h('span', { class: 'choice-label', text: String(options[k]).split(' – ')[0] }));
            t.addEventListener('click', function () {
                grid.querySelectorAll('.choice').forEach(function (c) { c.classList.remove('active'); c.setAttribute('aria-pressed', 'false'); });
                t.classList.add('active'); t.setAttribute('aria-pressed', 'true');
                desc.textContent = options[k];
                wsSet(path, k, anchor);
            });
            grid.appendChild(t);
        });
        return h('div', { class: 'field' }, h('label', { text: label }), grid, desc);
    }
    function wsImage(path, label, help) {
        var v = String(wsGet(path) || '');
        var url = h('input', { type: 'text', placeholder: 'https://… or upload', value: v });
        url.addEventListener('input', function () { wsSet(path, url.value.trim(), 'top'); });
        var up = h('button', { type: 'button', class: 'btn small', text: 'Upload' });
        up.addEventListener('click', function () {
            var input = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif', hidden: true });
            input.addEventListener('change', function () {
                if (!input.files.length) return;
                var form = new FormData(); form.append('file', input.files[0]);
                toast('Uploading...');
                api('/nexora/api/upload', form, true).then(function (d) { url.value = d.url; wsSet(path, d.url, 'top'); toast('Image uploaded. Remember to save.'); })
                    .catch(function (e) { toast(e.message, true); });
            });
            document.body.appendChild(input); input.click(); setTimeout(function () { input.remove(); }, 60000);
        });
        var clear = h('button', { type: 'button', class: 'btn small danger', text: 'Remove' });
        clear.addEventListener('click', function () { url.value = ''; wsSet(path, '', 'top'); });
        return wsField(label, h('div', { class: 'ws-img' }, v ? h('span', { class: 'ws-img-prev', style: 'background-image:url("' + v.replace(/["\\]/g, '') + '")' }) : null, url, h('div', { class: 'imgbtns' }, up, clear)), help);
    }
    /** Repeatable rows (features, FAQ, stats, links, socials): edit in place, add, move and remove. */
    function wsList(path, opts) {
        var arr = wsGet(path);
        if (!Array.isArray(arr)) { arr = []; }
        var box = h('div', { class: 'ws-list' });
        arr.forEach(function (item, i) {
            var head = h('div', { class: 'ws-li-head' },
                h('span', { class: 'ws-li-n', text: String(i + 1) }),
                h('strong', { text: opts.title(item) || opts.blankTitle || 'New item' }),
                h('span', { class: 'ws-li-tools' },
                    h('button', { type: 'button', class: 'ws-tool', title: 'Move up', disabled: i === 0 ? 'disabled' : false, html: '<i class="fa-solid fa-arrow-up"></i>', onclick: function () { var a = wsGet(path).slice(); a.splice(i - 1, 0, a.splice(i, 1)[0]); wsSet(path, a, opts.anchor); wsDraw(); } }),
                    h('button', { type: 'button', class: 'ws-tool', title: 'Move down', disabled: i === arr.length - 1 ? 'disabled' : false, html: '<i class="fa-solid fa-arrow-down"></i>', onclick: function () { var a = wsGet(path).slice(); a.splice(i + 1, 0, a.splice(i, 1)[0]); wsSet(path, a, opts.anchor); wsDraw(); } }),
                    h('button', { type: 'button', class: 'ws-tool is-danger', title: 'Remove', html: '<i class="fa-solid fa-trash-can"></i>', onclick: function () { var a = wsGet(path).slice(); a.splice(i, 1); wsSet(path, a, opts.anchor); wsDraw(); } })
                ));
            var body = h('div', { class: 'ws-li-body' });
            opts.fields.forEach(function (f) {
                var p = path + '.' + i + '.' + f.k;
                if (f.type === 'toggle') body.appendChild(wsToggle(p, f.label, null, opts.anchor));
                else if (f.type === 'select') body.appendChild(wsSelect(p, f.label, f.options, opts.anchor));
                else body.appendChild(wsText(p, f.label, { area: f.area, rows: f.rows, max: f.max, ph: f.ph, anchor: opts.anchor }));
            });
            box.appendChild(h('div', { class: 'ws-li' }, head, body));
        });
        if (arr.length < opts.max) {
            box.appendChild(h('button', { type: 'button', class: 'btn small ws-add', html: '<i class="fa-solid fa-plus"></i> ' + (opts.addLabel || 'Add'), onclick: function () { var a = (wsGet(path) || []).slice(); a.push(JSON.parse(JSON.stringify(opts.blank))); wsSet(path, a, opts.anchor); wsDraw(); } }));
        }
        return wsField(opts.label, box, opts.help);
    }
    function wsSelect(path, label, options, anchor) {
        var sel = h('select', {});
        Object.keys(options).forEach(function (k) { var o = h('option', { value: k, text: options[k] }); if (String(wsGet(path)) === k) o.selected = true; sel.appendChild(o); });
        sel.addEventListener('change', function () { wsSet(path, sel.value, anchor); });
        return wsField(label, sel);
    }
    function wsGroup(id, title, icon, anchor, build) {
        var open = WS.open[id] === true;
        var body = h('div', { class: 'ws-group-body' });
        var head = h('button', { type: 'button', class: 'ws-group-head' + (open ? ' is-open' : ''), 'aria-expanded': open ? 'true' : 'false' },
            h('i', { class: 'fa-solid fa-' + icon }), h('span', { text: title }), h('i', { class: 'fa-solid fa-chevron-down ws-caret' }));
        var filled = false;
        var fill = function () { if (!filled) { filled = true; build(body); } };
        if (open) fill(); else body.hidden = true;
        head.addEventListener('click', function () {
            WS.open[id] = !WS.open[id];
            head.classList.toggle('is-open', WS.open[id]); head.setAttribute('aria-expanded', WS.open[id] ? 'true' : 'false');
            if (WS.open[id]) { fill(); body.hidden = false; if (anchor) wsScrollPreview(anchor); } else body.hidden = true;
        });
        return h('section', { class: 'ws-group' }, head, body);
    }

    /* ---- pictures for the design tiles */
    function wsArt(kind, v) {
        var card = col('color_card', '#151517'), line = col('color_border', '#26262b'), pri = col('color_primary', '#4a63ff'), fg = col('color_muted', '#8b8b96'), hi = '#e6e6ea';
        var bar = function (x, y, w) { return R(x, y, w, 3, fg, 1.5, ' opacity=".55"'); };
        var o = '';
        if (kind === 'cards') {
            [10, 64].forEach(function (x) {
                var ex = v === 'flat' ? '' : v === 'outline' ? ' stroke="' + fg + '" stroke-opacity=".5"' : ' stroke="' + line + '"';
                if (v === 'raised') o += R(x + 2, 22, 46, 46, '#000', 6, ' opacity=".45"');
                o += R(x, 16, 46, 46, v === 'outline' ? 'none' : v === 'flat' ? '#ffffff' : card, 6, (v === 'flat' ? ' opacity=".06"' : '') + ex);
                o += R(x + 6, 23, 10, 10, pri, 3, ' opacity=".8"') + R(x + 6, 39, 30, 3.4, hi, 1.7) + bar(x + 6, 46, 26) + bar(x + 6, 52, 20);
            });
        } else if (kind === 'buttons') {
            var rr = v === 'pill' ? 9 : v === 'square' ? 1 : 4;
            o = R(14, 29, 44, 18, pri, rr) + R(22, 36.5, 28, 3, '#fff', 1.5) + R(64, 29, 42, 18, 'none', rr, ' stroke="' + line + '"') + R(72, 36.5, 26, 3, hi, 1.5);
        } else if (kind === 'width') {
            var w = v === 'full' ? 108 : v === 'wide' ? 90 : 72, x0 = (120 - w) / 2;
            o = R(0, 0, 120, 10, card) + R(x0, 18, w, 12, card, 3) + R(x0, 34, w * .48, 30, card, 3) + R(x0 + w * .52, 34, w * .48, 30, card, 3) + '<path d="M' + x0 + ' 72h' + w + '" stroke="' + pri + '" stroke-width="1.4"/><path d="M' + x0 + ' 69v6M' + (x0 + w) + ' 69v6" stroke="' + pri + '" stroke-width="1.4"/>';
        } else if (kind === 'hero') {
            var hh = { compact: 26, auto: 38, tall: 52, screen: 66 }[v] || 38;
            o = R(0, 0, 120, 8, card) + R(0, 8, 120, hh, pri, 0, ' opacity=".18"') + R(30, 8 + hh / 2 - 6, 60, 5, hi, 2) + R(40, 8 + hh / 2 + 2, 40, 3, fg, 1.5, ' opacity=".7"') + R(10, 12 + hh, 30, Math.max(2, 64 - hh), card, 3) + R(45, 12 + hh, 30, Math.max(2, 64 - hh), card, 3) + R(80, 12 + hh, 30, Math.max(2, 64 - hh), card, 3);
        } else if (kind === 'pattern') {
            o = R(0, 0, 120, 76, col('color_background', '#0e0e10'));
            if (v === 'grid') for (var g = 0; g < 120; g += 12) o += R(g, 0, .6, 76, fg, 0, ' opacity=".25"') + (g < 76 ? R(0, g, 120, .6, fg, 0, ' opacity=".25"') : '');
            if (v === 'dots') for (var dx = 6; dx < 120; dx += 10) for (var dy = 6; dy < 76; dy += 10) o += '<circle cx="' + dx + '" cy="' + dy + '" r=".9" fill="' + fg + '" opacity=".5"/>';
            if (v === 'lines') for (var l = -76; l < 120; l += 9) o += '<path d="M' + l + ' 76L' + (l + 76) + ' 0" stroke="' + fg + '" stroke-opacity=".22"/>';
            o += R(28, 24, 64, 28, card, 5, ' stroke="' + line + '"') + R(36, 32, 34, 4, hi, 2) + bar(36, 41, 26);
        } else if (kind === 'align') {
            var left = v === 'left';
            o = R(left ? 14 : 30, 18, 60, 6, hi, 2) + R(left ? 14 : 38, 29, 44, 3, fg, 1.5, ' opacity=".6"') + R(14, 42, 28, 24, card, 4, ' stroke="' + line + '"') + R(46, 42, 28, 24, card, 4, ' stroke="' + line + '"') + R(78, 42, 28, 24, card, 4, ' stroke="' + line + '"');
        } else if (kind === 'layout') {
            if (v === 'split') o = R(10, 18, 44, 5, hi, 2) + bar(10, 28, 38) + R(10, 38, 22, 9, pri, 3) + R(64, 12, 48, 52, card, 5, ' stroke="' + line + '"') + R(70, 20, 36, 4, fg, 2, ' opacity=".5"') + R(70, 30, 36, 14, pri, 3, ' opacity=".25"');
            else if (v === 'deploy') o = R(8, 16, 44, 5, hi, 2) + R(8, 24, 30, 5, pri, 2) + bar(8, 34, 38) + R(8, 42, 20, 8, pri, 3) + bar(8, 58, 10) + bar(22, 58, 10) + bar(36, 58, 10) +
                R(60, 8, 54, 60, card, 5, ' stroke="' + line + '"') + R(65, 13, 13, 10, pri, 2, ' opacity=".55"') + R(80, 13, 13, 10, fg, 2, ' opacity=".25"') + R(95, 13, 13, 10, fg, 2, ' opacity=".25"') +
                R(65, 28, 44, 8, 'none', 2, ' stroke="' + pri + '"') + R(65, 39, 44, 8, 'none', 2, ' stroke="' + line + '"') + bar(68, 31, 18) + bar(68, 42, 18) + R(65, 54, 44, 9, pri, 3);
            else if (v === 'slider') o = wall(0, 0, 120, 76) + '<rect width="120" height="76" fill="#000" opacity=".45"/>' + R(10, 26, 52, 7, '#fff', 2) + R(10, 37, 36, 3, '#fff', 1.5, ' opacity=".7"') + R(10, 46, 24, 9, pri, 3) + '<circle cx="54" cy="68" r="2" fill="#fff"/><circle cx="60" cy="68" r="2" fill="#fff" opacity=".4"/><circle cx="66" cy="68" r="2" fill="#fff" opacity=".4"/>';
            else o = R(24, 16, 72, 6, hi, 2) + R(34, 27, 52, 3, fg, 1.5, ' opacity=".6"') + R(36, 36, 22, 9, pri, 3) + R(62, 36, 22, 9, 'none', 3, ' stroke="' + line + '"') + R(18, 52, 26, 14, card, 3) + R(47, 52, 26, 14, card, 3) + R(76, 52, 26, 14, card, 3);
        } else if (kind === 'nav') {
            if (v === 'floating') o = R(8, 6, 104, 13, card, 6.5, ' stroke="' + line + '"');
            else if (v === 'transparent') o = R(0, 0, 120, 40, pri, 0, ' opacity=".15"') + R(0, 18, 120, .6, line, 0, ' opacity=".4"');
            else o = R(0, 0, 120, 19, card) + R(0, 19, 120, .8, line);
            o += R(v === 'floating' ? 14 : 8, 10, 14, 3.4, hi, 1.5) + bar(48, 10.2, 10) + bar(62, 10.2, 10) + bar(76, 10.2, 10) + R(v === 'floating' ? 92 : 96, 8.5, 16, 7, pri, 3) + R(10, 30, 100, 40, card, 4, ' opacity=".5"');
        }
        return o;
    }

    /* ---- the tabs */
    function wsTabDesign(root) {
        root.appendChild(wsChoice('design.width', 'Page Width', { normal: 'Normal – 1240 px, easy to read', wide: 'Wide – 1400 px', full: 'Full – edge to edge on big screens' }, function (v) { return wsArt('width', v); }));
        root.appendChild(wsChoice('design.cards', 'Cards', { bordered: 'Bordered – card with a thin line', flat: 'Flat – soft fill, no line', raised: 'Raised – a calm shadow', outline: 'Outline – only a line, no fill' }, function (v) { return wsArt('cards', v); }, 'features'));
        root.appendChild(wsRange('design.radius', 'Corner Roundness (px)', 0, 28, 1, ' px'));
        root.appendChild(wsChoice('design.buttons', 'Buttons', { rounded: 'Rounded', pill: 'Pill – fully round', square: 'Square – sharp corners' }, function (v) { return wsArt('buttons', v); }, 'top'));
        root.appendChild(wsPills('design.headings', 'Titles', { bold: 'Bold – strong and modern', light: 'Light – calm and elegant', caps: 'Capitals – loud, esports style' }));
        root.appendChild(wsRange('design.scale', 'Title Size (%)', 85, 120, 5, '%'));
        root.appendChild(wsChoice('design.align', 'Section Titles', { center: 'Centred', left: 'Left' }, function (v) { return wsArt('align', v); }, 'features'));
        root.appendChild(wsToggle('design.eyebrow', 'Small Label Above Titles', 'The short coloured word above every section title.'));
        root.appendChild(wsPills('design.spacing', 'Space Between Sections', { compact: 'Compact', normal: 'Normal', roomy: 'Roomy' }));
        root.appendChild(wsChoice('design.hero_height', 'Hero Height', { compact: 'Compact', auto: 'Normal', tall: 'Tall', screen: 'Full screen' }, function (v) { return wsArt('hero', v); }, 'top'));
        root.appendChild(wsChoice('design.pattern', 'Background Pattern', { none: 'None', grid: 'Grid', dots: 'Dots', lines: 'Lines' }, function (v) { return wsArt('pattern', v); }));
        root.appendChild(wsToggle('design.alt', 'Alternate Section Backgrounds', 'Every second section a little lighter, so long pages are easy to scan.'));
        root.appendChild(wsToggle('design.dividers', 'Lines Between Sections'));
        root.appendChild(wsPills('design.reveal', 'Scroll Animation', { rise: 'Rise – parts move up into place', fade: 'Fade – parts fade in', zoom: 'Zoom – parts grow in', none: 'None' }));
        root.appendChild(wsToggle('design.glow', 'Glow Effects', 'Coloured light behind the hero, buttons and cards. Off: flat and clean.'));
        root.appendChild(wsToggle('design.hover', 'Hover Effects', 'Cards and buttons lift a little under the mouse. Off: they stay still.'));
        wsDesignMore(root);
        root.appendChild(h('p', { class: 'help ws-note', html: '<i class="fa-solid fa-palette"></i> The logo, the panel font and dark / light mode come from the theme (Brand, Colours).' }));
    }
    function wsTabHero(root) {
        root.appendChild(wsChoice('hero.layout', 'Hero Layout', { center: 'Centred – title, buttons and numbers in the middle', split: 'Split – text left, a panel preview right', slider: 'Game Slider – one slide per game you sell', deploy: 'Deploy – text left, a server configurator with your plans right' }, function (v) { return wsArt('layout', v); }, 'top'));
        if (wsGet('hero.layout') === 'deploy') root.appendChild(h('p', { class: 'note', text: 'The configurator shows your Billing Module games and plans: the visitor picks one and "Deploy now" opens the checkout for it. Without plans it tells the visitor why.' }));
        if (wsGet('hero.layout') === 'slider') root.appendChild(h('p', { class: 'note', text: 'The Game Slider shows your Billing Module games. Its texts, games and effects are set on Manage Website (button at the top).' }));
        root.appendChild(wsText('hero.badge', 'Badge', { max: 60, anchor: 'top' }));
        root.appendChild(wsText('hero.title', 'Title', { max: 120, anchor: 'top' }));
        root.appendChild(wsText('hero.highlight', 'Highlighted Words', { max: 60, anchor: 'top', help: 'Part of the title shown in the accent colour.' }));
        root.appendChild(wsText('hero.subtitle', 'Text', { area: true, rows: 3, max: 400, anchor: 'top' }));
        root.appendChild(wsImage('hero.image', 'Background Image', 'Empty: the theme background.'));
        root.appendChild(wsRange('hero.overlay', 'Image Darkness (%)', 0, 95, 1, '%'));
        root.appendChild(h('div', { class: 'ws-row' }, wsText('hero.cta1_label', 'Main Button', { max: 30, anchor: 'top' }), wsText('hero.cta1_url', 'Link', { max: 500, anchor: 'top', ph: '#plans' })));
        root.appendChild(h('div', { class: 'ws-row' }, wsText('hero.cta2_label', 'Second Button', { max: 30, anchor: 'top' }), wsText('hero.cta2_url', 'Link', { max: 500, anchor: 'top', ph: '/' })));
        if (wsGet('hero.layout') === 'split') root.appendChild(wsToggle('hero.mockup', 'Panel Preview on the Right', null, 'top'));
        root.appendChild(wsToggle('hero.live_stats', 'Live Numbers', 'The real numbers of this panel (plans, servers, users). Off: the numbers below.', 'top'));
        if (!wsGet('hero.live_stats')) root.appendChild(wsList('hero.stats', { label: 'Numbers', max: 4, anchor: 'top', addLabel: 'Add number', blank: { value: '', label: '' }, title: function (i) { return (i.value || '') + ' ' + (i.label || ''); }, fields: [{ k: 'value', label: 'Value', max: 20, ph: '99.9%' }, { k: 'label', label: 'Label', max: 40, ph: 'Network uptime' }] }));
        root.appendChild(wsToggle('hero.trustpilot.on', 'Trustpilot Rating', 'Only with your real Trustpilot numbers.', 'top'));
        if (wsGet('hero.trustpilot.on')) {
            root.appendChild(h('div', { class: 'ws-row' }, wsText('hero.trustpilot.score', 'Score', { max: 4, anchor: 'top', ph: '4.8' }), wsText('hero.trustpilot.count', 'Reviews', { max: 20, anchor: 'top', ph: '1,000+' })));
            root.appendChild(h('div', { class: 'ws-row' }, wsText('hero.trustpilot.label', 'Label', { max: 30, anchor: 'top' }), wsText('hero.trustpilot.url', 'Link', { max: 500, anchor: 'top' })));
        }
    }
    function wsTabSections(root) {
        var list = wsGet('sections') || [];
        var box = h('div', { class: 'ws-secs' });
        list.forEach(function (sec, i) {
            var cb = h('input', { type: 'checkbox', role: 'switch', checked: sec.on ? 'checked' : false, 'aria-label': 'Show ' + (WS_SECTION_NAMES[sec.id] || sec.id) });
            cb.addEventListener('change', function () { wsSet('sections.' + i + '.on', cb.checked, sec.id); row.classList.toggle('is-off', !cb.checked); });
            var openKey = 'sec:' + sec.id;
            var row = h('div', { class: 'ws-sec' + (sec.on ? '' : ' is-off') + (WS.open[openKey] ? ' is-open' : '') },
                h('span', { class: 'ws-sec-n', text: String(i + 1) }),
                h('button', { type: 'button', class: 'ws-sec-name', text: WS_SECTION_NAMES[sec.id] || sec.id, title: 'Show it in the preview', onclick: function () { wsScrollPreview(sec.id); } }),
                h('button', { type: 'button', class: 'ws-tool' + (WS.open[openKey] ? ' is-on' : ''), title: 'Layout, background and label', html: '<i class="fa-solid fa-sliders"></i>', onclick: function () { WS.open[openKey] = !WS.open[openKey]; wsDraw(); if (WS.open[openKey]) wsScrollPreview(sec.id); } }),
                h('span', { class: 'ws-li-tools' },
                    h('button', { type: 'button', class: 'ws-tool', title: 'Move up', disabled: i === 0 ? 'disabled' : false, html: '<i class="fa-solid fa-arrow-up"></i>', onclick: function () { var a = wsGet('sections').slice(); a.splice(i - 1, 0, a.splice(i, 1)[0]); wsSet('sections', a, sec.id); wsDraw(); } }),
                    h('button', { type: 'button', class: 'ws-tool', title: 'Move down', disabled: i === list.length - 1 ? 'disabled' : false, html: '<i class="fa-solid fa-arrow-down"></i>', onclick: function () { var a = wsGet('sections').slice(); a.splice(i + 1, 0, a.splice(i, 1)[0]); wsSet('sections', a, sec.id); wsDraw(); } })
                ),
                h('label', { class: 'addon-switch' }, cb, h('span', { class: 'switch' })));
            box.appendChild(row);
            if (WS.open[openKey]) box.appendChild(wsSectionSettings(sec, i));
        });
        root.appendChild(wsField('Sections & Order', box, 'The hero is always first and the footer last. Switch a section on or off, move it, and open its settings (sliders icon) for its layout, background and label. Click a name to see it in the preview.'));
        root.appendChild(wsToggle('announce.on', 'Announcement Bar', 'A slim bar above the navigation.', 'top'));
        if (wsGet('announce.on')) {
            root.appendChild(wsText('announce.text', 'Text', { max: 160, anchor: 'top' }));
            root.appendChild(h('div', { class: 'ws-row' }, wsText('announce.button_label', 'Button', { max: 30, anchor: 'top' }), wsText('announce.url', 'Link', { max: 500, anchor: 'top' })));
        }
    }
    function wsTabContent(root) {
        var titles = function (id) { return function (b) { b.appendChild(wsText(id + '.title', 'Title', { max: 100, anchor: id })); b.appendChild(wsText(id + '.subtitle', 'Text', { area: true, rows: 2, max: 300, anchor: id })); }; };
        root.appendChild(wsGroup('features', 'Features', 'bolt', 'features', function (b) {
            titles('features')(b);
            b.appendChild(wsList('features.items', { label: 'Feature Cards', max: 12, anchor: 'features', addLabel: 'Add feature', blank: { icon: 'star', title: 'New feature', text: '' }, title: function (i) { return i.title; },
                fields: [{ k: 'icon', label: 'Icon (Font Awesome name)', max: 40, ph: 'bolt' }, { k: 'title', label: 'Title', max: 60 }, { k: 'text', label: 'Text', area: true, rows: 2, max: 300 }] }));
        }));
        root.appendChild(wsGroup('games', 'Games', 'gamepad', 'games', function (b) { titles('games')(b); b.appendChild(wsRange('games.max', 'Games Shown', 4, 60, 1)); }));
        root.appendChild(wsGroup('plans', 'Plans & Pricing', 'tags', 'plans', function (b) { titles('plans')(b); b.appendChild(h('p', { class: 'help', text: 'Plans, prices and categories come from the Billing Module.' })); }));
        root.appendChild(wsGroup('news', 'News', 'newspaper', 'news', titles('news')));
        root.appendChild(wsGroup('discord', 'Discord', 'comments', 'discord', function (b) {
            b.appendChild(wsText('discord.title', 'Title', { max: 80, anchor: 'discord' }));
            b.appendChild(wsText('discord.text', 'Text', { area: true, rows: 2, max: 300, anchor: 'discord' }));
            b.appendChild(h('div', { class: 'ws-row' }, wsText('discord.button_label', 'Button', { max: 30, anchor: 'discord' }), wsText('discord.url', 'Invite Link', { max: 500, anchor: 'discord', ph: 'https://discord.gg/…' })));
        }));
        root.appendChild(wsGroup('locations', 'Locations', 'location-dot', 'locations', function (b) {
            titles('locations')(b);
            b.appendChild(wsToggle('locations.ping', 'Ping Test', 'A "Test my ping" button: the visitor\'s own browser times every location and marks the fastest one. Shows the address of your nodes (Wings) on the page.', 'locations'));
        }));
        root.appendChild(wsGroup('reviews', 'Reviews', 'star', 'reviews', function (b) { titles('reviews')(b); b.appendChild(wsToggle('reviews.submit', 'Customers Can Write Reviews', 'New reviews wait for your approval on Manage Website.', 'reviews')); }));
        root.appendChild(wsGroup('faq', 'FAQ', 'circle-question', 'faq', function (b) {
            titles('faq')(b);
            b.appendChild(wsList('faq.items', { label: 'Questions', max: 40, anchor: 'faq', addLabel: 'Add question', blank: { q: 'New question', a: '' }, title: function (i) { return i.q; }, fields: [{ k: 'q', label: 'Question', max: 200 }, { k: 'a', label: 'Answer', area: true, rows: 3, max: 2000 }] }));
        }));
        root.appendChild(wsGroup('cta', 'Call to Action', 'rocket', 'cta', function (b) {
            b.appendChild(wsText('cta.title', 'Title', { max: 100, anchor: 'cta' }));
            b.appendChild(wsText('cta.text', 'Text', { area: true, rows: 2, max: 300, anchor: 'cta' }));
            b.appendChild(h('div', { class: 'ws-row' }, wsText('cta.button_label', 'Button', { max: 30, anchor: 'cta' }), wsText('cta.button_url', 'Link', { max: 500, anchor: 'cta' })));
        }));
        wsContentMore(root);
    }
    function wsTabNav(root) {
        root.appendChild(wsChoice('navbar.style', 'Navigation Bar', { solid: 'Solid – a normal bar', transparent: 'Transparent – on the hero, glass after scrolling', floating: 'Floating – a rounded bar with space around it' }, function (v) { return wsArt('nav', v); }, 'top'));
        root.appendChild(wsToggle('navbar.auto_hide', 'Hide While Scrolling Down', 'Comes back when scrolling up.'));
        root.appendChild(wsToggle('navbar.mode_toggle', 'Dark / Light Button', null, 'top'));
        root.appendChild(h('div', { class: 'ws-row' }, wsText('navbar.cta_label', 'Menu Button', { max: 30, anchor: 'top', ph: 'Order now', help: 'A highlighted button in the menu. Empty: none.' }), wsText('navbar.cta_url', 'Link', { max: 500, anchor: 'top', ph: '#plans' })));
        root.appendChild(wsList('navbar.links', { label: 'Menu Links', max: 8, anchor: 'top', addLabel: 'Add link', blank: { label: 'New link', url: '#', new_tab: false }, title: function (i) { return i.label; },
            fields: [{ k: 'label', label: 'Text', max: 30 }, { k: 'url', label: 'Link', max: 500, ph: '#plans or https://…' }, { k: 'new_tab', label: 'Open in a new tab', type: 'toggle' }] }));
        var socials = {};
        ((WS.data && WS.data.socials) || ['discord', 'youtube', 'x-twitter', 'instagram', 'globe']).forEach(function (s) { socials[s] = s; });
        root.appendChild(wsGroup('footer', 'Footer', 'shoe-prints', 'footer', function (b) {
            b.appendChild(wsText('footer.about', 'About Text', { area: true, rows: 3, max: 400, anchor: 'footer' }));
            b.appendChild(h('div', { class: 'ws-row' }, wsText('footer.email', 'E-mail', { max: 120, anchor: 'footer' }), wsText('footer.copyright', 'Copyright', { max: 120, anchor: 'footer' })));
            b.appendChild(wsText('footer.address', 'Address', { area: true, rows: 3, max: 200, anchor: 'footer' }));
            b.appendChild(wsList('footer.socials', { label: 'Social Links', max: 10, anchor: 'footer', addLabel: 'Add social link', blank: { icon: 'discord', url: 'https://' }, title: function (i) { return i.icon + '  ' + (i.url || ''); },
                fields: [{ k: 'icon', label: 'Network', type: 'select', options: socials }, { k: 'url', label: 'Link', max: 500 }] }));
            b.appendChild(h('p', { class: 'help', text: 'Footer link columns and legal pages: Manage Website (button at the top).' }));
        }));
        root.appendChild(wsGroup('seo', 'Name & SEO', 'magnifying-glass', null, function (b) {
            b.appendChild(wsText('brand.name', 'Website Name', { max: 40, anchor: 'top', help: 'Empty: the panel name.' }));
            b.appendChild(wsText('brand.tagline', 'Tagline', { max: 160 }));
            b.appendChild(wsText('seo.title', 'Page Title (browser tab, Google)', { max: 80 }));
            b.appendChild(wsText('seo.description', 'Description (Google)', { area: true, rows: 2, max: 300 }));
        }));
    }
    /* ---- 1.8.38: website presets, layouts per section, the new sections */
    var WS_VARIANT_NAMES = {
        bento: 'Bento', grid: 'Grid', list: 'List', icons: 'Icons', large: 'Big tiles', compact: 'Compact', store: 'Store (side list)', tabs: 'Tabs on top', pricing: 'Pricing (savings per period)',
        carousel: 'Carousel', banner: 'Banner', card: 'Card', pills: 'Pills', side: 'Title on the side', centered: 'Centred', twocol: 'Two columns',
        split: 'Split', minimal: 'Minimal', band: 'Band', cards: 'Cards', numbers: 'Numbers', timeline: 'Timeline', right: 'Picture right', left: 'Picture left',
        strip: 'Moving strip', wide: 'Wide', table: 'Table', zigzag: 'Zig-zag', stacked: 'Stacked', search: 'Search box'
    };
    var WS_BG_NAMES = { 'default': 'Plain', soft: 'Soft', accent: 'Accent', contrast: 'Contrast', image: 'Image' };
    function wsPresetArt(p) {
        var card = col('color_card', '#151517'), line = col('color_border', '#26262b'), pri = (p.design && p.design.colors === 'own' && p.design.primary) || col('color_primary', '#4a63ff'), hi = '#e6e6ea', fg = col('color_muted', '#8b8b96');
        var r = Math.min(6, Math.round((p.design.radius || 12) / 4)), btnR = p.design.buttons === 'pill' ? 5 : p.design.buttons === 'square' ? 0.5 : 2.5;
        var o = R(0, 0, 160, 100, col('color_background', '#0e0e10'));
        if (p.design.pattern === 'grid') for (var g = 0; g < 160; g += 10) o += R(g, 0, .5, 100, fg, 0, ' opacity=".18"') + (g < 100 ? R(0, g, 160, .5, fg, 0, ' opacity=".18"') : '');
        if (p.design.pattern === 'dots') for (var dx = 5; dx < 160; dx += 8) for (var dy = 5; dy < 100; dy += 8) o += '<circle cx="' + dx + '" cy="' + dy + '" r=".7" fill="' + fg + '" opacity=".4"/>';
        if (p.design.pattern === 'lines') for (var l = -100; l < 160; l += 8) o += '<path d="M' + l + ' 100L' + (l + 100) + ' 0" stroke="' + fg + '" stroke-opacity=".16"/>';
        // navbar
        o += p.navbar.style === 'floating' ? R(10, 4, 140, 9, card, 4.5, ' stroke="' + line + '"') : p.navbar.style === 'transparent' ? '' : R(0, 0, 160, 11, card);
        o += R(16, 6.5, 14, 3, hi, 1.5) + R(122, 5, 22, 6, pri, btnR);
        // hero
        var hh = { compact: 26, auto: 34, tall: 40, screen: 46 }[p.design.hero_height] || 34;
        if (p.hero.layout === 'slider' || p.design.hero_bg === 'image') o += R(0, 11, 160, hh, pri, 0, ' opacity=".22"') + '<path d="M0 ' + (11 + hh) + 'L50 ' + (11 + hh * .45) + 'L90 ' + (11 + hh * .75) + 'L160 ' + (11 + hh * .35) + 'V' + (11 + hh) + 'Z" fill="' + pri + '" opacity=".18"/>';
        else if (p.design.hero_bg === 'mesh' || p.design.hero_bg === 'gradient') o += '<circle cx="40" cy="' + (11 + hh * .4) + '" r="' + hh * .7 + '" fill="' + pri + '" opacity=".16"/><circle cx="125" cy="' + (11 + hh * .7) + '" r="' + hh * .5 + '" fill="' + col('color_accent', '#22d3ee') + '" opacity=".12"/>';
        if (p.hero.layout === 'deploy') o += R(14, 18, 50, 5, hi, 2) + R(14, 26, 36, 3, fg, 1.5, ' opacity=".7"') + R(14, 33, 22, 7, pri, btnR) + R(92, 14, 54, hh - 4, card, r, ' stroke="' + line + '"') + R(97, 20, 12, 7, pri, 2, ' opacity=".5"') + R(111, 20, 12, 7, fg, 2, ' opacity=".25"') + R(97, 31, 44, 6, 'none', 1.5, ' stroke="' + pri + '"') + R(97, 40, 44, 6, 'none', 1.5, ' stroke="' + line + '"');
        else if (p.hero.layout === 'split') o += R(14, 18, 54, 5, hi, 2) + R(14, 26, 40, 3, fg, 1.5, ' opacity=".7"') + R(14, 33, 22, 7, pri, btnR) + R(88, 15, 58, hh - 6, card, r, ' stroke="' + line + '"') + R(94, 21, 30, 3, fg, 1.5, ' opacity=".6"');
        else if (p.hero.layout === 'slider') o += R(14, 20, 60, 6, '#fff', 2) + R(14, 29, 40, 3, '#fff', 1.5, ' opacity=".7"') + R(14, 36, 24, 7, pri, btnR) + '<circle cx="74" cy="' + (8 + hh) + '" r="1.6" fill="#fff"/><circle cx="80" cy="' + (8 + hh) + '" r="1.6" fill="#fff" opacity=".4"/><circle cx="86" cy="' + (8 + hh) + '" r="1.6" fill="#fff" opacity=".4"/>';
        else o += R(45, 11 + hh * .28, 70, 5, hi, 2) + R(55, 11 + hh * .28 + 8, 50, 3, fg, 1.5, ' opacity=".7"') + R(58, 11 + hh * .28 + 15, 20, 7, pri, btnR) + R(82, 11 + hh * .28 + 15, 20, 7, 'none', btnR, ' stroke="' + line + '"');
        // sections as rows
        var y = 13 + hh, left = p.design.align === 'left';
        (p.sections || []).slice(0, 5).forEach(function (s, i) {
            if (y > 92) return;
            var bgc = s.bg === 'accent' ? pri : s.bg === 'soft' || (p.design.alt && i % 2) ? fg : null;
            if (bgc) o += R(0, y - 1, 160, 13, bgc, 0, ' opacity="' + (s.bg === 'accent' ? '.28' : '.07') + '"');
            o += R(left ? 14 : 62, y + 1, 36, 2.6, hi, 1.3, ' opacity=".8"');
            var n = s.variant === 'list' || s.variant === 'table' ? 1 : s.variant === 'large' || s.variant === 'split' ? 2 : 4;
            var w = (132 - (n - 1) * 4) / n;
            for (var k = 0; k < n; k++) o += R(14 + k * (w + 4), y + 5, w, 6, card, Math.min(2, r), ' stroke="' + line + '" stroke-width=".6"');
            y += 14;
        });
        return '<svg viewBox="0 0 160 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' + o + '</svg>';
    }
    function wsApplyPreset(id, keepTexts) {
        var p = WS.data && WS.data.presets && WS.data.presets[id];
        if (!p || !WS.cfg) return;
        var c = WS.cfg;
        c.design = Object.assign({}, c.design || {}, p.design);
        var hasGames = ((WS.data && WS.data.categories) || []).some(function (x) { return x.visible; });
        c.hero.layout = p.hero.layout === 'slider' && !hasGames ? 'center' : p.hero.layout;
        if (p.hero.mockup !== undefined) c.hero.mockup = p.hero.mockup;
        if (!keepTexts) ['badge', 'title', 'highlight', 'subtitle', 'cta1_label', 'cta2_label'].forEach(function (k) { if (p.hero[k] !== undefined) c.hero[k] = p.hero[k]; });
        c.navbar.style = p.navbar.style;
        if (!keepTexts || !c.navbar.cta_label) c.navbar.cta_label = p.navbar.cta_label || '';
        var byId = {};
        (c.sections || []).forEach(function (s) { byId[s.id] = s; });
        var used = {};
        var next = p.sections.map(function (ps) {
            used[ps.id] = true;
            var old = byId[ps.id] || { id: ps.id, bg_image: '', eyebrow: '' };
            return { id: ps.id, on: true, variant: ps.variant || ((WS.data.variants || {})[ps.id] || [''])[0], bg: ps.bg || 'default', bg_image: old.bg_image || '', eyebrow: keepTexts ? (old.eyebrow || '') : (ps.eyebrow || '') };
        });
        (c.sections || []).forEach(function (s) { if (!used[s.id]) next.push(Object.assign({}, s, { on: false })); });
        c.sections = next;
        wsChanged('top');
        wsDraw();
        toast(p.name + ' applied. Change anything you like, then Save Changes.');
    }
    function wsTabPresets(root) {
        var keep = storeGet('nexora:ws-keep', '1') === '1';
        var cb = h('input', { type: 'checkbox', role: 'switch', checked: keep ? 'checked' : false });
        cb.addEventListener('change', function () { storeSet('nexora:ws-keep', cb.checked ? '1' : '0'); });
        root.appendChild(h('div', { class: 'field' }, h('label', { class: 'switch-row' + (keep ? ' on' : '') },
            h('span', { class: 'switch-text' }, h('span', { class: 'switch-label', text: 'Keep My Texts' }), h('span', { class: 'switch-help', text: 'On: only the look, the layouts and the order of the sections change. Off: the preset also writes its own hero and menu texts.' })),
            cb, h('span', { class: 'switch', 'aria-hidden': 'true' }))));
        var grid = h('div', { class: 'wsp-grid' });
        var presets = (WS.data && WS.data.presets) || {};
        Object.keys(presets).forEach(function (id) {
            var p = presets[id];
            var b = h('button', { type: 'button', class: 'wsp' },
                h('span', { class: 'wsp-art', html: wsPresetArt(p) }),
                h('span', { class: 'wsp-t' }, h('strong', { text: p.name }), h('em', { text: p.tag })),
                h('small', { text: p.text }),
                h('span', { class: 'wsp-secs', text: p.sections.length + ' sections · ' + p.sections.map(function (s) { return WS_SECTION_NAMES[s.id] || s.id; }).slice(0, 4).join(', ') + (p.sections.length > 4 ? '…' : '') }));
            b.addEventListener('click', function () {
                var keepNow = storeGet('nexora:ws-keep', '1') === '1';
                ask({ title: 'Use the ' + p.name + ' preset?', text: keepNow ? 'The design, layouts and section order change; your texts stay. You see it in the preview before you save.' : 'The design, layouts, section order AND the hero and menu texts change. You see it before you save.', icon: 'swatchbook', confirm: 'Use ' + p.name }, function () { wsApplyPreset(id, keepNow); });
            });
            grid.appendChild(b);
        });
        root.appendChild(grid);
        root.appendChild(h('p', { class: 'help ws-note', html: '<i class="fa-solid fa-circle-info"></i> Presets only change the website. Undo with Ctrl+Z, nothing is public until Save Changes.' }));
    }
    function wsSectionSettings(sec, i) {
        var box = h('div', { class: 'ws-sec-set' });
        var variants = ((WS.data && WS.data.variants) || {})[sec.id] || [];
        if (variants.length > 1) {
            var vo = {};
            variants.forEach(function (v) { vo[v] = WS_VARIANT_NAMES[v] || v; });
            box.appendChild(wsPills('sections.' + i + '.variant', 'Layout', vo, null, sec.id));
        }
        box.appendChild(wsPills('sections.' + i + '.bg', 'Background', WS_BG_NAMES, null, sec.id));
        if (sec.bg === 'image') box.appendChild(wsImage('sections.' + i + '.bg_image', 'Background Image'));
        var eb = ((WS.data && WS.data.eyebrows) || {})[sec.id] || '';
        box.appendChild(wsText('sections.' + i + '.eyebrow', 'Small Label Above the Title', { max: 40, anchor: sec.id, ph: eb || 'none', help: 'Empty: "' + (eb || '–') + '".' }));
        return box;
    }
    function wsDesignMore(root) {
        root.appendChild(h('div', { class: 'heading' }, h('h3', { text: 'Colours & Type' })));
        root.appendChild(wsPills('design.colors', 'Website Colours', { theme: 'Theme colours – same as the panel', own: 'Own colours – only for the website' }));
        if (wsGet('design.colors') === 'own') {
            root.appendChild(h('div', { class: 'ws-row' }, wsColor('design.primary', 'Primary'), wsColor('design.accent', 'Accent')));
        }
        var fonts = { theme: 'Same as the panel' };
        Object.keys((WS.data && WS.data.fonts) || {}).forEach(function (k) { fonts[k] = WS.data.fonts[k]; });
        root.appendChild(wsSelect('design.font', 'Title Font', fonts, 'top'));
        root.appendChild(wsRange('design.body_size', 'Text Size (px)', 14, 18, 1, ' px'));
        root.appendChild(wsPills('design.btn_fill', 'Main Buttons', { gradient: 'Gradient', solid: 'Solid', outline: 'Outline', glass: 'Glass' }));
        root.appendChild(h('div', { class: 'heading' }, h('h3', { text: 'Hero Background' })));
        root.appendChild(wsPills('design.hero_bg', 'Background', { image: 'Image – your picture (Hero tab)', gradient: 'Gradient – theme colours', mesh: 'Mesh – soft colour clouds', solid: 'Solid – plain background', video: 'Video – a looping clip' }, null, 'top'));
        if (wsGet('design.hero_bg') === 'video') root.appendChild(wsText('design.hero_video', 'Video Link (.mp4 or .webm)', { max: 300, anchor: 'top', ph: 'https://…/clip.mp4', help: 'A short, silent clip (5–15 s, under 8 MB). It plays muted in a loop; phones show the hero image instead.' }));
        root.appendChild(h('div', { class: 'heading' }, h('h3', { text: 'Extras' })));
        root.appendChild(wsPills('design.footer', 'Footer', { columns: 'Columns – about text, links and socials', centered: 'Centred – everything in the middle', minimal: 'Minimal – one slim line' }, null, 'footer'));
        root.appendChild(wsToggle('design.back_top', 'Back to Top Button', 'A small button bottom right after scrolling down.'));
        root.appendChild(wsToggle('design.float.on', 'Floating Support Button', 'Always visible bottom left: Discord, live chat, tickets...'));
        if (wsGet('design.float.on')) {
            root.appendChild(h('div', { class: 'ws-row' },
                wsSelect('design.float.icon', 'Icon', { discord: 'Discord', headset: 'Headset', comments: 'Chat', ticket: 'Ticket', envelope: 'E-mail', 'life-ring': 'Help', 'cart-shopping': 'Shop' }),
                wsText('design.float.label', 'Text', { max: 24 })));
            root.appendChild(wsText('design.float.url', 'Link', { max: 500, ph: 'https://discord.gg/…' }));
        }
    }
    function wsColor(path, label) {
        var v = String(wsGet(path) || '#4f7cff');
        var pick = h('input', { type: 'color', value: v });
        var hex = h('input', { type: 'text', class: 'hex', value: v, maxlength: '7' });
        var apply = function (x) { if (/^#[0-9a-fA-F]{6}$/.test(x)) { pick.value = x; hex.value = x; wsSet(path, x.toLowerCase(), 'top'); } };
        pick.addEventListener('input', function () { apply(pick.value); });
        hex.addEventListener('input', function () { apply(hex.value); });
        return wsField(label, h('div', { class: 'colorrow' }, pick, hex));
    }
    function wsContentMore(root) {
        var titles = function (id) { return function (b) { b.appendChild(wsText(id + '.title', 'Title', { max: 80, anchor: id })); b.appendChild(wsText(id + '.subtitle', 'Text', { area: true, rows: 2, max: 300, anchor: id })); }; };
        var icon = { k: 'icon', label: 'Icon (Font Awesome name)', max: 40, ph: 'bolt' };
        root.appendChild(h('div', { class: 'heading ws-new-head' }, h('h3', { text: 'New sections' }), h('p', { class: 'help', text: 'Switch them on in the Sections tab (or use a preset).' })));
        root.appendChild(wsGroup('stats', 'Numbers Band', 'chart-simple', 'stats', function (b) {
            titles('stats')(b);
            b.appendChild(wsToggle('stats.live', 'Live Numbers', 'The real numbers of this panel: plans, servers, users and locations. Off: your own numbers below.', 'stats'));
            if (!wsGet('stats.live')) b.appendChild(wsList('stats.items', { label: 'Numbers', max: 6, anchor: 'stats', addLabel: 'Add number', blank: { icon: 'star', value: '', label: '' }, title: function (i) { return (i.value || '') + ' ' + (i.label || ''); }, fields: [icon, { k: 'value', label: 'Value', max: 24, ph: '99.99%' }, { k: 'label', label: 'Label', max: 50, ph: 'Uptime' }] }));
        }));
        root.appendChild(wsGroup('steps', 'How It Works', 'list-ol', 'steps', function (b) {
            titles('steps')(b);
            b.appendChild(wsList('steps.items', { label: 'Steps', max: 6, anchor: 'steps', addLabel: 'Add step', blank: { icon: 'circle', title: 'New step', text: '' }, title: function (i) { return i.title; }, fields: [icon, { k: 'title', label: 'Title', max: 60 }, { k: 'text', label: 'Text', area: true, rows: 2, max: 300 }] }));
        }));
        root.appendChild(wsGroup('hardware', 'Hardware', 'microchip', 'hardware', function (b) {
            titles('hardware')(b);
            b.appendChild(wsImage('hardware.image', 'Picture (Split layout)', 'A photo of your servers or data centre. Empty: a drawing in the theme colours.'));
            b.appendChild(wsList('hardware.items', { label: 'Specs', max: 9, anchor: 'hardware', addLabel: 'Add spec', blank: { icon: 'microchip', title: 'New spec', text: '', spec: '' }, title: function (i) { return i.title + (i.spec ? ' · ' + i.spec : ''); }, fields: [icon, { k: 'title', label: 'Title', max: 60 }, { k: 'spec', label: 'Value (badge)', max: 24, ph: '5 GHz' }, { k: 'text', label: 'Text', area: true, rows: 2, max: 300 }] }));
        }));
        root.appendChild(wsGroup('panel', 'Panel Showcase', 'display', 'panel', function (b) {
            titles('panel')(b);
            b.appendChild(wsImage('panel.image', 'Screenshot', 'A screenshot of your panel. Empty: a live drawing of the panel in your colours.'));
            b.appendChild(h('div', { class: 'ws-row' }, wsText('panel.button_label', 'Button', { max: 30, anchor: 'panel' }), wsText('panel.button_url', 'Link', { max: 500, anchor: 'panel' })));
            b.appendChild(wsList('panel.items', { label: 'Highlights', max: 10, anchor: 'panel', addLabel: 'Add highlight', blank: { icon: 'check', title: 'New highlight' }, title: function (i) { return i.title; }, fields: [icon, { k: 'title', label: 'Text', max: 60 }] }));
        }));
        root.appendChild(wsGroup('partners', 'Partners & Logos', 'handshake', 'partners', function (b) {
            titles('partners')(b);
            b.appendChild(wsList('partners.items', { label: 'Logos', max: 24, anchor: 'partners', addLabel: 'Add logo', blank: { name: 'Partner', image: '', url: '' }, title: function (i) { return i.name || i.image; }, fields: [{ k: 'name', label: 'Name', max: 40 }, { k: 'image', label: 'Logo address (upload in Brand or use https://…)', max: 500, ph: '/nexora/uploads/…' }, { k: 'url', label: 'Link (optional)', max: 500 }] }));
        }));
        root.appendChild(wsGroup('video', 'Video', 'circle-play', 'video', function (b) {
            titles('video')(b);
            b.appendChild(wsText('video.url', 'YouTube Link or .mp4', { max: 300, anchor: 'video', ph: 'https://youtu.be/…', help: 'YouTube videos load only when the visitor presses play (fast page, no tracking before).' }));
        }));
        root.appendChild(wsGroup('support', 'Support Channels', 'headset', 'support', function (b) {
            titles('support')(b);
            b.appendChild(wsText('support.badge', 'Badge', { max: 80, anchor: 'support', ph: 'Average reply under 15 minutes' }));
            b.appendChild(wsList('support.items', { label: 'Channels', max: 6, anchor: 'support', addLabel: 'Add channel', blank: { icon: 'headset', title: 'New channel', text: '', label: '', url: '' }, title: function (i) { return i.title; }, fields: [icon, { k: 'title', label: 'Title', max: 60 }, { k: 'text', label: 'Text', area: true, rows: 2, max: 300 }, { k: 'label', label: 'Button', max: 30 }, { k: 'url', label: 'Link', max: 500 }] }));
        }));
        root.appendChild(wsGroup('promo', 'Promo & Countdown', 'tag', 'promo', function (b) {
            b.appendChild(wsText('promo.title', 'Title', { max: 80, anchor: 'promo' }));
            b.appendChild(wsText('promo.text', 'Text', { area: true, rows: 2, max: 300, anchor: 'promo' }));
            b.appendChild(h('div', { class: 'ws-row' }, wsText('promo.code', 'Coupon Code', { max: 30, anchor: 'promo', ph: 'LAUNCH25' }), wsDate('promo.ends', 'Ends (countdown)')));
            b.appendChild(h('div', { class: 'ws-row' }, wsText('promo.button_label', 'Button', { max: 30, anchor: 'promo' }), wsText('promo.button_url', 'Link', { max: 500, anchor: 'promo' })));
            b.appendChild(h('p', { class: 'help', text: 'After the end date the section hides by itself. The code is copied with one click. Create the coupon in Admin → Billing Module.' }));
        }));
        root.appendChild(wsGroup('compare', 'Comparison', 'table-columns', 'compare', function (b) {
            titles('compare')(b);
            b.appendChild(h('div', { class: 'ws-row' }, wsText('compare.col_us', 'Your Column', { max: 40, anchor: 'compare', ph: 'Your site name' }), wsText('compare.col_them', 'Other Column', { max: 40, anchor: 'compare' })));
            b.appendChild(wsList('compare.rows', { label: 'Rows (yes / no or a short text)', max: 16, anchor: 'compare', addLabel: 'Add row', blank: { label: 'New row', us: 'yes', them: 'no' }, title: function (i) { return i.label; }, fields: [{ k: 'label', label: 'Feature', max: 80 }, { k: 'us', label: 'You', max: 40, ph: 'yes' }, { k: 'them', label: 'Others', max: 40, ph: 'no' }] }));
        }));
        root.appendChild(wsGroup('textimage', 'Text & Picture Blocks', 'image', 'textimage', function (b) {
            b.appendChild(wsList('textimage.items', { label: 'Blocks', max: 6, anchor: 'textimage', addLabel: 'Add block', blank: { title: 'New block', text: '', image: '', button_label: '', button_url: '' }, title: function (i) { return i.title; }, fields: [{ k: 'title', label: 'Title', max: 80 }, { k: 'text', label: 'Text', area: true, rows: 3, max: 1200 }, { k: 'image', label: 'Picture address', max: 500, ph: 'https://… or /nexora/uploads/…' }, { k: 'button_label', label: 'Button', max: 30 }, { k: 'button_url', label: 'Link', max: 500 }] }));
        }));
        root.appendChild(wsGroup('finder', 'Plan Finder', 'wand-magic-sparkles', 'finder', function (b) {
            titles('finder')(b);
            b.appendChild(h('p', { class: 'help', text: 'Visitors answer three questions (game, players, mods) and get the right plan of your Billing Module, with an Order button. It uses the memory of your plans, nothing to set up.' }));
        }));
        root.appendChild(wsGroup('help', 'Help Center', 'book-open', 'help', function (b) {
            titles('help')(b);
            b.appendChild(h('p', { class: 'help', text: WS.data && WS.data.kb ? 'Shows a search box and the popular articles of your Help Center.' : 'Switch on Addons → Help Center first; until then this section stays hidden.' }));
        }));
    }
    function wsDate(path, label) {
        var el = h('input', { type: 'datetime-local', value: String(wsGet(path) || '') });
        el.addEventListener('change', function () { wsSet(path, el.value, 'promo'); });
        return wsField(label, el);
    }

    var WS_TABS = [['presets', 'Presets', 'swatchbook'], ['design', 'Design', 'palette'], ['hero', 'Hero', 'star'], ['sections', 'Sections', 'layer-group'], ['content', 'Content', 'pen-to-square'], ['nav', 'Menu', 'bars']];
    function wsDraw() {
        var root = WS.root;
        if (!root || !root.isConnected) return;
        var keep = fieldsEl.scrollTop;
        root.innerHTML = '';
        if (WS.loading || (!WS.cfg && !WS.error)) { root.appendChild(h('div', { class: 'ws-loading', html: '<i class="fa-solid fa-circle-notch fa-spin"></i> Loading the website…' })); return; }
        if (WS.error) {
            root.appendChild(h('div', { class: 'note' }, h('span', { text: 'The website settings could not be loaded: ' + WS.error }), ' ', h('button', { type: 'button', class: 'btn small', text: 'Try again', onclick: function () { wsLoad(); wsDraw(); } })));
            return;
        }
        if (WS.data && !WS.data.billing) root.appendChild(h('p', { class: 'note', html: '<i class="fa-solid fa-triangle-exclamation"></i> The website needs the <b>Billing Module</b> addon (plans and checkout come from it). The preview works anyway.' }));
        var tabs = h('div', { class: 'ws-tabs', role: 'tablist' });
        WS_TABS.forEach(function (t) {
            var b = h('button', { type: 'button', role: 'tab', class: 'ws-tab' + (WS.tab === t[0] ? ' on' : ''), 'aria-selected': WS.tab === t[0] ? 'true' : 'false', html: '<i class="fa-solid fa-' + t[2] + '"></i><span>' + t[1] + '</span>' });
            b.addEventListener('click', function () { WS.tab = t[0]; storeSet('nexora:ws-tab', t[0]); fieldsEl.scrollTop = 0; wsDraw(); if (t[0] === 'hero' || t[0] === 'nav') wsScrollPreview('top'); });
            tabs.appendChild(b);
        });
        root.appendChild(h('div', { class: 'ws-bar' }, tabs,
            h('div', { class: 'ws-links' },
                h('a', { class: 'btn small', href: '/home', target: '_blank', rel: 'noopener', html: '<i class="fa-solid fa-arrow-up-right-from-square"></i> Live site' }),
                h('a', { class: 'btn small', href: '/?website=admin', target: '_blank', rel: 'noopener', html: '<i class="fa-solid fa-pen-ruler"></i> Pages, reviews & more' }))));
        var body = h('div', { class: 'ws-body' });
        ({ presets: wsTabPresets, design: wsTabDesign, hero: wsTabHero, sections: wsTabSections, content: wsTabContent, nav: wsTabNav }[WS.tab] || wsTabDesign)(body);
        root.appendChild(body);
        WS.foot = h('p', { class: 'help ws-foot' });
        root.appendChild(WS.foot);
        wsFoot();
        fieldsEl.scrollTop = keep;
    }
    function websiteEditor() {
        var root = h('div', { class: 'ws' });
        WS.root = root;
        if (state.values.home_enabled !== '1') {
            root.appendChild(h('div', { class: 'note' }, h('span', { text: 'Turn on the All-in-One Website addon to edit the home page.' }), ' ',
                h('button', { type: 'button', class: 'btn small', text: 'Open Addons', onclick: function () { state.section = 'addons'; state.addon = 'website'; render(); } })));
            return root;
        }
        if (!WS.cfg && !WS.loading && !WS.error) wsLoad();
        setTimeout(wsDraw, 0);
        return root;
    }

    /* ------------------------------------------------------- addon hub */
    /* 1.8.15: a tidy list grouped by category, with search (also inside the addon settings), filters,
       sorting, List / Grid view and a toolbar that stays on top while scrolling. */

    var ADDON_GROUPS = [
        { id: 'site', name: 'Website & Billing', icon: 'globe', tags: ['Website', 'Billing', 'Money'] },
        { id: 'hosting', name: 'Hosting & Servers', icon: 'server', tags: ['Hosting', 'Servers', 'Panel', 'Backups', 'App', 'Discord'] },
        { id: 'games', name: 'Games', icon: 'gamepad', tags: ['Minecraft', 'FiveM', 'Rust', 'DayZ', 'Hytale'] },
        { id: 'signin', name: 'Sign in & Security', icon: 'shield-halved', tags: ['Sign in', 'Security', 'Legal'] },
        { id: 'support', name: 'Support & Community', icon: 'life-ring', tags: ['Support'] }
    ];
    var addonFilter = storeGet('nexora:ah-filter', 'all');
    var addonQuery = '';
    var addonView = storeGet('nexora:ah-view', 'list');
    var addonSort = storeGet('nexora:ah-sort', 'default');
    function addonGroupOf(a) {
        for (var i = 0; i < ADDON_GROUPS.length; i++) if (ADDON_GROUPS[i].tags.indexOf(a.tag) !== -1) return ADDON_GROUPS[i];
        return { id: 'more', name: 'More', icon: 'puzzle-piece', tags: [] };
    }
    function addonEggKey(a) {
        var f = (a.fields || []).filter(function (x) { return x.type === 'eggpicker'; })[0];
        return f ? f.key : null;
    }
    /** Text with the searched part marked, built from text nodes (never HTML). */
    function markText(text, needle) {
        var span = h('span');
        text = String(text || '');
        var at = needle ? text.toLowerCase().indexOf(needle) : -1;
        if (at < 0) { span.textContent = text; return span; }
        span.appendChild(document.createTextNode(text.slice(0, at)));
        span.appendChild(h('mark', { text: text.slice(at, at + needle.length) }));
        span.appendChild(document.createTextNode(text.slice(at + needle.length)));
        return span;
    }
    function addonHub(s) {
        var root = h('div', { class: 'hub ah' });
        var all = s.addons || [];
        var isOn = function (a) { return !a.toggle || state.values[a.toggle] === '1'; };
        var onCount = all.filter(isOn).length;
        var collapsed = {};
        try { collapsed = JSON.parse(storeGet('nexora:ah-closed', '{}')) || {}; } catch (e) { collapsed = {}; }

        root.appendChild(h('div', { class: 'title hub-title' },
            h('span', { class: 'title-ico', html: svg('puzzle') }),
            h('div', {}, h('h2', { text: s.title }), h('p', { text: onCount + ' of ' + all.length + ' addons enabled. Switch one on here, click it to set it up.' })),
            h('span', { class: 'hub-ring', style: '--p:' + Math.round((onCount / Math.max(1, all.length)) * 100), title: onCount + ' enabled' }, h('b', { text: String(onCount) }))
        ));

        // 1.8.38: every addon has a guide in the Help Center.
        root.appendChild(h('button', { type: 'button', class: 'hc-banner', onclick: function () { HC.cat = 'addons'; HC.open = null; hcOpen(null); } },
            h('i', { class: 'fa-solid fa-book-open' }),
            h('span', {}, h('strong', { text: 'Help Center' }), h('small', { text: 'Step by step guides for all ' + all.length + ' addons, every setting explained.' })),
            h('i', { class: 'fa-solid fa-arrow-right' })));

        // ---- toolbar (sticky)
        var bar = h('div', { class: 'ah-bar' });
        var q = h('input', { type: 'search', class: 'hub-search ah-search', placeholder: 'Search addons and their settings…', value: addonQuery, 'aria-label': 'Search addons' });
        var count = h('span', { class: 'ah-count' });
        var sort = h('select', { class: 'ah-sort', 'aria-label': 'Sort addons' });
        [['default', 'Recommended'], ['az', 'Name A–Z'], ['on', 'Enabled first'], ['new', 'New first']].forEach(function (o) {
            var op = h('option', { value: o[0], text: o[1] });
            if (addonSort === o[0]) op.selected = true;
            sort.appendChild(op);
        });
        sort.addEventListener('change', function () { addonSort = sort.value; storeSet('nexora:ah-sort', addonSort); draw(); });
        var views = h('div', { class: 'ah-views', role: 'group', 'aria-label': 'View' });
        [['list', 'list', 'List'], ['grid', 'table-cells-large', 'Grid']].forEach(function (vw) {
            var b = h('button', { type: 'button', class: addonView === vw[0] ? 'on' : '', title: vw[2] + ' view', 'aria-pressed': addonView === vw[0] ? 'true' : 'false', html: '<i class="fa-solid fa-' + vw[1] + '"></i>' });
            b.addEventListener('click', function () {
                addonView = vw[0]; storeSet('nexora:ah-view', addonView);
                views.querySelectorAll('button').forEach(function (x) { x.className = ''; x.setAttribute('aria-pressed', 'false'); });
                b.className = 'on'; b.setAttribute('aria-pressed', 'true'); draw();
            });
            views.appendChild(b);
        });
        bar.appendChild(h('div', { class: 'ah-row1' }, h('div', { class: 'ah-searchwrap' }, q, count)));
        bar.appendChild(h('div', { class: 'ah-row2' }, sort, views));

        // ---- category chips
        var chips = h('div', { class: 'ah-chips', role: 'tablist' });
        var used = {};
        all.forEach(function (a) { var g = addonGroupOf(a); used[g.id] = (used[g.id] || 0) + 1; });
        var filters = [['all', 'All', 'layer-group', all.length], ['on', 'Enabled', 'circle-check', onCount], ['off', 'Off', 'circle', all.length - onCount]];
        ADDON_GROUPS.concat([{ id: 'more', name: 'More', icon: 'puzzle-piece' }]).forEach(function (g) { if (used[g.id]) filters.push(['g:' + g.id, g.name, g.icon, used[g.id]]); });
        if (!filters.some(function (f) { return f[0] === addonFilter; })) addonFilter = 'all';
        filters.forEach(function (f) {
            var b = h('button', { type: 'button', role: 'tab', class: 'ah-chip' + (addonFilter === f[0] ? ' on' : ''), 'aria-selected': addonFilter === f[0] ? 'true' : 'false' },
                h('i', { class: 'fa-solid fa-' + f[2] }), h('span', { text: f[1] }), h('small', { text: String(f[3]) }));
            b.addEventListener('click', function () {
                addonFilter = f[0]; storeSet('nexora:ah-filter', addonFilter);
                chips.querySelectorAll('.ah-chip').forEach(function (x) { x.classList.remove('on'); x.setAttribute('aria-selected', 'false'); });
                b.classList.add('on'); b.setAttribute('aria-selected', 'true'); draw();
            });
            chips.appendChild(b);
        });
        bar.appendChild(chips);
        root.appendChild(bar);
        // Keep the picked category visible in the sideways chip row.
        setTimeout(function () {
            var act = chips.querySelector('.ah-chip.on');
            if (act && (act.offsetLeft + act.offsetWidth > chips.scrollLeft + chips.clientWidth || act.offsetLeft < chips.scrollLeft)) chips.scrollLeft = act.offsetLeft - 8;
        }, 0);

        var list = h('div', { class: 'ah-list' });
        root.appendChild(list);
        var tq = 0;
        q.addEventListener('input', function () { addonQuery = q.value; clearTimeout(tq); tq = setTimeout(draw, 90); });
        q.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && q.value) { e.stopPropagation(); q.value = ''; addonQuery = ''; draw(); }
            if (e.key === 'Enter') { var first = list.querySelector('.ah-item'); if (first) first.click(); }
        });

        function fieldHit(a, needle) {
            if (!needle) return '';
            var f = (a.fields || []).filter(function (x) { return x.label && String(x.label).toLowerCase().indexOf(needle) !== -1; })[0];
            return f ? String(f.label) : '';
        }
        function item(a, needle) {
            var on = isOn(a), g = addonGroupOf(a);
            var sw = null;
            if (a.toggle) {
                var cb = h('input', { type: 'checkbox', role: 'switch', checked: on ? 'checked' : false, 'aria-label': 'Enable ' + a.title });
                cb.addEventListener('click', function (e) { e.stopPropagation(); });
                cb.addEventListener('change', function () { set(a.toggle, cb.checked ? '1' : '0'); render(); toast(a.title + (cb.checked ? ' enabled' : ' disabled') + '. Remember to save.'); });
                sw = h('label', { class: 'addon-switch', title: on ? 'Turn off' : 'Turn on', onclick: function (e) { e.stopPropagation(); } }, cb, h('span', { class: 'switch' }));
            } else {
                sw = h('span', { class: 'ah-always', title: 'Always available', text: 'Built in' });
            }
            var eggKey = addonEggKey(a);
            var eggs = eggKey ? String(state.values[eggKey] || '').split(',').filter(Boolean).length : -1;
            var meta = eggKey
                ? (eggs ? h('span', { class: 'hub-meta', html: '<i class="fa-solid fa-egg"></i> ' + eggs + ' egg' + (eggs === 1 ? '' : 's') })
                    : (on ? h('span', { class: 'hub-meta is-warn', html: '<i class="fa-solid fa-triangle-exclamation"></i> Pick eggs' }) : null))
                : null;
            var hit = fieldHit(a, needle);
            var el = h('div', { class: 'ah-item' + (on ? ' on' : '') + (a['new'] ? ' is-new' : ''), role: 'button', tabindex: '0', 'data-group': g.id, 'aria-label': a.title + (on ? ', enabled' : ', off') },
                h('span', { class: 'addon-logo', html: addonLogo(a.logo) }),
                h('div', { class: 'ah-main' },
                    h('div', { class: 'ah-name' }, h('strong', {}, markText(a.title, needle)), a['new'] ? h('em', { class: 'new-pill', text: 'New' }) : null),
                    h('p', { class: 'ah-text' }, markText(a.text, needle)),
                    hit ? h('p', { class: 'ah-hit', html: '<i class="fa-solid fa-sliders"></i> ' }, markText(hit, needle)) : null,
                    h('div', { class: 'ah-foot' }, h('span', { class: 'hub-state' + (on ? ' on' : ''), html: on ? '<i class="dot"></i>Enabled' : 'Off' }), a.tag ? h('span', { class: 'ah-tag', text: a.tag }) : null, meta)
                ),
                h('div', { class: 'ah-side' }, sw, h('i', { class: 'fa-solid fa-chevron-right ah-go', 'aria-hidden': 'true' }))
            );
            var open = function () { state.addon = a.id; fieldsEl.scrollTop = 0; render(); };
            el.addEventListener('click', open);
            el.addEventListener('keydown', function (e) {
                if (e.target !== el) return;
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); }
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                    e.preventDefault();
                    var items = Array.prototype.slice.call(list.querySelectorAll('.ah-item'));
                    var nx = items[items.indexOf(el) + (e.key === 'ArrowDown' ? 1 : -1)];
                    if (nx) nx.focus();
                }
            });
            return el;
        }

        function draw() {
            list.innerHTML = '';
            list.className = 'ah-list is-' + addonView;
            var needle = addonQuery.trim().toLowerCase();
            var shown = all.filter(function (a) {
                if (addonFilter === 'on' && !isOn(a)) return false;
                if (addonFilter === 'off' && isOn(a)) return false;
                if (addonFilter.indexOf('g:') === 0 && addonGroupOf(a).id !== addonFilter.slice(2)) return false;
                return !needle || (a.title + ' ' + a.text + ' ' + (a.tag || '')).toLowerCase().indexOf(needle) !== -1 || fieldHit(a, needle) !== '';
            });
            var order = all.slice();
            shown.sort(function (x, y) {
                if (addonSort === 'az') return x.title.localeCompare(y.title);
                if (addonSort === 'on' && isOn(x) !== isOn(y)) return isOn(x) ? -1 : 1;
                if (addonSort === 'new' && !!x['new'] !== !!y['new']) return x['new'] ? -1 : 1;
                return order.indexOf(x) - order.indexOf(y);
            });
            count.textContent = shown.length === all.length ? all.length + ' addons' : shown.length + ' of ' + all.length;
            if (!shown.length) {
                list.appendChild(h('div', { class: 'ah-empty' }, h('i', { class: 'fa-solid fa-magnifying-glass' }), h('strong', { text: 'No addon found' }),
                    h('p', { text: needle ? 'Nothing matches "' + addonQuery.trim() + '". Try another word or show all categories.' : 'No addon in this filter.' }),
                    h('button', { type: 'button', class: 'btn small', text: 'Show all addons', onclick: function () { addonFilter = 'all'; addonQuery = ''; storeSet('nexora:ah-filter', 'all'); render(); } })));
                return;
            }
            // Grouped by category, unless one category is picked, a search runs or the list is sorted by name.
            var grouped = addonFilter.indexOf('g:') !== 0 && !needle && addonSort !== 'az';
            var groups = grouped ? ADDON_GROUPS.concat([{ id: 'more', name: 'More', icon: 'puzzle-piece' }]) : [null];
            groups.forEach(function (g) {
                var members = g ? shown.filter(function (a) { return addonGroupOf(a).id === g.id; }) : shown;
                if (!members.length) return;
                var body = h('div', { class: 'ah-items' });
                if (g) {
                    var closed = !!collapsed[g.id];
                    var on2 = members.filter(isOn).length;
                    var head = h('button', { type: 'button', class: 'ah-group' + (closed ? ' is-closed' : ''), 'aria-expanded': closed ? 'false' : 'true' },
                        h('i', { class: 'fa-solid fa-' + g.icon }), h('span', { text: g.name }), h('small', { text: on2 + ' / ' + members.length + ' on' }), h('i', { class: 'fa-solid fa-chevron-down ah-caret' }));
                    head.addEventListener('click', function () {
                        collapsed[g.id] = !collapsed[g.id];
                        storeSet('nexora:ah-closed', JSON.stringify(collapsed));
                        head.classList.toggle('is-closed', collapsed[g.id]);
                        head.setAttribute('aria-expanded', collapsed[g.id] ? 'false' : 'true');
                        body.hidden = !!collapsed[g.id];
                    });
                    list.appendChild(head);
                    body.hidden = closed;
                }
                members.forEach(function (a) { body.appendChild(item(a, needle)); });
                list.appendChild(body);
            });
        }
        draw();
        if (addonQuery) setTimeout(function () { try { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } catch (e) { /* ignore */ } }, 0);
        return root;
    }

    /* ------------------------------------------------------- preloader */

    function preloaderCfg(v) {
        v = v || state.values;
        var custom = v.preloader_custom === '1';
        return {
            enabled: true,
            style: v.preloader_style || 'pulse',
            logo: v.preloader_logo !== '0' ? (v.logo_dark || '/nexora/logo.png') : '',
            logoLight: v.preloader_logo !== '0' ? (v.logo_light || '') : '',
            name: v.site_name == null ? 'Nexora' : String(v.site_name),
            text: v.preloader_text == null ? '' : v.preloader_text,
            bg: v.preloader_bg || 'theme',
            size: parseInt(v.preloader_size || '64', 10),
            color: custom ? v.preloader_color : '',
            color2: custom ? v.preloader_color2 : '',
            speed: parseInt(v.preloader_speed || '100', 10),
            exit: v.preloader_exit || 'fade',
            glow: v.preloader_glow === '1'
        };
    }
    /* ------------------------------------------------------- loading bar (Preloader -> Loading Bar) */

    function loadbarCfg(v) {
        v = v || state.values;
        var n = { one: 1, two: 2, three: 3 }[v.loadbar_colors] || 0;
        return {
            style: v.loadbar_style || 'gradient',
            colors: [v.loadbar_color1 || '#3b82f6', v.loadbar_color2 || '#22d3ee', v.loadbar_color3 || '#a855f7'].slice(0, n),
            height: parseInt(v.loadbar_height || '3', 10),
            position: v.loadbar_position === 'bottom' ? 'bottom' : 'top',
            round: v.loadbar_round === '1',
            track: v.loadbar_track === '1',
            spinner: v.loadbar_spinner === '1',
            glow: v.loadbar_glow === '1',
            speed: parseInt(v.loadbar_speed || '100', 10)
        };
    }
    /** A small window with the bar looping at its edge, plus "Play in preview" for the real frame. */
    function loadbarStage() {
        var win = h('div', { class: 'lb-win' },
            h('div', { class: 'lb-win-top' }, h('i'), h('i'), h('i'), h('span', { text: 'panel.example.com/server/survival' })),
            h('div', { class: 'lb-win-body' },
                h('div', { class: 'lb-win-side' }, h('b'), h('b'), h('b'), h('b')),
                h('div', { class: 'lb-win-main' }, h('b', { class: 'is-h' }), h('b'), h('b', { class: 'is-s' }), h('div', { class: 'lb-win-cards' }, h('b'), h('b'), h('b')))));
        var play = h('button', { type: 'button', class: 'btn small', html: svg('play') + 'Play in preview' });
        play.addEventListener('click', function () {
            if (!window.NexoraPreloader || !window.NexoraPreloader.barRun) return;
            try {
                var doc = document.getElementById('frame').contentDocument;
                if (!doc || !doc.head) return;
                if (!doc.querySelector('link[href*="preloader.css"]')) {
                    var l = doc.createElement('link');
                    l.rel = 'stylesheet';
                    l.href = '/nexora/preloader.css?v=' + Date.now();
                    doc.head.appendChild(l);
                }
                setTimeout(function () { window.NexoraPreloader.barRun(loadbarCfg(), doc); }, 60);
            } catch (e) { /* frame not ready */ }
        });
        setTimeout(function () {
            if (!window.NexoraPreloader || !window.NexoraPreloader.barDemo) return;
            themeVars(win);
            window.NexoraPreloader.barDemo(win, loadbarCfg());
        }, 0);
        return h('div', { class: 'field lb-preview' }, win, h('div', { class: 'pl-bar' },
            h('span', { class: 'pl-state on', html: '<i class="dot"></i>Live preview of your settings' }), play));
    }
    function loadbarGallery(field, value, rerender) {
        var grid = h('div', { class: 'lb-gallery' });
        Object.keys(field.options).forEach(function (opt) {
            var art = h('span', { class: 'lb-tile-art' });
            var tile = h('button', { type: 'button', class: 'lb-tile' + (opt === value ? ' active' : ''), 'aria-pressed': opt === value ? 'true' : 'false' },
                art, h('span', { class: 'lb-tile-name', text: field.options[opt] }));
            setTimeout(function () {
                if (!window.NexoraPreloader || !window.NexoraPreloader.barDemo) return;
                themeVars(art);
                var cfg = loadbarCfg();
                cfg.style = opt; cfg.position = 'top'; cfg.spinner = false; cfg.height = Math.max(3, cfg.height);
                window.NexoraPreloader.barDemo(art, cfg);
            }, 0);
            tile.addEventListener('click', function () {
                set(field.key, opt);
                if (rerender) rerender(); else {
                    grid.querySelectorAll('.lb-tile').forEach(function (t) { t.classList.remove('active'); t.setAttribute('aria-pressed', 'false'); });
                    tile.classList.add('active'); tile.setAttribute('aria-pressed', 'true');
                }
            });
            grid.appendChild(tile);
        });
        return h('div', { class: 'field' }, h('label', { text: field.label }), grid, field.help ? h('p', { class: 'help', text: field.help }) : null);
    }

    function themeVars(el) {
        var v = state.values;
        el.style.setProperty('--primary', col('color_primary', '#4f7cff'));
        el.style.setProperty('--accent', col('color_accent', '#22d3ee'));
        el.style.setProperty('--background', col('color_background', '#060912'));
        el.style.setProperty('--foreground', col('color_foreground', '#eef2fb'));
        el.style.fontFamily = FONT_FAMILY[v.font] || '';
    }
    function paintStage() {
        var stage = document.querySelector('.pl-stage');
        if (!stage || !window.NexoraPreloader) return;
        themeVars(stage);
        window.NexoraPreloader.mount(preloaderCfg(), stage);
    }
    watchers.push(function (key) {
        if (/^(preloader_|color_|logo_dark|logo_light|site_name|font)/.test(key)) {
            clearTimeout(paintStage.t);
            paintStage.t = setTimeout(paintStage, 120);
        }
    });
    function previewPreloaderInFrame() {
        if (previewMode !== 'panel' || !window.NexoraPreloader) return;
        try {
            var doc = document.getElementById('frame').contentDocument;
            if (!doc || !doc.head) return;
            if (!doc.querySelector('link[href*="preloader.css"]')) {
                var l = doc.createElement('link');
                l.rel = 'stylesheet';
                l.href = '/nexora/preloader.css?v=' + Date.now();
                doc.head.appendChild(l);
            }
            setTimeout(function () { window.NexoraPreloader.show(preloaderCfg(), doc, 2600); }, 80);
        } catch (e) { /* not loaded yet */ }
    }
    /** 1.68.4: "Shown on: ..." under the loading screen preview. */
    function preloaderWhere() {
        if (state.values.preloader_where !== 'selected') return 'Shown when any page loads';
        var on = String(state.values.preloader_pages || '').split(',').filter(Boolean);
        var names = PRELOADER_PAGES.filter(function (p) { return on.indexOf(p[0]) !== -1; }).map(function (p) { return p[1]; });
        var extra = String(state.values.preloader_paths || '').split(/[\r\n,]+/).filter(function (x) { return x.trim().charAt(0) === '/'; }).length;
        if (extra) names.push(extra + ' extra address' + (extra === 1 ? '' : 'es'));
        if (!names.length) return 'No page selected – it is never shown';
        return 'Shown on: ' + (names.length > 2 ? names.slice(0, 2).join(', ') + ' +' + (names.length - 2) : names.join(', '));
    }
    function refreshPreloaderWhere() {
        var el = document.querySelector('.pl-state.on');
        if (el) el.innerHTML = '<i class="dot"></i>' + preloaderWhere().replace(/&/g, '&amp;').replace(/</g, '&lt;');
    }

    function preloaderStage() {
        var stage = h('div', { class: 'pl-stage', 'aria-label': 'Loading screen preview' });
        var on = state.values.preloader_enabled === '1';
        var box = h('div', { class: 'pl-preview' },
            stage,
            h('div', { class: 'pl-bar' },
                h('span', { class: 'pl-state' + (on ? ' on' : ''), html: on ? '<i class="dot"></i>' + preloaderWhere() : 'Off – switch it on below' }),
                h('button', { type: 'button', class: 'btn small', html: svg('play') + 'Play in preview', onclick: previewPreloaderInFrame })
            )
        );
        setTimeout(paintStage, 0);
        return box;
    }
    function preloaderGallery(field, value, rerender) {
        var grid = h('div', { class: 'pl-gallery' });
        Object.keys(field.options).forEach(function (opt) {
            var art = h('span', { class: 'pl-tile-art' });
            var tile = h('button', { type: 'button', class: 'pl-tile' + (opt === value ? ' active' : ''), 'aria-pressed': opt === value ? 'true' : 'false', title: field.options[opt] },
                art, h('span', { class: 'pl-tile-name', text: field.options[opt] }));
            setTimeout(function () {
                if (!window.NexoraPreloader) return;
                themeVars(art);
                var cfg = preloaderCfg();
                cfg.style = opt; cfg.text = ''; cfg.size = 26; cfg.bg = 'theme';
                if (opt === 'glitch') cfg.name = 'GG';
                window.NexoraPreloader.mount(cfg, art);
            }, 0);
            tile.addEventListener('click', function () {
                set(field.key, opt);
                if (rerender) rerender(); else {
                    grid.querySelectorAll('.pl-tile').forEach(function (t) { t.classList.remove('active'); t.setAttribute('aria-pressed', 'false'); });
                    tile.classList.add('active'); tile.setAttribute('aria-pressed', 'true');
                }
            });
            grid.appendChild(tile);
        });
        return h('div', { class: 'field' }, h('label', { text: field.label }), grid, field.help ? h('p', { class: 'help', text: field.help }) : null);
    }

    /* ------------------------------------------------------- background patterns */

    // Same drawings as NexoraCss::PATTERNS (C = colour).
    var PATTERN_DEFS = {
        grid: [40, 40, "<path d='M40 0H0V40' fill='none' stroke='C' stroke-width='1'/>"],
        dots: [22, 22, "<rect x='9.5' y='9.5' width='3' height='3' fill='C'/>"],
        hex: [34.64, 60, "<path d='M17.32 0L34.64 10V30L17.32 40L0 30V10ZM17.32 40V60' fill='none' stroke='C' stroke-width='1'/>"],
        diagonal: [24, 24, "<path d='M-6 6L6-6M0 24L24 0M18 30L30 18' stroke='C' stroke-width='1'/>"],
        circuit: [80, 80, "<g fill='none' stroke='C' stroke-width='1'><path d='M0 40h18l8-8h20l6 6h28M40 32V12h14M26 32v20l-8 8v20M62 38v18h18'/><circle cx='56.5' cy='12' r='2.5'/></g><g fill='C'><circle cx='40' cy='12' r='2'/><circle cx='18' cy='60' r='2'/><circle cx='80' cy='56' r='2'/><circle cx='0' cy='56' r='2'/></g>"],
        stars: [140, 140, "<g fill='C'><circle cx='12' cy='18' r='1.1'/><circle cx='58' cy='8' r='.7'/><circle cx='96' cy='30' r='1.5'/><circle cx='130' cy='12' r='.8'/><circle cx='34' cy='62' r='.9'/><circle cx='78' cy='54' r='1.2'/><circle cx='118' cy='76' r='.7'/><circle cx='8' cy='98' r='1.4'/><circle cx='52' cy='110' r='.8'/><circle cx='90' cy='120' r='1.1'/><circle cx='126' cy='132' r='1.3'/><circle cx='66' cy='86' r='.6'/></g>"],
        waves: [80, 24, "<path d='M0 12C10 4 30 4 40 12S70 20 80 12' fill='none' stroke='C' stroke-width='1'/>"]
    };
    var patternSeq = 0;
    /** An SVG <pattern> fill for the mini previews: [defs, fill] or null. */
    function patternFill(id, color, scale) {
        var d = PATTERN_DEFS[id];
        if (!d) return null;
        var pid = 'pp' + (++patternSeq), s = scale || 0.35;
        return ['<pattern id="' + pid + '" width="' + d[0] + '" height="' + d[1] + '" patternUnits="userSpaceOnUse" patternTransform="scale(' + s + ')">' + d[2].replace(/='C'/g, "='" + color + "'").replace(/'/g, '"') + '</pattern>', 'url(#' + pid + ')'];
    }
    function patternGallery(field, value, rerender) {
        var grid = h('div', { class: 'choices pat-grid' });
        var bg = col('color_background', '#060912'), pri = col('color_primary', '#4f7cff');
        Object.keys(field.options).forEach(function (opt) {
            var f = patternFill(opt, pri, 0.5);
            var art = '<svg viewBox="0 0 120 76" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs>' + (f ? f[0] : '') +
                '<radialGradient id="pf' + opt + '" cx="50%" cy="0%" r="100%"><stop offset="0" stop-color="#fff" stop-opacity="1"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>' +
                '<mask id="pm' + opt + '"><rect width="120" height="76" fill="url(#pf' + opt + ')"/></mask></defs>' +
                '<rect width="120" height="76" fill="' + bg + '"/>' + (f ? '<rect width="120" height="76" fill="' + f[1] + '" opacity=".95" mask="url(#pm' + opt + ')"/>' : '<text x="60" y="42" text-anchor="middle" font-size="10" fill="#666">none</text>') + '</svg>';
            var tile = h('button', { type: 'button', class: 'choice' + (opt === value ? ' active' : ''), 'aria-pressed': opt === value ? 'true' : 'false' },
                h('span', { class: 'choice-art', html: art }), h('span', { class: 'choice-label', text: field.options[opt] }));
            tile.addEventListener('click', function () {
                set(field.key, opt);
                if (rerender) rerender();
            });
            grid.appendChild(tile);
        });
        return h('div', { class: 'field' }, h('label', { text: field.label }), grid, field.help ? h('p', { class: 'help', text: field.help }) : null);
    }

    function onSectionOpen(id) {
        if (id === 'preloader') setTimeout(previewPreloaderInFrame, 500);
    }

    /* ------------------------------------------------------- preview page picker */

    var PAGES = [
        ['auto', 'Follows the section'], ['/', 'Dashboard'], ['server', 'Server overview'], ['console', 'Console'], ['/account', 'Account'],
        ['login', 'Sign in page'], ['register', 'Sign up page'], ['/nexora-preview/this-page-does-not-exist', '404 page'], ['/?free=1', 'Free Servers'], ['/panel', 'Admin area']
    ];
    function pagePath(m) {
        var srv = E.previewServer ? '/server/' + E.previewServer : '';
        if (m === 'server') return srv ? srv + '/overview' : '/';
        if (m === 'console') return srv || '/';
        if (m === 'login' || m === 'register' || m === 'auto') return '';
        return m;
    }
    function paintPagePick() {
        var sel = document.getElementById('page-pick');
        if (sel && sel.value !== pageMode) sel.value = pageMode;
    }
    function applyPage() {
        if (pageMode === 'login' || pageMode === 'register') {
            authPage = pageMode;
            document.querySelectorAll('#auth-pages button').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-page') === authPage); });
        }
        var was = previewMode;
        syncPreviewMode();
        if (previewMode === 'auth') { renderAuthPreview(); return; }
        var path = pageMode === 'auto' ? (previewPathFor(state.section) || '/') : pagePath(pageMode);
        var f = document.getElementById('frame');
        try {
            var loc = f.contentWindow.location;
            if (was === 'panel' && loc.pathname + loc.search === path) return;
        } catch (e) { /* ignore */ }
        showPreviewBusy();
        f.removeAttribute('srcdoc');
        f.src = path;
    }
    function buildToolbar() {
        var right = document.querySelector('.toolbar-right');
        if (!right || document.getElementById('page-pick')) return;
        var sel = h('select', { id: 'page-pick', class: 'page-pick', 'aria-label': 'Page shown in the preview' });
        PAGES.forEach(function (p) {
            if (DEMO && (p[0] === '/panel' || p[0] === '/?free=1')) return;
            sel.appendChild(h('option', { value: p[0], text: p[1] }));
        });
        sel.addEventListener('change', function () { pageMode = sel.value; applyPage(); });
        right.insertBefore(h('label', { class: 'page-pick-wrap', title: 'Which page the preview shows' }, h('span', { html: svg('layout') }), sel), right.firstChild);
        var open = h('a', { class: 'btn icon open-tab', href: '/', target: '_blank', rel: 'noopener', title: 'Open this page in a new tab (saved settings)', 'aria-label': 'Open in a new tab', html: svg('external') });
        open.addEventListener('click', function () {
            try { var loc = document.getElementById('frame').contentWindow.location; open.href = loc.pathname + loc.search; } catch (e) { open.href = '/'; }
        });
        right.appendChild(open);
        right.appendChild(h('button', { type: 'button', class: 'btn icon close-ed', title: 'Close the editor (back to ' + returnPath + ')', 'aria-label': 'Close the editor', html: svg('close'), onclick: closeEditor }));
        // Device buttons get icons.
        var dev = { desktop: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>', tablet: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M11 18h2"/>', mobile: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>' };
        document.querySelectorAll('.devices [data-device]').forEach(function (b) {
            var d = b.getAttribute('data-device');
            if (dev[d]) b.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + dev[d] + '</svg>');
        });
    }

    /* ======================================================= 1.70: AI Designer */

    /** Opens a section of the editor (rail button behaviour). */
    function openSection(id, addon) {
        state.section = id; state.addon = addon || null; state.query = '';
        var search = document.getElementById('search');
        if (search) search.value = '';
        fieldsEl.scrollTop = 0;
        render();
        goPreview(previewPathFor(id));
        onSectionOpen(id);
    }

    var AI_STORE = 'nexora:ai-designer';
    var AI_EXAMPLES = [
        'Dark theme with red and rounded corners',
        'Glass cards on a purple aurora background',
        'Turn off sign up and hide the language switcher',
        'Shadow under the cards and an animated background',
        'Napravi crnu temu sa zlatnom bojom',
        'What can you do?'
    ];
    var AI_ENGINE_STORE = 'nexora:ai-engine';
    var AI_STEPS = ['Reading the theme settings', 'Picking a palette', 'Checking contrast', 'Styling cards and sidebar', 'Almost there'];
    var aiChat = { messages: [], busy: false, draft: '', step: 0, engine: 'builtin', setup: { provider: '', key: '', model: '', base: '' } };
    try { if (localStorage.getItem(AI_ENGINE_STORE) === 'service') aiChat.engine = 'service'; } catch (e) { /* ignore */ }
    function aiBuiltin() { return aiChat.engine !== 'service'; }
    /** Taste tokens of the last change that was kept (for "I like it", "ugly"). */
    function aiLastLearn() {
        for (var i = aiChat.messages.length - 1; i >= 0; i--) {
            var m = aiChat.messages[i];
            if (m.role === 'assistant' && m.learn && m.learn.length) return m.reverted ? [] : m.learn;
        }
        return [];
    }
    /** Undo / Apply again teach Nexora AI what the administrator likes. */
    function aiTeach(action, tokens) {
        if (!aiBuiltin() || (action !== 'forget' && (!tokens || !tokens.length))) return;
        api('/nexora/api/ai-memory', { action: action, tokens: tokens || [] }).then(function (res) {
            if (res && res.memory && E.ai) { E.ai.memory = res.memory; renderAi(false); }
        }).catch(function () { /* memory is a nice-to-have */ });
    }
    function aiSetEngine(engine) {
        aiChat.engine = engine;
        aiChat.showSetup = engine === 'service' && !(E.ai && E.ai.configured);
        try { localStorage.setItem(AI_ENGINE_STORE, engine); } catch (e) { /* ignore */ }
        renderAi(false);
    }
    try {
        var aiSaved = JSON.parse(sessionStorage.getItem(AI_STORE) || 'null');
        if (aiSaved && Array.isArray(aiSaved.messages)) aiChat.messages = aiSaved.messages.slice(-40);
    } catch (e) { /* ignore */ }
    function aiStore() {
        try { sessionStorage.setItem(AI_STORE, JSON.stringify({ messages: aiChat.messages.slice(-40) })); } catch (e) { /* full or blocked */ }
    }

    function aiReady() {
        if (!E.ai) return false;
        if (aiBuiltin()) return true;
        if (E.ai.configured) return true;
        var st = aiChat.setup;
        return (st.provider || E.ai.provider) === 'custom' ? !!(st.base && st.model) : st.key.length >= 8;
    }
    /** AI service typed in the AI Designer (not saved yet): sent along so it works before Save. */
    function aiOverride() {
        var st = aiChat.setup;
        if (!st.provider && !st.key && !st.model && !st.base) return {};
        return { ai_provider: st.provider || E.ai.provider, ai_api_key_client_secret: st.key, ai_model: st.model, ai_base_url: st.base };
    }

    /** Re-renders the AI Designer (when it is open) and keeps the newest message in view. */
    function renderAi(toBottom) {
        if (state.section !== 'ai' || state.query) return;
        renderFields();
        if (toBottom) requestAnimationFrame(function () { requestAnimationFrame(function () { fieldsEl.scrollTop = fieldsEl.scrollHeight; }); });
    }

    function aiDesigner() {
        var root = h('div', { class: 'aid' });
        if (!E.ai) {
            root.appendChild(h('p', { class: 'note', text: 'The AI Designer is available for administrators.' }));
            return root;
        }
        root.appendChild(aiStatus());
        if (!aiBuiltin() && (!aiReady() || aiChat.showSetup)) root.appendChild(aiSetup());
        var log = h('div', { class: 'aid-log', 'aria-live': 'polite' });
        if (!aiChat.messages.length) log.appendChild(aiWelcome());
        aiChat.messages.forEach(function (m, i) { log.appendChild(m.role === 'user' ? aiUserBubble(m) : aiBotBubble(m, i)); });
        if (aiChat.busy) log.appendChild(aiThinking());
        root.appendChild(log);
        root.appendChild(aiComposer());
        return root;
    }

    function aiStatus() {
        var engines = h('div', { class: 'aid-engine', role: 'tablist', 'aria-label': 'AI engine' },
            h('button', { type: 'button', role: 'tab', class: aiBuiltin() ? 'is-on' : '', 'aria-selected': aiBuiltin() ? 'true' : 'false', title: 'Built into the theme: no API key, no costs, nothing leaves your server', html: svg('wand') + 'Nexora AI', onclick: function () { aiSetEngine('builtin'); } }),
            h('button', { type: 'button', role: 'tab', class: aiBuiltin() ? '' : 'is-on', 'aria-selected': aiBuiltin() ? 'false' : 'true', title: 'Use an external AI service (Gemini, OpenAI, Claude, Ollama...) with your own key', html: '<i class="fa-solid fa-plug"></i>AI service', onclick: function () { aiSetEngine('service'); } })
        );
        if (aiBuiltin()) {
            var mem = E.ai.memory || { count: 0, likes: [], dislikes: [] };
            var memChip = mem.count ? h('div', { class: 'aid-memory', title: 'Nexora AI learns from what you keep and undo, and from "I like ..." / "I don\'t like ...".' },
                h('i', { class: 'fa-solid fa-brain' }),
                h('span', { text: 'Remembers: ' + aiTasteText(mem) }),
                h('button', { type: 'button', class: 'aid-link', text: 'Forget', onclick: function () {
                    ask({ title: 'Forget your taste?', text: 'Nexora AI forgets your name and everything it learned about what you like. Your theme stays as it is.', confirm: 'Forget', icon: 'brain' }, function () { aiTeach('forget'); });
                } })
            ) : null;
            return h('div', { class: 'aid-top' }, engines, memChip,
                h('div', { class: 'aid-status is-on' },
                    h('span', { class: 'aid-dot' }),
                    h('span', { class: 'aid-status-text' }, h('b', { text: 'Nexora AI · built in' + (E.ai.memory && E.ai.memory.name ? ' · Hi, ' + E.ai.memory.name : '') }), h('small', { text: 'No API key, no costs, nothing leaves your server' })),
                    aiChat.messages.length ? h('button', { type: 'button', class: 'aid-link', title: 'Start a new conversation (your changes stay)', html: '<i class="fa-solid fa-rotate-left"></i> New chat', onclick: function () {
                        aiChat.messages = []; aiStore(); renderAi(false);
                    } }) : null
                ));
        }
        var on = aiReady();
        var label = on ? (aiChat.setup.provider ? E.ai.providers[aiChat.setup.provider] : E.ai.providerLabel) : 'No AI service connected';
        var model = on ? (aiChat.setup.model || (aiChat.setup.provider && aiChat.setup.provider !== E.ai.provider ? '' : E.ai.model)) : '';
        return h('div', { class: 'aid-top' }, engines, h('div', { class: 'aid-status' + (on ? ' is-on' : '') },
            h('span', { class: 'aid-dot' }),
            h('span', { class: 'aid-status-text' }, h('b', { text: label }), model ? h('small', { text: model }) : null),
            h('button', { type: 'button', class: 'aid-link', text: on ? (aiChat.showSetup ? 'Done' : 'Change') : 'Set up', onclick: function () { aiChat.showSetup = !aiChat.showSetup; renderAi(false); } }),
            aiChat.messages.length ? h('button', { type: 'button', class: 'aid-link', title: 'Start a new conversation (your changes stay)', html: '<i class="fa-solid fa-rotate-left"></i> New chat', onclick: function () {
                aiChat.messages = []; aiStore(); renderAi(false);
            } }) : null
        ));
    }

    /** "blue · rounded corners · glass" from taste tokens. */
    function aiTasteText(mem) {
        var names = (mem.likes || []).slice(0, 4).map(function (t) {
            var v = String(t).split(':').slice(1).join(':');
            var kind = String(t).split(':')[0];
            if (kind === 'corners') return v === 'sharp' ? 'sharp corners' : 'rounded corners';
            if (kind === 'mode') return v + ' mode';
            if (kind === 'look') return v + ' look';
            if (kind === 'pattern') return v === 'none' ? 'no pattern' : v + ' pattern';
            if (kind === 'glow') return v === 'off' ? 'no glow' : 'glow';
            if (kind === 'size') return v + ' text';
            return v;
        });
        if (!names.length && mem.name) return 'your name';
        return names.join(' · ') + ((mem.dislikes || []).length ? ' · avoids ' + mem.dislikes.length : '');
    }

    function aiSetup() {
        var st = aiChat.setup;
        var provider = st.provider || E.ai.provider || 'gemini';
        var sel = h('select', {}, null);
        Object.keys(E.ai.providers || {}).forEach(function (k) { sel.appendChild(h('option', { value: k, text: E.ai.providers[k] })); });
        sel.value = provider;
        sel.addEventListener('change', function () { st.provider = sel.value; set('ai_provider', sel.value); renderAi(false); });
        var key = h('input', { type: 'password', placeholder: E.ai.configured && !st.key ? 'Saved key is used (type to replace)' : 'Paste the API key', value: st.key, autocomplete: 'off', spellcheck: 'false' });
        key.addEventListener('input', function () { st.key = key.value.trim(); if (st.key) set('ai_api_key_client_secret', st.key); paintSetupState(); });
        var model = h('input', { type: 'text', placeholder: 'Model (empty = recommended)', value: st.model });
        model.addEventListener('input', function () { st.model = model.value.trim(); set('ai_model', st.model); });
        var base = provider === 'custom' ? h('input', { type: 'text', placeholder: 'http://127.0.0.1:11434/v1', value: st.base }) : null;
        if (base) base.addEventListener('input', function () { st.base = base.value.trim(); set('ai_base_url', st.base); paintSetupState(); });
        var ready = h('p', { class: 'aid-setup-ok' });
        function paintSetupState() {
            ready.textContent = aiReady() ? 'Ready. Describe your look below. Press Save to keep the key (stored encrypted).' : '';
            var send = document.querySelector('.aid-send');
            if (send) send.disabled = !aiReady() || aiChat.busy;
        }
        paintSetupState();
        var free = { gemini: 'aistudio.google.com/apikey (free)', openai: 'platform.openai.com/api-keys', anthropic: 'console.anthropic.com', openrouter: 'openrouter.ai/keys', groq: 'console.groq.com/keys (free)', mistral: 'console.mistral.ai', deepseek: 'platform.deepseek.com' }[provider];
        return h('section', { class: 'aid-setup' },
            h('div', { class: 'aid-setup-head' },
                h('span', { class: 'aid-setup-ico', html: '<i class="fa-solid fa-plug"></i>' }),
                h('div', {}, h('strong', { text: 'Connect an AI service' }),
                    h('p', { text: 'The AI Designer uses the same service as the AI Assistant addon. The chat for your users stays off unless you turn it on there.' }))
            ),
            h('div', { class: 'aid-setup-grid' },
                h('label', {}, h('span', { text: 'Service' }), sel),
                provider === 'custom' ? h('label', {}, h('span', { text: 'Server address' }), base) : h('label', {}, h('span', { text: 'API key' }), key),
                h('label', {}, h('span', { text: provider === 'custom' ? 'Model (required)' : 'Model' }), model)
            ),
            free ? h('p', { class: 'aid-setup-hint', html: '<i class="fa-solid fa-key"></i> Get a key at <b>' + esc(free) + '</b>. Smaller models work, larger ones design better.' }) : null,
            ready
        );
    }

    function aiWelcome() {
        var box = h('div', { class: 'aid-welcome' },
            h('span', { class: 'aid-orb', html: svg('wand') }),
            h('strong', { text: aiBuiltin() ? 'Nexora AI, your own design assistant' : 'Describe your panel' }),
            h('p', { text: aiBuiltin()
                ? 'Built right into the theme: no API key, no costs, nothing leaves your server. Talk to it in English or your own language (Srpski, Hrvatski, Deutsch, Español, Français, Italiano, Português, Magyar, Русский). It restyles the panel, switches any setting of the theme and its addons, adds Custom CSS effects, and learns what you like. You see everything live, undo with one click, and nothing is saved until you press Save.'
                : 'Tell the AI how the panel should look, in English or any other language. It changes colours, fonts, corners, cards, sidebar, background, console and the sign in page for you. You see it live, undo it with one click, and nothing is saved until you press Save.' })
        );
        var chips = h('div', { class: 'aid-chips' });
        AI_EXAMPLES.forEach(function (t) {
            chips.appendChild(h('button', { type: 'button', class: 'aid-chip', text: t, onclick: function () { aiSend(t); } }));
        });
        box.appendChild(chips);
        return box;
    }

    function aiUserBubble(m) {
        return h('div', { class: 'aid-msg is-user' }, h('div', { class: 'aid-bubble', text: m.text }));
    }

    /** "before → after" of one setting, with colour swatches and On / Off for switches. */
    function aiValue(c, v) {
        if (c.key === 'custom_css') return h('span', { class: 'aid-v', text: v ? 'CSS' : 'none' });
        if (c.type === 'color' && /^#[0-9a-f]{6}$/i.test(v)) return h('span', { class: 'aid-v is-color' }, h('i', { style: 'background:' + v }), h('code', { text: v }));
        if (c.type === 'toggle') return h('span', { class: 'aid-v is-' + (v === '1' ? 'on' : 'off'), text: v === '1' ? 'On' : 'Off' });
        if (c.type === 'image') return h('span', { class: 'aid-v', text: v ? 'image' : 'removed' });
        var t = String(v == null ? '' : v);
        return h('span', { class: 'aid-v', title: t, text: t === '' ? '—' : (t.length > 22 ? t.slice(0, 21) + '…' : t) });
    }

    function aiBotBubble(m, index) {
        var wrap = h('div', { class: 'aid-msg is-bot' + (m.error ? ' is-error' : '') },
            h('span', { class: 'aid-avatar', html: svg(m.error ? 'alert' : 'wand') }));
        var body = h('div', { class: 'aid-body' }, h('div', { class: 'aid-bubble', text: m.text }));
        wrap.appendChild(body);
        if (m.error) {
            if (m.retry) body.appendChild(h('button', { type: 'button', class: 'btn small', html: '<i class="fa-solid fa-rotate-right"></i> Try again', onclick: function () {
                aiChat.messages.splice(index, 1);
                if (aiChat.messages.length && aiChat.messages[aiChat.messages.length - 1].role === 'user') aiChat.messages.pop();
                aiSend(m.retry);
            } }));
            return wrap;
        }
        if (m.suggest && m.suggest.length && index === aiChat.messages.length - 1 && !aiChat.busy) {
            var quick = h('div', { class: 'aid-quick' });
            m.suggest.forEach(function (t) { quick.appendChild(h('button', { type: 'button', class: 'aid-chip is-small', text: t, onclick: function () { aiSend(t); } })); });
            body.appendChild(quick);
        }
        var changes = m.changes || [];
        if (!changes.length) return wrap;

        var card = h('div', { class: 'aid-card' + (m.reverted ? ' is-reverted' : '') });
        card.appendChild(h('div', { class: 'aid-card-head' },
            h('span', { html: '<i class="fa-solid fa-' + (m.reverted ? 'rotate-left' : 'sliders') + '"></i>' }),
            h('b', { text: m.reverted ? 'Undone' : changes.length + (changes.length === 1 ? ' setting changed' : ' settings changed') }),
            m.look ? h('em', { class: 'aid-look', text: 'Look: ' + m.look }) : null
        ));
        // Grouped by section, with a jump to that section.
        var groups = [], bySection = {};
        changes.forEach(function (c) {
            var gk = c.section + '|' + (c.addon || '');
            if (!bySection[gk]) { bySection[gk] = { id: c.section, addon: c.addon || null, title: c.section_title, list: [] }; groups.push(bySection[gk]); }
            bySection[gk].list.push(c);
        });
        var open = !!m.expanded, shown = 0, LIMIT = 7;
        groups.forEach(function (g) {
            if (!open && shown >= LIMIT) return;
            var sec = h('div', { class: 'aid-sec' },
                h('button', { type: 'button', class: 'aid-sec-head', title: 'Open ' + g.title, onclick: function () { openSection(g.id, g.addon); } },
                    h('span', { text: g.title }), h('small', { text: g.list.length + ' · Open →' })));
            g.list.forEach(function (c) {
                if (!open && shown >= LIMIT) return;
                shown++;
                sec.appendChild(h('div', { class: 'aid-row' },
                    h('span', { class: 'aid-label', title: c.key, text: c.label || c.key }),
                    h('span', { class: 'aid-diff' }, aiValue(c, c.before), h('i', { class: 'aid-arrow', html: '&rarr;' }), aiValue(c, c.after))
                ));
            });
            card.appendChild(sec);
        });
        if (changes.length > LIMIT) {
            card.appendChild(h('button', { type: 'button', class: 'aid-more', text: open ? 'Show less' : 'Show all ' + changes.length + ' changes', onclick: function () { m.expanded = !open; aiStore(); renderAi(false); } }));
        }
        if (m.skipped && m.skipped.length) card.appendChild(h('p', { class: 'aid-skip', text: m.skipped.length + ' suggestion' + (m.skipped.length === 1 ? ' was' : 's were') + ' skipped (not a design setting or not a valid value).' }));
        card.appendChild(h('div', { class: 'aid-card-foot' },
            m.reverted
                ? h('button', { type: 'button', class: 'btn small', html: '<i class="fa-solid fa-rotate-right"></i> Apply again', onclick: function () { m.reverted = false; aiStore(); applyValues(m.next); aiTeach('like', m.learn); toast('Applied again.'); } })
                : h('button', { type: 'button', class: 'btn small', html: svg('undo') + 'Undo', onclick: function () { m.reverted = true; aiStore(); applyValues(m.prev); aiTeach('dislike', m.learn); toast('Undone. The settings are back.'); } }),
            h('button', { type: 'button', class: 'btn small primary', html: '<i class="fa-solid fa-floppy-disk"></i> Save theme', disabled: !state.dirty ? true : false, onclick: save })
        ));
        body.appendChild(card);
        return wrap;
    }

    function aiThinking() {
        var line = h('small', { text: AI_STEPS[aiChat.step % AI_STEPS.length] });
        var el = h('div', { class: 'aid-msg is-bot is-thinking' },
            h('span', { class: 'aid-avatar', html: svg('wand') }),
            h('div', { class: 'aid-body' }, h('div', { class: 'aid-bubble' }, h('span', { class: 'aid-dots' }, h('i'), h('i'), h('i')), line)));
        clearInterval(aiThinking.t);
        aiThinking.t = setInterval(function () {
            if (!document.body.contains(line) || !aiChat.busy) { clearInterval(aiThinking.t); return; }
            aiChat.step++;
            line.textContent = AI_STEPS[aiChat.step % AI_STEPS.length];
        }, 2600);
        return el;
    }

    function aiComposer() {
        var ta = h('textarea', { rows: 3, maxlength: 2000, class: 'aid-input', placeholder: 'Describe the look you want… (any language)' });
        ta.value = aiChat.draft;
        ta.disabled = aiChat.busy;
        var sendBtn = h('button', { type: 'button', class: 'btn primary aid-send', title: 'Send (Enter)', 'aria-label': 'Send', html: svg('send') });
        sendBtn.disabled = aiChat.busy || !aiReady();
        ta.addEventListener('input', function () { aiChat.draft = ta.value; });
        ta.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); aiSend(ta.value); }
        });
        sendBtn.addEventListener('click', function () { aiSend(ta.value); });
        if (!aiChat.busy && state.section === 'ai') setTimeout(function () { if (document.body.contains(ta) && document.activeElement === document.body) ta.focus(); }, 30);
        return h('div', { class: 'aid-composer' },
            h('div', { class: 'aid-compose-box' }, ta, sendBtn),
            h('p', { class: 'aid-compose-hint', text: aiChat.busy ? (aiBuiltin() ? 'Designing…' : 'Designing… this takes 5–30 seconds.') : 'Enter to send · Shift+Enter for a new line · "undo", "reset" and "surprise me" work too' })
        );
    }

    /** Shows the page the AI changed the most in the preview (console, server, dashboard, 404 page). */
    function aiFocusPreview(changes) {
        var count = {};
        changes.forEach(function (c) { count[c.section] = (count[c.section] || 0) + 1; });
        var best = '', most = 0;
        Object.keys(count).forEach(function (id) {
            if (previewPathFor(id) && count[id] > most) { best = id; most = count[id]; }
        });
        if (best && most >= 2) goPreview(previewPathFor(best));
    }

    function aiSend(text) {
        text = String(text || '').trim();
        if (!text || aiChat.busy) return;
        if (!aiReady()) { aiChat.showSetup = true; renderAi(false); toast('Connect an AI service first.', true); return; }
        // Earlier messages, with what was changed, so "darker", "undo that" or "like before" work.
        var history = aiChat.messages.filter(function (m) { return !m.error; }).slice(-12).map(function (m) {
            if (m.role === 'user') return { role: 'user', content: m.text };
            var keys = Object.keys(m.next || {}).filter(function (k) { return k !== 'custom_css'; });
            var note = keys.length ? '\n[Changed: ' + keys.slice(0, 50).map(function (k) { return k + '=' + String(m.next[k]).slice(0, 40); }).join(', ') + (m.reverted ? ' – later undone by the administrator' : '') + ']' : '';
            return { role: 'assistant', content: (m.text || '') + note };
        });
        var values = {};
        Object.keys(state.values).forEach(function (k) { if (k in E.defaults && !/_client_secret$/.test(k)) values[k] = state.values[k]; });

        aiChat.messages.push({ role: 'user', text: text });
        aiChat.draft = '';
        aiChat.busy = true;
        aiChat.step = 0;
        aiStore();
        renderAi(true);

        var lastLearn = aiLastLearn();
        api('/nexora/api/ai-design', { message: text, history: history, values: values, ai: aiBuiltin() ? {} : aiOverride(), engine: aiBuiltin() ? 'builtin' : 'service', last: lastLearn }).then(function (res) {
            if (res.memory && E.ai) E.ai.memory = res.memory;
            if (res.action === 'undo') {
                aiChat.busy = false;
                var last = null;
                for (var i = aiChat.messages.length - 1; i >= 0; i--) {
                    var m = aiChat.messages[i];
                    if (m.role === 'assistant' && m.prev && Object.keys(m.prev).length && !m.reverted) { last = m; break; }
                }
                if (last) { last.reverted = true; applyValues(last.prev); aiTeach('dislike', last.learn); }
                aiChat.messages.push({ role: 'assistant', text: last ? (res.reply || 'Undone.') : 'There is nothing to undo yet.', changes: [] });
                aiStore();
                renderAi(true);
                return;
            }
            var next = res.values || {}, prev = {};
            Object.keys(next).forEach(function (k) { prev[k] = state.values[k] === undefined ? '' : String(state.values[k]); });
            aiChat.busy = false;
            aiChat.messages.push({ role: 'assistant', text: res.reply || '', changes: res.changes || [], next: next, prev: prev, skipped: res.skipped || [], look: res.look || '', learn: res.learn || [], suggest: res.suggest || [] });
            aiChat.showSetup = false;
            aiStore();
            if (Object.keys(next).length) {
                applyValues(next);
                aiFocusPreview(res.changes || []);
                renderAi(true);
                var n = (res.changes || []).length || Object.keys(next).length;
                toast(n + (n === 1 ? ' setting' : ' settings') + ' changed. Press Save to keep them.');
            } else {
                renderAi(true);
            }
        }).catch(function (e) {
            aiChat.busy = false;
            aiChat.messages.push({ role: 'assistant', error: true, text: e.message || 'The AI did not answer.', retry: text });
            aiStore();
            renderAi(true);
        });
    }

    /* ------------------------------------------------------- quick start */

    function quickStart() {
        var v = state.values, d = E.defaults;
        var hidden = false;
        try { hidden = localStorage.getItem('nexora:qs-hidden') === '1'; } catch (e) { /* ignore */ }
        var steps = [
            { id: 'brand', label: 'Name & logo', text: 'Your hosting name and logo.', done: (v.site_name || '') !== (d.site_name || '') || !!v.logo_dark },
            { id: 'look', label: 'Pick a look', text: 'One click restyles everything.', done: !!v.look_preset },
            { id: 'theme', label: 'Brand colour', text: 'Match your website.', done: v.color_primary !== d.color_primary },
            { id: 'background', label: 'Backdrop', text: 'Pattern, glow or wallpaper.', done: v.bg_pattern !== d.bg_pattern || v.bg_glow_style !== d.bg_glow_style || !!v.bg_image },
            { id: 'preloader', label: 'Loading screen', text: 'A branded preloader.', done: v.preloader_enabled === '1' },
            { id: 'auth', label: 'Sign in page', text: 'Image, texts and layout.', done: !!v.login_image || v.auth_layout !== d.auth_layout || v.auth_headline !== d.auth_headline }
        ];
        var n = steps.filter(function (x) { return x.done; }).length;
        var box = h('section', { class: 'qs' + (hidden ? ' is-hidden' : '') });
        box.appendChild(h('div', { class: 'qs-head' },
            h('span', { class: 'qs-ring', style: '--p:' + Math.round(n / steps.length * 100) }, h('b', { text: n + '/' + steps.length })),
            h('div', {}, h('strong', { text: n === steps.length ? 'Your panel is ready' : 'Quick start' }), h('p', { text: n === steps.length ? 'Everything set. Fine-tune anything in the sections on the left.' : 'Six steps to a panel that looks like your brand.' })),
            h('button', { type: 'button', class: 'btn small icon qs-toggle', title: hidden ? 'Show' : 'Hide', html: '<i class="fa-solid fa-chevron-' + (hidden ? 'down' : 'up') + '"></i>', onclick: function () {
                try { localStorage.setItem('nexora:qs-hidden', hidden ? '0' : '1'); } catch (e) { /* ignore */ }
                render();
            } })
        ));
        if (!hidden) {
            var list = h('div', { class: 'qs-steps' });
            steps.forEach(function (st, i) {
                list.appendChild(h('button', { type: 'button', class: 'qs-step' + (st.done ? ' done' : ''), onclick: function () {
                    if (st.id === 'look') { var el = document.querySelector('.st-looks'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
                    state.section = st.id; state.addon = null; fieldsEl.scrollTop = 0; render(); goPreview(previewPathFor(st.id)); onSectionOpen(st.id);
                } },
                h('span', { class: 'qs-n', html: st.done ? '<i class="fa-solid fa-check"></i>' : String(i + 1) }),
                h('span', { class: 'qs-text' }, h('b', { text: st.label }), h('small', { text: st.text }))));
            });
            box.appendChild(list);
        }
        return box;
    }

    /* ------------------------------------------------------- demo mode */

    function demoClock() {
        var left = Math.max(0, Math.round(((DEMO && DEMO.resetAt) || 0) - Date.now()) / 1000);
        var m = Math.floor(left / 60), sec = Math.floor(left % 60);
        return m + ':' + (sec < 10 ? '0' : '') + sec;
    }
    function demoCard() {
        var t = h('b', { text: demoClock() });
        var card = h('div', { class: 'demo-card' },
            h('span', { class: 'demo-ico', html: svg('sparkles') }),
            h('div', {},
                h('strong', { text: DEMO.sandbox ? 'Demo · your own copy of the theme' : 'Demo · live theme' }),
                h('p', {}, DEMO.sandbox ? 'Change anything you like and press Save: only you see it. Everything goes back in ' : 'Your changes are shown to every visitor until the reset in ', t, '.')
            )
        );
        var timer = setInterval(function () { if (!document.body.contains(t)) { clearInterval(timer); return; } t.textContent = demoClock(); }, 1000);
        return card;
    }
    function setupDemo() {
        document.documentElement.classList.add('is-demo');
        var reset = document.getElementById('btn-reset');
        if (reset) {
            if (DEMO.sandbox) { reset.title = 'Throw away my demo changes'; } else { reset.style.display = 'none'; }
        }
        var bar = h('div', { class: 'demo-ribbon' }, h('span', { html: svg('sparkles') }), h('span', { text: DEMO.sandbox ? 'Demo – only you see your changes' : 'Demo – changes reset automatically' }), h('b', { class: 'demo-ribbon-time', text: demoClock() }));
        var panel = document.getElementById('panel');
        panel.insertBefore(bar, panel.firstChild);
        setInterval(function () {
            var el = bar.querySelector('.demo-ribbon-time');
            if (el) el.textContent = demoClock();
            if (DEMO.resetAt && Date.now() > DEMO.resetAt + 4000) { DEMO.resetAt = Date.now() + 3600000; toast('The demo was reset. Reload to start fresh.'); }
        }, 1000);
    }


    /* ======================================================= 1.29: fonts */

    var FONT_GROUPS = [['all', 'All'], ['sans', 'Modern'], ['gaming', 'Gaming & Tech'], ['display', 'Display'], ['mono', 'Mono'], ['system', 'Built in']];
    /** Inline CSS that mirrors NexoraCss::brand() for one set of brand_* values (gallery tiles). */
    function brandSample(v, base) {
        var own = v.brand_colors === 'own';
        var c1 = own ? (v.brand_color1 || '#7c5cff') : (state.values.color_primary || '#7c5cff');
        var c2 = own ? (v.brand_color2 || '#22d3ee') : (state.values.color_accent || c1);
        var font = v.brand_font && v.brand_font !== 'same' ? v.brand_font : (state.values.font || 'jakarta');
        ensureFont(font);
        var size = Math.max(60, Math.min(170, parseInt(v.brand_size || '100', 10))) / 100;
        var css = 'font-family:' + fontStack(font) + ';font-weight:' + (v.brand_weight || '600') + ';font-size:' + ((base || 14) * size).toFixed(1) + 'px;'
            + 'letter-spacing:' + (parseInt(v.brand_spacing || '0', 10) / 100) + 'em;'
            + 'text-transform:' + ({ upper: 'uppercase', lower: 'lowercase', title: 'capitalize' }[v.brand_case] || 'none') + ';'
            + 'font-style:' + (v.brand_italic === '1' ? 'italic' : 'normal') + ';';
        var clip = '-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;color:transparent;';
        switch (v.brand_effect) {
            case 'color': css += 'color:' + c1 + ';'; break;
            case 'gradient': css += 'background-image:linear-gradient(90deg,' + c1 + ',' + c2 + ');' + clip; break;
            case 'shine': css += 'background-image:linear-gradient(100deg,' + c1 + ' 20%,#fff 45%,' + c2 + ' 70%);background-size:220% 100%;animation:nx-brand-shine 3.2s linear infinite;' + clip; break;
            case 'glow': css += 'color:color-mix(in oklab,' + c1 + ' 35%,#fff);text-shadow:0 0 6px color-mix(in oklab,' + c1 + ' 80%,transparent),0 0 18px color-mix(in oklab,' + c1 + ' 55%,transparent);'; break;
            case 'outline': css += 'color:transparent;-webkit-text-stroke:1.2px ' + c1 + ';'; break;
            case 'chrome': css += 'background-image:linear-gradient(180deg,#fff 0%,#cbd5e1 45%,#64748b 52%,#e2e8f0 100%);' + clip + 'filter:drop-shadow(0 1px 0 rgba(0,0,0,.4));'; break;
            case 'shadow': css += 'color:#f4f4f5;text-shadow:.06em .06em 0 ' + c1 + ',.12em .12em 0 color-mix(in oklab,' + c2 + ' 55%,transparent);'; break;
        }
        var radius = { circle: '50%', square: '6px', hexagon: '0', rounded: '28%' }[v.brand_mark_shape] || '28%';
        var mark = 'border-radius:' + radius + ';' + (v.brand_mark_shape === 'hexagon' ? 'clip-path:polygon(25% 4%,75% 4%,100% 50%,75% 96%,25% 96%,0 50%);' : '')
            + 'font-family:' + fontStack(font) + ';';
        switch (v.brand_mark_style) {
            case 'solid': mark += 'background:' + c1 + ';color:#fff;'; break;
            case 'soft': mark += 'background:color-mix(in oklab,' + c1 + ' 22%,transparent);color:' + c1 + ';'; break;
            case 'outline': mark += 'background:transparent;color:' + c1 + ';box-shadow:inset 0 0 0 2px ' + c1 + ';'; break;
            case 'glass': mark += 'background:linear-gradient(135deg,rgba(255,255,255,.22),rgba(255,255,255,.04));color:#fff;box-shadow:inset 0 0 0 1px rgba(255,255,255,.25);'; break;
            default: mark += 'background:linear-gradient(135deg,' + c1 + ',' + c2 + ');color:#fff;';
        }
        if (v.brand_mark_shape === 'hexagon' && (v.brand_mark_style === 'outline' || v.brand_mark_style === 'glass')) {
            mark += 'background:color-mix(in oklab,' + c1 + ' 24%,transparent);color:' + c1 + ';box-shadow:none;';
        }
        return { name: css, mark: mark };
    }

    function brandInitials() {
        var custom = String(state.values.brand_initials || '').trim();
        if (custom) return custom.slice(0, 3).toUpperCase();
        var words = String(state.values.site_name || 'Your Brand').replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().split(/\s+/).filter(Boolean);
        if (!words.length) return 'N';
        return (words.length > 1 ? words[0][0] + words[1][0] : words[0].slice(0, 2)).toUpperCase();
    }

    /** 1.76.0 Search Bar preview (Theme Editor -> Sidebar): the box and the open server list as users see them. */
    function searchPreview() {
        var v = state.values;
        var primary = v.color_primary || '#4f7cff';
        var mode = v.topbar_search || 'full';
        var plate = h('div', { class: 'sp-plate', 'data-search-preview': '1' });
        if (mode === 'off') {
            plate.appendChild(h('p', { class: 'sp-off', text: 'The search is off.' }));
            return plate;
        }
        var height = v.search_size === 'small' ? 36 : v.search_size === 'large' ? 50 : 42;
        var radius = parseInt(v.search_radius || '14', 10);
        var r = radius >= 26 ? '999px' : radius + 'px';
        var width = Math.round(46 + (parseInt(v.search_width || '380', 10) - 220) / 420 * 54) + '%';
        var look = v.search_style || 'soft';
        var box = 'height:' + height + 'px;border-radius:' + r + ';width:' + width + ';';
        if (look === 'outline') box += 'background:transparent;border:1px solid rgba(255,255,255,.16);';
        else if (look === 'filled') box += 'background:#151a26;border:1px solid rgba(255,255,255,.08);box-shadow:0 6px 18px -12px #000;';
        else if (look === 'glass') box += 'background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);backdrop-filter:blur(10px);';
        else if (look === 'underline') box += 'background:transparent;border:0;border-bottom:2px solid ' + primary + ';border-radius:0;';
        else box += 'background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.08);';
        if (look !== 'underline') box += 'box-shadow:0 0 0 4px color-mix(in oklab,' + primary + ' 18%,transparent);border-color:color-mix(in oklab,' + primary + ' 60%,transparent);';
        var placeholder = (v.search_placeholder || '').trim() || 'Search servers';
        var bar = h('div', { class: 'sp-bar' },
            mode === 'compact' ? h('span', { class: 'sp-hint', text: 'Small: opens when clicked' }) : null,
            h('div', { class: 'sp-box', style: box },
                h('i', { class: 'fa-solid fa-magnifying-glass' }),
                h('span', { class: 'sp-ph', text: placeholder }),
                v.search_shortcut !== '0' ? h('kbd', { text: 'Ctrl K' }) : null
            ),
            h('span', { class: 'sp-dots' }, h('i'), h('i'), h('i', { class: 'is-me' }))
        );
        plate.appendChild(bar);
        if (v.search_servers !== '0') {
            var rows = [['Survival SMP', 'running', '#22c55e', 'Frankfurt', 'play.myhost.net:25565', 'fa-cube'], ['Creative World', 'starting', '#f59e0b', 'Amsterdam', '51.89.12.4:25570', 'fa-paintbrush'], ['Rust Weekly Wipe', 'offline', '#ef4444', 'New York', 'rust.myhost.net:28015', 'fa-radiation']];
            var drop = h('div', { class: 'sp-drop', style: 'width:' + width + ';min-width:240px' },
                h('div', { class: 'sp-drop-head' }, h('span', { text: 'Your servers' }), h('b', { text: '3' })));
            rows.forEach(function (row, i) {
                drop.appendChild(h('div', { class: 'sp-row' + (i === 0 ? ' is-active' : ''), style: i === 0 ? 'background:color-mix(in oklab,' + primary + ' 14%,transparent)' : '' },
                    h('span', { class: 'sp-logo' }, h('i', { class: 'fa-solid ' + row[5], style: 'color:' + primary }), h('span', { class: 'sp-dot', style: 'background:' + row[2] })),
                    h('span', { class: 'sp-text' }, h('strong', { text: row[0] }), h('small', { text: row[3] + ' · ' + row[4] })),
                    h('span', { class: 'sp-state', style: 'color:' + row[2], text: row[1].charAt(0).toUpperCase() + row[1].slice(1) })
                ));
            });
            drop.appendChild(h('div', { class: 'sp-foot' }, h('span', { text: '↑ ↓ move  ↵ open  Esc' }), h('span', { style: 'color:' + primary, text: 'Show on the dashboard →' })));
            plate.appendChild(drop);
        } else {
            plate.appendChild(h('p', { class: 'sp-off', text: 'Typing filters the dashboard cards.' }));
        }
        return plate;
    }
    function refreshSearchPreview() {
        var el = document.querySelector('[data-search-preview]');
        if (el) el.replaceWith(searchPreview());
    }

    /** Redraws only the "Now" sample of the Brand Name Style gallery (sliders, colours and text typed below it). */
    function refreshBrandLive() {
        var el = document.querySelector('[data-brand-live]');
        if (!el) return;
        var field = null;
        (E.sections || []).some(function (sec) { return (sec.fields || []).some(function (f) { if (f.type === 'brandstyle') { field = f; return true; } return false; }); });
        if (!field) return;
        var fresh = brandStyleGallery(field, function () {}).querySelector('[data-brand-live]');
        if (fresh) el.replaceWith(fresh);
    }

    function brandStyleGallery(field, rerender) {
        var grid = h('div', { class: 'brandstyles' });
        var label = String(state.values.site_name || '').trim() || 'Your Brand';
        var presets = field.presets || {};
        Object.keys(presets).forEach(function (id) {
            var P = presets[id], st = brandSample(P.values);
            var active = state.values.brand_preset === id;
            var tile = h('button', { type: 'button', class: 'brandstyle' + (active ? ' active' : ''), title: P.label },
                h('span', { class: 'bs-plate' },
                    h('i', { class: 'bs-mark', style: st.mark, text: brandInitials() }),
                    h('b', { class: 'bs-name', style: st.name, text: label })
                ),
                h('span', { class: 'bs-label', text: P.label })
            );
            tile.addEventListener('click', function () {
                Object.keys(P.values).forEach(function (k) { state.values[k] = P.values[k]; });
                state.values.brand_preset = id;
                state.dirty = true;
                if (typeof paintSave === 'function') paintSave();
                schedulePreview();
                rerender();
            });
            grid.appendChild(tile);
        });
        // The live sample: exactly what is set right now (after fine tuning below).
        var now = brandSample(state.values, 19);
        var hasLogo = !!String(state.values.logo_dark || '').trim();
        var markMode = state.values.brand_mark || 'logo';
        var markEl = null;
        if (hasLogo) markEl = h('img', { class: 'bs-logo', src: state.values.logo_dark, alt: '' });
        else if (markMode === 'initials') markEl = h('i', { class: 'bs-mark', style: now.mark, text: brandInitials() });
        else if (markMode === 'icon') markEl = h('i', { class: 'bs-mark fa-solid fa-' + String(state.values.brand_icon || 'server').replace(/[^a-z0-9-]/g, ''), style: now.mark });
        else if (markMode === 'logo') markEl = h('img', { class: 'bs-logo', src: '/nexora/logo.png', alt: '' });
        var live = h('div', { class: 'brandstyle-live', 'data-brand-live': '1' },
            h('span', { class: 'bs-cap', text: 'Now' }),
            h('span', { class: 'bs-plate' }, markEl, h('b', { class: 'bs-name', style: now.name, text: label }))
        );
        return h('div', null, live, grid);
    }

    var fontLoaded = {};
    /** Loads a bundled font for the editor previews (FontFace API, only once). */
    function ensureFont(key) {
        var f = (E.fonts || {})[key];
        if (!f || fontLoaded[key] || !f.files || !f.files.length || !window.FontFace || !document.fonts) return;
        fontLoaded[key] = true;
        f.files.forEach(function (file) {
            try {
                var face = new FontFace(f.family, "url('/nexora/fonts/" + file[1] + "') format('woff')", { weight: file[0], style: 'normal', display: 'swap' });
                face.load().then(function (ff) { document.fonts.add(ff); }).catch(function () { /* not found: system fallback */ });
            } catch (e) { /* old browser */ }
        });
    }
    function fontStack(key) {
        var f = (E.fonts || {})[key];
        if (!f) return 'inherit';
        if (key === 'system' || key === 'mono') return f.family + ', ' + f.fallback;
        return "'" + f.family + "', " + f.fallback;
    }
    var fontPickOpen = {};
    var fontPickGroup = {};
    function fontPicker(field, value, rerender) {
        var key = field.key;
        var opts = Object.keys(field.options);
        var mono = opts.every(function (k) { var f = (E.fonts || {})[k]; return !f || f.group === 'mono' || k === 'mono'; });
        var sample = mono ? '[12:04:51 INFO]: Done (2.4s)! => 0x1F' : (key === 'font_heading' ? 'Game Servers' : 'The quick brown fox · 25565');
        var cur = (E.fonts || {})[value];
        ensureFont(value);
        var open = !!fontPickOpen[key];
        var head = h('button', { type: 'button', class: 'fp-current' + (open ? ' open' : ''), 'aria-expanded': open ? 'true' : 'false' },
            h('span', { class: 'fp-aa', style: 'font-family:' + (value === 'same' ? fontStack(state.values.font) : fontStack(value)), text: mono ? '{ }' : 'Aa' }),
            h('span', { class: 'fp-meta' },
                h('b', { text: value === 'same' ? 'Same as the text' : (cur ? cur.label : String(field.options[value] || value).split(' – ')[0]) }),
                h('small', { style: 'font-family:' + (value === 'same' ? fontStack(state.values.font) : fontStack(value)), text: sample })
            ),
            h('span', { class: 'fp-count', text: opts.length + ' fonts' }),
            h('i', { class: 'fa-solid fa-chevron-' + (open ? 'up' : 'down') })
        );
        head.addEventListener('click', function () { fontPickOpen[key] = !open; if (rerender) rerender(); else render(); });
        var wrap = h('div', { class: 'fp' }, head);
        if (open) {
            var groups = FONT_GROUPS.filter(function (g) { return g[0] === 'all' || opts.some(function (k) { var f = (E.fonts || {})[k]; return f && f.group === g[0]; }); });
            var active = fontPickGroup[key] || 'all';
            var chips = h('div', { class: 'fp-chips' });
            groups.forEach(function (g) {
                chips.appendChild(h('button', { type: 'button', class: 'st-chip' + (active === g[0] ? ' on' : ''), text: g[1], onclick: function () { fontPickGroup[key] = g[0]; if (rerender) rerender(); else render(); } }));
            });
            if (groups.length > 2) wrap.appendChild(chips);
            var list = h('div', { class: 'fp-list', role: 'listbox', 'aria-label': field.label });
            var io = window.IntersectionObserver ? new IntersectionObserver(function (entries) {
                entries.forEach(function (en) { if (en.isIntersecting) { ensureFont(en.target.getAttribute('data-font')); io.unobserve(en.target); } });
            }, { root: list }) : null;
            opts.forEach(function (k) {
                var f = (E.fonts || {})[k];
                if (active !== 'all' && (!f || f.group !== active)) return;
                var label = f ? f.label : String(field.options[k]).split(' – ')[0];
                var desc = f ? f.text : String(field.options[k]).split(' – ')[1] || '';
                var stack = k === 'same' ? fontStack(state.values.font) : fontStack(k);
                var row = h('button', { type: 'button', role: 'option', class: 'fp-row' + (k === value ? ' active' : ''), 'aria-selected': k === value ? 'true' : 'false', 'data-font': k },
                    h('span', { class: 'fp-aa', style: 'font-family:' + stack, text: mono ? '{ }' : 'Aa' }),
                    h('span', { class: 'fp-meta' },
                        h('b', {}, label, f && f.group === 'gaming' ? h('em', { class: 'fp-tag', text: 'Gaming' }) : null, f && f.group === 'display' ? h('em', { class: 'fp-tag is-display', text: 'Display' }) : null),
                        h('small', { style: 'font-family:' + stack, text: sample }),
                        desc ? h('i', { text: desc }) : null
                    )
                );
                row.addEventListener('click', function () {
                    set(key, k);
                    fontPickOpen[key] = false;
                    if (rerender) rerender(); else render();
                });
                list.appendChild(row);
                if (io) io.observe(row); else ensureFont(k);
            });
            wrap.appendChild(list);
            setTimeout(function () { var a = list.querySelector('.fp-row.active'); if (a) list.scrollTop = a.offsetTop - list.offsetTop - 60; }, 0);
        }
        return h('div', { class: 'field' }, h('label', { text: field.label }), wrap, field.help ? h('p', { class: 'help', text: field.help }) : null);
    }

    /* ======================================================= 1.29: console */

    function conThemeList() {
        var out = null;
        E.sections.forEach(function (s) { (s.fields || []).forEach(function (f) { if (f.key === 'con_theme') out = f.themes; }); });
        return out || {};
    }
    function mixHex(a, b, t) {
        var x = hexToRgb(a), y = hexToRgb(b);
        return rgbToHex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t);
    }
    /** Colours of a console theme (custom colours on top when asked). */
    function conColors(themeKey, withCustom) {
        var t = conThemeList()[themeKey] || conThemeList().nexora || { ansi: ['#3f3f46', '#f87171', '#4ade80', '#facc15', '#60a5fa', '#c084fc', '#22d3ee', '#d4d4d8'] };
        var bgBase = col('color_background', '#060912');
        var c = {
            bg: t.bg || mixHex(bgBase, '#000000', 0.2), fg: t.fg || '#e4e4e7', muted: t.muted || col('color_muted', '#71717a'),
            prompt: t.prompt || col('color_primary', '#4f7cff'), sel: t.selection || mixHex(col('color_primary', '#4f7cff'), bgBase, 0.55),
            ansi: (t.ansi || []).slice(), light: !!t.light
        };
        if (withCustom && state.values.con_colors_custom === '1') {
            c.bg = col('con_bg', c.bg); c.fg = col('con_fg', c.fg); c.muted = col('con_muted', c.muted); c.prompt = col('con_prompt', c.prompt); c.sel = col('con_selection', c.sel);
            ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white'].forEach(function (n, i) { c.ansi[i] = col('con_ansi_' + n, c.ansi[i]); });
            var rgb = hexToRgb(c.bg); c.light = (rgb[0] * 299 + rgb[1] * 587 + rgb[2] * 114) / 1000 > 150;
        }
        return c;
    }
    // Fine-tune colours: start from the theme that is picked.
    watchers.push(function (key) {
        if (key !== 'con_colors_custom' || state.values.con_colors_custom !== '1') return;
        var c = conColors(state.values.con_theme || 'nexora', false);
        var put = function (k, v) { state.values[k] = v; };
        put('con_bg', c.bg); put('con_fg', c.fg); put('con_muted', c.muted); put('con_prompt', c.prompt); put('con_selection', c.sel);
        ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white'].forEach(function (n, i) { put('con_ansi_' + n, c.ansi[i]); });
    });

    function conThemeArt(c) {
        var o = '<rect width="120" height="76" fill="' + c.bg + '"/>' + '<rect width="120" height="11" fill="' + mixHex(c.bg, c.fg, 0.08) + '"/>' +
            '<circle cx="7" cy="5.5" r="1.8" fill="#ff5f57"/><circle cx="13" cy="5.5" r="1.8" fill="#febc2e"/><circle cx="19" cy="5.5" r="1.8" fill="#28c840"/>';
        var rows = [[c.muted, 18, c.fg, 54], [c.muted, 18, c.ansi[2], 40], [c.muted, 18, c.ansi[3], 62], [c.muted, 18, c.fg, 36], [c.muted, 18, c.ansi[1], 48], [c.prompt, 6, c.ansi[6], 30]];
        rows.forEach(function (r, i) {
            var y = 17 + i * 9;
            o += R(6, y, r[1], 3.5, r[0], 1.5, ' opacity=".8"') + R(9 + r[1], y, r[3], 3.5, r[2], 1.5);
        });
        o += R(6, 67, 3, 5, c.prompt, 1);
        return '<svg viewBox="0 0 120 76" aria-hidden="true">' + o + '</svg>';
    }
    function conThemePicker(field, value, rerender) {
        var grid = h('div', { class: 'choices ct-grid' });
        Object.keys(field.options).forEach(function (k) {
            var c = conColors(k, false);
            var tile = h('button', { type: 'button', class: 'choice' + (k === value ? ' active' : ''), 'aria-pressed': k === value ? 'true' : 'false', title: field.options[k] },
                h('span', { class: 'choice-art', html: conThemeArt(c) }),
                h('span', { class: 'choice-label', text: field.options[k] }));
            tile.addEventListener('click', function () {
                set(field.key, k);
                if (state.values.con_colors_custom === '1') {
                    // A new theme replaces the fine-tuned colours.
                    state.values.con_colors_custom = '0';
                    toast('Theme changed. Fine-tune colours was reset to the new theme.');
                }
                if (rerender) rerender(); else render();
            });
            grid.appendChild(tile);
        });
        return h('div', { class: 'field' }, h('label', { text: field.label }), grid, field.help ? h('p', { class: 'help', text: field.help }) : null);
    }

    function conWindowArt(v) {
        var c = conColors(state.values.con_theme || 'nexora', true);
        var o = '<rect width="120" height="76" fill="' + col('color_background', '#060912') + '"/>';
        var rr = v === 'retro' ? 10 : 6;
        o += R(8, 8, 104, 60, c.bg, rr, ' stroke="' + mixHex(c.bg, c.fg, 0.18) + '"');
        if (v !== 'minimal') {
            o += '<path d="M8 ' + (8 + rr) + 'q0 -' + rr + ' ' + rr + ' -' + rr + 'h' + (104 - rr * 2) + 'q' + rr + ' 0 ' + rr + ' ' + rr + 'v' + (12 - rr) + 'h-104z" fill="' + mixHex(c.bg, c.fg, 0.08) + '"/>';
            if (v === 'mac') o += '<circle cx="16" cy="14" r="2" fill="#ff5f57"/><circle cx="23" cy="14" r="2" fill="#febc2e"/><circle cx="30" cy="14" r="2" fill="#28c840"/>' + R(48, 12.5, 24, 3, c.muted, 1.5);
            else o += '<circle cx="15" cy="14" r="1.8" fill="#4ade80"/>' + R(19, 12.5, 12, 3, c.muted, 1.5) + R(46, 12.5, 28, 3, c.muted, 1.5, ' opacity=".7"') + R(94, 12.5, 12, 3, c.muted, 1.5);
        } else {
            o += R(88, 12, 20, 7, mixHex(c.bg, c.fg, 0.12), 3);
        }
        var y0 = v === 'minimal' ? 16 : 26;
        [c.fg, c.ansi[2], c.ansi[3], c.fg, c.ansi[6]].forEach(function (fill, i) { o += R(14, y0 + i * 8, [60, 44, 70, 38, 52][i], 3.5, fill, 1.5); });
        if (v === 'retro') {
            for (var sl = 9; sl < 68; sl += 3) o += '<rect x="8" y="' + sl + '" width="104" height="1" fill="#000" opacity=".22"/>';
            o += '<rect x="8" y="8" width="104" height="60" rx="10" fill="none" stroke="' + c.fg + '" stroke-opacity=".35"/>';
        }
        return o;
    }

    var CON_SAMPLE = [
        { t: '12:04:47', kind: 'daemon', text: 'Server marked as starting...' },
        { t: '12:04:47', kind: 'prompt', text: 'java -Xms128M -Xmx4096M -jar server.jar' },
        { t: '12:04:49', html: '[<a2>12:04:49</a2> <a2>INFO</a2>]: Starting minecraft server version 1.21.4' },
        { t: '12:04:50', html: '[<a2>12:04:50</a2> <a3>WARN</a3>]: Can\'t keep up! Is the server overloaded?', level: 'warn' },
        { t: '12:04:51', html: '[<a2>12:04:51</a2> <a2>INFO</a2>]: Done (2.4s)! For help, type "help"' },
        { t: '12:05:03', html: '[<a2>12:05:03</a2> <a2>INFO</a2>]: <a6>Steve</a6> joined the game' },
        { t: '12:05:10', html: '[<a2>12:05:10</a2> <a1>ERROR</a1>]: Could not pass event PlayerJoinEvent to <a5>Essentials</a5>', level: 'error' },
        { t: '12:05:14', kind: 'command', text: 'say Welcome to the server!' },
        { t: '12:05:20', kind: 'install', text: 'Installing dependencies... done' }
    ];
    function conPreview() {
        var box = h('div', { class: 'cp-wrap' });
        paintConPreview(box);
        var pinned = storeGet('nexora:cp-pin', '1') === '1';
        var pin = h('button', { type: 'button', class: 'cp-pin', title: pinned ? 'Unpin: scroll the preview away' : 'Pin: keep the preview on top while you scroll', html: '<i class="fa-solid fa-thumbtack"></i>' + (pinned ? ' Pinned' : ' Pin') });
        pin.addEventListener('click', function () { storeSet('nexora:cp-pin', pinned ? '0' : '1'); render(); });
        var field = h('div', { class: 'field cp-field' + (pinned ? ' is-pinned' : '') },
            h('div', { class: 'cp-head' }, h('span', { html: '<i class="fa-solid fa-eye"></i> Live preview' }), pin), box);
        field.appendChild(h('p', { class: 'help', text: 'Live preview with sample lines. Open a server console in the preview on the right to see it with a real server.' }));
        return field;
    }
    function paintConPreview(box) {
        box = box || document.querySelector('.cp-wrap');
        if (!box) return;
        var v = state.values, c = conColors(v.con_theme || 'nexora', true);
        ensureFont(v.con_font || 'jetbrains');
        var win = v.con_window || 'modern';
        var keyword = [];
        String(v.con_keywords || '').split(/\r?\n/).forEach(function (line) {
            var m = /^\s*(.+?)\s*=\s*(#[0-9a-fA-F]{6})\s*$/.exec(line);
            if (m) keyword.push([m[1], m[2]]);
        });
        var hl = function (htmlText) {
            keyword.forEach(function (k) {
                var re = new RegExp('(' + k[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/"/g, '&quot;') + ')', 'gi');
                htmlText = htmlText.replace(re, '<b style="color:' + k[1] + '">$1</b>');
            });
            return htmlText;
        };
        var ansi = function (s) { return s.replace(/<a(\d)>/g, function (m, n) { return '<span style="color:' + c.ansi[+n] + '">'; }).replace(/<\/a\d>/g, '</span>'); };
        var tags = v.con_tags || 'badge';
        var body = '';
        var promptOn = v.console_prompt_custom === '1';
        CON_SAMPLE.forEach(function (l, i) {
            var inner = '';
            if (v.con_line_numbers === '1') inner += '<span class="cp-n">' + (i + 1) + '</span>';
            if (v.con_timestamps === '1') inner += '<span class="cp-time">' + (v.con_time_format === 'hm' ? l.t.slice(0, 5) : v.con_time_format === 'hms12' ? (parseInt(l.t, 10) % 12 || 12) + l.t.slice(2) + ' PM' : l.t) + '</span>';
            if (l.kind === 'daemon' || l.kind === 'install') {
                if (tags !== 'none') inner += '<span class="cp-tag' + (tags === 'text' ? ' is-text' : '') + (l.kind === 'install' ? ' is-install' : '') + '">' + (tags === 'text' ? '[' + (l.kind === 'daemon' ? 'node' : 'install') + ']' : (l.kind === 'daemon' ? 'node' : 'install')) + '</span>';
                if (l.kind === 'daemon') inner += '<span style="color:' + (promptOn ? col('console_daemon_color', '#f87171') : c.ansi[3]) + '">[' + esc(promptOn ? (v.console_daemon_label || 'Pterodactyl Daemon') : 'Pterodactyl Daemon') + ']:</span> ';
                inner += esc(l.text);
            } else if (l.kind === 'prompt') {
                inner += '<span style="color:' + (promptOn ? col('console_prompt_color', '#facc15') : c.ansi[3]) + '">' + esc(promptOn ? (v.console_prompt_user || 'container') + '@' + (v.console_prompt_host || 'pterodactyl') : 'container@pterodactyl') + '~</span> ' + esc(l.text);
            } else if (l.kind === 'command') {
                inner += '<span class="cp-cmd">\u203A ' + esc(l.text) + '</span>';
            } else {
                inner += hl(ansi(l.html.replace(/"help"/, '&quot;help&quot;')));
            }
            body += '<div class="cp-line' + (l.level && v.con_highlight !== '0' ? ' is-' + l.level : '') + '">' + inner + '</div>';
        });
        var carets = { chevron: '\u203A', dollar: '$', hash: '#', arrow: '\u279C', lambda: '\u03BB', angle: '>', slash: '/' };
        var quick = '';
        if (v.con_quick === '1') {
            String(v.con_quick_list || '').split(/\r?\n/).slice(0, 4).forEach(function (line) {
                var m = /^\s*(?:\[[^\]]*\]\s*)?(.{1,32}?)\s*=\s*(.+)$/.exec(line);
                if (m) quick += '<span class="cp-q"><i class="fa-solid fa-bolt"></i> ' + esc(m[1]) + '</span>';
            });
            if (quick) quick = '<div class="cp-quick">' + quick + '</div>';
        }
        var input = quick + '<div class="cp-input"><span class="cp-caret">' + carets[v.con_caret || 'chevron'] + '</span><span class="cp-ph">' + esc(v.con_placeholder || 'Type a command…') + '</span>' +
            (v.con_history_button !== '0' ? '<i class="fa-solid fa-clock-rotate-left"></i>' : '') + (v.con_send_button !== '0' ? '<b class="cp-send"><i class="fa-solid fa-paper-plane"></i></b>' : '') + '</div>';
        var title = String(v.con_title == null ? '{server} / console' : v.con_title).replace(/\{server\}/g, 'Survival SMP').replace(/\{node\}/g, 'de-fra-1').replace(/\{address\}/g, 'play.example.com:25565').replace(/\{game\}/g, 'Paper');
        var bar = win === 'minimal' ? '<div class="cp-bar is-mini"><i class="fa-solid fa-minus"></i><span>' + (v.con_font_size || 13) + 'px</span><i class="fa-solid fa-plus"></i></div>'
            : '<div class="cp-bar">' + (win === 'mac' ? '<span class="cp-dots"><i></i><i></i><i></i></span>' : '<span class="cp-live"><i></i>Live</span>') +
              '<span class="cp-title">' + (title ? '<i class="fa-solid fa-terminal"></i> ' + esc(title) : '') + '</span>' +
              (win === 'mac' ? '<span class="cp-live"><i></i>Live</span>' : '<span class="cp-size">\u2212 ' + (v.con_font_size || 13) + 'px +</span>') + '</div>';
        var glow = parseInt(v.con_glow || '0', 10);
        var term = h('div', {
            class: 'cp-term', 'data-window': win, 'data-border': v.con_border || 'subtle', 'data-zebra': v.con_zebra === '1' ? '1' : null,
            'data-scan': v.con_scanlines === '1' || win === 'retro' ? '1' : null, 'data-shadow': v.con_shadow === '1' ? '1' : null, 'data-input': v.con_input_style || 'separate',
            style: '--cp-bg:' + c.bg + ';--cp-fg:' + c.fg + ';--cp-muted:' + c.muted + ';--cp-accent:' + c.prompt + ';--cp-sel:' + c.sel + ';--cp-warn:' + c.ansi[3] + ';--cp-bad:' + c.ansi[1] +
                ';--cp-r:' + (v.con_radius || 14) + 'px;--cp-font:' + fontStack(v.con_font || 'jetbrains') + ';--cp-size:' + Math.max(10, Math.min(20, parseInt(v.con_font_size || '13', 10))) * 0.85 + 'px;--cp-lh:' + (parseInt(v.con_line_height || '155', 10) / 100) +
                ';--cp-weight:' + (v.con_font_weight || 400) + ';--cp-glow:' + (glow > 0 ? '0 0 ' + (2 + glow / 12).toFixed(1) + 'px color-mix(in oklab,currentColor ' + Math.round(25 + glow * 0.6) + '%,transparent)' : (win === 'retro' ? '0 0 5px color-mix(in oklab,currentColor 55%,transparent)' : 'none')) +
                (v.con_bg_image ? ';--cp-img:url(' + v.con_bg_image + ');--cp-dim:' + (v.con_bg_dim || 82) + '%;--cp-blur:' + (v.con_bg_blur || 0) + 'px' : '')
        });
        term.innerHTML = (v.con_bg_image ? '<span class="cp-img"></span>' : '') + bar + '<div class="cp-body' + (v.con_ligatures === '0' ? ' no-lig' : '') + '">' + body + '</div>' + (v.con_input_style === 'inside' ? input : '');
        box.innerHTML = '';
        var sideKey = ['left', 'right', 'top', 'bottom'].indexOf(v.con_side) >= 0 ? v.con_side : 'left';
        var sideHtml = conSideHtml(v);
        var layout = h('div', { class: 'cp-layout', 'data-side': sideKey, 'data-empty': sideHtml ? null : '1' });
        var main = h('div', { class: 'cp-main' });
        main.appendChild(term);
        if (v.con_input_style !== 'inside') {
            var under = h('div', { class: 'cp-under', 'data-input': v.con_input_style || 'separate', style: term.getAttribute('style') });
            under.innerHTML = input;
            main.appendChild(under);
        }
        if (sideHtml) {
            var light = v.default_mode === 'light';
            var sideEl = h('div', {
                class: 'cp-side',
                style: '--cs-card:' + (light ? col('light_card', '#ffffff') : col('color_card', '#151517')) + ';--cs-line:' + (light ? col('light_border', '#dde0e8') : col('color_border', '#26262b')) +
                    ';--cs-fg:' + (light ? col('light_foreground', '#14161c') : col('color_foreground', '#f2f2f4')) + ';--cs-muted:' + (light ? col('light_muted', '#5d6272') : col('color_muted', '#8b8b96')) +
                    ';--cs-pri:' + col('color_primary', '#4a63ff') + ';--cs-r:' + Math.max(2, Math.min(18, parseInt(v.radius || '10', 10))) + 'px'
            });
            sideEl.innerHTML = sideHtml;
            layout.appendChild(sideEl);
        }
        layout.appendChild(main);
        box.appendChild(layout);
    }

    // Side cards of the console (address, CPU, memory, disk, network) with small sample charts,
    // drawn at the chosen position, chart style, height and grid.
    function conSideHtml(v) {
        var on = function (k) { return (v[k] == null ? '1' : v[k]) === '1'; };
        var master = on('con_charts');
        var graph = !master ? 'none' : (['none', 'small', 'large'].indexOf(v.con_graph) >= 0 ? v.con_graph : 'small');
        var type = ['chart', 'ring', 'both'].indexOf(v.con_graph_type) >= 0 ? v.con_graph_type : 'chart';
        var viewOf = function (card) { var o = v['con_view_' + card] || 'same'; return o === 'same' ? type : o; };
        var customColors = v.con_chart_colors === '1';
        var pick = function (key, def) { return customColors ? col('con_color_' + key, def) : def; };
        var cs = ['area', 'line', 'bars'].indexOf(v.con_graph_style) >= 0 ? v.con_graph_style : (['area', 'line', 'bars'].indexOf(v.chart_style) >= 0 ? v.chart_style : 'area');
        var hpx = parseInt(v.con_graph_height || '0', 10);
        var gh = Math.round((hpx > 0 ? hpx : (graph === 'large' ? 74 : 34)) * 0.6);
        var grid = v.con_graph_grid === '1';
        var txt = ['percent', 'value', 'none'].indexOf(v.con_ring_text) >= 0 ? v.con_ring_text : 'percent';
        var anyRing = ['cpu', 'memory', 'disk'].some(function (c) { var w = viewOf(c); return w === 'ring' || w === 'both'; });
        var spark = function (color, seed) {
            if (graph === 'none') return '';
            var n = 26, pts = [], i;
            for (i = 0; i < n; i++) pts.push(0.2 + 0.55 * (0.5 + 0.5 * Math.sin(i * 0.5 + seed)) * (0.65 + 0.35 * Math.sin(i * 1.3 + seed * 2)));
            var svg = '<svg viewBox=\"0 0 120 40\" preserveAspectRatio=\"none\" style=\"height:' + gh + 'px\">';
            if (grid) [0.25, 0.5, 0.75].forEach(function (f) { svg += '<line x1=\"0\" x2=\"120\" y1=\"' + (38 * f).toFixed(1) + '\" y2=\"' + (38 * f).toFixed(1) + '\" stroke=\"currentColor\" stroke-opacity=\".14\" stroke-width=\"1\" vector-effect=\"non-scaling-stroke\"/>'; });
            if (cs === 'bars') {
                pts.forEach(function (p, j) { var bh = p * 36; svg += '<rect x=\"' + (j * 4.6 + 0.6).toFixed(1) + '\" y=\"' + (38 - bh).toFixed(1) + '\" width=\"3.2\" height=\"' + bh.toFixed(1) + '\" rx=\"1\" fill=\"' + color + '\" opacity=\".85\"/>'; });
            } else {
                var d = pts.map(function (p, j) { return (j ? 'L' : 'M') + (j * 120 / (n - 1)).toFixed(1) + ',' + (38 - p * 36).toFixed(1); }).join(' ');
                if (cs === 'area') svg += '<path d=\"' + d + ' L120,40 L0,40 Z\" fill=\"' + color + '\" opacity=\".22\"/>';
                svg += '<path d=\"' + d + '\" fill=\"none\" stroke=\"' + color + '\" stroke-width=\"1.6\" vector-effect=\"non-scaling-stroke\" stroke-linejoin=\"round\"/>';
            }
            return '<div class=\"cp-spark\">' + svg + '</svg></div>';
        };
        var ring = function (pct, color, value) {
            var size = Math.round(Math.max(56, Math.min(120, parseInt(v.con_ring_size || '76', 10))) * 0.6);
            var tw = Math.max(2, Math.round(Math.max(3, Math.min(16, parseInt(v.con_ring_width || '8', 10))) * 0.6));
            var r = (size - tw) / 2, c = 2 * Math.PI * r, round = v.con_ring_round !== '0', levels = v.con_ring_levels !== '0';
            var stroke = levels && pct >= 90 ? '#ef4444' : levels && pct >= 70 ? '#f59e0b' : color;
            var mid = txt === 'none' ? '' : txt === 'value' ? value : pct + '%';
            return '<div class=\"cp-ring\" style=\"width:' + size + 'px;height:' + size + 'px\"><svg width=\"' + size + '\" height=\"' + size + '\" viewBox=\"0 0 ' + size + ' ' + size + '\">' +
                '<circle cx=\"' + size / 2 + '\" cy=\"' + size / 2 + '\" r=\"' + r + '\" fill=\"none\" stroke=\"currentColor\" stroke-opacity=\".12\" stroke-width=\"' + tw + '\"/>' +
                '<circle cx=\"' + size / 2 + '\" cy=\"' + size / 2 + '\" r=\"' + r + '\" fill=\"none\" stroke=\"' + stroke + '\" stroke-width=\"' + tw + '\" stroke-linecap=\"' + (round ? 'round' : 'butt') + '\" stroke-dasharray=\"' + (pct / 100 * c).toFixed(1) + ' ' + c.toFixed(1) + '\" transform=\"rotate(-90 ' + size / 2 + ' ' + size / 2 + ')\"/></svg>' +
                '<span style=\"font-size:' + Math.max(8, Math.round(size * 0.19)) + 'px\">' + mid + '</span></div>';
        };
        var metric = function (card, icon, label, pct, value, sub, color, seed) {
            var view = viewOf(card);
            var showRing = master && (view === 'ring' || view === 'both');
            var showLine = graph !== 'none' && (view === 'chart' || view === 'both') && (card !== 'disk' || v.con_graph_disk === '1');
            return '<div class=\"cp-card\"><div class=\"cp-mh\"><span><i class=\"fa-solid fa-' + icon + '\"></i> ' + label + '</span><em>' + pct + '%</em></div>' +
                (showRing ? '<div class=\"cp-ringrow\">' + ring(pct, color, value) + '<div class=\"cp-ringinfo\">' + (txt !== 'value' ? '<b>' + value + '</b>' : '') + '<span>' + sub + '</span></div></div>' : '<b class=\"cp-mv\">' + value + '</b>') +
                (showLine ? spark(color, seed) : '') + (showRing ? '' : '<span class=\"cp-bar2\"><i style=\"width:' + pct + '%\"></i></span>') + '</div>';
        };
        var esc2 = function (t) { return String(t == null ? '' : t).replace(/[&<>\"]/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;' }[m]; }); };
        var address = function () {
            var style = ['minimal', 'classic', 'modern', 'compact', 'aurora', 'terminal'].indexOf(v.con_address_style) >= 0 ? v.con_address_style : 'minimal';
            var title = esc2(v.con_address_title == null ? 'Server address' : (v.con_address_title || 'Server address'));
            var hint = esc2(v.con_address_hint == null ? 'Paste it into your game client' : v.con_address_hint);
            var btn = esc2(v.con_address_button || 'Copy full address');
            var split = on('con_address_split');
            var dot = v.con_address_dot === '1' ? '<span class=\"cp-addr-state\"><i></i>Online</span>' : '';
            var accent = v.con_address_custom === '1' ? ' style=\"--ca:' + col('con_address_color', '#4a63ff') + '\"' : '';
            var ip = '203.0.113.24', port = '25565';
            var head = '<div class=\"cp-addr-head\"><i class=\"fa-solid fa-plug\"></i><span><b>' + title + '</b>' + (hint ? '<small>' + hint + '</small>' : '') + '</span>' + dot + '</div>';
            var open = '<div class=\"cp-card cp-addr\" data-style=\"' + style + '\"' + accent + '>';
            if (style === 'minimal') return open + '<small class=\"cp-addr-mini\">' + title + dot + '</small><b class=\"cp-addr-min\">' + ip + (split ? '<em>:' + port + '</em>' : ':' + port) + '</b></div>';
            if (style === 'classic') return open + '<div class=\"cp-addr-top\"><i class=\"fa-solid fa-link\"></i> ' + title + dot + '</div><b class=\"cp-addr-line\">' + ip + ':' + port + '</b>' + (hint ? '<small>' + hint + '</small>' : '') + '</div>';
            if (style === 'compact') return open + '<i class=\"fa-solid fa-plug cp-addr-ico\"></i><span class=\"cp-addr-col\"><small>' + title + dot + '</small><b>' + ip + (split ? '<em>:' + port + '</em>' : ':' + port) + '</b></span><i class=\"fa-solid fa-copy\"></i></div>';
            if (style === 'aurora') return open + '<span class=\"cp-addr-glow\"></span>' + head + '<b class=\"cp-addr-big\">' + (split ? ip + '<em>:' + port + '</em>' : ip + ':' + port) + '</b><span class=\"cp-addr-btn\"><i class=\"fa-solid fa-copy\"></i> ' + btn + '</span></div>';
            if (style === 'terminal') return open + '<div class=\"cp-addr-bar\"><span class=\"cp-addr-dots\"><i></i><i></i><i></i></span><span>' + title + '</span>' + dot + '</div><div class=\"cp-addr-cmd\"><b>$</b> connect <strong>' + ip + (split ? '<em>:' + port + '</em>' : ':' + port) + '</strong><i class=\"cp-addr-caret\"></i></div><div class=\"cp-addr-foot\"><span>' + hint + '</span><span class=\"cp-addr-btn\">' + btn + '</span></div></div>';
            return open + head + '<div class=\"cp-addr-cells\">' + (split ? '<span><small>IP address</small><b>' + ip + '</b></span><span class=\"is-port\"><small>Port</small><b>' + port + '</b></span>' : '<span><small>Address</small><b>' + ip + ':' + port + '</b></span>') + '</div><span class=\"cp-addr-btn\"><i class=\"fa-solid fa-copy\"></i> ' + btn + '</span></div>';
        };
        var out = '';
        if (master && on('con_graph_user') && (graph !== 'none' || anyRing)) out += '<div class=\"cp-card cp-chtoggle\"><span><i class=\"fa-solid fa-chart-line\"></i> Charts</span><span class=\"cp-sw\"><i></i></span></div>';
        if (on('con_address')) out += address();
        if (on('con_cpu')) out += metric('cpu', 'microchip', 'CPU', 38, '76.2%', 'of 2 cores', pick('cpu', 'var(--cs-pri)'), 1);
        if (on('con_memory')) out += metric('memory', 'memory', 'Memory', 61, '2.4 GiB', 'of 4 GiB', pick('memory', '#a78bfa'), 2.4);
        if (on('con_disk')) out += metric('disk', 'hard-drive', 'Disk', 22, '5.1 GiB', 'of 20 GiB', pick('disk', '#f59e0b'), 3.6);
        if (on('con_network')) out += '<div class=\"cp-card\"><div class=\"cp-mh\"><span><i class=\"fa-solid fa-network-wired\"></i> Network</span></div><div class=\"cp-net\"><span><b>42 KiB/s</b><small style=\"color:' + pick('rx', '#4ade80') + '\">In</small></span><span><b>9 KiB/s</b><small style=\"color:' + pick('tx', '#38bdf8') + '\">Out</small></span></div>' + spark(pick('rx', '#4ade80'), 4.8) + '</div>';
        return out;
    }
    watchers.push(function (key) {
        if (/^(con_|console_|color_|light_|default_mode|chart_|radius|font)/.test(key)) {
            clearTimeout(paintConPreview.t);
            paintConPreview.t = setTimeout(function () { paintConPreview(); }, 60);
        }
    });

    /* ======================================================= 1.29: editor size, zoom, focus */

    var edRoot = document.getElementById('nexora-editor');
    function storeGet(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } }
    function storeSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } }
    var PANEL_MIN = 300, PANEL_MAX = 760, PANEL_DEF = 392;
    function setPanelWidth(w, keep) {
        w = Math.round(Math.max(PANEL_MIN, Math.min(Math.min(PANEL_MAX, window.innerWidth - 420), w)));
        edRoot.style.setProperty('--ed-panel', w + 'px');
        edRoot.classList.toggle('is-wide-panel', w >= 520);
        if (keep !== false) storeSet('nexora:ed-panel', String(w));
        return w;
    }
    var zoom = parseFloat(storeGet('nexora:ed-zoom', '1')) || 1;
    function setZoom(z) {
        zoom = Math.round(Math.max(0.5, Math.min(1.5, z)) * 100) / 100;
        var wrap = document.querySelector('.frame-wrap');
        if (wrap) { wrap.style.setProperty('--ed-zoom', String(zoom)); wrap.classList.toggle('is-zoomed', zoom !== 1); }
        var lbl = document.getElementById('zoom-val');
        if (lbl) lbl.textContent = Math.round(zoom * 100) + '%';
        storeSet('nexora:ed-zoom', String(zoom));
    }
    function setFocus(on) {
        edRoot.classList.toggle('is-focus', on);
        var b = document.getElementById('btn-focus');
        if (b) { b.classList.toggle('active', on); b.title = on ? 'Show the settings (F)' : 'Hide the settings, bigger preview (F)'; }
        storeSet('nexora:ed-focus', on ? '1' : '0');
    }
    function buildSizer() {
        var panel = document.getElementById('panel');
        if (!panel || document.getElementById('panel-resizer')) return;
        setPanelWidth(parseInt(storeGet('nexora:ed-panel', String(PANEL_DEF)), 10) || PANEL_DEF, false);
        var grip = h('div', { id: 'panel-resizer', role: 'separator', 'aria-orientation': 'vertical', 'aria-label': 'Resize the settings panel', tabindex: '0', title: 'Drag to resize · double-click to reset' }, h('span'));
        panel.appendChild(grip);
        var startX = 0, startW = 0;
        function move(e) {
            var x = e.touches ? e.touches[0].clientX : e.clientX;
            setPanelWidth(startW + (x - startX));
        }
        function stop() {
            document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', stop);
            document.removeEventListener('touchmove', move); document.removeEventListener('touchend', stop);
            edRoot.classList.remove('is-resizing');
        }
        function start(e) {
            e.preventDefault();
            startX = e.touches ? e.touches[0].clientX : e.clientX;
            startW = panel.getBoundingClientRect().width;
            edRoot.classList.add('is-resizing');
            document.addEventListener('mousemove', move); document.addEventListener('mouseup', stop);
            document.addEventListener('touchmove', move, { passive: false }); document.addEventListener('touchend', stop);
        }
        grip.addEventListener('mousedown', start);
        grip.addEventListener('touchstart', start, { passive: false });
        grip.addEventListener('dblclick', function () { setPanelWidth(PANEL_DEF); toast('Panel width reset.'); });
        grip.addEventListener('keydown', function (e) {
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); setPanelWidth(panel.getBoundingClientRect().width + (e.key === 'ArrowRight' ? 24 : -24)); }
        });
        window.addEventListener('resize', function () { setPanelWidth(panel.getBoundingClientRect().width, false); });

        // Toolbar: panel size presets, zoom and focus mode.
        var left = document.querySelector('.toolbar .devices');
        var tools = h('div', { class: 'ed-view' },
            h('div', { class: 'devices ed-widths', title: 'Settings panel width' },
                h('button', { type: 'button', title: 'Narrow settings panel', 'aria-label': 'Narrow settings panel', html: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 4v16"/></svg>', onclick: function () { setFocus(false); setPanelWidth(PANEL_MIN); } }),
                h('button', { type: 'button', title: 'Normal settings panel', 'aria-label': 'Normal settings panel', html: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M10 4v16"/></svg>', onclick: function () { setFocus(false); setPanelWidth(PANEL_DEF); } }),
                h('button', { type: 'button', title: 'Wide settings panel', 'aria-label': 'Wide settings panel', html: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M13 4v16"/></svg>', onclick: function () { setFocus(false); setPanelWidth(620); } }),
                h('button', { type: 'button', id: 'btn-focus', title: 'Hide the settings, bigger preview (F)', 'aria-label': 'Focus on the preview', html: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/></svg>', onclick: function () { setFocus(!edRoot.classList.contains('is-focus')); } })
            ),
            h('div', { class: 'devices ed-zoom', title: 'Preview zoom (Ctrl + / Ctrl -)' },
                h('button', { type: 'button', 'aria-label': 'Zoom out', html: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 12h14"/></svg>', onclick: function () { setZoom(zoom - 0.1); } }),
                h('button', { type: 'button', id: 'zoom-val', class: 'zoom-val', title: 'Back to 100%', text: '100%', onclick: function () { setZoom(1); } }),
                h('button', { type: 'button', 'aria-label': 'Zoom in', html: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 12h14M12 5v14"/></svg>', onclick: function () { setZoom(zoom + 0.1); } })
            )
        );
        if (left && left.parentNode) left.parentNode.insertBefore(tools, left.nextSibling);
        setZoom(zoom);
        if (storeGet('nexora:ed-focus', '0') === '1') setFocus(true);
        document.addEventListener('keydown', function (e) {
            var typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '') || (e.target && e.target.isContentEditable);
            if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'f' || e.key === 'F')) { e.preventDefault(); setFocus(!edRoot.classList.contains('is-focus')); }
            if ((e.ctrlKey || e.metaKey) && e.altKey && (e.key === '=' || e.key === '+')) { e.preventDefault(); setZoom(zoom + 0.1); }
            if ((e.ctrlKey || e.metaKey) && e.altKey && e.key === '-') { e.preventDefault(); setZoom(zoom - 0.1); }
            if ((e.ctrlKey || e.metaKey) && e.altKey && e.key === '0') { e.preventDefault(); setZoom(1); }
        });
    }

    /* ======================================================= 1.29: one editor, close & reopen */

    // Where the editor was opened from: the preview starts there and "Close" goes back there.
    var RETURN_KEY = 'nexora:editor-return';
    var returnPath = '/';
    (function () {
        try {
            var ref = document.referrer ? new URL(document.referrer) : null;
            if (ref && ref.origin === location.origin && ref.pathname !== '/nexora/editor' && !/^\/(auth|nexora\/api)/.test(ref.pathname)) {
                returnPath = ref.pathname + ref.search;
                sessionStorage.setItem(RETURN_KEY, returnPath);
            } else {
                returnPath = sessionStorage.getItem(RETURN_KEY) || '/';
            }
        } catch (e) { returnPath = '/'; }
        if (DEMO && /^\/(panel|admin)/.test(returnPath)) returnPath = '/';
    })();
    function closeEditor() {
        var go = function () { state.dirty = false; location.href = returnPath; };
        if (state.dirty) {
            ask({ title: 'Close without saving?', text: 'You have changes that are not saved yet. They are lost when you close the editor.', danger: true, icon: 'door-open', confirm: 'Close anyway' }, go);
        } else go();
    }
    function startPreviewAt() {
        // Open the preview on the page the editor was opened from (not for the editor itself or admin pages in the demo).
        if (!returnPath || returnPath === '/' || returnPath.indexOf('/nexora/') === 0) return;
        var f = document.getElementById('frame');
        try { f.src = returnPath; } catch (e) { /* ignore */ }
    }

    // Links to the editor inside the preview open nothing (the editor would end up inside itself).
    function guardFrameLinks() {
        var f = document.getElementById('frame');
        f.addEventListener('load', function () {
            try {
                var doc = f.contentDocument;
                if (!doc || doc.__nxGuard) return;
                doc.__nxGuard = true;
                doc.addEventListener('click', function (e) {
                    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
                    if (!a) return;
                    var url;
                    try { url = new URL(a.getAttribute('href'), f.contentWindow.location.href); } catch (err) { return; }
                    if (url.origin === location.origin && url.pathname === '/nexora/editor') {
                        e.preventDefault(); e.stopPropagation();
                        toast('You are already in the Theme Editor.');
                        var r = document.getElementById('rail');
                        if (r) { r.classList.remove('is-flash'); void r.offsetWidth; r.classList.add('is-flash'); }
                    }
                }, true);
            } catch (err) { /* cross-origin */ }
        });
    }

    // Only one editor at a time: a second tab asks before it takes over.
    var TAB_ID = Math.random().toString(36).slice(2);
    var tabChannel = null;
    var tabBlocked = false;
    function tabOverlay(kind) {
        var old = document.getElementById('tab-lock');
        if (old) old.remove();
        if (!kind) { tabBlocked = false; document.getElementById('btn-save').disabled = false; return; }
        tabBlocked = true;
        document.getElementById('btn-save').disabled = true;
        var first = kind === 'other-open';
        var wrap = h('div', { id: 'tab-lock', class: 'edlg-wrap tab-lock' },
            h('div', { class: 'edlg', role: 'alertdialog', 'aria-modal': 'true' },
                h('div', { class: 'edlg-head' },
                    h('span', { class: 'edlg-icon', html: '<i class="fa-solid fa-clone"></i>' }),
                    h('div', {},
                        h('strong', { text: first ? 'The Theme Editor is already open' : 'The Theme Editor was opened in another tab' }),
                        h('p', { text: first ? 'It is open in another tab or window. Use one editor at a time so the two do not overwrite each other\u2019s changes.' : 'Saving is paused here so the two tabs do not overwrite each other. Unsaved changes in this tab are kept until you close it.' }))
                ),
                h('div', { class: 'edlg-foot' },
                    h('button', { type: 'button', class: 'btn', text: first ? 'Close this tab' : 'Back to the panel', onclick: function () { state.dirty = false; if (first) { try { window.close(); } catch (e) { /* not allowed */ } } location.href = returnPath; } }),
                    h('button', { type: 'button', class: 'btn primary', text: 'Use the editor here', onclick: function () {
                        tabOverlay(null);
                        if (tabChannel) tabChannel.postMessage({ type: 'takeover', id: TAB_ID });
                    } })
                )
            )
        );
        document.body.appendChild(wrap);
    }
    function setupTabs() {
        if (!window.BroadcastChannel) return;
        try { tabChannel = new BroadcastChannel('nexora-theme-editor'); } catch (e) { return; }
        tabChannel.onmessage = function (e) {
            var m = e.data || {};
            if (m.id === TAB_ID) return;
            if (m.type === 'hello' && !tabBlocked) tabChannel.postMessage({ type: 'here', id: TAB_ID });
            else if (m.type === 'here' && !document.getElementById('tab-lock')) tabOverlay('other-open');
            else if (m.type === 'takeover') tabOverlay('taken');
            else if (m.type === 'saved' && !tabBlocked) toast('The theme was saved in another tab.');
        };
        tabChannel.postMessage({ type: 'hello', id: TAB_ID });
        window.addEventListener('pagehide', function () { try { tabChannel.postMessage({ type: 'bye', id: TAB_ID }); } catch (e) { /* ignore */ } });
    }


    /* --------------------------------------------------------------- layout */

    var fieldsEl = document.getElementById('fields');
    var railEl = document.getElementById('rail');

    function currentSection() {
        return E.sections.filter(function (s) { return s.id === state.section; })[0] || E.sections[0];
    }

    function renderRail() {
        railEl.innerHTML = '';
        railEl.appendChild(h('div', { class: 'brand', title: 'Nexora ' + (E.version || '') },
            h('img', { src: '/nexora/logo.png', alt: 'Nexora' })));
        var shown = visibleSections(), placed = {};
        var groups = RAIL_GROUPS.map(function (g) { return { label: g.label, list: shown.filter(function (s) { return g.ids.indexOf(s.id) !== -1; }) }; });
        groups[groups.length - 1].list = groups[groups.length - 1].list.concat(shown.filter(function (s) { return !RAIL_GROUPS.some(function (g) { return g.ids.indexOf(s.id) !== -1; }); }));
        groups.forEach(function (g) {
            if (!g.list.length) return;
            if (g.label) railEl.appendChild(h('div', { class: 'rail-group', text: g.label }));
            g.list.forEach(function (s) {
                if (placed[s.id]) return;
                placed[s.id] = true;
                railEl.appendChild(h('button', {
                    type: 'button', class: (s.id === state.section && !state.query ? 'active' : '') + (s.id === 'studio' ? ' is-studio' : '') + (s['new'] ? ' is-new' : ''), title: s.title + ' – ' + (s.description || ''),
                    'aria-label': s.title, html: svg(s.icon) + '<span class="rail-label">' + esc(RAIL_LABELS[s.id] || s.title) + '</span>',
                    onclick: function () { if (edRoot.classList.contains('is-focus')) setFocus(false); state.section = s.id; state.addon = null; state.query = ''; document.getElementById('search').value = ''; fieldsEl.scrollTop = 0; render(); goPreview(previewPathFor(s.id)); onSectionOpen(s.id); }
                }));
            });
        });
        railEl.appendChild(h('div', { class: 'spacer' }));
        railEl.appendChild(h('a', { href: returnPath, title: 'Close the editor', 'aria-label': 'Close the editor', class: 'back', html: svg('back'), onclick: function (e) { e.preventDefault(); closeEditor(); } }));
    }

    /* 1.8.7: cards can be folded (remembered per browser); every card shows how many of its settings differ from the defaults. */
    var FOLD_KEY = 'nx-ed-folded';
    function foldedMap() { try { return JSON.parse(localStorage.getItem(FOLD_KEY) || '{}') || {}; } catch (e) { return {}; } }
    function saveFolded(m) { try { localStorage.setItem(FOLD_KEY, JSON.stringify(m)); } catch (e) { /* only for this visit */ } }
    function foldScope() { return state.section + (state.addon ? ':' + state.addon : ''); }

    /** Fields in cards: every heading starts a new card. */
    function renderList(fields, container) {
        var group = null, n = 0, folded = foldedMap(), scope = foldScope();
        var open = function (head) {
            group = h('section', { class: 'group' + (head ? '' : ' plain') });
            if (head) {
                var key = scope + ':' + head.label;
                group.id = 'grp-' + (n++);
                group.setAttribute('data-title', head.label);
                group.setAttribute('data-fold', key);
                if (folded[key]) group.classList.add('is-folded');
                var g = group;
                var toggle = function () {
                    var m = foldedMap();
                    var now = !g.classList.contains('is-folded');
                    g.classList.toggle('is-folded', now);
                    if (now) m[key] = 1; else delete m[key];
                    saveFolded(m);
                    btn.setAttribute('aria-expanded', now ? 'false' : 'true');
                };
                var btn = h('button', { type: 'button', class: 'group-fold', 'aria-expanded': folded[key] ? 'false' : 'true', title: 'Fold / unfold', onclick: toggle },
                    h('span', { class: 'group-title' }, h('h3', { text: head.label }), h('em', { class: 'group-count', hidden: true })),
                    h('span', { class: 'group-chev', html: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>' }));
                group.appendChild(h('div', { class: 'group-head' }, btn, head.help ? h('p', { class: 'help', text: head.help }) : null));
            }
            container.appendChild(group);
        };
        fields.forEach(function (f) {
            if (f.type === 'studio' || f.type === 'aidesigner' || f.type === 'conpreview' || f.type === 'sbpreview' || f.type === 'capreview' || f.type === 'animstudio' || f.type === 'helpcenter' || f.type === 'premiumstore') { container.appendChild(renderField(f, render)); group = null; return; }
            if (f.type === 'heading') { open(f); return; }
            if (!group) open(null);
            group.appendChild(decorateField(renderField(f, render), f));
        });
        // drop cards whose fields are all hidden; count the changed settings of every card
        container.querySelectorAll('.group').forEach(function (g) {
            var visible = Array.prototype.some.call(g.children, function (c) { return c.nodeType === 1 && !c.classList.contains('group-head'); });
            if (!visible) { g.remove(); return; }
            var changed = g.querySelectorAll(':scope > .is-changed').length;
            var badge = g.querySelector('.group-count');
            if (badge && changed) { badge.hidden = false; badge.textContent = changed + ' changed'; }
        });
    }

    /** 1.8.7: sticky "jump to" chips over a long section, with fold / unfold all. */
    function subNav(container) {
        var groups = Array.prototype.slice.call(container.querySelectorAll('.group[data-title]'));
        if (groups.length < 3) return;
        var nav = h('nav', { class: 'subnav', 'aria-label': 'Jump to' });
        var chips = h('div', { class: 'subnav-chips' });
        groups.forEach(function (g) {
            var count = g.querySelector('.group-count');
            chips.appendChild(h('button', {
                type: 'button', class: 'subnav-chip', 'data-target': g.id,
                onclick: function () {
                    if (g.classList.contains('is-folded')) g.querySelector('.group-fold').click();
                    fieldsEl.scrollTo({ top: g.offsetTop - nav.offsetHeight - 8, behavior: 'smooth' });
                }
            }, g.getAttribute('data-title'), count && !count.hidden ? h('i', { class: 'subnav-dot', title: count.textContent }) : null));
        });
        var allFolded = function () { return groups.every(function (g) { return g.classList.contains('is-folded'); }); };
        var foldAll = h('button', {
            type: 'button', class: 'subnav-fold', title: 'Fold or unfold every card',
            onclick: function () {
                var fold = !allFolded(), m = foldedMap();
                groups.forEach(function (g) {
                    g.classList.toggle('is-folded', fold);
                    var k = g.getAttribute('data-fold');
                    if (fold) m[k] = 1; else delete m[k];
                    var b = g.querySelector('.group-fold'); if (b) b.setAttribute('aria-expanded', fold ? 'false' : 'true');
                });
                saveFolded(m);
                foldAll.textContent = fold ? 'Unfold all' : 'Fold all';
            }
        }, allFolded() ? 'Unfold all' : 'Fold all');
        nav.appendChild(chips);
        nav.appendChild(foldAll);
        container.insertBefore(nav, groups[0]);
        spyTargets = groups;
        spyNav = nav;
        spy();
    }

    var spyTargets = [], spyNav = null;
    function spy() {
        if (!spyNav || !spyNav.isConnected) return;
        var top = fieldsEl.scrollTop + spyNav.offsetHeight + 24, current = spyTargets[0];
        spyTargets.forEach(function (g) { if (g.isConnected && g.offsetTop <= top) current = g; });
        spyNav.querySelectorAll('.subnav-chip').forEach(function (c) {
            var on = current && c.getAttribute('data-target') === current.id;
            c.classList.toggle('is-active', on);
            if (on && c.scrollIntoView && spyNav.getAttribute('data-last') !== current.id) {
                spyNav.setAttribute('data-last', current.id);
                var row = c.parentNode;
                row.scrollTo({ left: c.offsetLeft - 24, behavior: 'smooth' });
            }
        });
    }
    fieldsEl.addEventListener('scroll', function () { window.requestAnimationFrame(spy); }, { passive: true });

    function renderFields() {
        var scroll = fieldsEl.scrollTop;
        fieldsEl.innerHTML = '';
        requestAnimationFrame(function () { fieldsEl.scrollTop = scroll; });
        var q = state.query.trim().toLowerCase();

        if (q) {
            fieldsEl.appendChild(h('div', { class: 'title' }, h('h2', { text: 'Search results' })));
            var found = 0;
            visibleSections().forEach(function (s) {
                var groups = [{ title: s.title, fields: s.fields }];
                (s.addons || []).forEach(function (a) { groups.push({ title: s.title + ' \u203a ' + a.title, fields: a.fields }); });
                groups.forEach(function (g) {
                    g.fields.forEach(function (f) {
                        if (!f.key) return;
                        var hay = ((f.label || '') + ' ' + (f.help || '') + ' ' + g.title).toLowerCase();
                        if (hay.indexOf(q) === -1) return;
                        found++;
                        fieldsEl.appendChild(h('button', { type: 'button', class: 'crumb', text: g.title + ' \u2192', onclick: function () { state.section = s.id; state.query = ''; document.getElementById('search').value = ''; render(); goPreview(previewPathFor(s.id)); } }));
                        fieldsEl.appendChild(decorateField(renderField(f, render), f));
                    });
                });
            });
            if (!found) fieldsEl.appendChild(h('p', { class: 'help', text: 'No settings match your search.' }));
            return;
        }

        var s = currentSection();
        if (s.addons && s.addons.length) {
            var addon = state.addon ? s.addons.filter(function (a) { return a.id === state.addon; })[0] : null;
            if (addon) {
                fieldsEl.appendChild(h('button', { type: 'button', class: 'back-link', html: '&larr; All addons', onclick: function () { state.addon = null; fieldsEl.scrollTop = 0; render(); } }));
                fieldsEl.appendChild(h('div', { class: 'addon-head' },
                    h('span', { class: 'addon-logo', html: addonLogo(addon.logo) }),
                    h('div', {}, h('h2', { text: addon.title }), h('p', { text: addon.text })),
                    h('button', { type: 'button', class: 'hc-guide', title: 'Step by step guide in the Help Center', html: '<i class="fa-solid fa-book-open"></i> Guide', onclick: function () { hcOpen('addon-' + addon.id); } })
                ));
                renderList(addon.fields, fieldsEl);
                subNav(fieldsEl);
            } else {
                fieldsEl.appendChild(addonHub(s));
            }
        } else {
            fieldsEl.appendChild(h('div', { class: 'title' + (s.id === 'studio' ? ' is-studio' : '') },
                h('span', { class: 'title-ico', html: svg(s.icon) }),
                h('div', {}, h('h2', {}, s.title, s['new'] ? h('em', { class: 'new-pill', text: 'New' }) : null), h('p', { text: s.description })),
                s.id !== 'help' && s.id !== 'studio' ? h('button', { type: 'button', class: 'hc-guide', title: 'Guide for this section in the Help Center', html: '<i class="fa-solid fa-book-open"></i>', onclick: function () { hcOpen('sec-' + s.id); } }) : null));
            if (DEMO && s.id === 'studio') fieldsEl.appendChild(demoCard());
            renderList(s.fields, fieldsEl);
            subNav(fieldsEl);
        }
        fieldsEl.appendChild(h('p', { class: 'version', text: 'Nexora theme v' + (E.version || 'dev') }));
    }

    function render() { renderRail(); renderFields(); syncPreviewMode(); }

    /* -------------------------------------------------------------- actions */

    document.getElementById('search').addEventListener('input', function (e) {
        state.query = e.target.value;
        render();
    });

    function save() { document.getElementById('btn-save').click(); }
    document.addEventListener('keydown', function (e) {
        if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) { e.preventDefault(); save(); }
        if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '')) { e.preventDefault(); document.getElementById('search').focus(); return; }
        var typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '') && e.target.type !== 'range' && e.target.type !== 'checkbox' && e.target.type !== 'color';
        if (typing || !(e.ctrlKey || e.metaKey)) return;
        if ((e.key === 'z' || e.key === 'Z') && !e.shiftKey) { e.preventDefault(); undo(); }
        else if (e.key === 'y' || e.key === 'Y' || ((e.key === 'z' || e.key === 'Z') && e.shiftKey)) { e.preventDefault(); redo(); }
    });
    // Same shortcut while the preview iframe has focus.
    document.getElementById('frame').addEventListener('load', function () {
        try {
            this.contentDocument.addEventListener('keydown', function (e) {
                if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) { e.preventDefault(); save(); }
            });
        } catch (err) { /* cross-origin: ignore */ }
    });

    document.getElementById('btn-save').addEventListener('click', function () {
        var btn = this;
        if (btn.disabled) return;
        btn.disabled = true;
        btn.textContent = 'Saving...';
        // 1.8.20: the Home Page (website) is published together with the theme settings.
        var websiteJob = wsDirty()
            ? api('/nexora/api/admin/website/config', { config: WS.cfg }).then(function (r) { if (r && r.config) { WS.saved = JSON.stringify(r.config); WS.cfg = JSON.parse(WS.saved); wsDraw(); } })
            : null;
        Promise.all([api('/nexora/api/save', { values: state.values }), websiteJob]).then(function () {
            state.dirty = false;
            commitHistory();
            history.saved = history.last;
            paintSave();
            try { sessionStorage.removeItem(PREVIEW_KEY); } catch (e) { /* ignore */ }
            lastConfig = null;
            if (tabChannel) { try { tabChannel.postMessage({ type: 'saved', id: TAB_ID }); } catch (e) { /* ignore */ } }
            toast(DEMO ? (DEMO.sandbox ? 'Saved for you. Only you see it until the next demo reset.' : 'Saved. It goes back at the next demo reset.') : 'Saved.');
            if (previewMode === 'panel') { try { frame.contentWindow.location.reload(); } catch (e) { frame.src = '/'; } }
        }).catch(function (e) { toast(e.message, true); }).then(function () { btn.disabled = false; paintSave(); });
    });

    document.getElementById('btn-reset').addEventListener('click', function () {
        if (DEMO) {
            ask({ title: 'Throw away your demo changes?', text: 'The editor goes back to the theme of this panel.', danger: true, icon: 'rotate-left', confirm: 'Start over' }, function () {
                api('/nexora/api/reset', {}).then(function () { state.dirty = false; location.reload(); }).catch(function (e) { toast(e.message, true); });
            });
            return;
        }
        ask({ title: 'Reset all theme settings?', text: 'Every setting goes back to its default. Egg logos and backgrounds are kept.', danger: true, icon: 'rotate-left', confirm: 'Reset everything' }, function () {
            api('/nexora/api/reset', {}).then(function () { state.dirty = false; location.reload(); })
                .catch(function (e) { toast(e.message, true); });
        });
    });

    document.getElementById('btn-export').addEventListener('click', exportMenu);
    document.getElementById('btn-import').addEventListener('click', pickImportFile);
    document.getElementById('btn-undo').addEventListener('click', undo);
    document.getElementById('btn-redo').addEventListener('click', redo);
    // Drop a preset / backup anywhere on the editor.
    document.addEventListener('dragover', function (e) { if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') !== -1) e.preventDefault(); });
    document.addEventListener('drop', function (e) {
        if (e.defaultPrevented || !e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return;
        e.preventDefault();
        importFile(e.dataTransfer.files[0]);
    });

    /* Preview in dark or light mode, whatever the default is. */
    var previewTheme = '';
    function applyPreviewTheme() {
        if (!previewTheme || previewMode !== 'panel') return;
        try {
            var w = document.getElementById('frame').contentWindow, html = w.document.documentElement;
            html.setAttribute('data-nx-mode', previewTheme);
            html.classList.toggle('dark', previewTheme === 'dark');
            w.dispatchEvent(new w.Event('nexora:mode'));
        } catch (e) { /* not loaded yet */ }
    }
    document.querySelectorAll('#preview-theme button').forEach(function (btn) {
        btn.addEventListener('click', function () {
            previewTheme = btn.getAttribute('data-mode');
            document.querySelectorAll('#preview-theme button').forEach(function (b) { b.classList.toggle('active', b === btn); });
            applyPreviewTheme();
        });
    });

    var frame = document.getElementById('frame');
    document.getElementById('btn-refresh').addEventListener('click', function () {
        if (previewMode === 'auth') renderAuthPreview(); else frame.contentWindow.location.reload();
    });
    document.querySelectorAll('#auth-pages button').forEach(function (btn) {
        btn.addEventListener('click', function () {
            authPage = btn.getAttribute('data-page');
            document.querySelectorAll('#auth-pages button').forEach(function (b) { b.classList.toggle('active', b === btn); });
            renderAuthPreview();
        });
    });
    initCapPages();
    frame.addEventListener('load', function () {
        frame.parentNode.classList.remove('is-reloading');
        if (previewMode === 'panel') { updatePreview(); applyPreviewTheme(); }
        if (previewMode === 'captcha') setTimeout(capSend, 30);
    });

    document.querySelectorAll('.devices:not(#auth-pages):not(#cap-pages):not(#preview-theme) button').forEach(function (btn) {
        btn.addEventListener('click', function () {
            document.querySelectorAll('.devices:not(#auth-pages):not(#cap-pages):not(#preview-theme) button').forEach(function (b) { b.classList.remove('active'); });
            btn.classList.add('active');
            frame.parentNode.setAttribute('data-device', btn.getAttribute('data-device'));
        });
    });

    window.addEventListener('beforeunload', function (e) {
        if (state.dirty) { e.preventDefault(); e.returnValue = ''; }
    });

    buildToolbar();
    buildSizer();
    guardFrameLinks();
    startPreviewAt();
    setupTabs();
    if (DEMO) setupDemo();
    render();
    paintAccent();
    paintHistory();
    paintSave();
})();

/* 1.8.8 look: paints the filled part of range sliders (sets --fill). Cosmetic only, debounced. */
(function () {
    function paint(r) {
        var min = parseFloat(r.min || 0), max = parseFloat(r.max || 100), v = parseFloat(r.value || 0);
        var pct = max > min ? ((v - min) / (max - min)) * 100 : 0;
        r.style.setProperty('--fill', Math.max(0, Math.min(100, pct)) + '%');
    }
    var queued = false;
    function scan() {
        queued = false;
        var f = document.getElementById('fields');
        if (!f) return;
        var list = f.querySelectorAll('input[type=range]');
        for (var i = 0; i < list.length; i++) paint(list[i]);
    }
    function schedule() {
        if (queued) return;
        queued = true;
        (window.requestAnimationFrame || setTimeout)(scan);
    }
    function onInput(e) { if (e.target && e.target.type === 'range') paint(e.target); }
    document.addEventListener('input', onInput, true);
    document.addEventListener('change', onInput, true);
    var fields = document.getElementById('fields');
    if (fields && window.MutationObserver) {
        new MutationObserver(schedule).observe(fields, { childList: true });
    }
    schedule();
})();
