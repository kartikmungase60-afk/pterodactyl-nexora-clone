/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:d6c3f806e6
 */
import { request } from '@/nexora/dashboard/api';

/*
 * Proxmox VPS & Dedicated (Theme Editor → Addons → Proxmox). Everything goes through the Nexora
 * endpoints: the Proxmox API token stays on the panel.
 */

export type VpsKind = 'vps' | 'dedicated';
export type VpsVirt = 'qemu' | 'lxc' | 'node';
export type VpsStatus = 'provisioning' | 'active' | 'suspended' | 'failed';
export type PowerAction = 'start' | 'shutdown' | 'reboot' | 'stop' | 'reset';

export interface VpsFeatures {
    power: boolean;
    start: boolean;
    reset: boolean;
    snapshots: boolean;
    snapshotLimit: number;
    reinstall: boolean;
    password: boolean;
}

export interface VpsLive {
    state: 'running' | 'stopped';
    cpu: number;
    memory: number;
    memoryMax: number;
    uptime: number;
}

export interface Vps {
    id: string;
    uuid: string;
    name: string;
    description: string;
    kind: VpsKind;
    virt: VpsVirt;
    node: string;
    vmid: number | null;
    os: string;
    osLabel: string;
    hostname: string;
    username: string;
    cores: number;
    /** MiB */
    memory: number;
    /** GiB */
    disk: number;
    /** GB per month, 0 = unmetered */
    bandwidth: number;
    ip: string;
    gateway: string;
    cidr: number | null;
    ip6: string;
    status: VpsStatus;
    step: string;
    progress: number;
    error: string;
    hasPassword: boolean;
    features: VpsFeatures;
    createdAt: string | null;
    suspendedAt: string | null;
    owner: { id: number; username: string; email: string; name: string } | null;
    adminId: number | null;
    /** Only in lists. */
    live?: VpsLive | null;
    /** Proxmox web interface, administrators only. */
    web?: string;
    /** The simulated Demo VPS of the demo account (1.59.0). */
    demo?: boolean;
}

export interface VpsStats {
    state: 'running' | 'stopped' | 'paused' | 'suspended' | 'unavailable';
    cpu: number;
    cores: number;
    memory: number;
    memoryMax: number;
    disk: number;
    diskMax: number;
    /** Cumulative bytes (null on nodes). */
    netin: number | null;
    netout: number | null;
    diskread: number | null;
    diskwrite: number | null;
    /** seconds */
    uptime: number;
    load: number[];
    cpuModel: string;
    kernel: string;
    lock: string;
    agent: boolean;
    /** unix seconds of the answer */
    time: number;
}

export interface RrdPoint {
    t: number;
    cpu: number | null;
    mem: number | null;
    memMax: number | null;
    netin: number | null;
    netout: number | null;
    read: number | null;
    write: number | null;
}

export type Timeframe = 'hour' | 'day' | 'week' | 'month' | 'year';

export interface Snapshot {
    name: string;
    description: string;
    time: string | null;
    ram: boolean;
    parent: string;
}

export interface OsTemplate {
    vmid: number;
    label: string;
    os: string;
}

export interface Credentials {
    username: string;
    password: string;
    ip: string;
    ssh: string;
    windows: boolean;
}

export interface VpsActivity {
    id: number;
    event: string;
    detail: string;
    ip: string;
    user: string;
    at: string | null;
}

const base = (id: string, path = '') => `/nexora/api/proxmox/servers/${encodeURIComponent(id)}${path}`;

export const vpsListKey = (type: 'mine' | 'all') => ['nexora', 'proxmox', 'list', type] as const;
export const getVpsList = (type: 'mine' | 'all' = 'mine') =>
    request<{ servers: Vps[]; admin: boolean; type: 'mine' | 'all' }>('GET', `/nexora/api/proxmox/servers${type === 'all' ? '?type=all' : ''}`);
