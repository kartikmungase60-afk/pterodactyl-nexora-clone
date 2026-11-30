/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:c2beaab4a5
 */
import { useQuery } from '@tanstack/react-query';
import { useLocation } from '@tanstack/react-router';
import { getServer, getStats } from '@/nexora/dashboard/api';

/** The server identifier when the current page is inside a server (/server/<id>/...). */
export function useServerId(): string | null {
    const { pathname } = useLocation();
    const match = pathname.match(/^\/server\/([A-Za-z0-9-]+)/);
    return match ? match[1] : null;
}

export function useServerDetails(id: string | null) {
    return useQuery({
        queryKey: ['nexora', 'server', id],
        queryFn: () => getServer(id as string),
        enabled: Boolean(id),
        staleTime: 60_000,
        retry: 1,
    });
}

export function useServerStats(id: string | null, interval = 30_000) {
    return useQuery({
        queryKey: ['nexora', 'stats', id],
        queryFn: () => getStats(id as string),
        enabled: Boolean(id),
        refetchInterval: interval,
        staleTime: Math.min(interval, 15_000),
        retry: 1,
    });
}

export const STATE_LABEL: Record<string, string> = {
    running: 'Online',
    starting: 'Starting',
    stopping: 'Stopping',
    offline: 'Offline',
};

/** Status from the panel's server status (installing, suspended...) or the live power state. */
export function serverState(status: string | null | undefined, live: string | undefined, failed = false) {
    if (status === 'suspended') return { state: 'suspended', label: 'Suspended' };
    if (status === 'installing') return { state: 'installing', label: 'Installing' };
    if (status === 'restoring_backup') return { state: 'installing', label: 'Restoring' };
    if (status === 'install_failed') return { state: 'suspended', label: 'Install failed' };
    if (live) return { state: live, label: STATE_LABEL[live] ?? live };
    return failed ? { state: 'unknown', label: 'Unknown' } : { state: 'loading', label: '' };
}
