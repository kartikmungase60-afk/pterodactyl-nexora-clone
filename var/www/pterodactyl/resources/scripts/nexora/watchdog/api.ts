/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:1e29006e02
 */
import { request } from '@/nexora/dashboard/api';

/* Server Watchdog + Public Status Page (1.8.29): /server/<id>/watchdog. */

export type WatchState = 'online' | 'offline' | 'starting' | 'stopping' | 'down' | 'suspended' | 'unknown';
export type BarStatus = 'up' | 'partial' | 'down' | 'idle' | 'none';

export interface UptimeBar {
    at: string;
    up: number;
    down: number;
    idle: number;
    players: number;
    status: BarStatus;
}

export interface WatchEvent {
    id: number;
    type: 'crash' | 'freeze' | 'restart' | 'restart_failed' | 'limit' | 'recovered' | string;
    message: string;
    duration: number | null;
    at: string;
}

export interface WatchdogData {
    settings: {
        auto_restart: boolean;
        freeze_check: boolean;
        freeze_minutes: number;
        max_restarts: number;
        notify_panel: boolean;
        discord: { set: boolean; hint: string; events: string[]; mention: string };
    };
    status: { enabled: boolean; slug: string; address: boolean; players: boolean; text: string; url: string; suggest: string } | null;
    limits: { max_restarts: number; freeze: boolean; discord: boolean };
    state: {
        state: WatchState;
        raw: string;
        down_since: string | null;
        down_reason: string;
        checked_at: string | null;
        last_running_at: string | null;
        players: number | null;
        query_known: boolean;
        restart_attempts: number;
        restarts_hour: number;
    };
    history: { hours: UptimeBar[]; days: UptimeBar[]; uptime24h: number | null; uptime7d: number | null; uptime30d: number | null };
    events: WatchEvent[];
    event_types: Record<string, string>;
    days: number;
    can: { edit: boolean; status: boolean };
}

export interface WatchSettingsBody {
    auto_restart: boolean;
    freeze_check: boolean;
    freeze_minutes: number;
    max_restarts: number;
    notify_panel: boolean;
    /** a new webhook URL; undefined = keep the saved one */
    discord_webhook?: string;
    /** remove the saved webhook */
    discord_clear?: boolean;
    discord_events: string[];
    discord_mention: string;
}

export interface StatusBody {
    enabled: boolean;
    slug: string;
    address: boolean;
    players: boolean;
    text: string;
}

const base = (id: string) => `/nexora/api/servers/${encodeURIComponent(id)}/watchdog`;

export const watchdogKey = (id: string) => ['nexora', 'watchdog', id] as const;
export const getWatchdog = (id: string) => request<WatchdogData>('GET', base(id));
export const saveWatchdog = (id: string, body: WatchSettingsBody) => request<WatchdogData>('POST', base(id), body);
export const saveStatusPage = (id: string, body: StatusBody) => request<WatchdogData>('POST', `${base(id)}/status`, body);
export const testDiscord = (id: string, webhook: string, mention: string) =>
    request<{ ok: boolean }>('POST', `${base(id)}/test`, { discord_webhook: webhook, discord_mention: mention });
export const clearEvents = (id: string) => request<WatchdogData>('POST', `${base(id)}/clear`);

/** "99.95%", "100%", "–". */
export function percent(v: number | null | undefined): string {
    if (v === null || v === undefined) return '–';
    if (v >= 99.995) return '100%';
    return `${Number(v.toFixed(2))}%`;
}

export function duration(seconds: number): string {
    if (seconds < 60) return `${Math.max(1, Math.round(seconds))} s`;
    if (seconds < 3600) return `${Math.floor(seconds / 60)} min`;
    if (seconds < 86_400) {
        const m = Math.floor((seconds % 3600) / 60);
        return `${Math.floor(seconds / 3600)} h${m ? ` ${m} min` : ''}`;
    }
    return `${Math.floor(seconds / 86_400)} d ${Math.floor((seconds % 86_400) / 3600)} h`;
}

export const STATE_LOOK: Record<WatchState, { label: string; tone: 'ok' | 'warn' | 'bad' | 'off' }> = {
    online: { label: 'Online', tone: 'ok' },
    offline: { label: 'Offline', tone: 'off' },
    starting: { label: 'Starting', tone: 'warn' },
    stopping: { label: 'Stopping', tone: 'warn' },
    down: { label: 'Down', tone: 'bad' },
    suspended: { label: 'Unavailable', tone: 'off' },
    unknown: { label: 'Waiting for the first check', tone: 'off' },
};

export const EVENT_LOOK: Record<string, { label: string; icon: string; tone: 'ok' | 'warn' | 'bad' | 'info' }> = {
    crash: { label: 'Crashed', icon: 'triangle-exclamation', tone: 'bad' },
    freeze: { label: 'Froze', icon: 'snowflake', tone: 'warn' },
    restart: { label: 'Restarted by the watchdog', icon: 'rotate-right', tone: 'info' },
    restart_failed: { label: 'Could not be started', icon: 'circle-xmark', tone: 'bad' },
    limit: { label: 'Too many crashes', icon: 'hand', tone: 'warn' },
    recovered: { label: 'Back online', icon: 'circle-check', tone: 'ok' },
};
