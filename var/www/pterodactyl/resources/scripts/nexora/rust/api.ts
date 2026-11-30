/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:058146402c
 */
import { request } from '@/nexora/dashboard/api';

/* Rust Mods addon (Theme Editor → Addons → Rust Mods): uMod plugins, framework and wipes. */

export type Framework = 'vanilla' | 'oxide' | 'carbon';
export type WipeType = 'map' | 'blueprints' | 'full';

export interface RustPlugin {
    name: string;
    file: string;
    size: number;
    modified: string;
    enabled: boolean;
}

export interface RustOverview {
    framework: {
        installed: Framework;
        variable: { name: string; value: string; options: Framework[] } | null;
        plugins: string;
        config: string;
    };
    installed: RustPlugin[];
    error: string;
    wipe: {
        enabled: boolean;
        identity: string;
        saves: { counts?: Record<WipeType, number>; bytes?: Record<WipeType, number>; map?: string; map_modified?: string } | [];
        seed: string | null;
        size: string | null;
    };
    state: string;
    can: { read: boolean; install: boolean; update: boolean; delete: boolean; console: boolean; framework: boolean; wipe: boolean; restart: boolean };
}

export interface PluginVersion {
    title: string;
    author: string;
    version: string;
    latest: string | null;
    umod: boolean;
    url: string;
    icon: string;
    update: boolean;
}

export interface UmodItem {
    name: string;
    title: string;
    description: string;
    author: string;
    version: string;
    updated: string;
    downloads: number;
    downloads_short: string;
    icon: string;
    url: string;
    tags: string[];
    installable: boolean;
}

export interface UmodPage {
    items: UmodItem[];
    page: number;
    pages: number;
    total: number;
}

export type UmodSort = 'downloads' | 'updated' | 'newest' | 'watchers' | 'title';

const base = (id: string) => `/nexora/api/servers/${encodeURIComponent(id)}/rust`;

export const getRust = (id: string) => request<RustOverview>('GET', base(id));
export const getRustUpdates = (id: string) => request<{ plugins: Record<string, PluginVersion> }>('GET', `${base(id)}/updates`);
export const searchUmod = (id: string, q: string, sort: UmodSort, page: number) =>
    request<UmodPage>('GET', `${base(id)}/search?${new URLSearchParams({ q, sort, page: String(page) }).toString()}`);
export const installPlugin = (id: string, name: string) => request<{ installed: string; version: string; title: string }>('POST', `${base(id)}/install`, { name });
export const togglePlugin = (id: string, file: string, enable: boolean) => request<{ file: string }>('POST', `${base(id)}/toggle`, { file, enable });
export const deletePlugin = (id: string, file: string, config: boolean) => request<{ deleted: string }>('POST', `${base(id)}/delete`, { file, config });
export const reloadPlugin = (id: string, name: string) => request<{ sent: string }>('POST', `${base(id)}/reload`, { name });
export const setFramework = (id: string, framework: Framework, restart: boolean) =>
    request<{ framework: Framework; restarted: boolean }>('POST', `${base(id)}/framework`, { framework, restart });
export const getRustState = (id: string) => request<{ state: string }>('GET', `${base(id)}/state`);
export const stopForWipe = (id: string) => request<{ stopping: boolean }>('POST', `${base(id)}/stop`);
export const wipeServer = (id: string, body: { type: WipeType; seed: 'keep' | 'random' | 'custom'; seed_value?: string; start: boolean }) =>
    request<{ running?: boolean; state?: string; wiped?: WipeType; removed?: string[]; seed?: string | null; started?: boolean }>('POST', `${base(id)}/wipe`, body);

export const FRAMEWORKS: Record<Framework, { label: string; text: string; icon: string }> = {
    vanilla: { label: 'Vanilla', text: 'The plain game, no plugins. Best for official-like servers.', icon: 'leaf' },
    oxide: { label: 'Oxide (uMod)', text: 'The classic plugin framework. Every uMod plugin works.', icon: 'puzzle-piece' },
    carbon: { label: 'Carbon', text: 'Fast modern framework, runs uMod plugins too. Fewer lag spikes.', icon: 'bolt' },
};

/* Rust Wipes addon (Theme Editor → Addons → Rust Wipes): wipe now + wipe schedules. */

export type WipeFrequency = 'daily' | 'weekly' | 'biweekly' | 'monthly';
export type SeedMode = 'keep' | 'random' | 'custom';

export interface WipeSchedule {
    id: number;
    name: string;
    type: WipeType;
    frequency: WipeFrequency;
    weekday: number;
    hour: number;
    minute: number;
    timezone: string;
    seed_mode: SeedMode;
    seed_value: string;
    warn: string;
    message: string;
    start_after: boolean;
    enabled: boolean;
    next_run_at: string | null;
    last_run_at: string | null;
    last_status: 'ok' | 'failed' | 'skipped' | null;
    last_message: string | null;
    phase: 'idle' | 'stopping' | 'killing' | 'wiping';
    upcoming: string[];
}

export interface WipeInfo {
    wipe: RustOverview['wipe'];
    state: string;
    can: { wipe: boolean; schedule: boolean; read: boolean };
    schedules_enabled: boolean;
    schedules: WipeSchedule[];
    max: number;
    timezone: string;
}

