/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:898d5830cd
 */
import { useEffect, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useCurrentUser } from '@/api/account/queries';
import Fa from '@/nexora/Fa';
import { useCopy } from '@/nexora/clipboard';
import { getNexoraConfig } from '@/nexora/config';
import { useServerDetails, useServerId } from '@/nexora/useServer';
import { ServerActionDialog } from '@/nexora/admin/BulkDialogs';
import type { ServerAction } from '@/nexora/admin/bulkApi';

/**
 * 1.8.21: admin bar on every page of a server. Only root administrators get it (the server API sends the
 * admin data to them only): Manage Server, the node, the owner, the internal ID and the UUID.
 * It folds into a small "Admin" button; the choice is remembered in this browser.
 */
const FOLD_KEY = 'nexora:admin-bar';

function readFolded(): boolean {
    try {
        return localStorage.getItem(FOLD_KEY) === '1';
    } catch {
        return false;
    }
}

export default function AdminServerBar() {
    const id = useServerId();
    const user = useCurrentUser();
    const isAdmin = Boolean(user?.rootAdmin);
    const enabled = getNexoraConfig().adminServerBar !== false;
    const { data: server } = useServerDetails(isAdmin && enabled ? id : null);
    const navigate = useNavigate();
    const { copied, copy } = useCopy();
    const [folded, setFolded] = useState<boolean>(readFolded);
    const [dialog, setDialog] = useState<ServerAction | null>(null);
    const [menu, setMenu] = useState(false);
    const moreRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!menu) return;
        const close = (e: MouseEvent) => {
            if (!moreRef.current?.contains(e.target as Node)) setMenu(false);
        };
        document.addEventListener('mousedown', close);
        return () => document.removeEventListener('mousedown', close);
    }, [menu]);

    const admin = server?.admin;
    if (!isAdmin || !enabled || !id || !admin) return null;

    const fold = (next: boolean) => {
        setFolded(next);
        try {
            localStorage.setItem(FOLD_KEY, next ? '1' : '0');
        } catch {
            // only for this visit
        }
    };
    const go = (e: ReactMouseEvent<HTMLAnchorElement>, to: string) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        navigate({ to: to as never });
    };
    const manage = `/panel/servers/${admin.id}`;

    const item = (icon: string, label: string, onClick: () => void, tone?: 'bad') => (
        <button
            type={'button'}
            role={'menuitem'}
            data-tone={tone}
            onClick={() => {
                setMenu(false);
                onClick();
            }}
        >
            <Fa icon={icon} /> {label}
        </button>
    );

    // 1.8.26: one short bar, right-aligned in the width of the page: Admin, the owner, Manage and a menu with the rest.
    return (
        <div className={'nx-adminbar-wrap'}>
            {folded ? (
                <button type={'button'} className={'nx-adminbar-pill'} onClick={() => fold(false)} title={'Show the admin tools'}>
                    <Fa icon={'shield-halved'} /> <span>Admin</span> <Fa icon={'chevron-down'} className={'nx-adminbar-caret'} />
                </button>
            ) : (
                <section className={'nx-adminbar'} aria-label={'Administrator tools'}>
                    <span className={'nx-adminbar-badge'} title={'Only administrators see this'}>
                        <Fa icon={'shield-halved'} /> <span>Admin</span>
                    </span>
                    {admin.owner && (
                        <a
                            className={'nx-adminbar-owner'}
                            href={`/panel/users/${admin.owner.id}`}
                            onClick={(e) => go(e, `/panel/users/${admin.owner?.id}`)}
                            title={`Owner: ${admin.owner.username} · ${admin.owner.email}`}
                        >
                            <Fa icon={'user'} /> <span>{admin.owner.username}</span>
                            {admin.own && <em className={'nx-adminbar-tag'}>You</em>}
                        </a>
                    )}
                    {admin.suspended && (
                        <span className={'nx-adminbar-susp'} title={'Suspended'}>
                            <Fa icon={'ban'} /> <span>Suspended</span>
                        </span>
                    )}
                    <a className={'nx-adminbar-btn is-main'} href={manage} onClick={(e) => go(e, manage)}>
                        <Fa icon={'sliders'} /> <span>Manage</span>
                    </a>
                    <div className={'nx-adminbar-more'} ref={moreRef}>
                        <button type={'button'} className={'nx-adminbar-btn is-icon'} onClick={() => setMenu((v) => !v)} aria-expanded={menu} aria-label={'More admin actions'} title={'More admin actions'}>
                            <Fa icon={'ellipsis'} />
                        </button>
                        {menu && (
                            <div className={'nx-menu nx-adminbar-menu'} role={'menu'}>
                                <p className={'nx-menu-title'}>
                                    #{admin.id}
                                    {server?.node ? ` · ${server.node}` : ''}
                                </p>
                                {item('server', 'Open the node', () => navigate({ to: `/panel/nodes/${admin.node_id}` as never }))}
                                {item(copied === 'admin-uuid' ? 'check' : 'fingerprint', 'Copy the UUID', () => copy('admin-uuid', server?.uuid ?? ''))}
                                <span className={'nx-menu-sep'} aria-hidden />
                                {admin.suspended
                                    ? item('play', 'Unsuspend', () => setDialog('unsuspend'))
                                    : item('ban', 'Suspend with a reason', () => setDialog('suspend'))}
                                {admin.suspended && item('pen', 'Edit the reason', () => setDialog('suspend'))}
                                {item('trash-can', 'Delete server', () => setDialog('delete'), 'bad')}
                                <span className={'nx-menu-sep'} aria-hidden />
                                {item('chevron-up', 'Hide the admin bar', () => fold(true))}
                            </div>
                        )}
                    </div>
                </section>
            )}
            {dialog && (
                <ServerActionDialog
                    action={dialog}
                    ids={[admin.id]}
                    onClose={() => setDialog(null)}
                    onDone={(r) => {
                        if (!r.some((x) => x.ok)) return;
                        if (dialog === 'delete') navigate({ to: '/' as never });
                        else window.location.reload();
                    }}
                />
            )}
        </div>
    );
}
