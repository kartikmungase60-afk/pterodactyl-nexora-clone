/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:8283c289d4
 */
import { can } from '@/nexora/dashboard/api';
import { t } from '@/nexora/i18n';
import { getNexoraConfig } from '@/nexora/config';
import { premiumPages } from '@/nexora/premium/runtime';
import type { useServerDetails } from '@/nexora/useServer';
import type { Group } from '@/nexora/sidebar/link';

type ServerData = ReturnType<typeof useServerDetails>['data'];

/**
 * Every page of a server, in groups (Overview, Management, game addons, Configuration, Access).
 * Used by the server menu in the sidebar and by the navigation bar in the server banner
 * (Theme Editor -> Sidebar -> Server Navigation Bar). Pages the user may not open have show: false.
 */
export function serverGroups(serverId: string, server: ServerData): Group[] {
    const base = `/server/${serverId}`;
    const p = server?.permissions;
    // 1.8.40 Storage Hosting: a storage box has no console, startup, schedules or network; the Storage page takes the console's place.
    const storage = server?.storage_page ?? null;
    const groups: Group[] = [
        {
            id: 'overview',
            title: t('nav.overview'),
            items: [
                { id: 'overview', to: `${base}/overview`, icon: 'gauge-high', label: t('nav.overview') },
                ...(storage
                    ? [{ id: 'storage', to: base, icon: 'box-archive', label: storage.title || 'Storage', exact: true }]
                    : [{ id: 'console', to: base, icon: 'terminal', label: t('nav.console'), exact: true }]),
            ],
        },
        {
            id: 'management',
            title: t('nav.management'),
            items: [
                { id: 'files', to: `${base}/files`, icon: 'folder-open', label: t('nav.files'), show: can(p, 'file.*') },
                { id: 'recycle', to: `${base}/recycle-bin`, icon: 'trash-can-arrow-up', label: t('nav.recycle'), show: Boolean(server?.recycle) && can(p, 'file.*') },
                { id: 'databases', to: `${base}/databases`, icon: 'database', label: t('nav.databases'), show: can(p, 'database.*') },
                { id: 'backups', to: `${base}/backups`, icon: 'cloud-arrow-up', label: t('nav.backups'), show: can(p, 'backup.*') },
                { id: 'watchdog', to: `${base}/watchdog`, icon: 'heart-pulse', label: t('nav.watchdog'), show: Boolean(server?.watchdog) },
                { id: 'eggswitch', to: `${base}/egg-switch`, icon: 'right-left', label: t('nav.eggswitch'), show: Boolean(server?.eggswitch) },
                { id: 'transfer', to: `${base}/transfer`, icon: 'cloud-arrow-down', label: t('nav.transfer'), show: Boolean(server?.transfer) },
            ],
        },
        {
            // Minecraft addons that are switched on for this egg (Theme Editor → Addons).
            id: 'minecraft',
            title: t('nav.mcAddons'),
            tag: 'minecraft',
            items: [
                { id: 'software', to: `${base}/software`, icon: 'code-branch', label: t('nav.software'), show: Boolean(server?.software) },
                { id: 'world', to: `${base}/world`, icon: 'earth-europe', label: t('nav.world'), show: Boolean(server?.world) },
                { id: 'mods', to: `${base}/mods`, icon: 'cubes', label: t('nav.mods'), show: Boolean(server?.mods) },
                { id: 'plugins', to: `${base}/plugins`, icon: 'puzzle-piece', label: t('nav.pluginInstaller'), show: Boolean(server?.plugins) },
                { id: 'players', to: `${base}/players`, icon: 'user-group', label: t('nav.players'), show: Boolean(server?.players) },
                { id: 'properties', to: `${base}/properties`, icon: 'screwdriver-wrench', label: t('nav.properties'), show: Boolean(server?.properties) },
                { id: 'map', to: `${base}/map`, icon: 'map-location-dot', label: t('nav.map'), show: Boolean(server?.map) },
            ],
        },
        {
            // Hytale Plugins (Theme Editor → Addons → Hytale Plugins).
            id: 'hytale',
            title: t('nav.hytaleAddons'),
            tag: 'hytale',
            items: [{ id: 'hytale', to: `${base}/hytale`, icon: 'puzzle-piece', label: t('nav.hytale'), show: Boolean(server?.hytale) }],
        },
        {
            // Rust Mods (Theme Editor → Addons → Rust Mods).
            id: 'rust',
            title: t('nav.rustAddons'),
            tag: 'rust',
            items: [
                { id: 'rust', to: `${base}/rust`, icon: 'puzzle-piece', label: t('nav.rust'), show: Boolean(server?.rust) },
                { id: 'rust-wipes', to: `${base}/rust-wipes`, icon: 'broom', label: t('nav.rustWipes'), show: Boolean(server?.rust_wipes) },
                { id: 'rust-players', to: `${base}/rust-players`, icon: 'user-group', label: t('nav.rustPlayers'), show: Boolean(server?.rust_players) },
            ],
        },
        {
            // DayZ Mods (Theme Editor → Addons → DayZ Mods).
            id: 'dayz',
            title: t('nav.dayzAddons'),
            tag: 'dayz',
            items: [{ id: 'dayz', to: `${base}/dayz`, icon: 'cubes', label: t('nav.dayz'), show: Boolean(server?.dayz) }],
        },
        {
            id: 'fivem',
            title: t('nav.fivemAddons'),
            tag: 'fivem',
            items: [{ id: 'artifacts', to: `${base}/artifacts`, icon: 'box-open', label: t('nav.fivem'), show: Boolean(server?.fivem) }],
        },
        {
            id: 'configuration',
            title: t('nav.configuration'),
            items: [
                { id: 'schedules', to: `${base}/schedules`, icon: 'calendar-days', label: t('nav.schedules'), show: can(p, 'schedule.*') },
                { id: 'network', to: `${base}/network`, icon: 'network-wired', label: t('nav.network'), show: can(p, 'allocation.*') },
                { id: 'subdomains', to: `${base}/subdomains`, icon: 'globe', label: t('nav.subdomains'), show: Boolean(server?.subdomains) },
                { id: 'startup', to: `${base}/startup`, icon: 'rocket', label: t('nav.startup'), show: can(p, 'startup.*') },
                { id: 'settings', to: `${base}/settings`, icon: 'sliders', label: t('nav.settings'), show: can(p, ['settings.*', 'file.sftp']) },
            ],
        },
        {
            id: 'access',
            title: t('nav.access'),
            items: [
                { id: 'users', to: `${base}/users`, icon: 'users', label: t('nav.users'), show: can(p, 'user.*') },
                { id: 'activity', to: `${base}/activity`, icon: 'clock-rotate-left', label: t('nav.activity'), show: can(p, 'activity.*') },
            ],
        },
    ];
    // 1.8.41 Premium Addons: their server pages join the group they ask for ("extras" = an own group at the end).
    const extra = premiumPages(server ?? undefined);
    if (extra.length) {
        const extras: Group = { id: 'extras', title: 'Extras', items: [] };
        extra.forEach((pg) => {
            const item = { id: `x-${pg.id}`, to: `${base}/x-${pg.id}`, icon: pg.icon, label: pg.label };
            const target = pg.group && pg.group !== 'extras' ? groups.find((g) => g.id === pg.group) : undefined;
            (target ?? extras).items.push(item);
        });
        if (extras.items.length) groups.push(extras);
    }
    if (storage && getNexoraConfig().storage?.hide !== false) {
        const drop = new Set(['console', 'schedules', 'network', 'startup', 'watchdog', 'eggswitch', 'subdomains']);
        return groups
            .filter((g) => g.id === 'overview' || g.id === 'management' || g.id === 'configuration' || g.id === 'access')
            .map((g) => ({ ...g, items: g.items.filter((i) => !drop.has(i.id ?? '') && !(g.id === 'overview' && i.id === 'overview')) }));
    }
    return groups;
}