export const getVps = (id: string) => request<Vps>('GET', base(id));
export const getVpsStatus = (id: string) => request<VpsStats>('GET', base(id, '/status'));
export const getVpsRrd = (id: string, timeframe: Timeframe) => request<RrdPoint[]>('GET', base(id, `/rrd?timeframe=${timeframe}`));
export const vpsPower = (id: string, action: PowerAction) => request<{ ok: true }>('POST', base(id, '/power'), { action });
export const getVpsCredentials = (id: string) => request<Credentials>('GET', base(id, '/credentials'));
export const setVpsPassword = (id: string, password: string) => request<{ ok: true; how: 'agent' | 'cloud-init' | 'reboot' }>('POST', base(id, '/password'), { password });
export const renameVps = (id: string, name: string, description: string) => request<{ ok: true }>('POST', base(id, '/rename'), { name, description });
export const getSnapshots = (id: string) => request<{ snapshots: Snapshot[]; limit: number }>('GET', base(id, '/snapshots'));
export const createSnapshot = (id: string, name: string, description: string) => request<{ ok: true; done: boolean }>('POST', base(id, '/snapshots'), { name, description });
export const snapshotAction = (id: string, name: string, action: 'rollback' | 'delete') =>
    request<{ ok: true; done: boolean }>('POST', base(id, `/snapshots/${encodeURIComponent(name)}/${action}`));
export const getTemplates = (id: string) => request<{ templates: OsTemplate[]; current: number }>('GET', base(id, '/templates'));
export const reinstallVps = (id: string, body: { template: number; password: string; sshkeys: string; confirm: string }) => request<Vps>('POST', base(id, '/reinstall'), body);
export const getVpsActivity = (id: string) => request<VpsActivity[]>('GET', base(id, '/activity'));

/* ------------------------------------------------------------------ admin */

export interface PveNode {
    node: string;
    online: boolean;
    cpu: number;
    cores: number;
    memory: number;
    memoryMax: number;
    disk: number;
    diskMax: number;
    uptime: number;
}

export interface PveGuest {
    vmid: number;
    name: string;
    virt: 'qemu' | 'lxc';
    status: string;
    cores: number;
    memory: number;
    disk: number;
    os: string;
    label?: string;
    listed?: boolean;
    used?: boolean;
}

export interface PveNodeDetails {
    storages: { id: string; type: string; used: number; total: number; vm: boolean; ct: boolean }[];
    bridges: { id: string; cidr: string; comment: string }[];
    templates: PveGuest[];
    guests: PveGuest[];
    nodeUsed: boolean;
}

export interface PveOptions {
    nodes: PveNode[];
    nextId: number;
    defaults: { node: string; storage: string; bridge: string; nameservers: string };
    web: string;
}

export interface PanelUser {
    id: number;
    username: string;
    email: string;
    name: string;
    admin: boolean;
}

export interface CreateVpsBody {
    mode: 'clone' | 'link' | 'node';
    kind: VpsKind;
    name: string;
    description: string;
    owner: number;
    node: string;
    template?: number;
    vmid?: number | null;
    virt?: 'qemu' | 'lxc';
    cores?: number;
    memory?: number;
    disk?: number;
    bandwidth?: number;
    hostname?: string;
    username?: string;
    password?: string;
    sshkeys?: string;
    storage?: string;
    bridge?: string;
    ip?: string;
    cidr?: number;
    gateway?: string;
    ip6?: string;
    start?: boolean;
}

const admin = (path: string) => `/nexora/api/admin/proxmox${path}`;
export const getPveOptions = () => request<PveOptions>('GET', admin('/options'));
export const getPveNode = (node: string) => request<PveNodeDetails>('GET', admin(`/nodes/${encodeURIComponent(node)}`));
export const searchUsers = (q: string) => request<PanelUser[]>('GET', admin(`/users?q=${encodeURIComponent(q)}`));
export const getAdminVps = () => request<{ servers: Vps[]; web: string }>('GET', admin('/servers'));
export const createVps = (body: CreateVpsBody) => request<{ server: Vps; password: string | null; generated: boolean }>('POST', admin('/servers'), body);
export const adminVpsAction = (id: number, action: 'suspend' | 'unsuspend' | 'retry' | 'delete', destroy = false) =>
    request<Vps | { deleted: true }>('POST', admin(`/servers/${id}/${action}`), { destroy });
