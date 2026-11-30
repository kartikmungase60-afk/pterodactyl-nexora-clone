/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:f8ced180aa
 */
import { premiumGlobalPages, usePremiumVersion } from '@/nexora/premium/runtime';
import { queueNotice } from '@/nexora/notice';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useLocation, useNavigate } from '@tanstack/react-router';
import { useCurrentUser } from '@/api/account/queries';
import { useLogout } from '@/api/auth/queries';
import Avatar, { useMe } from '@/components/Avatar';
import SpinnerOverlay from '@/components/elements/SpinnerOverlay';
import Fa from '@/nexora/Fa';
import NexoraLogo from '@/nexora/NexoraLogo';
import Credits from '@/nexora/Credits';
import { useVpsList, vpsTitle } from '@/nexora/proxmox/VpsCards';
import { canRole, getNexoraConfig, isPanelStaff, serverMenuInSidebar, staffCanOpen } from '@/nexora/config';
import { useServerDetails, useServerId } from '@/nexora/useServer';
import { t, useLang } from '@/nexora/i18n';
import { getAreaNav } from '@/router/nav';
import AdSlot from '@/nexora/AdSlot';
import { SbLink, TagBadge, customItems } from '@/nexora/sidebar/link';
import type { Group, Item } from '@/nexora/sidebar/link';
import ServerMenu, { ServerBox } from '@/nexora/sidebar/ServerMenu';
import { serverGroups } from '@/nexora/sidebar/serverGroups';




/** Collapsed ("icons only") sidebar; the attribute is set before render by the theme head. */
function useMini(): [boolean, () => void] {
    const read = () => typeof document !== 'undefined' && document.documentElement.hasAttribute('data-nx-sb-mini');
    const [mini, setMini] = useState(read);
    const toggle = () => {
        const next = !read();
        if (next) document.documentElement.setAttribute('data-nx-sb-mini', '');
        else document.documentElement.removeAttribute('data-nx-sb-mini');
        try {
            localStorage.setItem('nexora:sb-mini', next ? '1' : '0');
        } catch {
            // not remembered
        }
        setMini(next);
    };
    return [mini, toggle];
}



/* ---------------------------------------------------------------- admin menu */

const ADMIN_ICONS: Record<string, string> = {
    '': 'gauge-high', activity: 'clock-rotate-left', settings: 'gear', users: 'users', locations: 'location-dot', nodes: 'network-wired',
    servers: 'server', databases: 'database', mounts: 'folder-tree', eggs: 'egg', tags: 'tags', extensions: 'puzzle-piece', api: 'key',
};
const ADMIN_FALLBACK: [string, string][] = [
    ['', 'Overview'], ['settings', 'Settings'], ['users', 'Users'], ['locations', 'Locations'], ['nodes', 'Nodes'], ['servers', 'Servers'],
    ['databases', 'Database Hosts'], ['mounts', 'Mounts'], ['eggs', 'Eggs'], ['api', 'API Keys'],
];

/** Which section of the admin menu every page belongs to (panel pages by their URL segment). 1.8.33: regrouped. */
const ADMIN_SECTION_OF: Record<string, string> = {
    '': 'general', activity: 'general', settings: 'general', api: 'general',
    users: 'people',
    servers: 'servers', vps: 'servers', databases: 'servers', mounts: 'servers',
    locations: 'infra', nodes: 'infra',
    eggs: 'games', tags: 'games',
    extensions: 'appearance',
};

/** Order and titles of the sections. Pages the panel adds later land in "More". */
const ADMIN_SECTIONS: { id: string; title: string }[] = [
    { id: 'general', title: 'Overview & Settings' },
    { id: 'people', title: 'Users & Access' },
    { id: 'servers', title: 'Servers' },
    { id: 'infra', title: 'Nodes & Locations' },
    { id: 'games', title: 'Games & Eggs' },
    { id: 'comms', title: 'Communication' },
    { id: 'business', title: 'Billing & Website' },
    { id: 'appearance', title: 'Appearance & Extensions' },
    { id: 'more', title: 'More' },
];

interface AdminSection {
    id: string;
    title: string;
    items: Item[];
}

/**
 * Every page of the admin area (the panel's own admin menu) plus the Nexora addons, sorted into sections.
 * 1.8.28: staff (an own role with admin area permissions) only get the panel pages their role opens.
 */
