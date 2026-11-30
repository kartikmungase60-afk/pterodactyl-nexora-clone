/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:0110c054c8
 */
/* Nexora: All-in-One Website (/home). Navbar, mobile menu, dark / light mode, plan categories, game filter, reviews carousel, reveal on scroll. */
(function () {
    'use strict';
    var d = document, h = d.documentElement;
    h.classList.add('eh-js');

    // Navbar: glass background once the page is scrolled.
    var nav = d.querySelector('[data-nav]');
    var bar = d.querySelector('[data-progress]');
    // 1.66.0: auto hide (Manage Website -> Navbar): away while scrolling down, back when scrolling up.
    var autoHide = nav && nav.hasAttribute('data-autohide'), lastY = window.scrollY, ticking = false;
    // 1.8.38: once per frame (scroll events come much faster than the screen redraws).
    var onScroll = function () {
        if (ticking) return;
        ticking = true;
        window.requestAnimationFrame(paintScroll);
    };
    var paintScroll = function () {
        ticking = false;
        var y = window.scrollY;
        if (nav) nav.classList.toggle('is-scrolled', y > 24);
        if (autoHide) {
            if (y < 120 || y < lastY - 4) nav.classList.remove('is-hidden');
            else if (y > lastY + 4 && !nav.classList.contains('is-open') && !nav.contains(d.activeElement)) nav.classList.add('is-hidden');
            if (Math.abs(y - lastY) > 4) lastY = y;
        }
        if (bar) {
            var max = h.scrollHeight - window.innerHeight;
            bar.style.setProperty('--p', max > 0 ? Math.min(1, window.scrollY / max).toFixed(4) : 0);
        }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    paintScroll();

    // Mobile menu.
    var burger = d.querySelector('[data-burger]');
    if (burger && nav) {
        burger.addEventListener('click', function () {
            var open = !nav.classList.contains('is-open');
            nav.classList.toggle('is-open', open);
            burger.setAttribute('aria-expanded', open ? 'true' : 'false');
            burger.innerHTML = open ? '<i class="fa-solid fa-xmark"></i>' : '<i class="fa-solid fa-bars"></i>';
        });
        d.querySelectorAll('[data-mobile] a').forEach(function (a) {
            a.addEventListener('click', function () { nav.classList.remove('is-open'); burger.innerHTML = '<i class="fa-solid fa-bars"></i>'; });
        });
    }

    // Profile menu.
    var user = d.querySelector('[data-user]');
    if (user) {
        var btn = user.querySelector('[data-user-btn]');
        btn.addEventListener('click', function (e) {
            e.stopPropagation();
            var open = !user.classList.contains('is-open');
            user.classList.toggle('is-open', open);
            btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        });
        d.addEventListener('click', function () { user.classList.remove('is-open'); btn.setAttribute('aria-expanded', 'false'); });
        d.addEventListener('keydown', function (e) { if (e.key === 'Escape') user.classList.remove('is-open'); });
    }

    // Language: same storage key as the panel, so the choice follows the visitor into the panel.
    var lang = d.querySelector('[data-lang]');
    if (lang) {
        var lbtn = lang.querySelector('[data-lang-btn]'), opts = [].slice.call(lang.querySelectorAll('[data-lang-opt]'));
        var codes = opts.map(function (o) { return o.getAttribute('data-lang-opt'); });
        var cur = lang.getAttribute('data-default') || 'en';
        try { var saved = localStorage.getItem('nexora:lang'); if (saved && codes.indexOf(saved) !== -1) cur = saved; } catch (e) {}
        var showLang = function (code) {
            cur = code;
            opts.forEach(function (o) {
                var on = o.getAttribute('data-lang-opt') === code;
                o.setAttribute('aria-selected', on ? 'true' : 'false');
                if (on) {
                    lang.querySelector('[data-lang-flag]').src = '/nexora/flags/' + o.getAttribute('data-flag') + '.svg';
                    lang.querySelector('[data-lang-code]').textContent = code.toUpperCase();
                }
            });
            h.setAttribute('lang', code);
            h.setAttribute('data-nx-lang', code);
            h.setAttribute('dir', ['ur', 'ar', 'he', 'fa'].indexOf(code) !== -1 ? 'rtl' : 'ltr');
            // 1.66.0: the texts of the page (site-i18n.js) and the cookie banner follow the language.
            try { window.dispatchEvent(new Event('nexora:lang')); } catch (e) { /* old browser */ }
        };
        showLang(cur);
        lbtn.addEventListener('click', function (e) {
            e.stopPropagation();
            var open = !lang.classList.contains('is-open');
            lang.classList.toggle('is-open', open);
            lbtn.setAttribute('aria-expanded', open ? 'true' : 'false');
        });
        opts.forEach(function (o) {
            o.addEventListener('click', function () {
                var code = o.getAttribute('data-lang-opt');
                try { localStorage.setItem('nexora:lang', code); } catch (e) { /* not remembered */ }
                showLang(code);
                lang.classList.remove('is-open');
                lbtn.setAttribute('aria-expanded', 'false');
            });
        });
        d.addEventListener('click', function (e) { if (!lang.contains(e.target)) { lang.classList.remove('is-open'); lbtn.setAttribute('aria-expanded', 'false'); } });
        d.addEventListener('keydown', function (e) { if (e.key === 'Escape') lang.classList.remove('is-open'); });
    }

    // Numbers (hero, numbers band): count up once, when they come into view (1.8.38).
    var counters = d.querySelectorAll('[data-count]');
    if (counters.length && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        var countUp = function (el) {
            var to = parseInt(el.getAttribute('data-count'), 10) || 0, t0 = null;
            if (to < 2) return;
            var tick = function (ts) {
                if (t0 === null) t0 = ts;
                var p = Math.min(1, (ts - t0) / 1100), eased = 1 - Math.pow(1 - p, 3);
                el.textContent = Math.round(to * eased).toLocaleString('en-US');
                if (p < 1) requestAnimationFrame(tick);
            };
            el.textContent = '0';
            requestAnimationFrame(tick);
        };
        if ('IntersectionObserver' in window) {
            var cio = new IntersectionObserver(function (entries) {
                entries.forEach(function (en) { if (en.isIntersecting) { cio.unobserve(en.target); countUp(en.target); } });
            }, { threshold: 0.4 });
            counters.forEach(function (el) { cio.observe(el); });
        } else {
            counters.forEach(countUp);
        }
    }

    // Dark / light mode, shared with the panel (same storage key).
    var toggle = d.querySelector('[data-mode-toggle]');
    if (toggle) {
        toggle.addEventListener('click', function () {
            var next = h.getAttribute('data-nx-mode') === 'light' ? 'dark' : 'light';
            h.setAttribute('data-nx-mode', next);
            h.classList.toggle('dark', next === 'dark');
            try { localStorage.setItem('nexora:mode', next); } catch (e) { /* not remembered */ }
        });
    }

    // Plans: category tabs and billing period.
    d.querySelectorAll('[data-plans]').forEach(function (root) {
        var showCycle = function (panel, cycle) {
            panel.setAttribute('data-cycle', cycle);
            panel.querySelectorAll('[data-set-cycle]').forEach(function (b) { b.classList.toggle('is-on', b.getAttribute('data-set-cycle') === cycle); });
            panel.querySelectorAll('.eh-price').forEach(function (price) {
                var all = price.querySelectorAll('.eh-price-v'), hit = price.querySelector('.eh-price-v[data-for="' + cycle + '"]');
                all.forEach(function (v) { v.classList.remove('is-on'); });
                (hit || all[0]) && (hit || all[0]).classList.add('is-on');
            });
        };
        root.querySelectorAll('[data-panel]').forEach(function (panel) { showCycle(panel, panel.getAttribute('data-cycle') || 'monthly'); });
        root.addEventListener('click', function (e) {
            var cat = e.target.closest('[data-cat]');
            if (cat) {
                var id = cat.getAttribute('data-cat');
                root.querySelectorAll('[data-cat]').forEach(function (b) {
                    var on = b === cat;
                    b.classList.toggle('is-on', on);
                    b.setAttribute('aria-selected', on ? 'true' : 'false');
                });
                root.querySelectorAll('[data-panel]').forEach(function (p) {
                    var on = p.getAttribute('data-panel') === id;
                    p.hidden = !on;
                    if (on) p.querySelectorAll('[data-reveal]').forEach(function (el) { el.classList.add('is-in'); });
                });
                return;
            }
            var cy = e.target.closest('[data-set-cycle]');
            if (cy) showCycle(cy.closest('[data-panel]'), cy.getAttribute('data-set-cycle'));
        });
    });

    // Plans: "Show more" for long feature lists.
    d.addEventListener('click', function (e) {
        var b = e.target.closest('[data-feat-more]');
        if (!b) return;
        var list = b.previousElementSibling, open = !b.classList.contains('is-open');
        if (!list) return;
        list.querySelectorAll('.is-extra').forEach(function (li) { li.hidden = !open; });
        b.classList.toggle('is-open', open);
        b.textContent = open ? b.getAttribute('data-less') : b.getAttribute('data-more');
    });

    // Games: filter by group, collapsed after the first rows.
    d.querySelectorAll('[data-games]').forEach(function (box) {
        var tiles = [].slice.call(box.querySelectorAll('.eh-game')), more = box.querySelector('[data-games-more]');
        var limit = parseInt(box.getAttribute('data-limit') || '12', 10), filter = 'all', expanded = false;
        var apply = function () {
            var match = tiles.filter(function (t) { return filter === 'all' || t.getAttribute('data-group') === filter; });
            tiles.forEach(function (t) { t.hidden = true; });
            match.forEach(function (t, i) { t.hidden = !expanded && i >= limit; });
            if (more) {
                more.hidden = match.length <= limit;
                more.classList.toggle('is-open', expanded);
                more.firstChild.textContent = expanded ? 'Show fewer ' : 'Show all ' + match.length + ' games ';
            }
        };
        box.addEventListener('click', function (e) {
            var f = e.target.closest('[data-filter]');
            if (f) {
                filter = f.getAttribute('data-filter'); expanded = false;
                box.querySelectorAll('[data-filter]').forEach(function (b) { b.classList.toggle('is-on', b === f); });
                apply();
                return;
            }
            if (e.target.closest('[data-games-more]')) { expanded = !expanded; apply(); }
        });
        apply();
    });

    // Reviews: scroll carousel with arrows.
    d.querySelectorAll('[data-car]').forEach(function (car) {
        var track = car.querySelector('[data-car-track]'), prev = car.querySelector('[data-car-prev]'), next = car.querySelector('[data-car-next]'), ctl = car.querySelector('.eh-car-ctl');
        if (!track) return;
        var sync = function () {
            var max = track.scrollWidth - track.clientWidth;
            if (ctl) ctl.hidden = max < 8;
            if (prev) prev.disabled = track.scrollLeft < 8;
            if (next) next.disabled = track.scrollLeft > max - 8;
        };
        var step = function (dir) { track.scrollBy({ left: dir * Math.max(300, track.clientWidth * 0.8), behavior: 'smooth' }); };
        if (prev) prev.addEventListener('click', function () { step(-1); });
        if (next) next.addEventListener('click', function () { step(1); });
        track.addEventListener('scroll', sync, { passive: true });
        window.addEventListener('resize', sync);
        sync();
    });

    // Reveal on scroll.
    var items = d.querySelectorAll('[data-reveal]');
    if ('IntersectionObserver' in window) {
        var io = new IntersectionObserver(function (entries) {
            entries.forEach(function (en) {
                if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
            });
        }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
        items.forEach(function (el) { io.observe(el); });
    } else {
        items.forEach(function (el) { el.classList.add('is-in'); });
    }

    // Active navbar link while scrolling the home page.
    var links = d.querySelectorAll('.eh-links a[href^="#"]');
    if (links.length && 'IntersectionObserver' in window) {
        var spy = new IntersectionObserver(function (entries) {
            entries.forEach(function (en) {
                if (!en.isIntersecting) return;
                links.forEach(function (a) { a.classList.toggle('is-on', a.getAttribute('href') === '#' + en.target.id); });
            });
        }, { rootMargin: '-45% 0px -50% 0px' });
        d.querySelectorAll('section[id]').forEach(function (s) { spy.observe(s); });
    }

    // Typing line in the hero console.
    var typing = d.querySelector('[data-typing]');
    if (typing && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        var text = typing.textContent, i = 0;
        typing.textContent = '';
        setTimeout(function step() {
            typing.textContent = text.slice(0, ++i);
            if (i < text.length) setTimeout(step, 45 + Math.random() * 60);
        }, 1400);
    }

    // Announcement bar: closed until the next visit.
    // 1.8.38: its own variable; it used to reuse "bar" and so stopped the reading progress bar of the navbar.
    var annBar = d.querySelector('[data-announce]');
    if (annBar) {
        try { if (sessionStorage.getItem('nexora:announce') === '1') annBar.hidden = true; } catch (e) {}
        var x = annBar.querySelector('[data-announce-close]');
        if (x) x.addEventListener('click', function () {
            annBar.hidden = true;
            try { sessionStorage.setItem('nexora:announce', '1'); } catch (e) {}
        });
    }
})();

/* 1.8.38: promo countdown, coupon copy, YouTube on click, hero video, back to top, Help Center search. */
(function () {
    'use strict';
    var d = document;
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Promo countdown: hides the section when the time is over.
    d.querySelectorAll('[data-countdown]').forEach(function (box) {
        var end = new Date(box.getAttribute('data-countdown')).getTime();
        if (isNaN(end)) { box.hidden = true; return; }
        var parts = {};
        box.querySelectorAll('[data-cd]').forEach(function (b) { parts[b.getAttribute('data-cd')] = b; });
        var pad = function (n) { return (n < 10 ? '0' : '') + n; };
        var tick = function () {
            var left = Math.max(0, Math.floor((end - Date.now()) / 1000));
            if (parts.d) parts.d.textContent = pad(Math.floor(left / 86400));
            if (parts.h) parts.h.textContent = pad(Math.floor(left % 86400 / 3600));
            if (parts.m) parts.m.textContent = pad(Math.floor(left % 3600 / 60));
            if (parts.s) parts.s.textContent = pad(left % 60);
            if (left <= 0) { var sec = box.closest('section'); if (sec) sec.hidden = true; return; }
            setTimeout(tick, 1000 - (Date.now() % 1000));
        };
        tick();
    });

    // Coupon code: copy with one click.
    d.addEventListener('click', function (e) {
        var b = e.target.closest('[data-copy]');
        if (!b) return;
        var text = b.getAttribute('data-copy'), done = function () {
            b.classList.add('is-copied');
            var i = b.querySelector('i'); if (i) i.className = 'fa-solid fa-check';
            setTimeout(function () { b.classList.remove('is-copied'); if (i) i.className = 'fa-regular fa-copy'; }, 1600);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, function () {});
        else { var t = d.createElement('textarea'); t.value = text; d.body.appendChild(t); t.select(); try { d.execCommand('copy'); done(); } catch (er) {} t.remove(); }
    });

    // YouTube: the player loads only after a click (fast page, nothing sent to YouTube before).
    d.addEventListener('click', function (e) {
        var p = e.target.closest('[data-yt]');
        if (!p) return;
        var f = d.createElement('iframe');
        f.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(p.getAttribute('data-yt')) + '?autoplay=1&rel=0';
        f.title = 'Video'; f.allow = 'autoplay; encrypted-media; picture-in-picture'; f.allowFullscreen = true;
        p.replaceWith(f);
    });

    // Hero video: only on bigger screens and without "reduce motion"; the picture stays otherwise.
    var hv = d.querySelector('.eh-hero-video[data-src]');
    if (hv && !reduce && window.matchMedia && matchMedia('(min-width: 760px)').matches && !(navigator.connection && navigator.connection.saveData)) {
        hv.src = hv.getAttribute('data-src');
        hv.addEventListener('canplay', function () { hv.classList.add('is-on'); hv.play().catch(function () {}); }, { once: true });
    }

    // Back to top.
    var top = d.querySelector('[data-top]');
    if (top) {
        var shown = false, ticking = false;
        var paint = function () { ticking = false; var on = window.scrollY > 900; if (on !== shown) { shown = on; top.hidden = !on; } };
        window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(paint); } }, { passive: true });
        top.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }); });
        paint();
    }

    // Help Center: live search while typing, "/" to focus, table of contents of an article.
    var kb = d.querySelector('[data-kb-search]');
    var idxEl = d.querySelector('[data-kb-index]');
    if (kb && idxEl) {
        var index = [];
        try { index = JSON.parse(idxEl.textContent || '[]'); } catch (e) { index = []; }
        var q = kb.querySelector('[data-kb-q]'), out = kb.querySelector('[data-kb-results]');
        var esc = function (t) { return String(t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
        var mark = function (t, n) {
            var at = t.toLowerCase().indexOf(n);
            return at === -1 ? esc(t) : esc(t.slice(0, at)) + '<mark>' + esc(t.slice(at, at + n.length)) + '</mark>' + esc(t.slice(at + n.length));
        };
        var run = function () {
            var n = q.value.trim().toLowerCase();
            if (n.length < 2) { out.hidden = true; out.innerHTML = ''; return; }
            var words = n.split(/\s+/);
            var hits = index.map(function (a) {
                var t = a.t.toLowerCase(), x = (a.x || '').toLowerCase(), score = 0;
                for (var i = 0; i < words.length; i++) {
                    if (t.indexOf(words[i]) !== -1) score += 3; else if (x.indexOf(words[i]) !== -1) score += 1; else return null;
                }
                return { a: a, s: score };
            }).filter(Boolean).sort(function (x, y) { return y.s - x.s; }).slice(0, 8);
            out.innerHTML = hits.length ? hits.map(function (h) {
                var x = h.a.x || '', at = x.toLowerCase().indexOf(words[0]), snip = at === -1 ? x.slice(0, 110) : (at > 40 ? '…' : '') + x.slice(Math.max(0, at - 40), at + 90) + '…';
                return '<a href="/home/help/' + encodeURIComponent(h.a.s) + '"><small>' + esc(h.a.c) + '</small><b>' + mark(h.a.t, words[0]) + '</b><span>' + mark(snip, words[0]) + '</span></a>';
            }).join('') : '<p>' + esc(window.nxSiteT ? window.nxSiteT('No articles found. Try other words.') : 'No articles found. Try other words.') + '</p>';
            out.hidden = false;
        };
        var t = 0;
        q.addEventListener('input', function () { clearTimeout(t); t = setTimeout(run, 60); });
        q.addEventListener('focus', run);
        q.addEventListener('keydown', function (e) {
            var links = [].slice.call(out.querySelectorAll('a')), at = links.indexOf(d.activeElement);
            if (e.key === 'ArrowDown' && links.length) { e.preventDefault(); links[0].focus(); }
            if (e.key === 'Escape') { out.hidden = true; q.blur(); }
            if (e.key === 'Enter' && links.length) { e.preventDefault(); links[0].click(); }
            void at;
        });
        out.addEventListener('keydown', function (e) {
            var links = [].slice.call(out.querySelectorAll('a')), at = links.indexOf(d.activeElement);
            if (e.key === 'ArrowDown') { e.preventDefault(); (links[at + 1] || links[0]).focus(); }
            if (e.key === 'ArrowUp') { e.preventDefault(); if (at <= 0) q.focus(); else links[at - 1].focus(); }
            if (e.key === 'Escape') { out.hidden = true; q.focus(); }
        });
        d.addEventListener('click', function (e) { if (!kb.contains(e.target)) out.hidden = true; });
        d.addEventListener('keydown', function (e) {
            if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '')) { e.preventDefault(); q.focus(); }
        });
        if (q.value) run();
    }
    var body = d.querySelector('[data-kb-body]'), toc = d.querySelector('[data-kb-toc]');
    if (body && toc) {
        var heads = body.querySelectorAll('h2, h3');
        if (heads.length > 1) {
            heads.forEach(function (hd, i) {
                if (!hd.id) hd.id = 'h-' + (i + 1) + '-' + hd.textContent.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
                var a = d.createElement('a');
                a.href = '#' + hd.id; a.textContent = hd.textContent;
                if (hd.tagName === 'H3') a.className = 'is-sub';
                toc.appendChild(a);
            });
            toc.hidden = false;
        }
    }
})();

