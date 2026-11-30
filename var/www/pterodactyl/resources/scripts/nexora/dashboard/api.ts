/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:3c8c0209c2
 */
import type { EggKind } from '@/nexora/eggs';
import type { FreeInfo } from '@/nexora/free/api';
import { routeHref } from '@/nexora/routes/history';

/*
 * Nexora dashboard API. Uses fetch with the session cookie (same origin), so it does
 * not depend on how the panel's own HTTP client is configured.
 */

export interface DashServer {
    id: string;
    uuid: string;
    name: string;
    description: string;
    status: string | null;
    address: string;
    limits: { memory: number; disk: number; cpu: number };
    image: string;
    /** Uploaded egg logo ('' = use the built-in look of the kind). */
    logo?: string;
    kind?: EggKind;
    /** 1.8.40 Storage Hosting addon: a storage box (no console, the card shows the disk). */
    storage?: boolean;
    /** Node location; country is a two letter code ('' when unknown). Missing on older backends. */
    location?: { short: string; long: string; country: string };
    owner: boolean;
    /** Numeric panel id, only sent to administrators (link to Admin → Servers). */
    admin_id?: number | null;
    /** 1.8.21: admins only: node id and owner of the card's server. */
    admin_node?: number | null;
    /** 1.8.22: the reason of a suspended server. */
    suspend_reason?: string | null;
    admin_owner?: { id: number; username: string } | null;
    /** Free Servers addon: renew timer / suspension countdown (null for normal servers). */
    free?: FreeInfo | null;
    /** 1.8.30: creation time (unix seconds), for "Newest / Oldest first". */
    created?: number;
    /** 1.8.30: may the user start / stop it (only sent while the quick power button is on). */
    power?: { start: boolean; stop: boolean } | null;
}

export interface DashFolder {
    id: number;
    name: string;
    /** #rrggbb, '' = theme colour. Missing on older backends. */
    color?: string;
    /** Font Awesome icon name, '' = folder. */
    icon?: string;
    servers: string[];
}

export interface DashData {
    servers: DashServer[];
    folders: DashFolder[];
    admin: boolean;
    type: 'mine' | 'all';
}

export interface ServerStats {
    state: string;
    cpu: number;
    memory: number;
    disk: number;
    rx: number;
    tx: number;
    /** milliseconds, 0 when unknown */
    uptime: number;
}

export interface ServerDetails {
    id: string;
    uuid: string;
    name: string;
    description: string;
    status: string | null;
    address: string;
    node: string;
    node_id?: number;
    /** Node location (country flag); missing on older backends. */
    location?: { short: string; long: string; country: string };
    egg: string;
    image: string;
    logo?: string;
    kind?: EggKind;
    docker_image: string;
    limits: { memory: number; swap: number; disk: number; cpu: number };
    feature_limits: { databases: number; allocations: number; backups: number };
    permissions: string[];
    owner: boolean;
    /** 1.8.22: why the server is suspended (null when it is not). */
    suspension?: { reason: string; at: string | null } | null;
    /** 1.8.21: root administrators only (null for everyone else). */
    admin?: {
        id: number;
        node_id: number;
        egg_id: number;
        owner: { id: number; username: string; email: string } | null;
        own: boolean;
        suspended: boolean;
        created: string | null;
    } | null;
    /** Nexora plugin installer available on this server (older backends: missing). */
    plugins?: boolean;
    players?: boolean;
    properties?: boolean;
    mods?: boolean;
    motd?: boolean;
    map?: boolean;
    fivem?: boolean;
    hytale?: boolean;
    /** Rust Mods addon (uMod plugins, framework). */
    rust?: boolean;
    /** Rust Wipes addon (wipe now, wipe schedules). */
    rust_wipes?: boolean;
    /** Rust Players addon (players, inventories, moderation). */
    rust_players?: boolean;
    /** DayZ Mods addon (Steam Workshop mods, load order, keys). */
    dayz?: boolean;
    software?: boolean;
    /** Worlds addon (Minecraft maps from CurseForge). */
    world?: boolean;
    /** Recycle Bin addon: deleted files wait in a bin for a few days. */
    recycle?: boolean;
    /** Days a deleted file stays in the Recycle Bin. */
    recycle_days?: number;
    /** 1.8.29 Server Watchdog: /server/<id>/watchdog. */
    watchdog?: boolean;
    /** 1.8.29 Public Status Page allowed for this server. */
    status_page?: boolean;
    /** 1.8.29 Log Doctor: the rules of this game apply in the console ('' = general rules only). */
    log_game?: 'minecraft' | 'fivem' | 'rust' | '';
    /** Egg Switcher addon: this server may be switched to another egg. */
    eggswitch?: boolean;
    /** Server Transfer addon: copy files from another host over SFTP. */
    transfer?: boolean;
    /** Subdomains addon (Cloudflare) is on for this server. */
    subdomains?: boolean;
    /** Databases page: "Connect to FiveM" card (FiveM / RedM eggs). */
    fivem_db?: boolean;
    /** First subdomain of the server, e.g. survival.play.example.com ('' when none). */
    hostname?: string;
    /** SFTP Alias of the node (Admin → Nodes → Settings): the address shown for SFTP, '' = the panel's own. */
    sftp_alias?: string;
    /** Free Servers addon: renew timer next to the power buttons (null for normal servers). */
    free?: FreeInfo | null;
    /** 1.8.40 Storage Hosting addon. */
    storage?: boolean;
    /** 1.8.40 Storage Hosting addon: options of the Storage page (null = a normal server). */
    storage_page?: StorageOptions | null;
}

