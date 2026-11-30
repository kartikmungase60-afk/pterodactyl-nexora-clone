/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:952e4c8bc4
 */
import { request } from '@/nexora/dashboard/api';

/* Admin → Nodes: node overview, live status and allocation pools. */

export interface PoolUsage {
    total: number;
    used: number;
    free: number;
    missing: number;
}

export interface Pool {
    id: number;
    name: string;
    color: string;
    game: string;
    eggs: number[];
    ports: string;
    ip: string;
    usage: PoolUsage;
}

export interface Meter {
    used: number;
    total: number;
    over: number;
    /** total with overallocation; 0 = unlimited */
    limit: number;
}

export interface AdminNode {
    id: number;
    uuid: string;
    name: string;
    description: string;
    fqdn: string;
    /** SFTP Alias: the address players see for SFTP ('' = the node's FQDN). */
    sftp_alias: string;
    scheme: string;
    public: boolean;
    maintenance: boolean;
    location: { short: string; long: string; country: string; flag?: string };
    memory: Meter;
    disk: Meter;
    cpu: number;
    servers: number;
    suspended: number;
    allocations: { total: number; used: number; ips: number };
    pools: Pool[];
}

export interface PoolEgg {
    id: number;
    name: string;
    group: string;
    kind: string;
}

export interface Game {
    id: string;
    name: string;
    ports: string;
    color: string;
    match: string;
}

export interface NodesData {
    nodes: AdminNode[];
    eggs: PoolEgg[];
    games: Game[];
    settings: { enabled: boolean; enforce: boolean; ready: boolean };
}

export interface NodeStatus {
    online: boolean;
    latency: number;
    version?: string;
    os?: string;
    kernel?: string;
    arch?: string;
    cpus?: number;
    memory?: number;
    error?: string;
}

export interface NodePools {
    node: { id: number; name: string };
    pools: Pool[];
    ips: string[];
    eggs: PoolEgg[];
    games: Game[];
    outside: number;
    settings: { enabled: boolean; enforce: boolean };
}

export interface PoolInput {
    id?: number;
    name: string;
    color: string;
    game: string;
    eggs: number[];
    ports: string;
    ip: string;
}

export const getNodes = () => request<NodesData>('GET', '/nexora/api/admin/nodes');
export const getNodeStatus = (id: number) => request<NodeStatus>('GET', `/nexora/api/admin/nodes/${id}/status`);
export const getNodeSftp = (id: number) => request<{ alias: string; fqdn: string }>('GET', `/nexora/api/admin/nodes/${id}/sftp`);
export const saveNodeSftp = (id: number, alias: string) => request<{ alias: string }>('POST', `/nexora/api/admin/nodes/${id}/sftp`, { alias });
export const getNodePools = (id: number) => request<NodePools>('GET', `/nexora/api/admin/nodes/${id}/pools`);
export const savePool = (node: number, pool: PoolInput) => request<{ id: number; ports: string }>('POST', `/nexora/api/admin/nodes/${node}/pools`, pool);
export const deletePool = (node: number, pool: number) => request<{ deleted: boolean }>('POST', `/nexora/api/admin/nodes/${node}/pools/${pool}/delete`);
export const fillPool = (node: number, pool: number, ip: string, alias: string) =>
    request<{ ports: number }>('POST', `/nexora/api/admin/nodes/${node}/pools/${pool}/fill`, { ip, alias });
export const savePoolSettings = (body: { enabled?: boolean; enforce?: boolean }) => request<{ saved: boolean }>('POST', '/nexora/api/admin/nodes/pools/settings', body);

export const mib = (v: number) => (v >= 1024 * 1024 ? `${(v / 1024 / 1024).toFixed(1)} TiB` : v >= 1024 ? `${(v / 1024).toFixed(v >= 10240 ? 0 : 1)} GiB` : `${v} MiB`);
export const pct = (a: number, b: number) => (b > 0 ? Math.min(100, Math.round((a / b) * 100)) : 0);
export const level = (p: number) => (p >= 90 ? 'high' : p >= 75 ? 'mid' : 'low');