function adminSections(staff = false): AdminSection[] {
    let entries: { segment: string; label: string; exact?: boolean }[] = [];
    try {
        entries = getAreaNav('admin');
    } catch {
        entries = [];
    }
    if (!entries.length) entries = ADMIN_FALLBACK.map(([segment, label]) => ({ segment, label, exact: segment === '' }));

    const buckets: Record<string, Item[]> = {};
    const put = (section: string, item: Item) => {
        (buckets[section] ??= []).push(item);
    };

    // The panel's own pages.
    for (const e of entries) {
        const key = e.segment.split('/')[0];
        if (staff && !staffCanOpen(e.segment)) continue;
        put(ADMIN_SECTION_OF[key] ?? 'more', {
            to: `/panel${e.segment ? `/${e.segment}` : ''}`,
            icon: ADMIN_ICONS[key] ?? 'cube',
            label: e.label,
            exact: e.exact ?? e.segment === '',
        });
    }

    const cfg = getNexoraConfig();
    if (staff) {
        // The Nexora tools of this menu are for root administrators (the support queue has its own menu item).
        return ADMIN_SECTIONS.map((s) => ({ ...s, items: buckets[s.id] ?? [] })).filter((s) => s.items.length > 0);
    }
    // Users & Access
    put('people', { to: '/?roles=admin', icon: 'user-tag', label: 'Roles' });
    // Communication: e-mails, support and the community (each addon only while it is switched on).
    put('comms', { to: '/?mails=admin', icon: 'envelope', label: 'Mail Templates' });
    if (cfg.tickets) put('comms', { to: '/?tickets=1&scope=all', icon: 'life-ring', label: 'Tickets' });
    if (cfg.forum) put('comms', { to: '/?forum=admin', icon: 'comments', label: 'Forum' });
    // Billing & Website
    if (cfg.billingModule) put('business', { to: '/?billing=admin', icon: 'cash-register', label: 'Billing Module' });
    if (cfg.website) put('business', { to: '/?website=admin', icon: 'globe', label: 'Manage Website' });
    if (cfg.website) put('business', { to: cfg.routes?.home ?? '/home', icon: 'arrow-up-right-from-square', label: 'Open Website', external: true });
    // Appearance
    put('appearance', { to: '/nexora/editor', icon: 'palette', label: 'Theme Editor', external: true });

    return ADMIN_SECTIONS.map((s) => ({ ...s, items: buckets[s.id] ?? [] })).filter((s) => s.items.length > 0);
}