export interface StorageOptions {
    title: string;
    upload: boolean;
    share: boolean;
    guides: boolean;
    note: string;
}

export type PowerSignal = 'start' | 'stop' | 'restart' | 'kill';

/** True when the permission list allows the action ("file.*" matches any file permission). */
export function can(permissions: string[] | undefined, action: string | string[]): boolean {
    if (!permissions) return true; // still loading: show, the panel enforces it anyway
    if (permissions.includes('*')) return true;
    return (Array.isArray(action) ? action : [action]).some((a) =>
        a.endsWith('.*') ? permissions.some((p) => p.startsWith(a.slice(0, -1))) : permissions.includes(a)
    );
}

export function xsrfToken(): string {
    const cookie = document.cookie.split('; ').find((c) => c.startsWith('XSRF-TOKEN='));
    if (cookie) {
        return decodeURIComponent(cookie.slice('XSRF-TOKEN='.length));
    }
    return document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '';
}

const inflight = new Map<string, Promise<unknown>>();
const sleepMs = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Seconds the server asked us to wait (Retry-After), within sane bounds. */
function retryAfter(response: Response): number {
    const raw = Number(response.headers.get('Retry-After'));
    return Number.isFinite(raw) && raw > 0 ? Math.min(raw, 30) : 2;
}

async function send<T>(method: string, url: string, body: unknown, attempt = 0): Promise<T> {
    const headers: Record<string, string> = { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' };
    // 1.8.43: FormData (file uploads of premium addons) goes as multipart; the browser sets its own Content-Type.
    const form = typeof FormData !== 'undefined' && body instanceof FormData;
    if (method !== 'GET') {
        if (!form) headers['Content-Type'] = 'application/json';
        headers['X-XSRF-TOKEN'] = xsrfToken();
    }

    const response = await fetch(url, {
        method,
        headers,
        credentials: 'same-origin',
        body: body === undefined ? undefined : form ? (body as FormData) : JSON.stringify(body),
    });

    // "Too many attempts": wait for the time the panel asks for and try a read once more,
    // instead of showing an error (and never hammer the panel in a loop).
    if (response.status === 429) {
        const wait = retryAfter(response);
        if (method === 'GET' && attempt < 1 && wait <= 8) {
            await sleepMs(wait * 1000 + Math.random() * 400);
            return send<T>(method, url, body, attempt + 1);
        }
        throw new Error(`Too many requests. Please wait ${wait} seconds and try again.`);
    }

    // Signed out (for example from Account → Active sessions on another device): go to the sign in page.
    if (response.status === 401 && !window.location.pathname.startsWith('/auth') && window.location.pathname !== routeHref('login') && window.location.pathname !== routeHref('register')) {
        window.location.assign(routeHref('login'));
        throw new Error('You were signed out. Please sign in again.');
    }

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        const message = data?.errors?.[0]?.detail || data?.message || `Request failed (${response.status})`;
        // 1.8.47: the error code goes along, so a page can react to one case (e.g. BillingProfileRequired).
        throw Object.assign(new Error(message), { code: String(data?.errors?.[0]?.code ?? ''), status: response.status });
    }
    return data as T;
}

export function request<T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, body?: unknown): Promise<T> {
    if (method !== 'GET') {
        // 1.66.2: a button clicked twice (or a form sent twice) while the first request is still running does not
        // send it again: both clicks get the answer of the one request. The server refuses parallel copies too
        // (nexora.once), this just keeps the second click from showing "already in progress".
        let key = '';
        try {
            key = typeof FormData !== 'undefined' && body instanceof FormData ? '' : `${method} ${url} ${JSON.stringify(body ?? null)}`;
        } catch {
            key = '';
        }
        if (!key) return send<T>(method, url, body);
        const running = inflight.get(key);
        if (running) return running as Promise<T>;
        const sent = send<T>(method, url, body).finally(() => inflight.delete(key));
        inflight.set(key, sent);
        return sent;
    }

    // The same GET asked for twice at once (two components, a re-render) is sent only once.
    const existing = inflight.get(url);
    if (existing) return existing as Promise<T>;
    const promise = send<T>(method, url, body).finally(() => inflight.delete(url));
    inflight.set(url, promise);
    return promise;
}

