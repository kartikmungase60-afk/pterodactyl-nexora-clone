/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:aad7cf1661
 */
import { useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { request } from '@/nexora/dashboard/api';

/* In-panel notifications (1.56.0): see app/Http/Controllers/Nexora/NotificationsController.php. */

export type Tone = 'accent' | 'success' | 'warning' | 'danger' | 'neutral';

export interface Notice {
    id: number;
    type: string;
    icon: string;
    tone: Tone;
    title: string;
    body: string;
    url: string;
    data: Record<string, string | number | boolean | null>;
    read: boolean;
    created_at: string;
}

export interface Counts {
    unread: number;
    latest: number;
    total: number;
}

export interface NoticePage extends Counts {
    items: Notice[];
    more: boolean;
}

export type Filter = 'all' | 'unread' | 'servers' | 'billing' | 'support' | 'account';

export const countKey = ['nexora', 'notifications', 'count'] as const;
export const listKey = (where: 'bell' | 'page', filter: Filter) => ['nexora', 'notifications', 'list', where, filter] as const;

export function listNotices(filter: Filter, before?: number, limit = 20): Promise<NoticePage> {
    const q = new URLSearchParams({ limit: String(limit) });
    if (filter === 'unread') q.set('filter', 'unread');
    else if (filter !== 'all') q.set('type', filter);
    if (before) q.set('before', String(before));
    return request<Partial<NoticePage>>('GET', `/nexora/api/notifications?${q.toString()}`).then(page);
}

/** The answer in the expected shape, also when something in between (a proxy, an old cache) sent something else. */
function page(data: Partial<NoticePage> | null | undefined): NoticePage {
    if (!data || !Array.isArray(data.items)) {
        throw new Error('The notifications could not be read. Reload the page (Ctrl+F5) and try again.');
    }
    const items = data.items.filter((n): n is Notice => Boolean(n) && typeof n.id === 'number');
    return {
        items: items.map((n) => ({ ...n, title: String(n.title ?? ''), body: String(n.body ?? ''), url: String(n.url ?? ''), data: n.data && typeof n.data === 'object' ? n.data : {} })),
        more: Boolean(data.more),
        unread: Number(data.unread) || 0,
        latest: Number(data.latest) || 0,
        total: Number(data.total) || 0,
    };
}

export const getCounts = () => request<Counts>('GET', '/nexora/api/notifications/count');
export const markRead = (ids: number[], read = true) => request<Counts>('POST', '/nexora/api/notifications/read', { ids, read });
export const markAllRead = () => request<Counts>('POST', '/nexora/api/notifications/read-all');
export const deleteNotices = (ids: number[]) => request<Counts>('POST', '/nexora/api/notifications/delete', { ids });
export const clearRead = () => request<Counts>('POST', '/nexora/api/notifications/clear');

/**
 * Unread count for the bell, asked every 30 seconds while the tab is visible (and when it comes back).
 * `onNew` gets the notifications that arrived since the last check (not on the first load).
 */
export function useNoticeCounts(onNew?: (items: Notice[]) => void) {
    const client = useQueryClient();
    const query = useQuery({
        queryKey: countKey,
        queryFn: getCounts,
        refetchInterval: () => (document.visibilityState === 'visible' ? 30_000 : false),
        refetchOnWindowFocus: true,
        staleTime: 10_000,
        retry: 1,
    });
    const seen = useRef<number | null>(null);
    const latest = query.data?.latest ?? 0;

    useEffect(() => {
        if (!query.data) return;
        const before = seen.current;
        seen.current = latest;
        if (before === null || latest <= before) return;
        // Something new: the open lists refresh, and the caller may show a toast.
        client.invalidateQueries({ queryKey: ['nexora', 'notifications', 'list'] });
        if (onNew) {
            listNotices('unread', undefined, 5)
                .then((page) => onNew(page.items.filter((n) => n.id > before)))
                .catch(() => undefined);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [latest]);

    return query;
}

/** After a change: new counts into the cache, lists refreshed. */
export function useNoticeRefresh() {
    const client = useQueryClient();
    return (counts?: Counts) => {
        if (counts) client.setQueryData(countKey, counts);
        client.invalidateQueries({ queryKey: ['nexora', 'notifications'] });
    };
}
