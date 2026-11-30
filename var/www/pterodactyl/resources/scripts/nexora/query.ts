/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:22b3709dee
 */
import { livePath } from '@/nexora/routes/history';
/**
 * Query string helpers for the pages that live on "/?forum=...", "/?tickets=..." and so on (1.60.3).
 *
 * The panel's router writes a search value that looks like JSON (a number such as "5", "true") with quotes:
 * navigate({ search: { t: '5' } }) gives "?t=%225%22". Read naively, the thread id was then '"5"' and the page
 * could not open it. queryParams() reads every value without those quotes, and goQuery() falls back to a
 * normal page load when the router did not get the page there.
 */

/** A query value without the JSON quotes the router may have added. */
export function unquote(value: string | null): string | null {
    if (value === null || value.length < 2 || value[0] !== '"' || value[value.length - 1] !== '"') return value;
    try {
        const parsed: unknown = JSON.parse(value);
        return typeof parsed === 'string' ? parsed : String(parsed);
    } catch {
        return value.slice(1, -1);
    }
}

/** The query of the current address (or of `search`), every value without router quotes. */
export function queryParams(search: string = typeof window !== 'undefined' ? window.location.search : ''): URLSearchParams {
    const out = new URLSearchParams();
    new URLSearchParams(search).forEach((value, key) => out.append(key, unquote(value) ?? ''));
    return out;
}

/** Plain address of a "/" page: "/?forum=1&t=5". */
export function queryUrl(params: Record<string, string | number | undefined | null>): string {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    });
    const s = qs.toString();
    return s ? `/?${s}` : '/';
}

type Navigate = (options: { to: string; search?: unknown; replace?: boolean }) => unknown;

/**
 * Opens a "/?..." page inside the app. When the router did not end up there (the address or the
 * page did not change), the address is opened with a normal page load, so the link always works.
 */
export function goQuery(navigate: Navigate, params: Record<string, string | number | undefined | null>, replace = false): void {
    const clean: Record<string, string> = {};
    Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') clean[k] = String(v);
    });
    const url = queryUrl(clean);
    const arrived = () => {
        if (livePath() !== '/') return false;
        const now = queryParams();
        return Object.entries(clean).every(([k, v]) => now.get(k) === v);
    };
    const check = () => {
        if (!arrived()) window.location.assign(url);
    };
    try {
        // Ids as numbers, so the router writes ?t=5 and not ?t="5".
        const search = Object.fromEntries(Object.entries(clean).map(([k, v]) => [k, /^\d{1,15}$/.test(v) ? Number(v) : v]));
        const result = navigate({ to: '/', search, replace });
        if (result && typeof (result as Promise<void>).then === 'function') {
            (result as Promise<void>).then(() => window.setTimeout(check, 80), () => window.location.assign(url));
        } else {
            window.setTimeout(check, 150);
        }
    } catch {
        window.location.assign(url);
    }
}

/**
 * 1.66.1 (security): where to go after signing in. Only an address on this panel ("/...") is accepted, so a link such
 * as /auth/login?redirect=https://evil.example or ?redirect=javascript:... can not send the user to another site or
 * run code on the panel after the sign in.
 */
export function safeRedirect(value: unknown, fallback = '/'): string {
    if (typeof value !== 'string') return fallback;
    const v = (unquote(value.trim()) ?? '').trim();
    if (v === '' || /[\u0000-\u001f\u007f\\]/.test(v)) return fallback;
    // "/path" yes, "//host" no; a full address only when it is this panel (Laravel's "intended" URL).
    if (v.startsWith('/') ? v.startsWith('//') : !/^https?:\/\//i.test(v)) return fallback;
    try {
        const u = new URL(v, window.location.origin);
        return u.origin === window.location.origin ? u.pathname + u.search + u.hash : fallback;
    } catch {
        return fallback;
    }
}
