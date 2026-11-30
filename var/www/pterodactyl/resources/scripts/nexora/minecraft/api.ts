/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:f7d110c768
 */
import { request, xsrfToken } from '@/nexora/dashboard/api';

export interface McItem {
    id: string;
    count: number;
    name: string;
    enchantments: { id: string; level: number }[];
    damage: number;
}

export interface McPlayer {
    uuid: string;
    name: string;
    online: boolean;
    op: number;
    banned: { reason: string; source: string; created: string; expires: string } | null;
    whitelisted: boolean;
    last_played: string;
    has_data: boolean;
    /** 1.8.31: last IP address (logs / Nexora Bridge), '' when hidden or unknown */
    ip?: string;
    client?: McClient | null;
    /** 1.8.31: live position (Nexora Bridge) */
    live?: { world: string; env: string; pos: number[]; ping: number } | null;
}

export interface McClient {
    name: string;
    /** lunar, badlion, feather, labymod, forge, neoforge, fabric, quilt, optifine, vanilla, bedrock, other, unknown */
    key: string;
    detail: string;
}

export interface McBridge {
    installed: boolean;
    running: boolean;
    age: number | null;
    software: string;
    possible?: boolean;
}

export interface McPing {
    online: number;
    max: number;
    sample: { name: string; id: string }[];
    version: string;
    motd: string;
    latency: number;
}

export interface PlayersData {
    server: McPing | null;
    players: McPlayer[];
    ip_bans: { ip: string; reason: string; created: string; expires: string }[];
    whitelist_enabled: boolean;
    online_mode: boolean;
    level: string;
    bridge?: McBridge;
    can: { actions: boolean; ips?: boolean; chunks?: boolean; bridge?: boolean };
}

/* 1.8.31: connection (IP addresses, client) and the chunk map */

export interface McConnection {
    ips: { ip: string; first: number; last: number; joins: number; proxy: boolean }[];
    alts: { key: string; uuid: string; name: string; shared: string[]; last: number }[];
    client: McClient | null;
    brand: string;
    channels: string[];
    version: string;
    ping: number | null;
    joined: number | null;
    live: { world: string; env: string; pos: number[]; yaw: number } | null;
    last_login: { time: number; world: string; pos: number[] } | null;
    bridge: McBridge;
}

export interface McChunk {
    x: number;
    z: number;
    /** ok, partial, missing, empty, error, lz4, external */
    s: string;
    /** 16 x 16 RGB, base64 */
    c?: string;
    /** seconds players spent in the chunk */
    i?: number;
    /** build score */
    b?: number;
    y?: number | null;
    t?: Record<string, number>;
}

export interface McMarker {
    uuid: string;
    name: string;
    x: number;
    y: number;
    z: number;
    yaw: number;
    dimension: string;
    world?: string | null;
    source?: 'live' | 'saved';
}

export interface McChunkMap {
    center: { x: number; z: number; bx: number; bz: number };
    radius: number;
    dimension: string;
    folder: string;
    format: string;
    chunks: McChunk[];
    builds: { x: number; z: number; score: number; minutes: number; kind: 'base' | 'structure'; blocks: Record<string, number>; y: number | null; distance: number }[];
    player: McMarker;
    players: McMarker[];
    respawn: { pos: number[]; dimension: string } | null;
    death: { pos: number[]; dimension: string } | null;
}

export interface PlayerStats {
    play_time: number;
    player_kills: number;
    deaths: number;
    mob_kills: number;
    jumps: number;
    damage_dealt: number;
    damage_taken: number;
    travel: { label: string; blocks: number }[];
    mined: { total: number; top: { id: string; count: number }[] };
    killed: { total: number; top: { id: string; count: number }[] };
    crafted: { total: number; top: { id: string; count: number }[] };
}

export interface PlayerDetails {
    uuid: string;
    stats?: PlayerStats | null;
    xp_total?: number;
    respawn?: { pos: number[]; dimension: string } | null;
    last_death?: { pos: number[]; dimension: string } | null;
    health: number;
    food: number;
    saturation: number;
    xp_level: number;
    xp_progress: number;
    gamemode: string;
    position: number[];
    dimension: string;
    selected_slot: number;
    score: number;
    inventory: Record<string, McItem>;
    armor: Record<string, McItem>;
    offhand: McItem | null;
    ender: Record<string, McItem>;
}

export interface PropertiesData {
    exists: boolean;
    values: Record<string, string>;
    locked: string[];
    can: { save: boolean; restart: boolean; cracked: boolean; raw: boolean };
}

const base = (id: string) => `/nexora/api/servers/${encodeURIComponent(id)}/minecraft`;

export const getPlayers = (id: string) => request<PlayersData>('GET', `${base(id)}/players`);
export const getPlayer = (id: string, uuid: string) => request<PlayerDetails>('GET', `${base(id)}/players/${uuid}`);
export const playerAction = (
    id: string,
    body: { action: string; player?: string; ip?: string; reason?: string; value?: string; x?: number; y?: number; z?: number; dimension?: string }
) => request<{ sent: string }>('POST', `${base(id)}/players/action`, body);
export const getConnection = (id: string, key: string) => request<McConnection>('GET', `${base(id)}/players/${encodeURIComponent(key)}/connection`);
export const getChunks = (id: string, uuid: string, q: { radius?: number; x?: number; z?: number; dimension?: string } = {}) => {
    const params = new URLSearchParams();
    Object.entries(q).forEach(([k, v]) => v !== undefined && v !== '' && params.set(k, String(v)));
    const qs = params.toString();
    return request<McChunkMap>('GET', `${base(id)}/players/${uuid}/chunks${qs ? `?${qs}` : ''}`);
};
export const installBridge = (id: string) => request<{ installed: boolean; restart: boolean }>('POST', `${base(id)}/players/bridge`);
export const deletePlayerData = (id: string, uuid: string) => request<{ deleted: boolean }>('POST', `${base(id)}/players/${uuid}/delete`);
export const getProperties = (id: string) => request<PropertiesData>('GET', `${base(id)}/properties`);
export const saveProperties = (id: string, values: Record<string, string>) =>
    request<{ saved: number }>('POST', `${base(id)}/properties`, { values });

/* ---------------------------------------------------------------- MOTD Creator */

export interface MotdData {
    exists: boolean;
    motd: string;
    max_players: number;
    icon: string;
    online: McPing | null;
    can: { save: boolean; icon: boolean; hex: boolean; restart: boolean };
}

export const getMotd = (id: string) => request<MotdData>('GET', `${base(id)}/motd`);
export const saveMotd = (id: string, motd: string) => request<{ saved: boolean }>('POST', `${base(id)}/motd`, { motd });
export const deleteIcon = (id: string) => request<{ icon: string }>('POST', `${base(id)}/icon/delete`);

export async function uploadIcon(id: string, file: File): Promise<{ icon: string }> {
    const body = new FormData();
    body.append('icon', file);
    const response = await fetch(`${base(id)}/icon`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-XSRF-TOKEN': xsrfToken() },
        body,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(data?.errors?.icon?.[0] || data?.message || `Upload failed (${response.status})`);
    }
    return data as { icon: string };
}

/* ------------------------------------------------------------------ Map Viewer */

export interface MapData {
    plugin: { name: string; port: number; config: string } | null;
    allocated: boolean;
    ports: number[];
    auto_url: string;
    custom_url: string;
    url: string;
    can: { custom: boolean };
}

export const getMap = (id: string) => request<MapData>('GET', `${base(id)}/map`);
export const saveMapUrl = (id: string, url: string) => request<{ url: string }>('POST', `${base(id)}/map`, { url });
