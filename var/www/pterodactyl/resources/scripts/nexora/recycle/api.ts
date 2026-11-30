/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:09f549b8b7
 */
import { request } from '@/nexora/dashboard/api';

/* Recycle Bin addon (Theme Editor → Addons → Recycle Bin). */

export interface RecycleItem {
    id: number;
    name: string;
    /** Folder the item was deleted from, e.g. "/plugins". */
    path: string;
    is_dir: boolean;
    size: number;
    deleted_at: string;
    expires_at: string;
    by: string;
}

export interface RecycleData {
    items: RecycleItem[];
    days: number;
    can: { delete: boolean; restore: boolean };
}

const base = (id: string) => `/nexora/api/servers/${encodeURIComponent(id)}/recycle`;

export const getRecycle = (id: string) => request<RecycleData>('GET', base(id));
/** Moves files / folders of one folder into the bin (used by the Files page instead of the panel's delete). */
export const trashFiles = (id: string, root: string, files: string[]) => request<{ moved: number; days: number }>('POST', `${base(id)}/delete`, { root, files });
export const restoreItems = (id: string, ids: number[]) => request<{ restored: number; missing: number }>('POST', `${base(id)}/restore`, { ids });
export const purgeItems = (id: string, ids: number[]) => request<{ deleted: number }>('POST', `${base(id)}/purge`, { ids });
export const emptyRecycle = (id: string) => request<{ deleted: number }>('POST', `${base(id)}/purge`, { all: true });

/** "6 days left", "5 hours left", "less than an hour left". */
export function timeLeft(iso: string): { text: string; tone: 'ok' | 'warn' | 'bad' } {
    const ms = new Date(iso).getTime() - Date.now();
    if (!Number.isFinite(ms) || ms <= 0) return { text: 'Expiring now', tone: 'bad' };
    const hours = ms / 3_600_000;
    if (hours < 1) return { text: 'Less than an hour left', tone: 'bad' };
    if (hours < 24) return { text: `${Math.floor(hours)} h left`, tone: 'bad' };
    const days = Math.floor(hours / 24);
    return { text: `${days} ${days === 1 ? 'day' : 'days'} left`, tone: days <= 1 ? 'warn' : 'ok' };
}
