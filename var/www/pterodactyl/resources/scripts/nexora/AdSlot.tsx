/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:669cf12fe1
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation } from '@tanstack/react-router';
import { getNexoraConfig } from '@/nexora/config';
import type { AdPage, AdPlace } from '@/nexora/config';
import { queryParams } from '@/nexora/query';

/*
 * Ads addon (Theme Editor -> Addons -> Ads): one ad spot.
 *   1.62.0 Google AdSense: an <ins class="adsbygoogle"> with the spot's slot number.
 *   1.63.0 every other network (Adsterra, Monetag, PropellerAds, A-ADS, Media.net, Ezoic, any HTML code): the
 *          network's ad code runs in a sandboxed frame of the banner size. The frame has no access to the
 *          panel (other origin), so an ad can never read the page, the session or the user's servers.
 */

/** Which kind of page the address is (for the "Pages With Ads" list); null = never ads (admin area, editor...). */
export function adPageOf(pathname: string, search: URLSearchParams): AdPage | null {
    const path = pathname.replace(/\/+$/, '') || '/';
    if (path.startsWith('/auth')) return 'auth';
    if (path.startsWith('/server/')) return 'server';
    if (path === '/account' || path.startsWith('/account/')) return 'account';
    if (path !== '/') return null;
    if (search.has('forum')) return search.get('forum') === 'admin' ? null : 'forum';
    if (search.has('tickets')) return 'tickets';
    if (search.has('billing')) return search.get('billing') === 'admin' ? null : 'billing';
    if (search.has('free')) return 'free';
    if (search.has('notifications')) return 'notifications';
    if (search.has('vps')) return 'vps';
    if (search.has('website') || search.has('mails')) return null;
    return 'dashboard';
}

/** True inside the Theme Editor's live preview: the spots show a dashed box there instead of an ad. */
function inEditorPreview(): boolean {
    try {
        return window.top !== window && window.top?.location.pathname === '/nexora/editor';
    } catch {
        return false;
    }
}

const PLACE_LABEL: Record<AdPlace, string> = {
    top: 'Top of the page',
    bottom: 'Bottom of the page',
    sidebar: 'Sidebar',
    list: 'Server list',
    auth: 'Sign in page',
};

declare global {
    interface Window {
        adsbygoogle?: unknown[];
        /** Cookie Consent addon (public/nexora/consent.js). */
        nxConsent?: { decided: boolean; has: (cat: string) => boolean; open: () => void; adsWait: boolean };
    }
}

