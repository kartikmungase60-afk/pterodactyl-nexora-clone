/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:d792139839
 */
import { useEffect, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from '@tanstack/react-router';
import Fa from '@/nexora/Fa';
import { getNexoraConfig } from '@/nexora/config';
import { t, useLang } from '@/nexora/i18n';
import { useGo } from '@/nexora/sidebar/link';
import { ServerList, listKeys, pickList, serverHref, useMyServers } from '@/nexora/ServerPicker';

/**
 * 1.76.0 Server switcher in the server banner (console header and server bar): jump to another of the user's
 * servers and land on the same page (console -> console, Files -> Files...). Theme Editor -> Sidebar -> Server Switcher.
 */

/** Pages every server has; addon pages (Mods, Players...) open the other server's start page instead. */
const SAME = ['', 'overview', 'files', 'databases', 'backups', 'schedules', 'network', 'startup', 'settings', 'users', 'activity'];

export function switchHref(pathname: string, from: string, to: string): string {
    const rest = pathname.replace(/\/+$/, '').slice(`/server/${from}`.length);
    const section = rest.split('/')[1] ?? '';
    if (!pathname.startsWith(`/server/${from}`) || !SAME.includes(section)) return serverHref(to);
    return `/server/${to}${section ? `/${section}` : ''}`;
}

function usePhone(): boolean {
    const [phone, setPhone] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 640px)').matches);
    useEffect(() => {
        const m = window.matchMedia('(max-width: 640px)');
        const on = () => setPhone(m.matches);
        m.addEventListener('change', on);
        return () => m.removeEventListener('change', on);
    }, []);
    return phone;
}

export default function ServerSwitcher({ id }: { id: string }) {
    useLang();
    const { pathname } = useLocation();
    const goTo = useGo();
    const phone = usePhone();
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [cursor, setCursor] = useState(0);
    const [rect, setRect] = useState<DOMRect | null>(null);
    const btnRef = useRef<HTMLButtonElement>(null);
    const popRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const { data, isLoading, isError } = useMyServers(open);
    const list = pickList(data?.servers, query, id, true);

    useEffect(() => setOpen(false), [pathname]);
    useEffect(() => setCursor(0), [query, open]);
    useEffect(() => {
        if (!open) return;
        if (!phone) window.setTimeout(() => inputRef.current?.focus(), 0);
        const away = (e: MouseEvent | TouchEvent) => {
            const target = e.target as Node;
            if (popRef.current?.contains(target) || btnRef.current?.contains(target)) return;
            setOpen(false);
        };
        const resize = () => setOpen(false);
        document.addEventListener('mousedown', away);
        document.addEventListener('touchstart', away, { passive: true });
        window.addEventListener('resize', resize);
        return () => {
            document.removeEventListener('mousedown', away);
            document.removeEventListener('touchstart', away);
            window.removeEventListener('resize', resize);
        };
    }, [open, phone]);

    if (getNexoraConfig().server.switcher === false) return null;
    // Only one server: nothing to switch to (known once the list was loaded).
    if (data && data.servers.filter((s) => s.id !== id).length === 0) return null;

    const pick = (to: string, e?: ReactMouseEvent<HTMLElement>) => {
        if (goTo(switchHref(pathname, id, to), e)) window.setTimeout(() => setOpen(false), 0);
    };
    const toggle = () => {
        if (btnRef.current) setRect(btnRef.current.getBoundingClientRect());
        setQuery('');
        setOpen((v) => !v);
    };
    const width = 340;
    const style = !phone && rect ? { top: Math.round(rect.bottom + 8), left: Math.round(Math.min(Math.max(8, rect.left), window.innerWidth - width - 8)), width } : undefined;

    return (
        <>
            <button
                ref={btnRef}
                type={'button'}
                className={'nx-switch-btn'}
                data-open={open || undefined}
                onClick={toggle}
                aria-haspopup={'dialog'}
                aria-expanded={open}
                title={t('top.switch')}
            >
                <Fa icon={'right-left'} />
                <span>{t('top.switchShort')}</span>
            </button>
            {open &&
                createPortal(
                    <>
                        {phone && <div className={'nx-stabs-backdrop'} onClick={() => setOpen(false)} aria-hidden />}
                        <div className={'nx-switch-pop'} data-sheet={phone || undefined} style={style} ref={popRef} role={'dialog'} aria-label={t('top.switch')}>
                            <div className={'nx-switch-head'}>
                                <strong>
                                    <Fa icon={'right-left'} /> {t('top.switch')}
                                </strong>
                                <button type={'button'} onClick={() => setOpen(false)} aria-label={'Close'}>
                                    <Fa icon={'xmark'} />
                                </button>
                            </div>
                            <label className={'nx-switch-search'}>
                                <Fa icon={'magnifying-glass'} />
                                <input
                                    ref={inputRef}
                                    type={'search'}
                                    value={query}
                                    placeholder={t('top.switchSearch')}
                                    onChange={(e) => setQuery(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Escape') return setOpen(false);
                                        listKeys(e, list.length, cursor, setCursor, () => list[cursor] && pick(list[cursor].id));
                                    }}
                                />
                            </label>
                            <ServerList
                                servers={list}
                                loading={isLoading}
                                error={isError}
                                cursor={cursor}
                                setCursor={setCursor}
                                empty={query ? t('top.noServers', { q: query }) : t('top.noOther')}
                                onPick={(sv, e) => pick(sv.id, e)}
                            />
                        </div>
                    </>,
                    document.body,
                )}
        </>
    );
}
