/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:e9b456ccc5
 */
import { request } from '@/nexora/dashboard/api';

/* DayZ Mods addon (Theme Editor → Addons → DayZ Mods): Steam Workshop mods in the egg's mod variables. */

export type ModKind = 'client' | 'server';

export interface WorkshopItem {
    id: string;
    title: string;
    preview: string;
    size: number;
    updated: string | null;
    subscriptions: number;
    description: string;
    tags: string[];
    url: string;
    requires?: string[];
}

export interface DayzMod {
    entry: string;
    kind: ModKind;
    enabled: boolean;
    position: number;
    id: string | null;
    details: WorkshopItem | null;
    folder: string | null;
}

export interface DayzData {
    mods: DayzMod[];
    variables: { client: { name: string; max: number } | null; server: { name: string; max: number } | null };
    format: '@{id}' | '{id}' | '@{name}';
    keys: number;
    state: string;
    steam_key: boolean;
    can: { edit: boolean; client: boolean; server: boolean; keys: boolean; restart: boolean; files: boolean };
}

export interface WorkshopPage {
    items: WorkshopItem[];
    total: number;
    page: number;
    pages: number;
}

export type WorkshopSort = 'popular' | 'trend' | 'newest' | 'updated';

const base = (id: string) => `/nexora/api/servers/${encodeURIComponent(id)}/dayz`;

export const getDayz = (id: string) => request<DayzData>('GET', base(id));
export const searchWorkshop = (id: string, q: string, sort: WorkshopSort, page: number) =>
    request<WorkshopPage>('GET', `${base(id)}/search?${new URLSearchParams({ q, sort, page: String(page) }).toString()}`);
export const lookupWorkshop = (id: string, ids: string) => request<{ items: WorkshopItem[]; required: WorkshopItem[] }>('GET', `${base(id)}/lookup?${new URLSearchParams({ ids }).toString()}`);
export const saveDayz = (id: string, mods: { entry: string; kind: ModKind; enabled: boolean }[]) =>
    request<{ client: string[]; server: string[]; disabled: number; state: string }>('POST', `${base(id)}/save`, { mods });
export const syncKeys = (id: string) => request<{ copied: string[]; missing: string[] }>('POST', `${base(id)}/keys`);

/** The entry written into the variable for a workshop item, in the egg's format. */
export function entryFor(format: DayzData['format'], item: { id: string; title: string }): string {
    if (format === '{id}') return item.id;
    if (format === '@{name}') {
        const name = item.title.replace(/[^A-Za-z0-9_\-. ]/g, '').trim().replace(/\s+/g, '_').slice(0, 60);
        return `@${name || item.id}`;
    }
    return `@${item.id}`;
}

/** A workshop ID from an ID or a steamcommunity.com link. */
export function parseWorkshopId(value: string): string | null {
    const v = value.trim();
    const m = v.match(/[?&]id=(\d{6,12})/) ?? v.match(/^@?(\d{6,12})$/);
    return m ? m[1] : null;
}
