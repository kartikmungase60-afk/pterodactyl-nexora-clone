/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:aeef75a8d2
 */
import Fa from '@/nexora/Fa';
import { useServerDetails, useServerId } from '@/nexora/useServer';

/**
 * 1.8.22: on every page of a suspended server: that it is suspended, and the reason the administrator wrote
 * (Admin → Servers → Suspend). Owner and subusers see it; nothing is shown for servers that are not suspended.
 */
export default function SuspendedNotice() {
    const id = useServerId();
    const { data: server } = useServerDetails(id);
    if (!id || !server || server.status !== 'suspended') return null;
    const reason = server.suspension?.reason ?? '';
    const at = server.suspension?.at ? new Date(server.suspension.at) : null;

    return (
        <section className={'nx-susp'} role={'status'}>
            <span className={'nx-susp-icon'}>
                <Fa icon={'ban'} />
            </span>
            <div className={'nx-susp-text'}>
                <strong>This server is suspended</strong>
                <p>{reason ? reason : 'An administrator suspended this server. Contact the support team to find out more.'}</p>
                {at && !Number.isNaN(at.getTime()) && <small>Since {at.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</small>}
            </div>
        </section>
    );
}
