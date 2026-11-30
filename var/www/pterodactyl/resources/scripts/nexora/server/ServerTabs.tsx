/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:423b90efea
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from '@tanstack/react-router';
import Fa from '@/nexora/Fa';
import GameLogo, { GAMES } from '@/nexora/GameLogo';
import type { Game } from '@/nexora/GameLogo';
import { getNexoraConfig } from '@/nexora/config';
import { t, useLang } from '@/nexora/i18n';
import { useServerDetails } from '@/nexora/useServer';
import { usePremiumVersion } from '@/nexora/premium/runtime';
import { serverGroups } from '@/nexora/sidebar/serverGroups';
import { TagBadge, customItems, useGo } from '@/nexora/sidebar/link';
import type { Group, Item } from '@/nexora/sidebar/link';

/**
 * 1.75.0 Server Navigation Bar (Theme Editor -> Sidebar -> Server Navigation Bar): the server pages as a bar in the
 * server banner (console header / server bar). Direct tabs for the main pages, menus for the rest (Addons, Settings).
 * The menus open below their tab on computers and as a sheet from the bottom on phones.
 */

interface Section {
    title: string;
    tag?: Group['tag'];
    items: Item[];
}

type Entry = { kind: 'link'; item: Item } | { kind: 'menu'; id: string; label: string; icon: string; sections: Section[] };

const MENU_ICONS: Record<string, string> = {
    addons: 'puzzle-piece', settings: 'sliders', management: 'folder-tree', configuration: 'sliders', access: 'users', links: 'link',
    minecraft: 'gamepad', hytale: 'gamepad', rust: 'gamepad', dayz: 'gamepad', fivem: 'gamepad',
};
const DIRECT = ['overview', 'console', 'files', 'databases', 'backups'];
const ADDON_GROUPS = ['minecraft', 'hytale', 'rust', 'dayz', 'fivem'];

const visible = (items: Item[]) => items.filter((i) => i.show !== false);

/** Turns the server groups into tabs and menus for the chosen layout. */
function buildEntries(groups: Group[], layout: 'smart' | 'groups' | 'flat'): Entry[] {
    const shown = groups.map((g) => ({ ...g, items: visible(g.items) })).filter((g) => g.items.length > 0);
    const menu = (id: string, label: string, sections: Section[]): Entry | Entry[] | null => {
        const list = sections.filter((s) => s.items.length > 0);
        const count = list.reduce((n, s) => n + s.items.length, 0);
        if (count === 0) return null;
        if (count === 1) return { kind: 'link', item: list[0].items[0] };
        return { kind: 'menu', id, label, icon: MENU_ICONS[id] ?? 'layer-group', sections: list };
    };
    const out: Entry[] = [];
    const push = (e: Entry | Entry[] | null) => {
        if (!e) return;
        if (Array.isArray(e)) out.push(...e);
        else out.push(e);
    };

    if (layout === 'flat') {
        shown.forEach((g) => g.items.forEach((item) => out.push({ kind: 'link', item })));
        return out;
    }
    if (layout === 'groups') {
        shown.forEach((g) => {
            if (g.id === 'overview') g.items.forEach((item) => out.push({ kind: 'link', item }));
            else push(menu(g.id ?? g.title, g.title, [{ title: '', tag: g.tag, items: g.items }]));
        });
        return out;
    }

    // smart
    const all = shown.flatMap((g) => g.items);
    DIRECT.forEach((id) => {
        const item = all.find((i) => i.id === id);
        if (item) out.push({ kind: 'link', item });
    });
    const byId = (g: string) => shown.find((x) => x.id === g);
    const tools = (byId('management')?.items ?? []).filter((i) => !DIRECT.includes(i.id ?? ''));
    const subdomains = (byId('configuration')?.items ?? []).filter((i) => i.id === 'subdomains');
    push(
        menu('addons', t('nav.addons'), [
            ...ADDON_GROUPS.map((id) => byId(id)).filter(Boolean).map((g) => ({ title: (g as Group).title, tag: (g as Group).tag, items: (g as Group).items })),
            { title: t('nav.management'), items: [...tools, ...subdomains] },
        ]),
    );
    push(
        menu('settings', t('nav.configuration'), [
            { title: t('nav.configuration'), items: (byId('configuration')?.items ?? []).filter((i) => i.id !== 'subdomains') },
            { title: t('nav.access'), items: byId('access')?.items ?? [] },
        ]),
    );
    const links = byId('links');
    if (links) push(menu('links', links.title, [{ title: '', items: links.items }]));
    return out;
}