export const dashboardKey = (type: 'mine' | 'all') => ['nexora', 'dashboard', type] as const;

export const getDashboard = (type: 'mine' | 'all') =>
    request<DashData>('GET', `/nexora/api/dashboard?type=${type}`);

export const createFolder = (name: string, color = '', icon = '') => request<DashFolder>('POST', '/nexora/api/folders', { name, color, icon });

export const renameFolder = (id: number, name: string, color = '', icon = '') =>
    request<{ id: number; name: string; color: string; icon: string }>('POST', `/nexora/api/folders/${id}/rename`, { name, color, icon });

export const deleteFolder = (id: number) => request<unknown>('POST', `/nexora/api/folders/${id}/delete`);

export const moveServer = (server: string, folder: number | null) =>
    request<unknown>('POST', '/nexora/api/folders/move', { server, folder });


/** Live usage from the panel's client API (the same endpoint the original server list uses). */
export async function getStats(identifier: string): Promise<ServerStats> {
    const data = await request<Record<string, any>>('GET', `/api/client/servers/${identifier}/resources`);
    const attributes = data?.attributes ?? data;
    const resources = attributes?.resources ?? attributes?.utilization ?? {};

    const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

    return {
        state: String(attributes?.current_state ?? attributes?.state ?? 'offline'),
        cpu: num(resources.cpu_absolute),
        memory: num(resources.memory_bytes),
        disk: num(resources.disk_bytes),
        rx: num(resources.network_rx_bytes ?? resources.network?.rx_bytes),
        tx: num(resources.network_tx_bytes ?? resources.network?.tx_bytes),
        uptime: num(resources.uptime),
    };
}

/**
 * 1.8.30 (speed): live usage of many dashboard cards with one request (the panel asks Wings once per node).
 * Cards missing in the answer (node down, older Wings) fall back to getStats().
 */
export async function getStatsBatch(ids: string[]): Promise<Record<string, ServerStats>> {
    const out: Record<string, ServerStats> = {};
    const chunks: string[][] = [];
    for (let i = 0; i < ids.length; i += 100) chunks.push(ids.slice(i, i + 100));
    const answers = await Promise.all(
        chunks.map((chunk) => request<{ stats: Record<string, Partial<ServerStats>> }>('GET', `/nexora/api/stats?ids=${encodeURIComponent(chunk.join(','))}`)),
    );
    const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
    answers.forEach((a) =>
        Object.entries(a?.stats ?? {}).forEach(([id, v]) => {
            out[id] = { state: String(v.state ?? 'offline'), cpu: num(v.cpu), memory: num(v.memory), disk: num(v.disk), rx: num(v.rx), tx: num(v.tx), uptime: num(v.uptime) };
        }),
    );
    return out;
}

export const getServer = (identifier: string) => request<ServerDetails>('GET', `/nexora/api/servers/${identifier}`);

export const sendPower = (identifier: string, signal: PowerSignal) =>
    request<unknown>('POST', `/api/client/servers/${identifier}/power`, { signal });

const socketCache = new Map<string, { at: number; value: { token: string; socket: string } }>();
let socketBlockedUntil = 0;

/**
 * Credentials for the Wings websocket (console, live stats). The console and the stats feed both
 * ask for them, so they are shared for a short time and asked for only once at a time; this
 * alone halves the requests that used to trigger "Too many attempts".
 */
export async function getWebsocket(identifier: string, fresh = false): Promise<{ token: string; socket: string }> {
    const cached = socketCache.get(identifier);
    if (!fresh && cached && Date.now() - cached.at < 45_000) return cached.value;
    if (Date.now() < socketBlockedUntil) throw new Error('Too many requests. Reconnecting shortly.');

    try {
        const data = await request<{ data?: { token: string; socket: string }; token?: string; socket?: string }>(
            'GET',
            `/api/client/servers/${identifier}/websocket`
        );
        const d = data?.data ?? data;
        if (!d?.token || !d?.socket) {
            throw new Error('The panel did not return console credentials.');
        }
        const value = { token: d.token, socket: d.socket };
        socketCache.set(identifier, { at: Date.now(), value });
        return value;
    } catch (e) {
        if (e instanceof Error && /Too many requests/i.test(e.message)) socketBlockedUntil = Date.now() + 15_000;
        throw e;
    }
}

/** Waiting time before reconnecting: grows with failures, with random spread so tabs do not sync up. */
export function backoff(retry: number, base = 1000, max = 30_000): number {
    return Math.min(max, base * 2 ** Math.min(retry, 6)) + Math.random() * 500;
}