/** 1.65.0: may ads load? Only after "marketing" when Cookie Consent asks ads to wait. Updates on every choice. */
function useAdConsent(): boolean {
    const check = () => {
        const c = typeof window !== 'undefined' ? window.nxConsent : undefined;
        return !c || !c.adsWait || c.has('marketing');
    };
    const [ok, setOk] = useState(check);
    useEffect(() => {
        const on = () => setOk(check());
        window.addEventListener('nx-consent', on);
        return () => window.removeEventListener('nx-consent', on);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return ok;
}

/**
 * The site-wide code of the network (Social Bar, Popunder, MultiTag...), started once, the first time the
 * user is on a page with ads. Scripts are created anew, otherwise the browser would not run them.
 */
let headStarted = false;
function startHeadCode() {
    if (headStarted || inEditorPreview()) return;
    headStarted = true;
    try {
        const raw = document.getElementById('nx-ads-head')?.textContent;
        const html = raw ? (JSON.parse(raw) as string) : '';
        if (!html) return;
        const tpl = document.createElement('template');
        tpl.innerHTML = html;
        Array.from(tpl.content.childNodes).forEach((node) => {
            if (node instanceof HTMLScriptElement) {
                const s = document.createElement('script');
                Array.from(node.attributes).forEach((a) => s.setAttribute(a.name, a.value));
                s.text = node.text;
                document.body.appendChild(s);
            } else if (node instanceof HTMLElement && /^(META|LINK|STYLE)$/.test(node.tagName)) {
                document.head.appendChild(node);
            } else if (node instanceof HTMLElement) {
                document.body.appendChild(node);
            }
        });
    } catch {
        // broken code: the page keeps working without it
    }
}

function AdsenseUnit({ client, slot, place }: { client: string; slot: string; place: AdPlace }) {
    const ref = useRef<HTMLModElement>(null);
    useEffect(() => {
        // One push per <ins>: AdSense fills it as soon as its script has loaded.
        if (!ref.current || ref.current.getAttribute('data-adsbygoogle-status')) return;
        try {
            (window.adsbygoogle = window.adsbygoogle || []).push({});
        } catch {
            // blocked by an ad blocker or not approved yet: the spot just stays empty
        }
    }, []);

    return (
        <ins
            ref={ref}
            className={'adsbygoogle nx-ad-unit'}
            style={{ display: 'block' }}
            data-ad-client={client}
            data-ad-slot={slot}
            data-ad-format={place === 'sidebar' ? 'rectangle' : 'auto'}
            data-full-width-responsive={place === 'sidebar' ? 'false' : 'true'}
        />
    );
}

/** The page the ad code runs in: nothing else, transparent, centred. */
function frameDoc(code: string, responsive: boolean): string {
    return (
        '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
        '<base target="_blank"><style>html,body{margin:0;padding:0;background:transparent;overflow:hidden}' +
        (responsive ? 'body{min-height:90px}' : 'body{display:flex;align-items:center;justify-content:center}') +
        '</style></head><body>' + code + '</body></html>'
    );
}

/** Ad code of another network in a sandboxed frame, scaled down when the banner is wider than the spot. */
function CodeUnit({ code, w, h }: { code: string; w: number; h: number }) {
    const box = useRef<HTMLDivElement>(null);
    const [scale, setScale] = useState(1);
    const responsive = !w || !h;

    useLayoutEffect(() => {
        if (responsive || !box.current) return;
        const el = box.current;
        const fit = () => setScale(Math.min(1, el.clientWidth / w));
        fit();
        const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;
        ro?.observe(el);
        return () => ro?.disconnect();
    }, [w, responsive]);

    return (
        <div ref={box} className={'nx-ad-box'} style={responsive ? undefined : { height: Math.ceil(h * scale) }}>
            <iframe
                className={'nx-ad-frame'}
                title={'Advertisement'}
                srcDoc={frameDoc(code, responsive)}
                // No allow-same-origin: the ad runs on its own origin and can not reach the panel.
                sandbox={'allow-scripts allow-popups allow-popups-to-escape-sandbox allow-forms allow-top-navigation-by-user-activation'}
                loading={'lazy'}
                referrerPolicy={'no-referrer-when-downgrade'}
                scrolling={'no'}
                width={responsive ? '100%' : w}
                height={responsive ? 250 : h}
                style={responsive ? { width: '100%', height: 250 } : { width: w, height: h, transform: scale < 1 ? `scale(${scale})` : undefined, transformOrigin: 'top left' }}
            />
        </div>
    );
}

/** The spot itself, for a known kind of page. */
function AdBox({ place, kind, routeKey }: { place: AdPlace; kind: AdPage | null; routeKey: string }) {
    const ads = getNexoraConfig().ads;
    const [preview] = useState(inEditorPreview);
    const consent = useAdConsent();
    const allowed = Boolean(ads && kind && ads.pages.includes(kind)) && (consent || preview);
    useEffect(() => {
        if (allowed && consent) startHeadCode();
    }, [allowed, consent]);
    if (!ads || !allowed) return null;
    const spot = ads.places?.[place];
    if (!spot) return null;
    const adsense = (ads.network ?? 'adsense') === 'adsense';
    const ready = adsense ? Boolean(ads.client && spot.slot) : Boolean(spot.code);
    if (!preview && !ready) return null;

    return (
        <aside className={'nx-ad'} data-place={place} data-network={ads.network ?? 'adsense'} data-mobile={ads.mobile ? undefined : 'off'} aria-label={ads.label || 'Advertisement'}>
            {ads.label && <span className={'nx-ad-label'}>{ads.label}</span>}
            {preview ? (
                <div className={'nx-ad-preview'} style={!adsense && spot.w && spot.h ? { minHeight: Math.min(spot.h, 250) } : undefined}>
                    <b>Ad</b>
                    <span>{PLACE_LABEL[place]}{!adsense && spot.w && spot.h ? ` · ${spot.w} × ${spot.h}` : ''}</span>
                    {!ready && <small>{adsense ? 'No slot number yet' : 'No ad code yet'}</small>}
                </div>
            ) : adsense ? (
                <AdsenseUnit key={routeKey} client={ads.client} slot={spot.slot ?? ''} place={place} />
            ) : (
                <CodeUnit key={routeKey} code={spot.code ?? ''} w={spot.w ?? 0} h={spot.h ?? 0} />
            )}
        </aside>
    );
}

/**
 * An ad spot inside the panel. Renders nothing unless the addon is on, the spot is switched on and the
 * current page is in the page list. Another page (other address) gets a fresh ad.
 */
export default function AdSlot({ place }: { place: AdPlace }) {
    const { pathname } = useLocation();
    const search = typeof window !== 'undefined' ? window.location.search : '';
    return <AdBox place={place} kind={adPageOf(pathname, queryParams(search))} routeKey={pathname + search} />;
}

/** The spot of the sign in / sign up / password pages (they may live outside the panel's router). */
export function AuthAdSlot() {
    const key = typeof window !== 'undefined' ? window.location.pathname : '';
    return <AdBox place={'auth'} kind={'auth'} routeKey={key} />;
}
