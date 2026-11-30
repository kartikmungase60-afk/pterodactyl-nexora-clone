/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:ad575f19d8
 */
import { request, xsrfToken } from '@/nexora/dashboard/api';
import type { EggKind } from '@/nexora/eggs';

/* Admin → Servers and Admin → Locations. */

export interface EggLook {
    image?: string;
    logo?: string;
    kind?: EggKind;
}

export interface ServerLook {
    egg: string;
    look: EggLook;
}

/** Server id => egg look, for the rows of the panel's server list. */
export const getServerLooks = (ids: number[]) => request<Record<string, ServerLook>>('GET', `/nexora/api/admin/servers/looks?ids=${ids.join(',')}`);

export type FlagSource = 'upload' | 'manual' | 'auto' | 'none';

export interface AdminLocation {
    id: number;
    short: string;
    long: string;
    nodes: number;
    /** Country code shown ('' = none). */
    country: string;
    /** Uploaded flag picture url ('' = none). */
    flag: string;
    /** Country code the short code gives by itself. */
    auto: string;
    source: FlagSource;
}

export interface LocationsData {
    locations: AdminLocation[];
    flags: string[];
    defaults: Record<string, string>;
}

export const getAdminLocations = () => request<LocationsData>('GET', '/nexora/api/admin/locations');
export const setLocationFlag = (id: number, country: string) => request<AdminLocation>('POST', `/nexora/api/admin/locations/${id}/flag`, { country });
export const resetLocationFlag = (id: number) => request<AdminLocation>('POST', `/nexora/api/admin/locations/${id}/reset`);

export async function uploadLocationFlag(id: number, file: File): Promise<AdminLocation> {
    const body = new FormData();
    body.append('file', file);
    const response = await fetch(`/nexora/api/admin/locations/${id}/upload`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-XSRF-TOKEN': xsrfToken() },
        body,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(data?.errors?.file?.[0] || data?.errors?.[0]?.detail || data?.message || `Upload failed (${response.status})`);
    }
    return data as AdminLocation;
}

/* 1.8.33: the Nexora server table on Admin → Servers. */

export type AdminServerStatus = '' | 'suspended' | 'installing' | 'install_failed' | 'reinstall_failed' | 'restoring_backup' | 'transferring';

export interface AdminServerRow {
    id: number;
    uuid: string;
    identifier: string;
    name: string;
    description: string;
    external_id: string | null;
    status: AdminServerStatus | string;
    limits: { memory: number; swap: number; disk: number; cpu: number };
    owner: { id: number; username: string; email: string; admin: boolean };
    node: { id: number; name: string; maintenance: boolean; short: string; country: string; flag: string };
    allocation: { ip: string; alias: string; port: number } | null;
    egg: { id: number; name: string };
    look: EggLook;
    created: string | null;
}

export interface AdminServerFacets {
    nodes: { id: number; name: string; servers: number }[];
    eggs: { id: number; name: string; servers: number }[];
    status: { all: number; active: number; suspended: number; installing: number; failed: number };
}

export interface AdminServerPage {
    servers: AdminServerRow[];
    page: number;
    pages: number;
    per: number;
    total: number;
    facets: AdminServerFacets;
}

export interface AdminServerQuery {
    q: string;
    status: '' | 'active' | 'suspended' | 'installing' | 'failed';
    node: number;
    egg: number;
    sort: 'id' | 'name' | 'owner' | 'node' | 'memory' | 'disk' | 'cpu' | 'created' | 'egg';
    dir: 'asc' | 'desc';
    page: number;
    per: number;
}

export interface AdminServerLive {
    state: string;
    cpu: number;
    /** bytes */
    memory: number;
    /** bytes */
    disk: number;
    /** ms */
    uptime: number;
}

export const getAdminServers = (query: AdminServerQuery) => {
    const params = new URLSearchParams();
    Object.entries(query).forEach(([k, v]) => {
        if (v !== '' && v !== 0) params.set(k, String(v));
    });
    return request<AdminServerPage>('GET', `/nexora/api/admin/servers?${params.toString()}`);
};

export const getAdminServersLive = (ids: number[]) =>
    request<{ servers: Record<string, AdminServerLive | null> }>('GET', `/nexora/api/admin/servers/live?ids=${ids.join(',')}`).then((d) => d.servers);
