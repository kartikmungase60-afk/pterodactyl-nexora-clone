/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:35436b17bf
 */
import { request } from '@/nexora/dashboard/api';

export type PluginSource = 'modrinth' | 'hangar' | 'spigot' | 'modtale' | 'curseforge';

export const SOURCE_LABEL: Record<PluginSource, string> = {
    modrinth: 'Modrinth',
    hangar: 'Hangar',
    spigot: 'SpigotMC',
    modtale: 'Modtale',
    curseforge: 'CurseForge',
};

export interface PluginItem {
    source: PluginSource;
    id: string;
    slug: string;
    name: string;
    description: string;
    author: string;
    downloads: number;
    icon: string;
    url: string;
    updated: string;
    versions: string[];
    installable: boolean;
    reason: string;
    loaders?: string[];
}

export interface PluginPage {
    items: PluginItem[];
    total: number;
    page: number;
    pages: number;
}

export interface PluginVersion {
    id: string;
    name: string;
    date: string;
    game_versions: string[];
    channel: string;
    file: string;
    size: number;
    url: string;
    external: string;
}

export type InstallerKind = 'plugins' | 'mods' | 'hytale';
/** Mod loader (mods) or, on Hytale servers, the content type (plugin / data / art pack). */
export type ModLoader = '' | 'fabric' | 'forge' | 'neoforge' | 'quilt' | HytaleType;
export type HytaleType = 'plugin' | 'data' | 'art';

export const HYTALE_TYPE_LABEL: Record<HytaleType, string> = {
    plugin: 'Plugins',
    data: 'Data packs',
    art: 'Art packs',
};

export const LOADER_LABEL: Record<Exclude<ModLoader, '' | HytaleType>, string> = {
    fabric: 'Fabric',
    forge: 'Forge',
    neoforge: 'NeoForge',
    quilt: 'Quilt',
};

export interface InstalledPlugin {
    file: string;
    name: string;
    enabled: boolean;
    size: number;
    modified: string;
    source: PluginSource | '';
    project: string;
    version: string;
    icon: string;
    /** Plugin config folder next to the jar (plugins only), when one was found. */
    config: string | null;
}

export interface PluginInfo {
    kind: InstallerKind;
    sources: PluginSource[];
    version: string;
    directory: string;
    loader: ModLoader;
    /** Hytale: content types that can be browsed. */
    types?: HytaleType[];
    can: { read: boolean; install: boolean; update: boolean; delete: boolean; restart: boolean };
    installed: InstalledPlugin[];
    error: string;
}

const base = (server: string, kind: InstallerKind) => `/nexora/api/servers/${encodeURIComponent(server)}/${kind}`;

const query = (params: Record<string, string | number | undefined>) =>
    new URLSearchParams(
        Object.entries(params)
            .filter(([, v]) => v !== undefined && v !== '')
            .map(([k, v]) => [k, String(v)])
    ).toString();

export const pluginInfoKey = (server: string, kind: InstallerKind = 'plugins') => ['nexora', kind, server] as const;

export const getPluginInfo = (server: string, kind: InstallerKind = 'plugins') => request<PluginInfo>('GET', base(server, kind));

export const searchPlugins = (
    server: string,
    kind: InstallerKind,
    p: { source: PluginSource; q: string; version: string; sort: string; page: number; loader?: ModLoader }
) => request<PluginPage>('GET', `${base(server, kind)}/search?${query(p)}`);

export const getPluginVersions = (server: string, kind: InstallerKind, source: PluginSource, project: string, version: string, loader: ModLoader = '') =>
    request<{ versions: PluginVersion[] }>('GET', `${base(server, kind)}/versions?${query({ source, project, version, loader })}`);

export const installPlugin = (
    server: string,
    kind: InstallerKind,
    body: { source: PluginSource; project: string; version_id?: string; game_version?: string; name: string; icon: string; loader?: ModLoader }
) => request<{ installed: boolean; file: string; version: string; updated: boolean }>('POST', `${base(server, kind)}/install`, body);

export const togglePlugin = (server: string, kind: InstallerKind, file: string) =>
    request<{ file: string; enabled: boolean }>('POST', `${base(server, kind)}/toggle`, { file });

export const deletePlugin = (server: string, kind: InstallerKind, file: string, config?: string | null) =>
    request<{ deleted: boolean }>('POST', `${base(server, kind)}/delete`, config ? { file, config } : { file });
