/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:5a40859d98
 */
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Fa from '@/nexora/Fa';
import { ServerActionDialog } from '@/nexora/admin/BulkDialogs';
import { getBulkServers } from '@/nexora/admin/bulkApi';
import type { BulkServer, ServerAction } from '@/nexora/admin/bulkApi';

/**
 * 1.8.22: Admin → Servers → a server → Manage: suspend with a reason the owner sees, edit the reason, unsuspend.
 */
export default function AdminServerActions({ id }: { id: number }) {
    const [server, setServer] = useState<BulkServer | null>(null);
    const [dialog, setDialog] = useState<ServerAction | null>(null);

    const load = () =>
        getBulkServers([id])
            .then((list) => setServer(list[0] ?? null))
            .catch(() => setServer(null));
    useEffect(() => {
        load();
    }, [id]);

    // 1.8.40: the bar sits in the panel's page, right below its tabs (About · Details · … · Manage), in the normal flow.
    // Above the page it floated over the heading and ran into the tabs.
    const host = useSlotAfterTabs(id);

    if (!server) return null;

    // 1.8.26: one short bar in the width of the page (it used to be a wide card above the panel's own page).
    const bar = (
        <div className={'nx-adminbar-wrap nx-sa-wrap'}>
            <section className={'nx-adminbar nx-sa'} data-suspended={server.suspended || undefined} aria-label={'Suspension'}>
                <span className={'nx-adminbar-badge'}>
                    <Fa icon={'shield-halved'} /> <span>Nexora</span>
                </span>
                {server.suspended ? (
                    <span className={'nx-sa-reason'} title={server.reason || 'No reason given'}>
                        <Fa icon={'ban'} /> <span>{server.reason ? `Reason: ${server.reason}` : 'Suspended, no reason given'}</span>
                    </span>
                ) : (
                    <span className={'nx-sa-reason is-muted'}>
                        <span>The owner sees the reason of a suspension</span>
                    </span>
                )}
                {server.suspended ? (
                    <>
                        <button type={'button'} className={'nx-adminbar-btn'} onClick={() => setDialog('suspend')}>
                            <Fa icon={'pen'} /> <span>Edit reason</span>
                        </button>
                        <button type={'button'} className={'nx-adminbar-btn is-main'} onClick={() => setDialog('unsuspend')}>
                            <Fa icon={'play'} /> <span>Unsuspend</span>
                        </button>
                    </>
                ) : (
                    <button type={'button'} className={'nx-adminbar-btn is-main'} onClick={() => setDialog('suspend')}>
                        <Fa icon={'ban'} /> <span>Suspend with a reason</span>
                    </button>
                )}
            </section>
        </div>
    );
    return (
        <>
            {host ? createPortal(bar, host) : bar}
            {dialog && (
                <ServerActionDialog
                    action={dialog}
                    ids={[id]}
                    onClose={() => setDialog(null)}
                    onDone={(r) => {
                        if (!r.some((x) => x.ok)) return;
                        window.location.reload();
                    }}
                />
            )}
        </>
    );
}

/** A box placed after the sub navigation of the admin server page; null until the panel rendered it. */
function useSlotAfterTabs(id: number): HTMLElement | null {
    const [host, setHost] = useState<HTMLElement | null>(null);
    useEffect(() => {
        let box: HTMLElement | null = null;
        const place = () => {
            const link = document.querySelector<HTMLElement>(`a[href$="/panel/servers/${id}/manage"], a[href$="/panel/servers/${id}/delete"]`);
            // The sub navigation: <div data-collapsed?> <button/> <div> <a/>… </div> </div>
            const nav = link?.parentElement?.parentElement;
            if (!nav || !nav.parentElement) return false;
            if (box && box.isConnected && box.previousElementSibling === nav) return true;
            box?.remove();
            box = document.createElement('div');
            box.className = 'nx-sa-slot';
            nav.after(box);
            setHost(box);
            return true;
        };
        place();
        const mo = new MutationObserver(() => place());
        mo.observe(document.body, { childList: true, subtree: true });
        return () => {
            mo.disconnect();
            box?.remove();
            setHost(null);
        };
    }, [id]);
    return host;
}
