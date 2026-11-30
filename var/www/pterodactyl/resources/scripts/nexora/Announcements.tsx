/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:d2476db6db
 */
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useLocation, useNavigate } from '@tanstack/react-router';
import Fa from '@/nexora/Fa';
import { getNexoraConfig } from '@/nexora/config';
import type { Announcement } from '@/nexora/config';
import { useServerDetails, useServerId } from '@/nexora/useServer';

const STORE = 'nexora:announcements:dismissed';

const ICON: Record<Announcement['type'], string> = {
    info: 'circle-info',
    success: 'circle-check',
    warning: 'triangle-exclamation',
    danger: 'circle-exclamation',
    promo: 'gift',
};

const CHANGED = 'nexora:announcements:changed';

/** 1.8.45: the dismissed announcements, shared by the banners and the dashboard's "What's new" card. */
export function useDismissed(): [string[], (key: string) => void] {
    const [dismissed, setDismissed] = useState<string[]>(readDismissed);
    useEffect(() => {
        const on = () => setDismissed(readDismissed());
        window.addEventListener(CHANGED, on);
        return () => window.removeEventListener(CHANGED, on);
    }, []);
    const close = (key: string) => {
        const next = [...readDismissed().filter((k) => k !== key), key].slice(-50);
        setDismissed(next);
        try {
            localStorage.setItem(STORE, JSON.stringify(next));
        } catch {
            // only hidden for this visit
        }
        window.dispatchEvent(new Event(CHANGED));
    };
    return [dismissed, close];
}

/** 1.8.45: true when the dashboard shows the Hero welcome header with its "What's new" card. */
export function heroNews(): boolean {
    const d = getNexoraConfig().dashboard;
    return d?.style === 'nexora' && d.welcome?.style === 'hero' && d.welcome.news === true;
}

/** Announcements for the whole panel or the dashboard: they go into "What's new" on the dashboard. */
export function dashboardNews(): Announcement[] {
    return (getNexoraConfig().announcements ?? []).filter((a) => a.target === 'dashboard' || a.target === 'panel');
}

function readDismissed(): string[] {
    try {
        const v = JSON.parse(localStorage.getItem(STORE) || '[]');
        return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
    } catch {
        return [];
    }
}

/** Plain text with links and **bold**; never HTML. */
function Rich({ text }: { text: string }) {
    const out: ReactNode[] = [];
    text.split('\n').forEach((line, li) => {
        if (li) out.push(<br key={`br${li}`} />);
        line.split(/(\*\*[^*]+\*\*|https?:\/\/[^\s<>"']+)/g).forEach((part, i) => {
            if (!part) return;
            if (part.startsWith('**') && part.endsWith('**')) out.push(<strong key={`${li}-${i}`}>{part.slice(2, -2)}</strong>);
            else if (/^https?:\/\//.test(part))
                out.push(
                    <a key={`${li}-${i}`} href={part} target={'_blank'} rel={'noopener noreferrer'}>
                        {part.replace(/^https?:\/\//, '')}
                    </a>
                );
            else out.push(part);
        });
    });
    return <>{out}</>;
}

export function AnnouncementCard({ a, onClose }: { a: Announcement; onClose?: () => void }) {
    const navigate = useNavigate();
    const internal = a.url.startsWith('/') && !a.url.startsWith('//');
    return (
        <div
            className={'nx-ann'}
            data-type={a.type}
            data-style={a.style}
            role={a.type === 'danger' || a.type === 'warning' ? 'alert' : 'status'}
            style={a.color ? { ['--ann' as string]: a.color } : undefined}
        >
            <span className={'nx-ann-icon'} aria-hidden>
                <Fa icon={a.icon || ICON[a.type]} />
            </span>
            <div className={'nx-ann-body'}>
                {a.title && <strong>{a.title}</strong>}
                {a.message && (
                    <p>
                        <Rich text={a.message} />
                    </p>
                )}
            </div>
            {a.button && a.url && (
                <a
                    className={'nx-ann-btn'}
                    href={a.url}
                    {...(internal ? {} : { target: '_blank', rel: 'noopener noreferrer' })}
                    onClick={(e) => {
                        if (!internal || e.button !== 0 || e.metaKey || e.ctrlKey) return;
                        e.preventDefault();
                        navigate({ to: a.url as never });
                    }}
                >
                    {a.button} <Fa icon={internal ? 'arrow-right' : 'arrow-up-right-from-square'} />
                </a>
            )}
            {a.dismissible && onClose && (
                <button type={'button'} className={'nx-ann-close'} onClick={onClose} aria-label={'Dismiss'} title={'Dismiss'}>
                    <Fa icon={'xmark'} />
                </button>
            )}
        </div>
    );
}

/** Announcements from Theme Editor → Announcements that fit the current page. */
export default function Announcements() {
    const list = getNexoraConfig().announcements ?? [];
    const { pathname, searchStr } = useLocation();
    const serverId = useServerId();
    const { data: server } = useServerDetails(list.some((a) => a.target === 'nodes') ? serverId : null);
    const [dismissed, close] = useDismissed();

    const path = pathname.replace(/\/+$/, '') || '/';
    // 1.8.45: on the dashboard itself, the "What's new" card of the Hero header shows these instead.
    const onDashboard = path === '/' && !/[?&](billing|tickets|free|x|forum|notifications|vps|status)=/.test(searchStr ?? '');
    const inNews = onDashboard && heroNews();
    const visible = list.filter((a) => {
        if (dismissed.includes(a.key)) return false;
        if (inNews && (a.target === 'panel' || a.target === 'dashboard')) return false;
        if (a.target === 'panel') return true;
        if (a.target === 'dashboard') return path === '/';
        if (a.target === 'servers') return Boolean(serverId);
        if (a.target === 'nodes') return Boolean(serverId && server?.node_id && a.nodes.includes(server.node_id));
        return false;
    });
    if (!visible.length) return null;

    return (
        <div className={'nx-ann-wrap'}>
            {visible.map((a) => (
                <AnnouncementCard key={a.key} a={a} onClose={() => close(a.key)} />
            ))}
        </div>
    );
}