function AdminGroup({ staff = false }: { staff?: boolean }) {
    const { pathname } = useLocation();
    const inAdmin = pathname.startsWith('/panel');
    const [open, setOpen] = useState<boolean>(() => {
        if (inAdmin) return true;
        try {
            const v = localStorage.getItem('nexora:sb-admin');
            if (v === '0' || v === '1') return v === '1';
        } catch {
            // ignore
        }
        return true;
    });
    // Opening an admin page opens the section once; the arrow still closes it afterwards.
    useEffect(() => {
        if (inAdmin) setOpen(true);
    }, [inAdmin]);
    const toggle = () => {
        setOpen((current) => {
            const next = !current;
            try {
                localStorage.setItem('nexora:sb-admin', next ? '1' : '0');
            } catch {
                // ignore
            }
            return next;
        });
    };
    return (
        <div className={'nx-sb-group nx-sb-admin'} data-open={open || undefined}>
            <button type={'button'} className={'nx-sb-title nx-sb-admin-title'} onClick={toggle} aria-expanded={open}>
                <Fa icon={'shield-halved'} className={'nx-sb-admin-icon'} />
                {staff ? 'Staff' : 'Admin Only'}
                <Fa icon={'chevron-down'} className={'nx-sb-admin-caret'} />
            </button>
            <div className={'nx-sb-admin-list'}>
                <div>
                    {adminSections(staff).map((section) => (
                        <div key={section.id} className={'nx-sb-admin-section'}>
                            <p className={'nx-sb-admin-sub'}>{section.title}</p>
                            {section.items.map((item) => (
                                <SbLink key={item.to} item={item} />
                            ))}
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}

function Nav({ groups, admin, staff }: { groups: Group[]; admin?: boolean; staff?: boolean }) {
    return (
        <nav className={'nx-sb-nav'} aria-label={'Navigation'}>
            {groups.map((group) => {
                const items = group.items.filter((i) => i.show !== false);
                if (!items.length) return null;
                return (
                    <div key={group.title} className={'nx-sb-group'}>
                        <p className={'nx-sb-title'} data-tag={group.tag}>
                            <TagBadge tag={group.tag} />
                            {group.title}
                        </p>
                        {items.map((item) => (
                            <SbLink key={item.to + item.label} item={item} />
                        ))}
                    </div>
                );
            })}
            {admin && <AdminGroup staff={staff} />}
        </nav>
    );
}

function useGroups(serverId: string | null): Group[] {
    useLang();
    usePremiumVersion();
    const config = getNexoraConfig();
    const inServerMenu = serverMenuInSidebar(config);
    const { data: server } = useServerDetails(inServerMenu ? serverId : null);
    // Proxmox VPS & Dedicated: the menu item only for users who own a machine.
    const { data: vps } = useVpsList('mine', false);
    const custom = customItems();
    const linksPlace = config.sidebarLinks?.place ?? 'group';
    const linksTitle = config.sidebarLinks?.title || 'Links';
    // 1.8.43 Premium Addons: their own pages (/?x=<id>); admin pages only for administrators.
    const isAdmin = Boolean(useCurrentUser()?.rootAdmin);
    const addonPages = premiumGlobalPages(isAdmin).filter((p) => p.menu !== false);

    if (serverId && inServerMenu) {
        const serverGroupList = serverGroups(serverId, server);
        return config.sidebarLinks?.server && linksPlace !== 'bottom' && custom.length
            ? [...serverGroupList, { id: 'links', title: linksTitle, items: custom.map((c, i) => ({ ...c, id: `link-${i}` })) }]
            : serverGroupList;
    }

    return [
        {
            title: t('nav.navigation'),
            items: [
                { to: '/', icon: 'house', label: t('nav.dashboard'), exact: true },
                { to: config.routes?.home ?? '/home', icon: 'globe', label: 'Website', external: true, show: Boolean(config.website) },
                { to: '/?vps=list', icon: 'cloud', label: vpsTitle(), show: Boolean(config.proxmox?.sidebar) && (vps?.servers.length ?? 0) > 0 },
                { to: '/?free=1', icon: 'gift', label: config.freeServers?.title || 'Free Servers', show: Boolean(config.freeServers) && config.freeServers?.sidebar !== false && canRole('free.claim') },
                { to: '/?forum=1', icon: 'comments', label: config.forum?.title || 'Forum', show: Boolean(config.forum) && config.forum?.sidebar !== false },
                {
                    to: config.discord.link,
                    icon: 'discord',
                    brand: true,
                    label: 'Discord',
                    external: true,
                    show: config.discord.show,
                },
                ...(linksPlace === 'navigation' ? custom : []),
                ...addonPages.filter((p) => !p.admin).map((p) => ({ to: `/?x=${p.id}`, icon: p.icon, label: p.label })),
            ],
        },
        ...(config.billingModule
            ? [
                  {
                      // Billing Module (Theme Editor → Addons → Billing Module).
                      title: config.billingModule.title || 'Billing',
                      items: [
                          { to: '/?billing=dashboard', icon: 'user-gear', label: 'Client Area' },
                          { to: '/?billing=games', icon: 'gamepad', label: 'Games' },
                          { to: '/?billing=plans', icon: 'layer-group', label: 'My Plans' },
                          { to: '/?billing=invoices', icon: 'file-invoice-dollar', label: 'Invoices' },
                      ],
                  },
              ]
            : []),
        ...(linksPlace === 'group' && custom.length ? [{ title: linksTitle, items: custom }] : []),
        {
            title: t('nav.account'),
            items: [
                { to: '/account', icon: 'circle-user', label: t('nav.overview'), exact: true },
                { to: '/account/api', icon: 'key', label: t('nav.api') },
                { to: '/account/ssh', icon: 'terminal', label: t('nav.ssh') },
                { to: '/account/activity', icon: 'clock-rotate-left', label: t('nav.activity') },
                { to: '/?tickets=1', icon: 'life-ring', label: 'Tickets', show: Boolean(config.tickets) && (canRole('tickets.create') || canRole('tickets.staff')) },
                // 1.8.22: the support team (Admin -> Roles -> Support Team) without admin rights gets every ticket here.
                { to: '/?tickets=1&scope=all', icon: 'headset', label: 'Support Queue', show: Boolean(config.tickets) && config.role?.system !== 'admin' && Boolean(config.role?.permissions.includes('tickets.staff')) },
                // 1.68.0: Billing Module -> Referrals.
                { to: '/?billing=referrals', icon: 'user-plus', label: 'Referrals', show: Boolean(config.billingModule?.referrals) },
                ...addonPages.filter((p) => p.admin).map((p) => ({ to: `/?x=${p.id}`, icon: p.icon, label: p.label })),
            ],
        },
    ];
}

export default function NexoraSidebar() {
    const [open, setOpen] = useState(false);
    const { pathname } = useLocation();
    const user = useCurrentUser();
    const logout = useLogout();
    const config = getNexoraConfig();
    const serverId = useServerId();
    // Theme Editor -> Sidebar -> Server Navigation Bar "Only the banner bar": the sidebar keeps the main menu inside servers.
    const inServer = Boolean(serverId && serverMenuInSidebar(config));
    const groups = useGroups(serverId);
    const navigate = useNavigate();
    const me = useMe();
    const fullName = [me?.first, me?.last].map((v) => (v || '').trim()).filter(Boolean).join(' ');
    const bottomLinks =
        config.sidebarLinks?.place === 'bottom' && (!inServer || config.sidebarLinks.server) ? customItems() : [];

    useEffect(() => setOpen(false), [pathname]);
    const collapse = config.sidebarCollapse ?? 'expanded';
    const [mini, toggleMini] = useMini();

    const home = (children: ReactNode, className: string, title?: string) => (
        <a
            href={'/'}
            className={className}
            title={title}
            onClick={(e) => {
                if (e.button !== 0 || e.metaKey || e.ctrlKey) return;
                e.preventDefault();
                navigate({ to: '/' as never });
            }}
        >
            {children}
        </a>
    );

    return (
        <>
            <SpinnerOverlay visible={logout.isPending} />
            <div className={'nx-sb-mobilebar'}>
                <button type={'button'} aria-label={'Open menu'} onClick={() => setOpen(true)} className={'nx-sb-btn'}>
                    <Fa icon={'bars'} />
                </button>
                {home(<NexoraLogo />, 'nx-sb-brand')}
            </div>
            {open && <div className={'nx-sb-backdrop'} onClick={() => setOpen(false)} aria-hidden />}

            <aside className={'nx-sb'} data-open={open || undefined} data-mode={inServer ? 'server' : 'main'}>
                <div className={'nx-sb-top'}>
                    {home(<NexoraLogo />, 'nx-sb-brand', 'All servers')}
                    {inServer && home(<Fa icon={'arrow-left'} />, 'nx-sb-btn nx-sb-back', t('nav.back'))}
                    {(collapse === 'expanded' || collapse === 'collapsed') && (
                        <button
                            type={'button'}
                            className={'nx-sb-btn nx-sb-collapse'}
                            onClick={toggleMini}
                            title={mini ? 'Expand sidebar' : 'Collapse sidebar'}
                            aria-label={mini ? 'Expand sidebar' : 'Collapse sidebar'}
                            aria-pressed={mini}
                        >
                            <Fa icon={mini ? 'angles-right' : 'angles-left'} />
                        </button>
                    )}
                </div>

                {inServer && serverId && <ServerBox id={serverId} onHome={() => navigate({ to: '/' as never })} />}

                {inServer && serverId ? (
                    <ServerMenu
                        key={serverId}
                        id={serverId}
                        groups={groups}
                        admin={(Boolean(user.rootAdmin) || isPanelStaff()) && config.adminNav !== false ? <AdminGroup staff={!user.rootAdmin} /> : null}
                    />
                ) : (
                    <Nav groups={groups} admin={(Boolean(user.rootAdmin) || isPanelStaff()) && config.adminNav !== false} staff={!user.rootAdmin} />
                )}

                <AdSlot place={'sidebar'} />
                <div className={'nx-sb-foot'}>
                    {bottomLinks.length > 0 && (
                        <div className={'nx-sb-bottomlinks'}>
                            {bottomLinks.map((item) => (
                                <SbLink key={item.to + item.label} item={item} />
                            ))}
                        </div>
                    )}
                    <div className={'nx-sb-user'} data-active={pathname.replace(/\/+$/, '') === '/account' || undefined}>
                        <a
                            href={'/account'}
                            className={'nx-sb-user-link'}
                            title={t('nav.overview')}
                            onClick={(e) => {
                                if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
                                e.preventDefault();
                                navigate({ to: '/account' as never });
                            }}
                        >
                            <Avatar.User size={36} />
                            <span className={'nx-sb-user-text'}>
                                <strong>{fullName || user.username}</strong>
                                <small>{fullName ? `@${user.username}` : user.email}</small>
                            </span>
                        </a>
                        <button
                            type={'button'}
                            className={'nx-sb-btn nx-sb-logout'}
                            title={t('nav.logout')}
                            aria-label={t('nav.logout')}
                            onClick={() => {
                                queueNotice('logout');
                                logout.mutate({});
                            }}
                        >
                            <Fa icon={'right-from-bracket'} />
                        </button>
                    </div>
                    <Credits className={'nx-sb-copy'} />
                </div>
            </aside>
        </>
    );
}
