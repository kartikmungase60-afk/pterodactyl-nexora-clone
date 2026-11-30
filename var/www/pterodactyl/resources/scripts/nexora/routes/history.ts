/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:4bc3940693
 */
/*
 * 1.8.33 Custom Routes (Theme Editor → Addons → Custom Routes).
 *
 * The panel's router keeps its own paths (/ is the dashboard, /auth/login, /auth/register); only the address in the
 * browser changes. The browser history given to the router reads the address through `toInternal` and writes it
 * through `toPublic`, so links, redirects, back / forward and reloads all use the public addresses:
 *
 *   /dashboard  <->  /              /login  <->  /auth/login              /register  <->  /auth/register
 *
 * Plain links (<a href="/?tickets=1">, links in addon pages) are corrected when they are clicked, and the server
 * sends the old addresses to the new ones (NexoraRoutes.php), so nothing can end on the wrong page.
 */

interface Routes {
    dashboard: string;
    login: string;
    register: string;
    home: string;
}

interface Location {
    href: string;
    pathname: string;
    search: string;
    hash: string;
    state: never;
}

const read = (): Routes | null => {
    try {
        const r = (window as unknown as { NexoraConfig?: { routes?: Routes | null } }).NexoraConfig?.routes;
        return r && typeof r.dashboard === 'string' ? r : null;
    } catch {
        return null;
    }
};

const strip = (p: string) => (p.length > 1 ? p.replace(/\/+$/, '') : p);

/** [public, internal] pairs that differ. */
const pairs = (r: Routes): [string, string][] =>
    (
        [
            [r.dashboard, '/'],
            [r.login, '/auth/login'],
            [r.register, '/auth/register'],
        ] as [string, string][]
    ).filter(([pub, own]) => pub && pub !== own);

function split(href: string): { pathname: string; rest: string } {
    const cut = href.search(/[?#]/);
    return cut < 0 ? { pathname: href, rest: '' } : { pathname: href.slice(0, cut), rest: href.slice(cut) };
}

/** Public address → the router's path ("/dashboard?x=1" → "/?x=1"). */
export function toInternal(href: string, routes: Routes | null = read()): string {
    if (!routes) return href;
    const { pathname, rest } = split(href);
    const p = strip(pathname) || '/';
    for (const [pub, own] of pairs(routes)) {
        if (p === pub) return own + rest;
    }
    return href;
}

/** The router's path → public address ("/?x=1" → "/dashboard?x=1"). Paths of other pages stay. */
export function toPublic(href: string, routes: Routes | null = read()): string {
    if (!routes) return href;
    const { pathname, rest } = split(href);
    const p = strip(pathname) || '/';
    for (const [pub, own] of pairs(routes)) {
        if (p === own) return pub + rest;
    }
    return href;
}

/** The router's path of the address in the browser right now ("/dashboard" → "/"). */
export function livePath(): string {
    const p = toInternal(typeof window === 'undefined' ? '/' : window.location.pathname);
    return p.replace(/\/+$/, '') || '/';
}

/** Public address of a page, for links that leave the router (full page loads, new tabs). */
export function routeHref(page: 'dashboard' | 'login' | 'register' | 'home', query = ''): string {
    const r = read();
    const base = page === 'dashboard' ? (r?.dashboard ?? '/') : page === 'login' ? (r?.login ?? '/auth/login') : page === 'register' ? (r?.register ?? '/auth/register') : (r?.home ?? '/home');
    return query ? `${base}?${query.replace(/^\?/, '')}` : base;
}

const newKey = () => (Math.random() + 1).toString(36).slice(7);

function locationOf(href: string, state: unknown): Location {
    const cutHash = href.indexOf('#');
    const cutSearch = href.indexOf('?');
    const end = (i: number) => (i < 0 ? href.length : i);
    const pathEnd = Math.min(end(cutHash), end(cutSearch));
    let st = state as Record<string, unknown> | null;
    if (!st || typeof st !== 'object') {
        const key = newKey();
        st = { __TSR_index: 0, key, __TSR_key: key };
    }
    return {
        href,
        pathname: href.slice(0, pathEnd),
        search: cutSearch > -1 && (cutHash < 0 || cutSearch < cutHash) ? href.slice(cutSearch, cutHash > cutSearch ? cutHash : undefined) : '',
        hash: cutHash > -1 ? href.slice(cutHash) : '',
        state: st as never,
    };
}

let clicksWired = false;

/** Same-site links to an old address get the public one right before the browser follows them. */
function wireLinks(): void {
    if (clicksWired || typeof document === 'undefined') return;
    clicksWired = true;
    const fix = (e: Event) => {
        const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
        // data-nx-keep: the link means exactly this address (the website on "/", own sidebar links).
        if (!a || a.hasAttribute('download') || a.hasAttribute('data-nx-keep')) return;
        const raw = a.getAttribute('href') ?? '';
        if (!raw.startsWith('/') || raw.startsWith('//')) return;
        const next = toPublic(raw);
        if (next !== raw) a.setAttribute('href', next);
    };
    for (const type of ['pointerdown', 'mousedown', 'click', 'auxclick', 'contextmenu', 'keydown']) {
        document.addEventListener(type, fix, true);
    }
}

/**
 * Options for the panel's createBrowserHistory(). undefined while the addon is off, so the router behaves exactly
 * as the panel ships it.
 */
export function nexoraHistoryOptions(): { parseLocation: () => Location; createHref: (path: string) => string } | undefined {
    const routes = read();
    if (!routes || pairs(routes).length === 0) return undefined;
    wireLinks();
    return {
        parseLocation: () => {
            const { pathname, search, hash } = window.location;
            return locationOf(toInternal(`${pathname}${search}${hash}`, routes), window.history.state);
        },
        createHref: (path: string) => toPublic(path, routes),
    };
}
