/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:2d1b49bfa9
 */
import { useEffect, useRef } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import Fa from '@/nexora/Fa';
import { getNexoraConfig } from '@/nexora/config';
import { dashboardKey, getDashboard } from '@/nexora/dashboard/api';
import type { DashServer } from '@/nexora/dashboard/api';
import { EggLogo } from '@/nexora/eggs';
import { FlagImage, useCountry } from '@/nexora/dashboard/Location';
import { serverState, useServerStats } from '@/nexora/useServer';

/**
 * 1.76.0 The user's servers in a list: the top bar search (shows them as soon as it is clicked) and the server
 * switcher in the server banner. Shares the dashboard's data, so opening it costs nothing when the dashboard was seen.
 */

/** The user's own servers, loaded when `enabled` turns on. */
export function useMyServers(enabled: boolean) {
    return useQuery({
        queryKey: dashboardKey('mine'),
        queryFn: () => getDashboard('mine'),
        staleTime: 30_000,
        enabled,
    });
}

/** Where a server opens: its Overview or its console (Theme Editor -> Layout -> Server Landing Page). */
export function serverHref(id: string): string {
    const s = getNexoraConfig().server;
    return `/server/${id}${s.sidebar && s.landing === 'overview' ? '/overview' : ''}`;
}

/** Servers whose name, description, address or id contain every word of the query. */
export function filterServers(servers: DashServer[], query: string): DashServer[] {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return servers;
    return servers.filter((s) => {
        const hay = [s.name, s.description, s.address, s.id, s.location?.long, s.location?.short].filter(Boolean).join(' ').toLowerCase();
        return words.every((w) => hay.includes(w));
    });
}

function Row({ server, active, current, onPick, onHover }: { server: DashServer; active: boolean; current: boolean; onPick: (s: DashServer, e: ReactMouseEvent<HTMLAnchorElement>) => void; onHover: () => void }) {
    const { data: stats, isError } = useServerStats(server.id, 30_000);
    const { state, label } = serverState(server.status, stats?.state, isError);
    const { code, name: place } = useCountry(server.location);
    const ref = useRef<HTMLAnchorElement>(null);
    useEffect(() => {
        if (active) ref.current?.scrollIntoView({ block: 'nearest' });
    }, [active]);

    return (
        <a
            ref={ref}
            href={serverHref(server.id)}
            className={'nx-pick-row'}
            data-active={active || undefined}
            data-current={current || undefined}
            role={'option'}
            aria-selected={active}
            onMouseEnter={onHover}
            onClick={(e) => onPick(server, e)}
        >
            <span className={'nx-pick-logo'}>
                <EggLogo server={server} fallback={'server'} />
                <span className={'nx-pick-dot'} data-state={state} title={label} />
            </span>
            <span className={'nx-pick-text'}>
                <strong>{server.name}</strong>
                <small>
                    {server.location && (code || place) && (
                        <span className={'nx-pick-loc'}>
                            <FlagImage code={code} label={place} />
                            {place}
                        </span>
                    )}
                    <span className={'nx-pick-addr'}>{server.address}</span>
                </small>
            </span>
            {current ? <span className={'nx-pick-tag'}>Current</span> : label && <span className={'nx-pick-state'} data-state={state}>{label}</span>}
            <Fa icon={'arrow-right'} className={'nx-pick-go'} />
        </a>
    );
}

interface ListProps {
    servers: DashServer[];
    loading?: boolean;
    error?: boolean;
    cursor: number;
    setCursor: (n: number) => void;
    onPick: (s: DashServer, e: ReactMouseEvent<HTMLAnchorElement>) => void;
    /** The server the user is in (shown with a "Current" tag). */
    current?: string | null;
    empty?: string;
}

/** The rows; the caller filters (`pickList`) so it can also handle the keyboard. */
export function ServerList({ servers, loading, error, cursor, setCursor, onPick, current, empty }: ListProps) {
    if (loading) {
        return (
            <div className={'nx-pick-list'}>
                {[0, 1, 2].map((i) => (
                    <div key={i} className={'nx-pick-row is-skel'}>
                        <span className={'nx-pick-logo nx-skel'} />
                        <span className={'nx-pick-text'}>
                            <span className={'nx-skel'} style={{ width: 140, height: 12 }} />
                            <span className={'nx-skel'} style={{ width: 90, height: 10, marginTop: 6 }} />
                        </span>
                    </div>
                ))}
            </div>
        );
    }
    if (error) return <p className={'nx-pick-empty'}>Your servers could not be loaded.</p>;
    if (!servers.length) {
        return (
            <p className={'nx-pick-empty'}>
                <Fa icon={'magnifying-glass'} /> {empty || 'No server matches.'}
            </p>
        );
    }
    return (
        <div className={'nx-pick-list'} role={'listbox'}>
            {servers.map((s, i) => (
                <Row key={s.id} server={s} active={i === cursor} current={s.id === current} onPick={onPick} onHover={() => setCursor(i)} />
            ))}
        </div>
    );
}

/** Filtered servers; the server the user is in goes last (or is left out with `skipCurrent`). */
export function pickList(servers: DashServer[] | undefined, query: string, current?: string | null, skipCurrent = false, limit = 60): DashServer[] {
    const all = filterServers(servers ?? [], query);
    const others = current ? all.filter((s) => s.id !== current) : all;
    const mine = current && !skipCurrent ? all.filter((s) => s.id === current) : [];
    return [...others, ...mine].slice(0, limit);
}

/** Keyboard for a list: up / down move, Enter opens. Returns true when the key was used. */
export function listKeys(e: { key: string; preventDefault: () => void }, count: number, cursor: number, setCursor: (n: number) => void, open: () => void): boolean {
    if (e.key === 'ArrowDown') {
        e.preventDefault();
        setCursor(count ? (cursor + 1) % count : 0);
        return true;
    }
    if (e.key === 'ArrowUp') {
        e.preventDefault();
        setCursor(count ? (cursor - 1 + count) % count : 0);
        return true;
    }
    if (e.key === 'Enter' && count) {
        e.preventDefault();
        open();
        return true;
    }
    return false;
}
