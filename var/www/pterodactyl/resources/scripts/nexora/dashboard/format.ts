/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:257a5a7298
 */
export function bytes(value: number): string {
    if (!value || value < 1) {
        return '0 B';
    }
    const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
    const i = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1);
    const n = value / 1024 ** i;
    const text = n >= 100 || i === 0 ? String(Math.round(n)) : n.toFixed(1).replace(/\.0$/, '');
    return `${text} ${units[i]}`;
}

/** Limits from the panel are in MiB; 0 means unlimited. */
export const mib = (value: number) => (value > 0 ? bytes(value * 1024 * 1024) : '∞');

export function percent(used: number, limit: number): number {
    if (limit <= 0) {
        return 0;
    }
    return Math.max(0, Math.min(100, (used / limit) * 100));
}

export function duration(ms: number): string {
    const s = Math.floor(ms / 1000);
    if (s <= 0) return '';
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (d > 0) return `${d}d ${h}h ${m}m`;
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m ${s % 60}s`;
}

/** Short decimal-style units for the server cards: "261 MB", "4 GB". */
export function size(value: number): string {
    if (!value || value < 1) {
        return '0 MB';
    }
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1);
    const n = value / 1024 ** i;
    if (i < 2) return `${(value / 1024 ** 2).toFixed(1).replace(/\.0$/, '')} MB`;
    const text = n >= 100 ? String(Math.round(n)) : n.toFixed(1).replace(/\.0$/, '');
    return `${text} ${units[i]}`;
}

/** Panel limit in MiB -> "4 GB"; 0 means unlimited. */
export const sizeLimit = (value: number) => (value > 0 ? size(value * 1024 * 1024) : '∞');

/** CPU limit in percent -> "1 core", "1.5 cores"; 0 means unlimited. */
export function cores(limit: number): string {
    if (limit <= 0) return '∞';
    const n = Math.round((limit / 100) * 100) / 100;
    return `${n} ${n === 1 ? 'core' : 'cores'}`;
}
