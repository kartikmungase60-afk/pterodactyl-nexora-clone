/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:d31665e18b
 */
import { request } from '@/nexora/dashboard/api';

/** 1.8.22: Admin → Servers / Users, several at once. */

export interface BulkServer {
    id: number;
    name: string;
    identifier: string;
    owner: string;
    suspended: boolean;
    reason: string;
}

export interface BulkUser {
    id: number;
    username: string;
    email: string;
    admin: boolean;
    servers: number;
    self: boolean;
}

export interface BulkResult {
    id: number;
    name: string;
    ok: boolean;
    message: string;
}

export type ServerAction = 'suspend' | 'unsuspend' | 'delete';

export const getBulkServers = (ids: number[]) => request<{ servers: BulkServer[] }>('GET', `/nexora/api/admin/bulk/servers?ids=${ids.join(',')}`).then((d) => d.servers);

export const getBulkUsers = (ids: number[]) => request<{ users: BulkUser[] }>('GET', `/nexora/api/admin/bulk/users?ids=${ids.join(',')}`).then((d) => d.users);

export const runServerAction = (body: { action: ServerAction; ids: number[]; reason?: string; notify?: boolean; force?: boolean; confirm?: string }) =>
    request<{ results: BulkResult[]; done: number }>('POST', '/nexora/api/admin/bulk/servers', body);

export const runUserDelete = (ids: number[], confirm: string) => request<{ results: BulkResult[]; done: number }>('POST', '/nexora/api/admin/bulk/users', { action: 'delete', ids, confirm });

/** What the admin has to type to delete: the name for one, "delete N servers" for several. */
export const confirmPhrase = (count: number, word: 'servers' | 'users', single: string) => (count === 1 ? single : `delete ${count} ${word}`);

export const phraseMatches = (typed: string, phrase: string, single: boolean) =>
    single ? typed.trim() === phrase.trim() : typed.trim().replace(/\s+/g, ' ').toLowerCase() === phrase.toLowerCase();
