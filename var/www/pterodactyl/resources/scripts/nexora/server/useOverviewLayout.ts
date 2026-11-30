/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:7053618878
 */
import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { request } from '@/nexora/dashboard/api';
import type { OverviewBlock } from '@/nexora/config';

/** What a user saved: order, and optionally hidden blocks and widths. Stored per account (nexora_user_prefs "overview_layout"). */
export interface UserOverviewLayout {
    blocks: { id: string; on: boolean; span?: number }[];
}

const KEY = ['nexora', 'prefs', 'overview_layout'] as const;
const LOCAL = 'nexora:overview-layout';
const SPANS = [3, 4, 6, 8, 12];

function readLocal(): UserOverviewLayout | null {
    try {
        const v = JSON.parse(localStorage.getItem(LOCAL) || 'null');
        if (v && Array.isArray(v.blocks)) return v as UserOverviewLayout;
    } catch {
        // ignore
    }
    return null;
}

function writeLocal(layout: UserOverviewLayout | null) {
    try {
        if (layout) localStorage.setItem(LOCAL, JSON.stringify(layout));
        else localStorage.removeItem(LOCAL);
    } catch {
        // not remembered in this browser, still saved on the account
    }
}

/**
 * The user's own Overview layout. Only used while the admin allows it (enabled); otherwise everybody
 * sees the admin's layout. Changes are shown at once and saved to the account a moment later.
 */
export function useUserOverviewLayout(enabled: boolean): [UserOverviewLayout | null, (next: UserOverviewLayout | null) => void] {
    const queryClient = useQueryClient();
    const [layout, setLayout] = useState<UserOverviewLayout | null>(enabled ? readLocal : null);
    const remote = useQuery({
        queryKey: KEY,
        queryFn: () => request<{ value: UserOverviewLayout | null }>('GET', '/nexora/api/prefs/overview_layout'),
        enabled,
        staleTime: 10 * 60_000,
        retry: 0,
    });
    useEffect(() => {
        if (!enabled || !remote.data) return;
        setLayout(remote.data.value ?? null);
        writeLocal(remote.data.value ?? null);
    }, [enabled, remote.data]);

    const timer = useRef<number | undefined>(undefined);
    const save = (next: UserOverviewLayout | null) => {
        setLayout(next);
        writeLocal(next);
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => {
            request('POST', '/nexora/api/prefs/overview_layout', { value: next })
                .then(() => queryClient.setQueryData(KEY, { value: next }))
                .catch(() => toast.error('Your layout could not be saved on your account. It is kept in this browser.'));
        }, 600);
    };
    return [enabled ? layout : null, save];
}

export interface ArrangedBlock extends OverviewBlock {
    /** Hidden by the user (still listed while customizing so it can be shown again). */
    hidden: boolean;
}

/**
 * The admin's blocks in the user's order. The admin stays in charge: a block the admin switched off never
 * shows, users can only hide when allowed, and only change widths when allowed.
 */
export function arrangeOverview(base: OverviewBlock[], user: UserOverviewLayout | null, allow: { hide: boolean; resize: boolean }): ArrangedBlock[] {
    const byId = new Map(base.map((b) => [b.id, b]));
    const order: string[] = [];
    (user?.blocks ?? []).forEach((u) => {
        if (byId.has(u.id as OverviewBlock['id']) && !order.includes(u.id)) order.push(u.id);
    });
    base.forEach((b) => {
        if (!order.includes(b.id)) order.push(b.id);
    });
    const saved = new Map((user?.blocks ?? []).map((u) => [u.id, u]));

    return order.map((id) => {
        const b = byId.get(id as OverviewBlock['id']) as OverviewBlock;
        const u = saved.get(id);
        const span = allow.resize && u?.span && SPANS.includes(u.span) ? u.span : b.span;
        return { ...b, span, hidden: allow.hide && u ? !u.on : false };
    });
}

/** What gets saved: the current order, each block's hidden flag and width. */
export function toUserLayout(blocks: ArrangedBlock[]): UserOverviewLayout {
    return { blocks: blocks.map((b) => ({ id: b.id, on: !b.hidden, span: b.span })) };
}