function usePhone(): boolean {
    const query = '(max-width: 640px)';
    const [phone, setPhone] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
    useEffect(() => {
        const m = window.matchMedia(query);
        const on = () => setPhone(m.matches);
        m.addEventListener('change', on);
        return () => m.removeEventListener('change', on);
    }, []);
    return phone;
}

export default function ServerTabs({ id, attached }: { id: string; attached?: boolean }) {
    useLang();
    const config = getNexoraConfig();
    const tabs = config.server.tabs;
    const { data: server } = useServerDetails(id);
    const { pathname } = useLocation();
    const goTo = useGo();
    const phone = usePhone();
    const [open, setOpen] = useState<string | null>(null);
    const [rect, setRect] = useState<DOMRect | null>(null);
    const rowRef = useRef<HTMLDivElement>(null);
    const popRef = useRef<HTMLDivElement>(null);
    const anchorRef = useRef<HTMLElement | null>(null);
    const navRef = useRef<HTMLElement>(null);
    const [float, setFloat] = useState<{ top: number; left: number; width: number } | null>(null);

    const path = pathname.replace(/\/+$/, '') || '/';
    const premium = usePremiumVersion();
    const groups = useMemo(() => {
        const list = serverGroups(id, server);
        const custom = config.sidebarLinks?.server ? customItems() : [];
        return custom.length ? [...list, { id: 'links', title: config.sidebarLinks?.title || 'Links', items: custom }] : list;
    }, [id, server, config.sidebarLinks, premium]);
    const entries = useMemo(() => buildEntries(groups, tabs?.layout ?? 'smart'), [groups, tabs?.layout]);

    const isActive = (item: Item) => !item.custom && (item.exact ? path === item.to : path === item.to || path.startsWith(item.to + '/'));
    const menuActive = (e: Entry) => e.kind === 'menu' && e.sections.some((s) => s.items.some(isActive));
    const current = groups.flatMap((g) => visible(g.items)).find(isActive);

    // Close the menu on another page, Escape, a click outside, scrolling the page or resizing.
    useEffect(() => setOpen(null), [pathname]);
    useEffect(() => {
        if (!open) return;
        const close = (e: MouseEvent | TouchEvent) => {
            const target = e.target as Node;
            if (popRef.current?.contains(target) || rowRef.current?.parentElement?.contains(target)) return;
            setOpen(null);
        };
        const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(null);
        // Only a scroll that moves the tab closes the menu (the page, or the row of tabs), not the console output scrolling.
        const away = (e: Event) => {
            const target = e.target;
            if (phone) return;
            if (e.type === 'resize') return setOpen(null);
            if (target === document || target === document.documentElement || target === document.body) return setOpen(null);
            if (target instanceof Element && anchorRef.current && target.contains(anchorRef.current)) setOpen(null);
        };
        document.addEventListener('mousedown', close);
        document.addEventListener('touchstart', close, { passive: true });
        document.addEventListener('keydown', esc);
        window.addEventListener('scroll', away, true);
        window.addEventListener('resize', away);
        return () => {
            document.removeEventListener('mousedown', close);
            document.removeEventListener('touchstart', close);
            document.removeEventListener('keydown', esc);
            window.removeEventListener('scroll', away, true);
            window.removeEventListener('resize', away);
        };
    }, [open, phone]);
    // Keep the active tab in view in the sideways scrolling row.
    useLayoutEffect(() => {
        const row = rowRef.current;
        const active = row?.querySelector<HTMLElement>('[data-active]');
        if (row && active && row.scrollWidth > row.clientWidth) {
            row.scrollLeft = Math.max(0, active.offsetLeft - row.clientWidth / 2 + active.offsetWidth / 2);
        }
    }, [pathname, entries.length]);

    // Sticky: once the bar in the banner is under the top bar (or off the screen), a copy stays at the top.
    useEffect(() => {
        if (!tabs || tabs.sticky === false || !attached) return;
        let frame = 0;
        const offset = () => {
            let bottom = 0;
            document.querySelectorAll<HTMLElement>('.nx-tb, .nx-sb-mobilebar').forEach((el) => {
                const cs = getComputedStyle(el);
                if (cs.display === 'none' || (cs.position !== 'sticky' && cs.position !== 'fixed')) return;
                const r = el.getBoundingClientRect();
                // stuck at the top (a floating bar sits a few pixels below the edge)
                if (r.top <= 24 && r.bottom > bottom) bottom = r.bottom;
            });
            return bottom;
        };
        const check = () => {
            frame = 0;
            const nav = navRef.current;
            if (!nav || !nav.isConnected) return;
            const r = nav.getBoundingClientRect();
            const top = offset();
            if (r.width > 0 && r.bottom < top + 6) {
                const host = (nav.closest('.nx-banner') as HTMLElement | null) ?? nav;
                const hr = host.getBoundingClientRect();
                const next = { top: Math.round(top + 8), left: Math.round(hr.left), width: Math.round(hr.width) };
                setFloat((cur) => (cur && cur.top === next.top && cur.left === next.left && cur.width === next.width ? cur : next));
            } else {
                setFloat((cur) => (cur ? null : cur));
            }
        };
        const queue = () => {
            if (!frame) frame = window.requestAnimationFrame(check);
        };
        check();
        window.addEventListener('scroll', queue, { passive: true, capture: true });
        window.addEventListener('resize', queue);
        return () => {
            window.cancelAnimationFrame(frame);
            window.removeEventListener('scroll', queue, true);
            window.removeEventListener('resize', queue);
        };
    }, [tabs, attached]);

    if (!tabs || entries.length === 0) return null;

    const go = (item: Item) => (e: ReactMouseEvent<HTMLAnchorElement>) => {
        if (item.custom || item.external) return;
        if (goTo(item.to, e)) window.setTimeout(() => setOpen(null), 0);
    };
    const linkProps = (item: Item) => ({
        href: item.to,
        onClick: go(item),
        'data-active': isActive(item) || undefined,
        'aria-current': isActive(item) ? ('page' as const) : undefined,
        ...(item.custom && item.newtab ? { target: '_blank', rel: 'noopener noreferrer' } : {}),
    });
    const icon = (item: Item) => <Fa icon={item.icon} brand={item.brand} className={'nx-stab-ico'} style={item.color ? { color: item.color } : undefined} />;

    const toggle = (key: string) => (e: ReactMouseEvent<HTMLButtonElement>) => {
        anchorRef.current = e.currentTarget;
        setRect(e.currentTarget.getBoundingClientRect());
        setOpen((v) => (v === key ? null : key));
    };

    const openEntry = open === 'all' ? null : entries.find((e) => e.kind === 'menu' && e.id === open);
    const sections: Section[] =
        open === 'all'
            ? groups.map((g) => ({ title: g.title, tag: g.tag, items: visible(g.items) })).filter((s) => s.items.length > 0)
            : openEntry && openEntry.kind === 'menu'
              ? openEntry.sections
              : [];
    const sheet = phone || open === 'all';
    const width = 290;
    const style =
        !sheet && rect
            ? { top: Math.round(rect.bottom + 8), left: Math.round(Math.min(Math.max(8, rect.left), window.innerWidth - width - 8)), width }
            : undefined;

    // The tabs (and the phone button); drawn in the banner and, while the banner is scrolled away, in the sticky bar.
    const bar = (floating: boolean) => (
        <>
            <div className={'nx-stabs-row'} ref={floating ? undefined : rowRef}>
                {entries.map((e) =>
                    e.kind === 'link' ? (
                        <a key={e.item.id ?? e.item.to} className={'nx-stab'} title={e.item.label} {...linkProps(e.item)}>
                            {icon(e.item)}
                            <span className={'nx-stab-label'}>{e.item.label}</span>
                            {e.item.badge && <span className={'nx-stab-badge'}>{e.item.badge}</span>}
                        </a>
                    ) : (
                        <button
                            key={e.id}
                            type={'button'}
                            className={'nx-stab is-menu'}
                            title={e.label}
                            data-active={menuActive(e) || undefined}
                            data-open={open === e.id || undefined}
                            aria-haspopup={'menu'}
                            aria-expanded={open === e.id}
                            onClick={toggle(e.id)}
                        >
                            {(GAMES as string[]).includes(e.id) ? (
                                <GameLogo game={e.id as Game} fallback={'gamepad'} wrap={'nx-stab-ico'} />
                            ) : (
                                <Fa icon={e.icon} className={'nx-stab-ico'} />
                            )}
                            <span className={'nx-stab-label'}>{e.label}</span>
                            <Fa icon={'chevron-down'} className={'nx-stab-caret'} />
                        </button>
                    ),
                )}
            </div>
            {/* Phones with "one button": the current page and a button that opens every page. */}
            <button type={'button'} className={'nx-stabs-compact'} aria-haspopup={'menu'} aria-expanded={open === 'all'} onClick={toggle('all')}>
                <span className={'nx-stabs-compact-ico'}>
                    <Fa icon={current?.icon ?? 'compass'} />
                </span>
                <span className={'nx-stabs-compact-text'}>
                    <small>{t('nav.allPages')}</small>
                    <strong>{current?.label ?? t('nav.console')}</strong>
                </span>
                <Fa icon={'chevron-down'} className={'nx-stab-caret'} />
            </button>
        </>
    );

    return (
        <nav
            ref={navRef}
            className={'nx-stabs'}
            data-style={tabs.style}
            data-place={tabs.place}
            data-show={tabs.show}
            data-align={tabs.align}
            data-mobile={tabs.mobile}
            data-attached={attached || undefined}
            aria-label={'Server'}
        >
            {bar(false)}

            {open &&
                sections.length > 0 &&
                createPortal(
                    <>
                        {sheet && <div className={'nx-stabs-backdrop'} onClick={() => setOpen(null)} aria-hidden />}
                        <div className={'nx-stabs-pop'} data-sheet={sheet || undefined} style={style} ref={popRef} role={'menu'}>
                            {sheet && (
                                <div className={'nx-stabs-pop-head'}>
                                    <strong>{open === 'all' ? t('nav.allPages') : (openEntry as { label?: string })?.label}</strong>
                                    <button type={'button'} onClick={() => setOpen(null)} aria-label={'Close'}>
                                        <Fa icon={'xmark'} />
                                    </button>
                                </div>
                            )}
                            <div className={'nx-stabs-pop-body'}>
                                {sections.map((s, i) => (
                                    <div key={s.title + i} className={'nx-stabs-sec'}>
                                        {s.title && (sections.length > 1 || sheet) && (
                                            <p className={'nx-stabs-sec-title'}>
                                                <TagBadge tag={s.tag} />
                                                {s.title}
                                            </p>
                                        )}
                                        {s.items.map((item) => (
                                            <a key={item.id ?? item.to} className={'nx-stabs-item'} role={'menuitem'} {...linkProps(item)}>
                                                <span className={'nx-stabs-item-ico'}>{icon(item)}</span>
                                                <span>{item.label}</span>
                                                {item.badge && <span className={'nx-stab-badge'}>{item.badge}</span>}
                                                {isActive(item) && <Fa icon={'check'} className={'nx-stabs-check'} />}
                                            </a>
                                        ))}
                                    </div>
                                ))}
                            </div>
                        </div>
                    </>,
                    document.body,
                )}
            {/* Sticky copy while the banner is scrolled away (Theme Editor -> Sidebar -> Server Navigation Bar -> Stays Visible). */}
            {float &&
                createPortal(
                    <nav
                        className={'nx-stabs nx-stabs-float'}
                        data-style={tabs.style}
                        data-show={tabs.show}
                        data-align={tabs.align}
                        data-mobile={tabs.mobile}
                        style={{ top: float.top, left: float.left, width: float.width }}
                        aria-label={'Server'}
                    >
                        {bar(true)}
                    </nav>,
                    document.body,
                )}
        </nav>
    );
}

/** The bar is switched on (Theme Editor -> Sidebar -> Server Navigation Bar). */
export const serverTabsOn = (): boolean => Boolean(getNexoraConfig().server.tabs);

/**
 * The server banner (console header or server bar) with the navigation bar inside it or right under it.
 * Without the bar switched on, only the banner is rendered, unchanged.
 */
export function BannerTabs({ id, children }: { id: string; children: ReactNode }) {
    const tabs = getNexoraConfig().server.tabs;
    if (!tabs) return <>{children}</>;
    return (
        <div className={'nx-banner'} data-tabs-place={tabs.place}>
            {children}
            <ServerTabs id={id} attached />
        </div>
    );
}
