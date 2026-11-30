/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:c79ae61de9
 */
import { livePath } from '@/nexora/routes/history';
import { useNavigate } from '@tanstack/react-router';
import { queryParams, safeRedirect } from '@/nexora/query';

/**
 * Opens a notification's link: pages of the panel inside the app, other sites in a new tab.
 *
 * 1.56.2: links like "/?notifications=1" only differ by their query string. If the app's router
 * does not carry the query over (seen on some panel versions, the page then stayed where it was),
 * the address is opened with a normal page load instead, so the link always arrives.
 */
export function useOpenLink() {
    const navigate = useNavigate();
    return (url: string) => {
        if (!url) return;
        if (/^https?:\/\//i.test(url) && !url.startsWith(window.location.origin + '/')) {
            window.open(url, '_blank', 'noopener,noreferrer');
            return;
        }
        // 1.66.1 (security): anything else must be a page of this panel (never "javascript:" or "//host").
        url = safeRedirect(url, '');
        if (!url) return;
        const [path, query = ''] = url.split('?');
        const params = new URLSearchParams(query);
        const key = Array.from(params.keys())[0];
        const arrived = () =>
            path === '' || path === '/'
                ? livePath() === '/' && (!key || queryParams().get(key) === params.get(key))
                : livePath() === (path.replace(/\/+$/, '') || '/');
        const fallback = () => {
            if (!arrived()) window.location.assign(url);
        };
        try {
            const result: unknown =
                path === '/' || path === ''
                    ? navigate({ to: '/', search: Object.fromEntries(params) as never })
                    : navigate({ to: url as never });
            if (result && typeof (result as Promise<void>).then === 'function') {
                (result as Promise<void>).then(() => window.setTimeout(fallback, 60), () => window.location.assign(url));
            } else {
                window.setTimeout(fallback, 120);
            }
        } catch {
            window.location.assign(url);
        }
    };
}
