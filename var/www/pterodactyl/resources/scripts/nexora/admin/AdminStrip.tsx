/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm: nexora/admin-strip
 */
import type { MouseEvent } from 'react';
import { useNavigate } from '@tanstack/react-router';
import Fa from '@/nexora/Fa';

// Theme Editor -> Admin Area -> Admin Mode Bar. Sits above every admin page: where you are, the pages
// you open most, and the way back to the customer side.

const SECTIONS: Record<string, { label: string; icon: string }> = {
    '': { label: 'Overview', icon: 'gauge-high' },
    activity: { label: 'Activity', icon: 'clock-rotate-left' },
    settings: { label: 'Settings', icon: 'gear' },
    users: { label: 'Users', icon: 'users' },
    servers: { label: 'Servers', icon: 'server' },
    nodes: { label: 'Nodes', icon: 'network-wired' },
    locations: { label: 'Locations', icon: 'location-dot' },
    databases: { label: 'Database Hosts', icon: 'database' },
    mounts: { label: 'Mounts', icon: 'folder-tree' },
    eggs: { label: 'Eggs', icon: 'egg' },
    extensions: { label: 'Extensions', icon: 'puzzle-piece' },
    themes: { label: 'Themes', icon: 'palette' },
    tags: { label: 'Tags', icon: 'tags' },
};

const LINKS = ['users', 'servers', 'nodes', 'eggs', 'settings'] as const;

function trail(path: string): string[] {
    const parts = path.replace(/^\/panel\/?/, '').split('/').filter(Boolean);
    const out: string[] = [];
    if (parts[0]) out.push(SECTIONS[parts[0]]?.label ?? parts[0]);
    if (parts[1] === 'new') out.push('New');
    else if (parts[1]) out.push(/^\d+$/.test(parts[1]) ? `#${parts[1]}` : parts[1]);
    if (parts[2]) out.push(parts[2].charAt(0).toUpperCase() + parts[2].slice(1));
    return out;
}

export default function AdminStrip({ path, staff }: { path: string; staff?: boolean }) {
    const navigate = useNavigate();
    const section = path.replace(/^\/panel\/?/, '').split('/')[0] ?? '';
    const crumbs = trail(path);
    const go = (e: MouseEvent<HTMLAnchorElement>, to: string) => {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        navigate({ to: to as never });
    };

    return (
        <nav className={'nx-as'} aria-label={'Admin area'}>
            <div className={'nx-as-where'}>
                <a className={'nx-as-home'} href={'/panel'} onClick={(e) => go(e, '/panel')}>
                    <Fa icon={'shield-halved'} />
                    <span>Admin</span>
                </a>
                {crumbs.length === 0 ? (
                    <span className={'nx-as-crumb is-last'}>Overview</span>
                ) : (
                    crumbs.map((c, i) => (
                        <span key={i} className={'nx-as-crumb' + (i === crumbs.length - 1 ? ' is-last' : '')}>
                            {i === 0 && crumbs.length > 1 ? (
                                <a href={`/panel/${section}`} onClick={(e) => go(e, `/panel/${section}`)}>
                                    {c}
                                </a>
                            ) : (
                                c
                            )}
                        </span>
                    ))
                )}
            </div>
            {!staff && (
                <div className={'nx-as-links'}>
                    {LINKS.map((k) => (
                        <a key={k} href={`/panel/${k}`} data-active={section === k || undefined} onClick={(e) => go(e, `/panel/${k}`)}>
                            <Fa icon={SECTIONS[k]!.icon} />
                            <span>{SECTIONS[k]!.label}</span>
                        </a>
                    ))}
                </div>
            )}
            <div className={'nx-as-end'}>
                {!staff && (
                    <a className={'nx-as-btn'} href={'/nexora/editor'} title={'Theme Editor'}>
                        <Fa icon={'paintbrush'} />
                        <span>Theme Editor</span>
                    </a>
                )}
                <a className={'nx-as-btn is-back'} href={'/'} onClick={(e) => go(e, '/')}>
                    <span>Back to panel</span>
                    <Fa icon={'arrow-right'} />
                </a>
            </div>
        </nav>
    );
}
