/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:ad9b777df2
 */
import { livePath } from '@/nexora/routes/history';
import type { MouseEvent } from 'react';
import { useLocation, useNavigate } from '@tanstack/react-router';
import Fa from '@/nexora/Fa';
import { queryParams } from '@/nexora/query';
import { getNexoraConfig } from '@/nexora/config';
import GameLogo from '@/nexora/GameLogo';

export interface Item {
    /** Stable id, used to remember the order of the server menu. */
    id?: string;
    to: string;
    icon: string;
    label: string;
    exact?: boolean;
    brand?: boolean;
    external?: boolean;
    show?: boolean;
    /** Custom links (Theme Editor): normal page load, optional icon colour and badge. */
    custom?: boolean;
    newtab?: boolean;
    color?: string;
    badge?: string;
}

export interface Group {
    /** Stable id (server menu order / collapsed groups). */
    id?: string;
    title: string;
    items: Item[];
    /** Game addon groups get a small game badge in front of the title. */
    tag?: 'minecraft' | 'fivem' | 'hytale' | 'rust' | 'dayz' | 'admin';
}

export function SbLink({ item, disabled }: { item: Item; disabled?: boolean }) {
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const path = pathname.replace(/\/+$/, '') || '/';
    // Items like "/?tickets=1" (Ticket System) differ only by their query string.
    const withQuery = item.to.startsWith('/?');
    const here = queryParams();
    // Free Servers (/?free=1) works the same way.
    const onTickets = path === '/' && (here.has('tickets') || here.has('free') || here.has('billing') || here.has('website') || here.has('vps') || here.has('mails') || here.has('forum') || here.has('notifications'));
    const itemQuery = withQuery ? new URLSearchParams(item.to.slice(2)) : null;
    const itemKey = itemQuery ? (Array.from(itemQuery.keys())[0] ?? '') : '';
    const active = item.custom
        ? false
        : withQuery
          ? path === '/' && here.has(itemKey) && itemQuery?.get('scope') === here.get('scope') &&
            // Billing Module: /?billing=games, plans, invoices and admin are separate entries.
            ((itemKey !== 'billing' && itemKey !== 'website' && itemKey !== 'mails' && itemKey !== 'forum') || itemQuery?.get(itemKey) === here.get(itemKey) ||
                // Forum: "Forum" stays lit on every forum page (a category, a thread, a new thread), "Admin → Forum" only on its own.
                (itemKey === 'forum' && itemQuery?.get('forum') !== 'admin' && here.get('forum') !== 'admin'))
          : item.exact
            ? path === item.to && !(item.to === '/' && onTickets)
            : path === item.to || path.startsWith(item.to + '/');

    const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
        // Arrange mode of the server menu: rows are dragged, not opened.
        if (disabled) {
            e.preventDefault();
            return;
        }
        if (item.external || item.custom || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        if (withQuery) {
            navigate({ to: '/', search: Object.fromEntries(new URLSearchParams(item.to.slice(2))) as never });
            return;
        }
        navigate({ to: item.to as never });
    };

    return (
        <a
            href={item.to}
            onClick={onClick}
            data-nx-keep={item.external || item.custom || undefined}
            className={'nx-sb-link'}
            title={item.label}
            data-active={active || undefined}
            draggable={disabled ? false : undefined}
            tabIndex={disabled ? -1 : undefined}
            aria-current={active ? 'page' : undefined}
            {...((item.custom ? item.newtab : item.external && item.to.startsWith('http'))
                ? { target: '_blank', rel: 'noopener noreferrer' }
                : {})}
        >
            <Fa
                icon={item.icon}
                brand={item.brand}
                className={'nx-sb-icon'}
                style={item.color ? { color: item.color } : undefined}
            />
            <span>{item.label}</span>
            {item.badge && <em className={'nx-sb-badge'}>{item.badge}</em>}
            {item.custom && item.newtab && <Fa icon={'arrow-up-right-from-square'} className={'nx-sb-ext'} />}
        </a>
    );
}


/** Small game badge in front of the title of a game addon group. */
/** Game addon groups: the real logo of the game (1.77.0), a plain game icon when there is none. */
export function TagBadge({ tag }: { tag?: Group['tag'] }) {
    if (!tag || tag === 'admin') return null;
    return <GameLogo game={tag} fallback={'gamepad'} wrap={'nx-sb-tag'} />;
}

/** Font Awesome brand icons (fa-brands); everything else is fa-solid. */
const BRANDS = new Set([
    'discord', 'youtube', 'x-twitter', 'twitter', 'telegram', 'github', 'gitlab', 'instagram', 'tiktok', 'twitch', 'reddit',
    'facebook', 'patreon', 'paypal', 'steam', 'spotify', 'whatsapp', 'linkedin', 'kickstarter', 'trello', 'stripe', 'bitcoin',
    'cloudflare', 'docker', 'linux', 'windows', 'apple', 'android', 'google', 'microsoft', 'slack', 'threads', 'bluesky', 'mastodon',
]);

/** Custom links from Theme Editor -> Sidebar -> Sidebar Links (sidebar and server navigation bar). */
export function customItems(): Item[] {
    const links = getNexoraConfig().sidebarLinks;
    return (links?.items ?? []).map((l) => ({
        to: l.url,
        icon: l.icon || 'link',
        brand: BRANDS.has(l.icon),
        label: l.label,
        custom: true,
        external: true,
        newtab: l.newtab,
        color: l.color,
        badge: l.badge,
    }));
}

/**
 * 1.76.0: opens a page of the panel from a menu (top bar account menu, server navigation bar, server switcher).
 * Uses the router like the sidebar does; when the address did not change (a page the router does not own,
 * or the click was swallowed by a closing menu), the page is opened with a normal page load instead,
 * so nothing ever needs a refresh. Returns false when a modifier key asks the browser to handle the link.
 */
export function useGo() {
    const navigate = useNavigate();
    return (href: string, e?: MouseEvent<HTMLElement>): boolean => {
        if (e && (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) return false;
        e?.preventDefault();
        const target = new URL(href, window.location.origin);
        const want = target.pathname.replace(/\/+$/, '') + target.search;
        const now = () => (livePath() === '/' ? '' : livePath()) + window.location.search;
        if (want === now()) return true;
        try {
            const search = Object.fromEntries(target.searchParams.entries());
            navigate({ to: (target.pathname || '/') as never, search: (Object.keys(search).length ? search : undefined) as never });
        } catch {
            window.location.assign(href);
            return true;
        }
        window.setTimeout(() => {
            if (now() !== want) window.location.assign(href);
        }, 350);
        return true;
    };
}