export type WipeScheduleInput = Omit<WipeSchedule, 'id' | 'next_run_at' | 'last_run_at' | 'last_status' | 'last_message' | 'phase' | 'upcoming'> & { id?: number };

export const getWipes = (id: string) => request<WipeInfo>('GET', `${base(id)}/wipes`);
export const saveWipeSchedule = (id: string, body: WipeScheduleInput) => request<WipeSchedule>('POST', `${base(id)}/wipes`, body);
export const toggleWipeSchedule = (id: string, schedule: number, enabled: boolean) => request<WipeSchedule>('POST', `${base(id)}/wipes/${schedule}/toggle`, { enabled });
export const skipWipeSchedule = (id: string, schedule: number) => request<WipeSchedule>('POST', `${base(id)}/wipes/${schedule}/skip`);
export const deleteWipeSchedule = (id: string, schedule: number) => request<{ deleted: number }>('POST', `${base(id)}/wipes/${schedule}/delete`);

/* Rust Players addon (Theme Editor → Addons → Rust Players): players, inventories, moderation (NexoraBridge plugin). */

export type InvContainer = 'main' | 'belt' | 'wear';

export interface RustTeam {
    id: string;
    members: { id: string; name: string; online: boolean; leader: boolean }[];
}

export interface RustPlayer {
    id: string;
    name: string;
    online: boolean;
    sleeping: boolean;
    dead: boolean;
    wounded: boolean;
    admin: boolean;
    health: number;
    max_health: number;
    ping: number;
    ip: string;
    connected: number;
    position: [number, number, number];
    grid: string;
    god: boolean;
    frozen: boolean;
    team: RustTeam | null;
    scrap: number;
    calories?: number;
    max_calories?: number;
    hydration?: number;
    max_hydration?: number;
    radiation?: number;
    temperature?: number;
    bleeding?: number;
}

export interface RustItem {
    slot: number;
    shortname: string;
    name: string;
    amount: number;
    condition: number;
    skin: string;
    blueprint: string | null;
    contents: number;
}

export interface RustPlayerDetail extends RustPlayer {
    time: string;
    inventory: Record<InvContainer, { capacity: number; items: RustItem[] }>;
    bags: { name: string; kind: 'bag' | 'bed' | 'towel'; grid: string; position: [number, number, number] }[];
    cupboards: { grid: string; position: [number, number, number]; authorized: number; owner: boolean; protected_minutes: number }[];
    blueprints: { shortname: string; name: string }[];
    notes: { id: number; author: string; text: string; created_at: string }[];
}

export interface PlayersCan {
    console: boolean;
    actions: boolean;
    ip: boolean;
    notes: boolean;
    bridge: boolean;
}

export interface PlayersList {
    state: string;
    framework: Framework;
    status: 'ok' | 'vanilla' | 'no_bridge' | 'offline' | 'no_console' | 'no_answer';
    message: string;
    bridge: { installed: boolean; version: string; latest: string; outdated: boolean; can_install: boolean; just_installed?: boolean; running_version?: string };
    can: PlayersCan;
    players: RustPlayer[];
    world?: number;
    time?: string;
}

export interface ItemDef {
    shortname: string;
    name: string;
    category: string;
    stack: number;
}

export type PlayerAction =
    | { action: 'kick' | 'ban'; reason?: string; name?: string }
    | { action: 'unban' | 'heal' | 'feed' | 'resurrect' | 'kill' }
    | { action: 'god' | 'freeze'; on: boolean }
    | { action: 'give'; shortname: string; amount: number; container: InvContainer | 'auto'; slot: number }
    | { action: 'amount'; container: InvContainer; slot: number; amount: number }
    | { action: 'remove'; container: InvContainer; slot: number }
    | { action: 'clear'; container: InvContainer | 'all' };

const pbase = (id: string) => `${base(id)}/players`;

export const getPlayers = (id: string) => request<PlayersList>('GET', pbase(id));
export const getPlayer = (id: string, steam: string) => request<{ player: RustPlayerDetail; can: PlayersCan; icons: boolean }>('GET', `${pbase(id)}/${steam}`);
export const getItemDefs = (id: string) => request<{ items: ItemDef[] }>('GET', `${pbase(id)}/items`);
export const installBridge = (id: string) => request<{ bridge: PlayersList['bridge'] }>('POST', `${pbase(id)}/bridge`);
export const playerAction = (id: string, steam: string, body: PlayerAction) => request<{ ok: boolean; message: string }>('POST', `${pbase(id)}/${steam}/action`, body);
export const addPlayerNote = (id: string, steam: string, text: string) => request<{ notes: RustPlayerDetail['notes'] }>('POST', `${pbase(id)}/${steam}/notes`, { text });
export const deletePlayerNote = (id: string, steam: string, note: number) => request<{ notes: RustPlayerDetail['notes'] }>('POST', `${pbase(id)}/${steam}/notes/${note}/delete`);

/** Item picture (rustlabs.com, by short name). */
export const itemIcon = (shortname: string) => `https://rustlabs.com/img/items180/${encodeURIComponent(shortname)}.png`;
