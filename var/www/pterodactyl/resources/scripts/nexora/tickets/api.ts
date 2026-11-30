/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:6bc37cc35c
 */
import { request } from '@/nexora/dashboard/api';

export type TicketStatus = 'open' | 'answered' | 'closed';

export interface TicketRow {
    id: number;
    subject: string;
    category: string;
    priority: string;
    status: TicketStatus;
    server: { id: string; name: string } | null;
    user: string | null;
    rating: number | null;
    last_reply_staff: boolean;
    created_at: string | null;
    updated_at: string | null;
}

export interface TicketList {
    tickets: TicketRow[];
    staff: boolean;
    scope: 'mine' | 'all';
    counts: { open: number; answered: number; closed: number };
    rating: number | null;
}

export interface TicketMessage {
    id: number;
    body: string;
    staff: boolean;
    mine: boolean;
    author: string;
    images: string[];
    created_at: string | null;
}

export interface TicketDetail {
    ticket: TicketRow & { rating_comment: string; closed_at: string | null };
    messages: TicketMessage[];
    staff: boolean;
    owner: boolean;
}

const BASE = '/nexora/api/tickets';

function xsrf(): string {
    const cookie = document.cookie.split('; ').find((c) => c.startsWith('XSRF-TOKEN='));
    return cookie ? decodeURIComponent(cookie.slice('XSRF-TOKEN='.length)) : '';
}

export const listTickets = (scope: 'mine' | 'all', status: string, q: string) =>
    request<TicketList>('GET', `${BASE}?scope=${scope}&status=${encodeURIComponent(status)}&q=${encodeURIComponent(q)}`);

export const ticketServers = () => request<{ servers: { id: string; name: string }[] }>('GET', `${BASE}/servers`);
export const getTicket = (id: number) => request<TicketDetail>('GET', `${BASE}/${id}`);
export const closeTicket = (id: number) => request<unknown>('POST', `${BASE}/${id}/close`);
export const reopenTicket = (id: number) => request<unknown>('POST', `${BASE}/${id}/reopen`);
export const deleteTicket = (id: number) => request<unknown>('POST', `${BASE}/${id}/delete`);
export const rateTicket = (id: number, rating: number, comment: string) => request<unknown>('POST', `${BASE}/${id}/rate`, { rating, comment });

/** Multipart POST (text fields + pictures). Returns the parsed JSON. */
export async function postForm<T>(url: string, fields: Record<string, string>, images: File[]): Promise<T> {
    const body = new FormData();
    Object.entries(fields).forEach(([k, v]) => body.append(k, v));
    images.forEach((f) => body.append('images[]', f));
    const response = await fetch(url, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-XSRF-TOKEN': xsrf() },
        body,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        const first = data?.errors && typeof data.errors === 'object' && !Array.isArray(data.errors) ? Object.values(data.errors as Record<string, string[]>)[0]?.[0] : undefined;
        throw new Error(first || data?.errors?.[0]?.detail || data?.message || `Request failed (${response.status})`);
    }
    return data as T;
}

export const createTicket = (fields: Record<string, string>, images: File[]) => postForm<{ id: number }>(BASE, fields, images);
export const replyTicket = (id: number, message: string, images: File[]) => postForm<unknown>(`${BASE}/${id}/reply`, { message }, images);