/* 1.8.39: Plan finder (three questions -> the right plan) and the ping test of the locations. */
(function () {
    'use strict';
    var d = document;
    var T = function (s, v) { try { return window.nxSiteT ? window.nxSiteT(s, v) : s.replace(/\{(\w+)\}/g, function (m, k) { return v && v[k] != null ? v[k] : m; }); } catch (e) { return s; } };
    var esc = function (t) { return String(t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

    // How much memory a game needs: base GB + GB per player (rough, safe numbers), times the mods factor.
    var PROFILES = [
        [/modpack|modded|forge|fabric|ftb|curse/i, 4, 0.3], [/bedrock|pocket/i, 0.5, 0.08], [/minecraft|paper|spigot|purpur/i, 1, 0.11],
        [/fivem|redm|gta|roleplay/i, 3, 0.06], [/rust/i, 6, 0.05], [/ark/i, 6, 0.25], [/palworld/i, 6, 0.6], [/valheim/i, 2, 0.25],
        [/zomboid/i, 3, 0.15], [/terraria/i, 0.5, 0.1], [/counter|cs2|csgo/i, 1.5, 0.08], [/garry|gmod/i, 1.5, 0.06], [/bot|discord|node|python/i, 0.5, 0]
    ];
    d.querySelectorAll('[data-finder]').forEach(function (box) {
        var data = [];
        try { data = JSON.parse(box.querySelector('[data-finder-data]').textContent || '[]'); } catch (e) { data = []; }
        var qs = [].slice.call(box.querySelectorAll('[data-q]')), res = box.querySelector('[data-finder-res]'), back = box.querySelector('[data-finder-back]');
        var dots = [].slice.call(box.querySelectorAll('.eh-finder-steps span'));
        var pick = {}, step = 0;
        var show = function (i) {
            step = i;
            qs.forEach(function (q, k) { q.hidden = k !== i; });
            res.hidden = i < qs.length;
            back.hidden = i === 0;
            dots.forEach(function (dt, k) { dt.classList.toggle('is-on', k <= Math.min(i, 2)); });
        };
        var card = function (p, tag) {
            var gb = p.mem >= 1024 ? Math.round(p.mem / 102.4) / 10 + ' GB' : p.mem + ' MB';
            return '<article class="eh-finder-plan' + (tag === 'best' ? ' is-best' : '') + '">'
                + '<small>' + esc(tag === 'best' ? T('Best match') : T('Room to grow')) + '</small>'
                + '<h4>' + esc(p.name) + (p.badge ? ' <em>' + esc(p.badge) + '</em>' : '') + '</h4>'
                + '<b class="eh-finder-price">' + esc(p.price) + '</b>'
                + '<ul><li><i class="fa-solid fa-memory"></i> ' + esc(gb) + ' RAM</li><li><i class="fa-solid fa-microchip"></i> ' + (p.cpu > 0 ? p.cpu / 100 + ' vCore' + (p.cpu === 100 ? '' : 's') : esc(T('Unlimited'))) + '</li>'
                + p.features.map(function (f) { return '<li><i class="fa-solid fa-check"></i> ' + esc(f) + '</li>'; }).join('') + '</ul>'
                + (p.sold ? '<span class="eh-btn eh-btn-block is-disabled">' + esc(T('Sold out')) + '</span>'
                    : '<a class="eh-btn eh-btn-block ' + (tag === 'best' ? 'eh-btn-primary' : 'eh-btn-soft') + '" href="' + esc(p.url) + '">' + esc(T('Order now')) + ' <i class="fa-solid fa-arrow-right"></i></a>')
                + '</article>';
        };
        var result = function () {
            var cat = data.filter(function (c) { return String(c.id) === String(pick.game); })[0];
            if (!cat || !cat.plans.length) return;
            var prof = PROFILES.filter(function (p) { return p[0].test(cat.name); })[0] || [null, 1, 0.1];
            var need = (prof[1] + prof[2] * (+pick.players || 10)) * (+pick.mods || 1) * 1024;
            var plans = cat.plans.slice().sort(function (a, b) { return a.mem - b.mem; });
            var i = 0;
            while (i < plans.length - 1 && (plans[i].mem < need || plans[i].sold)) i++;
            var best = plans[i], next = plans[i + 1];
            var tooBig = best.mem < need;
            res.innerHTML = '<div class="eh-finder-sum"><i class="fa-solid fa-wand-magic-sparkles"></i> '
                + esc(T('For about {n} GB of memory we recommend:', { n: String(Math.max(1, Math.round(need / 1024 * 2) / 2)) })) + '</div>'
                + '<div class="eh-finder-plans">' + card(best, 'best') + (next ? card(next, 'next') : '') + '</div>'
                + (tooBig ? '<p class="eh-finder-note">' + esc(T('You need more than our biggest plan. Contact us for a custom server.')) + '</p>' : '');
            show(qs.length);
        };
        box.addEventListener('click', function (e) {
            var b = e.target.closest('[data-opts] button');
            if (b) {
                var q = b.closest('[data-q]').getAttribute('data-q');
                pick[q] = b.getAttribute('data-val');
                b.parentNode.querySelectorAll('button').forEach(function (x) { x.classList.toggle('is-on', x === b); });
                if (step + 1 < qs.length) show(step + 1); else result();
                return;
            }
            if (e.target.closest('[data-finder-back]')) show(Math.max(0, Math.min(step, qs.length) - 1));
        });
        // Only one game: skip the first question.
        if (data.length === 1) { pick.game = String(data[0].id); qs[0].remove(); qs.shift(); dots[0].remove(); dots.shift(); }
        show(0);
    });

    // Ping test: times a request to the Wings address of the nodes of every location (best of 3 tries).
    var run = d.querySelector('[data-ping-run]'), grid = d.querySelector('[data-ping]');
    if (run && grid) {
        var timeOne = function (url) {
            return new Promise(function (resolve) {
                if (location.protocol === 'https:' && url.indexOf('http:') === 0) { resolve(null); return; }
                var t0 = performance.now(), done = false, ctl = window.AbortController ? new AbortController() : null;
                var end = function (ok) { if (done) return; done = true; resolve(ok ? performance.now() - t0 : null); };
                setTimeout(function () { if (ctl) ctl.abort(); end(false); }, 3500);
                fetch(url + '/?nxping=' + Math.random(), { mode: 'no-cors', cache: 'no-store', signal: ctl ? ctl.signal : undefined })
                    .then(function () { end(true); }, function () { end(false); });
            });
        };
        var timeLoc = function (urls) {
            var best = null, chain = Promise.resolve();
            urls.forEach(function (u) {
                for (var k = 0; k < 3; k++) chain = chain.then(function () { return timeOne(u).then(function (ms) { if (ms !== null && (best === null || ms < best)) best = ms; }); });
            });
            return chain.then(function () { return best; });
        };
        run.addEventListener('click', function () {
            run.disabled = true;
            var locs = [].slice.call(grid.querySelectorAll('[data-ping-urls]'));
            var results = [];
            locs.forEach(function (l) { var o = l.querySelector('[data-ping-out]'); if (o) o.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i>'; l.classList.remove('is-best'); });
            locs.reduce(function (p, l) {
                return p.then(function () {
                    var urls = [];
                    try { urls = JSON.parse(l.getAttribute('data-ping-urls') || '[]'); } catch (e) { urls = []; }
                    return timeLoc(urls).then(function (ms) {
                        var o = l.querySelector('[data-ping-out]');
                        results.push([l, ms]);
                        if (o) o.innerHTML = ms === null ? '<span>—</span>' : '<b class="' + (ms < 60 ? 'is-good' : ms < 140 ? 'is-ok' : 'is-bad') + '">' + Math.round(ms) + ' ms</b>';
                    });
                });
            }, Promise.resolve()).then(function () {
                var ok = results.filter(function (r) { return r[1] !== null; }).sort(function (a, b) { return a[1] - b[1]; });
                if (ok.length) { ok[0][0].classList.add('is-best'); var o = ok[0][0].querySelector('[data-ping-out]'); if (o) o.insertAdjacentHTML('beforeend', ' <em>' + esc(T('Best for you')) + '</em>'); }
                run.disabled = false;
            });
        });
    }
})();

/* 1.65.0 Game Slider hero: arrows, game tabs, autoplay (paused on hover / focus / hidden tab), swipe, keyboard,
   and "Order now" opens the game's plans on this page when the Plans section is there. */
(function () {
    var root = document.querySelector('[data-gs]');
    if (!root) return;
    var slides = Array.prototype.slice.call(root.querySelectorAll('[data-slide]'));
    var dots = Array.prototype.slice.call(root.querySelectorAll('[data-gs-go]'));
    var seconds = parseInt(root.getAttribute('data-autoplay'), 10) || 0;
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var at = 0, timer = null, paused = false;

    function show(i, dir) {
        if (!slides.length) return;
        i = (i + slides.length) % slides.length;
        slides.forEach(function (s, k) {
            var on = k === i;
            s.classList.toggle('is-on', on);
            s.classList.toggle('is-left', !on && (dir < 0 ? k > i : k < i));
            if (on) s.removeAttribute('aria-hidden'); else s.setAttribute('aria-hidden', 'true');
            s.querySelectorAll('a').forEach(function (a) { if (on) a.removeAttribute('tabindex'); else a.setAttribute('tabindex', '-1'); });
        });
        dots.forEach(function (d, k) {
            d.classList.toggle('is-on', k === i);
            d.setAttribute('aria-selected', k === i ? 'true' : 'false');
            // restart the time bar
            var bar = d.querySelector('i');
            if (bar && k === i) { bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = ''; }
        });
        at = i;
        restart();
    }
    function restart() {
        clearTimeout(timer);
        if (!seconds || reduce || paused || slides.length < 2) { root.removeAttribute('data-playing'); return; }
        root.setAttribute('data-playing', '');
        timer = setTimeout(function () { show(at + 1, 1); }, seconds * 1000);
    }
    function pause(on) {
        paused = on;
        if (on) { root.setAttribute('data-paused', ''); clearTimeout(timer); } else { root.removeAttribute('data-paused'); restart(); }
    }

    root.addEventListener('click', function (e) {
        if (e.target.closest('[data-gs-prev]')) return show(at - 1, -1);
        if (e.target.closest('[data-gs-next]')) return show(at + 1, 1);
        var go = e.target.closest('[data-gs-go]');
        if (go) return show(parseInt(go.getAttribute('data-gs-go'), 10), parseInt(go.getAttribute('data-gs-go'), 10) < at ? -1 : 1);
        var order = e.target.closest('[data-gs-order]');
        if (order && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
            // The plans of this game on the same page, when the Plans section is shown.
            var tab = document.querySelector('[data-plans] [data-cat="' + order.getAttribute('data-gs-order') + '"]');
            var plans = document.getElementById('plans');
            if (tab && plans) {
                e.preventDefault();
                tab.click();
                plans.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
            }
        }
    });
    root.addEventListener('mouseenter', function () { pause(true); });
    root.addEventListener('mouseleave', function () { pause(false); });
    root.addEventListener('focusin', function () { pause(true); });
    root.addEventListener('focusout', function (e) { if (!root.contains(e.relatedTarget)) pause(false); });
    root.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowLeft') { e.preventDefault(); show(at - 1, -1); }
        if (e.key === 'ArrowRight') { e.preventDefault(); show(at + 1, 1); }
    });
    document.addEventListener('visibilitychange', function () { pause(document.hidden); });
    // swipe
    var x0 = null, y0 = null;
    root.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    root.addEventListener('touchend', function (e) {
        if (x0 === null) return;
        var dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) show(at + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
        x0 = null;
    }, { passive: true });
    show(0, 1);
})();

/* 1.8.47 Hero "Deploy": game tabs, plan choice, price and the "Deploy now" link. nx-wm: nexora/home-deploy */
(function () {
    'use strict';
    var card = document.querySelector('[data-deploy]');
    if (!card) return;
    var price = card.querySelector('[data-deploy-price]'), go = card.querySelector('[data-deploy-go]');
    var panel = function () { return card.querySelector('[data-deploy-panel]:not([hidden])'); };
    var sync = function () {
        var p = panel(), pick = p && p.querySelector('input:checked');
        if (!pick && p) {
            pick = p.querySelector('input:not([disabled])');
            if (pick) pick.checked = true;
        }
        var url = pick ? pick.getAttribute('data-url') : '';
        if (price) price.textContent = pick ? pick.getAttribute('data-price') : '—';
        if (go) {
            go.setAttribute('href', url || '#plans');
            go.classList.toggle('is-disabled', !url);
            go.setAttribute('aria-disabled', url ? 'false' : 'true');
        }
    };
    card.addEventListener('click', function (e) {
        var tab = e.target.closest('[data-deploy-cat]');
        if (!tab) return;
        var id = tab.getAttribute('data-deploy-cat');
        card.querySelectorAll('[data-deploy-cat]').forEach(function (b) {
            var on = b === tab;
            b.classList.toggle('is-on', on);
            b.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        card.querySelectorAll('[data-deploy-panel]').forEach(function (p) { p.hidden = p.getAttribute('data-deploy-panel') !== id; });
        sync();
    });
    card.addEventListener('change', sync);
    sync();
})();
