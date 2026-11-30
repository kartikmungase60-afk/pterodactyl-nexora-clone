/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:1ba71c78c1
 */
import { bytes } from '@/nexora/dashboard/format';

/* Small formatters of the VPS pages. */

/** Dot colour used by the theme (nx-state) for every VPS state. */
export const STATE_DOT: Record<string, string> = {
    running: 'running',
    stopped: 'offline',
    paused: 'stopping',
    suspended: 'suspended',
    provisioning: 'installing',
    failed: 'failed',
    unavailable: 'offline',
    loading: 'starting',
};

/** MiB -> "4 GB", "512 MB". */
export function memText(mib: number): string {
    if (!mib) return '0 MB';
    if (mib >= 1024) {
        const g = mib / 1024;
        return `${Number.isInteger(g) ? g : g.toFixed(1)} GB`;
    }
    return `${mib} MB`;
}

/** GiB -> "80 GB", "2 TB". */
export function diskText(gib: number): string {
    if (gib >= 1024) {
        const t = gib / 1024;
        return `${Number.isInteger(t) ? t : t.toFixed(1)} TB`;
    }
    return `${gib} GB`;
}

export const bandwidthText = (gb: number) => (gb > 0 ? (gb >= 1000 ? `${(gb / 1000).toFixed(gb % 1000 ? 1 : 0)} TB` : `${gb} GB`) : 'Unmetered');

/** Seconds -> "12d 4h", "3h 12m", "45s". */
export function uptimeText(seconds: number): string {
    if (!seconds || seconds < 1) return '—';
    const d = Math.floor(seconds / 86400);
    const h = Math.floor((seconds % 86400) / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    if (d > 0) return `${d}d ${h}h`;
    if (h > 0) return `${h}h ${m}m`;
    if (m > 0) return `${m}m ${Math.floor(seconds % 60)}s`;
    return `${Math.floor(seconds)}s`;
}

export const rate = (bytesPerSecond: number) => `${bytes(bytesPerSecond)}/s`;

export function pct(used: number, max: number): number {
    if (!max || max <= 0) return 0;
    return Math.max(0, Math.min(100, (used / max) * 100));
}

/** "server:power.start" -> "Power: start". */
export function eventText(event: string): string {
    const map: Record<string, string> = {
        'server:create': 'Server created',
        'server:ready': 'Server ready',
        'server:failed': 'Setup failed',
        'server:retry': 'Setup retried',
        'server:reinstall': 'Reinstall started',
        'server:rename': 'Renamed',
        'server:password': 'Password changed',
        'server:credentials': 'Login details viewed',
        'server:suspend': 'Suspended',
        'server:unsuspend': 'Unsuspended',
        'server:snapshot.create': 'Snapshot created',
        'server:snapshot.rollback': 'Snapshot restored',
        'server:snapshot.delete': 'Snapshot deleted',
        'server:power.start': 'Started',
        'server:power.shutdown': 'Shut down',
        'server:power.reboot': 'Rebooted',
        'server:power.stop': 'Stopped (forced)',
        'server:power.reset': 'Reset (forced)',
    };
    return map[event] ?? event.replace(/^server:/, '').replace(/[._]/g, ' ');
}

/** Strong random password for the forms (letters, numbers, a few symbols). */
export function randomPassword(length = 18): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
    const extra = '!@#%^*-_+=';
    const out: string[] = [];
    const rnd = new Uint32Array(length);
    crypto.getRandomValues(rnd);
    for (let i = 0; i < length; i++) {
        const pool = i % 6 === 5 ? extra : chars;
        out.push(pool[rnd[i] % pool.length]);
    }
    // At least one digit (the panel asks for letters and numbers).
    if (!out.some((c) => /\d/.test(c))) out[1] = String(rnd[0] % 10);
    return out.join('');
}
