/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:bd9d15e0fb
 */
/*
 * Nexora - Cookie Consent (Theme Editor -> Addons -> Cookie Consent), 1.65.0.
 *
 * Reads window.NexoraConsent (set by the page), shows the banner until the visitor chooses, keeps the choice
 * in the "nx_consent" cookie for 12 months and tells the page about it:
 *   window.nxConsent.has('marketing')     true / false (necessary is always true)
 *   window.nxConsent.decided              a choice was made (this version of the policy)
 *   window.nxConsent.open()               show the settings again (the cookie button does this)
 *   window.addEventListener('nx-consent', e => e.detail)   after every choice
 */
(function () {
    'use strict';
    var C = window.NexoraConsent;
    if (!C || window.nxConsent) return;

    var NAME = 'nx_consent';
    var cats = (C.categories || []).map(function (c) { return c.id; });
    var state = { decided: false, allowed: {} };

    function read() {
        var m = document.cookie.match(/(?:^|;\s*)nx_consent=([^;]*)/);
        if (!m) return;
        var parts = {};
        decodeURIComponent(m[1]).split('|').forEach(function (p) { var kv = p.split(':'); parts[kv[0]] = kv[1]; });
        if (parts.v !== C.version) return; // the policy changed: ask again
        state.decided = true;
        cats.forEach(function (c) { state.allowed[c] = parts[c] === '1'; });
    }
    function write() {
        var value = ['v:' + C.version].concat(cats.map(function (c) { return c + ':' + (state.allowed[c] ? '1' : '0'); })).join('|');
        var secure = location.protocol === 'https:' ? '; Secure' : '';
        document.cookie = NAME + '=' + encodeURIComponent(value) + '; Max-Age=' + (365 * 86400) + '; Path=/; SameSite=Lax' + secure;
    }
    function tell() {
        try { window.dispatchEvent(new CustomEvent('nx-consent', { detail: { decided: state.decided, allowed: Object.assign({}, state.allowed) } })); } catch (e) { /* old browser */ }
    }
    read();

    window.nxConsent = {
        get decided() { return state.decided; },
        has: function (cat) { return cat === 'necessary' || (state.decided && !!state.allowed[cat]); },
        open: function () { show(true); },
        adsWait: C.adsWait !== false
    };

    /* ------------------------------------------------------------------ view */

    var css = '' +
        '.nxc,.nxc *{box-sizing:border-box}' +
        '.nxc{--nxc-pri:var(--primary,#4f7cff);--nxc-card:var(--popover,var(--card,#12141c));--nxc-fg:var(--foreground,#f2f2f4);--nxc-mut:var(--muted-foreground,#9a9aa8);--nxc-line:var(--border,#2a2d3a);' +
        'position:fixed;z-index:2147483000;font:14px/1.5 var(--nx-font,system-ui),system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--nxc-fg)}' +
        '.nxc-box{position:relative;background:var(--nxc-card);border:1px solid var(--nxc-line);box-shadow:0 30px 80px -20px rgb(0 0 0/.6),0 0 0 1px rgb(255 255 255/.03) inset;animation:nxc-in .35s cubic-bezier(.2,.8,.2,1)}' +
        '@keyframes nxc-in{from{opacity:0;transform:translateY(16px)}}' +
        '.nxc[data-style=card]{left:20px;bottom:20px;width:min(410px,calc(100vw - 40px))}' +
        '.nxc[data-style=card] .nxc-box{border-radius:18px;padding:20px}' +
        '.nxc[data-style=bar]{left:0;right:0;bottom:0}' +
        '.nxc[data-style=bar] .nxc-box{border-width:1px 0 0;padding:16px max(20px,calc((100vw - 1240px)/2));display:flex;align-items:center;gap:18px 28px;flex-wrap:wrap}' +
        '.nxc[data-style=bar] .nxc-main{flex:1 1 420px}' +
        '.nxc[data-style=modal]{inset:0;display:grid;place-items:center;padding:20px;background:rgb(3 4 10/.62);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}' +
        '.nxc[data-style=modal] .nxc-box{width:min(500px,100%);border-radius:20px;padding:26px}' +
        '.nxc-head{display:flex;align-items:center;gap:12px;margin-bottom:8px}' +
        '.nxc-ico{flex:none;display:grid;place-items:center;width:40px;height:40px;border-radius:12px;background:color-mix(in oklab,var(--nxc-pri) 16%,transparent);color:var(--nxc-pri);font-size:20px}' +
        '.nxc-ico svg{width:22px;height:22px}' +
        '.nxc h2{margin:0;font-size:16.5px;font-weight:750;letter-spacing:-.01em;color:var(--nxc-fg)}' +
        '.nxc p{margin:0;color:var(--nxc-mut);font-size:13.5px}' +
        '.nxc a{color:var(--nxc-pri);font-weight:650;text-decoration:none}.nxc a:hover{text-decoration:underline}' +
        '.nxc-btns{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}' +
        '.nxc[data-style=bar] .nxc-btns{margin-top:0}' +
        '.nxc-btn{flex:1 1 auto;display:inline-flex;align-items:center;justify-content:center;height:40px;padding:0 16px;border:1px solid var(--nxc-line);border-radius:11px;background:transparent;color:var(--nxc-fg);font:inherit;font-size:13.5px;font-weight:650;cursor:pointer;transition:background .15s,border-color .15s,transform .15s}' +
        '.nxc-btn:hover{border-color:color-mix(in oklab,var(--nxc-pri) 55%,var(--nxc-line));transform:translateY(-1px)}' +
        '.nxc-btn:focus-visible{outline:2px solid var(--nxc-pri);outline-offset:2px}' +
        '.nxc-btn.is-pri{background:var(--nxc-pri);border-color:var(--nxc-pri);color:var(--primary-foreground,#fff);box-shadow:0 10px 24px -12px var(--nxc-pri)}' +
        '.nxc-btn.is-link{flex:0 0 auto;border-color:transparent;color:var(--nxc-mut)}.nxc-btn.is-link:hover{color:var(--nxc-fg);border-color:var(--nxc-line)}' +
        '.nxc-cats{display:flex;flex-direction:column;gap:8px;margin-top:14px}' +
        '.nxc-cat{display:flex;align-items:flex-start;gap:12px;padding:12px;border:1px solid var(--nxc-line);border-radius:12px;background:color-mix(in oklab,var(--nxc-fg) 3%,transparent)}' +
        '.nxc-cat div{flex:1;min-width:0}.nxc-cat b{display:block;font-size:13.5px;color:var(--nxc-fg)}.nxc-cat small{display:block;color:var(--nxc-mut);font-size:12px;line-height:1.45}' +
        '.nxc-sw{position:relative;flex:none;width:40px;height:23px;margin-top:2px;border:0;border-radius:99px;background:color-mix(in oklab,var(--nxc-fg) 18%,transparent);cursor:pointer;transition:background .15s}' +
        '.nxc-sw::after{content:"";position:absolute;top:3px;left:3px;width:17px;height:17px;border-radius:50%;background:#fff;transition:transform .15s}' +
        '.nxc-sw[aria-checked=true]{background:var(--nxc-pri)}.nxc-sw[aria-checked=true]::after{transform:translateX(17px)}' +
        '.nxc-sw[disabled]{opacity:.55;cursor:not-allowed}' +
        '.nxc-fab{position:fixed;left:16px;bottom:16px;z-index:2147482999;display:grid;place-items:center;width:42px;height:42px;padding:0;border:1px solid var(--border,#2a2d3a);border-radius:50%;background:var(--popover,var(--card,#12141c));color:var(--primary,#4f7cff);cursor:pointer;box-shadow:0 10px 30px -12px rgb(0 0 0/.6);transition:transform .15s}' +
        '.nxc-fab:hover{transform:scale(1.08)}.nxc-fab svg{width:21px;height:21px}' +
        'body:has(.nx-bot[data-side=left]) .nxc-fab{left:auto;right:16px}' +
        '@media (max-width:560px){.nxc[data-style=card]{left:10px;right:10px;bottom:10px;width:auto}.nxc[data-style=bar] .nxc-box{padding:14px 16px}.nxc-btn{flex:1 1 calc(50% - 4px)}.nxc-fab{width:38px;height:38px;left:12px;bottom:12px}}' +
        '@media (prefers-reduced-motion:reduce){.nxc-box{animation:none}}';

    var COOKIE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2a10 10 0 1 0 10 10 4 4 0 0 1-5-5 4 4 0 0 1-5-5"/><path d="M8.5 8.5v.01"/><path d="M16 15.5v.01"/><path d="M12 12v.01"/><path d="M11 17v.01"/><path d="M7 14v.01"/></svg>';

    function el(tag, attrs, html) {
        var n = document.createElement(tag);
        Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
        if (html !== undefined) n.innerHTML = html;
        return n;
    }
    // 1.66.0: the default texts follow the visitor's language (site-i18n.js); the admin's own texts too when translated.
    function T(s) { try { return window.nxSiteT ? window.nxSiteT(String(s)) : String(s); } catch (e) { return String(s); } }
    function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

    var root = null, fab = null, lastFocus = null;

    function close() {
        if (root) { root.remove(); root = null; }
        if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) { /* ignore */ } }
        drawFab();
    }
    function choose(allowed) {
        state.decided = true;
        cats.forEach(function (c) { state.allowed[c] = !!allowed[c]; });
        write();
        close();
        tell();
    }
    function all(v) { var o = {}; cats.forEach(function (c) { o[c] = v; }); return o; }

    function show(settings) {
        if (!document.body) { document.addEventListener('DOMContentLoaded', function () { show(settings); }); return; }
        if (root) root.remove();
        if (fab) { fab.remove(); fab = null; }
        lastFocus = document.activeElement;
        root = el('div', { 'class': 'nxc', 'data-style': settings && C.style === 'bar' ? 'card' : C.style, role: 'dialog', 'aria-modal': C.style === 'modal' ? 'true' : 'false', 'aria-labelledby': 'nxc-title' });
        var box = el('div', { 'class': 'nxc-box' });
        var main = el('div', { 'class': 'nxc-main' },
            '<div class="nxc-head"><span class="nxc-ico">' + COOKIE_SVG + '</span><h2 id="nxc-title">' + esc(T(C.title)) + '</h2></div>' +
            '<p>' + esc(T(C.text)) + ' <a href="' + esc(C.policy.url) + '" target="_blank" rel="noopener">' + esc(T(C.policy.label)) + '</a></p>');
        box.appendChild(main);
        var choice = state.decided ? Object.assign({}, state.allowed) : all(false);

        if (settings && cats.length) {
            var list = el('div', { 'class': 'nxc-cats' });
            var nec = C.necessary || { name: 'Necessary', text: 'Sign in, security and your cookie choice. Always on.' };
            list.appendChild(el('div', { 'class': 'nxc-cat' }, '<div><b>' + esc(T(nec.name)) + '</b><small>' + esc(T(nec.text)) + '</small></div><button type="button" class="nxc-sw" role="switch" aria-checked="true" disabled aria-label="' + esc(T(nec.name)) + '"></button>'));
            (C.categories || []).forEach(function (c) {
                var row = el('div', { 'class': 'nxc-cat' }, '<div><b>' + esc(T(c.name)) + '</b><small>' + esc(T(c.text)) + '</small></div>');
                var sw = el('button', { type: 'button', 'class': 'nxc-sw', role: 'switch', 'aria-checked': choice[c.id] ? 'true' : 'false', 'aria-label': T(c.name) });
                sw.addEventListener('click', function () { choice[c.id] = !choice[c.id]; sw.setAttribute('aria-checked', choice[c.id] ? 'true' : 'false'); });
                row.appendChild(sw);
                list.appendChild(row);
            });
            main.appendChild(list);
        }

        var btns = el('div', { 'class': 'nxc-btns' });
        var add = function (label, cls, fn) { var b = el('button', { type: 'button', 'class': 'nxc-btn ' + cls }, esc(T(label))); b.addEventListener('click', fn); btns.appendChild(b); return b; };
        if (settings) {
            add(C.reject, '', function () { choose(all(false)); });
            add(C.save, '', function () { choose(choice); });
            add(C.accept, 'is-pri', function () { choose(all(true)); });
        } else {
            if (cats.length) add(C.settings, 'is-link', function () { show(true); });
            add(C.reject, '', function () { choose(all(false)); });
            add(C.accept, 'is-pri', function () { choose(all(true)); });
        }
        box.appendChild(btns);
        root.appendChild(box);
        document.body.appendChild(root);
        var first = root.querySelector('.nxc-btn.is-pri');
        if (first) setTimeout(function () { try { first.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }, 60);
        // keep the keyboard inside the modal
        if (C.style === 'modal') {
            root.addEventListener('keydown', function (e) {
                if (e.key !== 'Tab') return;
                var f = root.querySelectorAll('button:not([disabled]),a[href]');
                if (!f.length) return;
                if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
                else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
            });
        }
    }

    function drawFab() {
        if (!C.icon || !state.decided || fab || root || !document.body) return;
        fab = el('button', { type: 'button', 'class': 'nxc-fab', title: T(C.settings), 'aria-label': 'Cookie settings' }, COOKIE_SVG);
        fab.addEventListener('click', function () { show(true); });
        document.body.appendChild(fab);
    }

    function start() {
        document.head.appendChild(el('style', { id: 'nxc-css' }, css));
        if (state.decided) drawFab(); else setTimeout(function () { show(false); }, 350);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
    // The visitor switched the language: redraw the open banner in the new language.
    window.addEventListener('nexora:lang', function () {
        if (!root) { if (fab) fab.title = T(C.settings); return; }
        show(!!root.querySelector('.nxc-cats'));
    });
    if (state.decided) tell();
})();
