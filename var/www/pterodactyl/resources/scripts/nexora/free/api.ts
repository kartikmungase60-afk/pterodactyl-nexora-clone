/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:c9ef782a52
 */
import { request } from '@/nexora/dashboard/api';
import type { EggKind } from '@/nexora/eggs';

/* Free Servers addon (Theme Editor → Addons → Free Servers). */

export interface FreeInfo {
    mode: 'renew' | 'players';
    /** Server time when this was made, to correct the browser clock. */
    now: string;
    expires_at: string | null;
    renew_minutes: number;
    /** The Renew button is locked this long after a renew. */
    cooldown_minutes: number;
    /** When Renew can be pressed again (null = now). */
    renew_at: string | null;
    remind_minutes: number;
    idle_since: string | null;
    idle_minutes: number;
    players: number | null;
    /** How the players were counted last time: minecraft, bedrock, source, fivem, network, none ('' = not yet). */
    check?: string;
    suspended: boolean;
    /** 1.64.0: switched off because the timer ran out (Renew starts it again). */
    stopped?: boolean;
    stopped_at?: string | null;
    expire_action?: 'stop' | 'suspend';
    start_after_renew?: boolean;
    reason: 'expired' | 'unused' | null;
    delete_at: string | null;
    can_renew: boolean;
    resources: { memory: number; cpu: number; disk: number };
    /** 1.8.32 Hibernation: null = not used for this server; hibernating null = not known yet */
    hibernation?: { on: boolean; minutes: number; hibernating: boolean | null; since: string | null } | null;
}

export interface FreeEgg {
    id: number;
    name: string;
    description: string;
    group: string;
    image: string;
    logo: string;
    kind?: EggKind;
}

export interface FreeLocation {
    id: number;
    short: string;
    long: string;
    country: string;
    available: boolean;
}

export interface FreeServerRow {
    id: string;
    name: string;
    status: string | null;
    egg: string;
    image: string;
    logo: string;
    kind?: EggKind | null;
    location: { short: string; long: string; country: string };
    free: FreeInfo;
}

export type Res = { memory: number; cpu: number; disk: number };

export interface FreeOverview {
    title: string;
    intro: string;
    mode: 'renew' | 'players';
    resources: 'fixed' | 'pool';
    max: number;
    usage: Res & { servers: number };
    fixed: Res | null;
    pool: Res | null;
    minimum: Res | null;
    renew_minutes: number;
    renew_cooldown_minutes: number;
    idle_minutes: number;
    unused_days: number;
    delete_days: number;
    demo: boolean;
    eggs: FreeEgg[];
    locations: FreeLocation[];
    servers: FreeServerRow[];
}

const BASE = '/nexora/api/free';

export const getFree = () => request<FreeOverview>('GET', `${BASE}/`);

export const createFree = (body: { egg: number; location: number; name: string } & Partial<Res>) =>
    request<{ id: string; name: string }>('POST', `${BASE}/create`, body);

export const renewFree = (id: string) => request<{ free: FreeInfo }>('POST', `${BASE}/${encodeURIComponent(id)}/renew`);

export const deleteFree = (id: string) => request<{ deleted: boolean }>('POST', `${BASE}/${encodeURIComponent(id)}/delete`);

/** "1h 05m 09s", "45m 10s", "3d 4h" */
export function leftText(seconds: number): string {
    const s = Math.max(0, Math.floor(seconds));
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    const pad = (n: number) => String(n).padStart(2, '0');
    if (d > 0) return `${d}d ${h}h`;
    if (h > 0) return `${h}h ${pad(m)}m ${pad(sec)}s`;
    return `${m}m ${pad(sec)}s`;
}

/** "45 minutes", "1 hour", "2 hours 30 minutes", "3 days" */
export function hoursText(minutes: number): string {
    const total = Math.max(1, Math.round(minutes));
    if (total >= 2880 && total % 1440 === 0) return `${total / 1440} days`;
    const h = Math.floor(total / 60);
    const m = total % 60;
    const parts: string[] = [];
    if (h > 0) parts.push(h === 1 ? '1 hour' : `${h} hours`);
    if (m > 0) parts.push(m === 1 ? '1 minute' : `${m} minutes`);
    return parts.join(' ');
}

export function memText(mb: number): string {
    return mb >= 1024 ? `${(mb / 1024).toFixed(mb % 1024 === 0 ? 0 : 1)} GB` : `${mb} MB`;
}

export function cpuText(pct: number): string {
    const cores = pct / 100;
    return `${pct}% (${cores % 1 === 0 ? cores : cores.toFixed(2).replace(/0$/, '')} core${cores === 1 ? '' : 's'})`;
}
