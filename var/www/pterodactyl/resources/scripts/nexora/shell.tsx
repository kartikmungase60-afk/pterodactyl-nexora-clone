/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:e17fbe2979
 */
import { Suspense, lazy, useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { useLocation } from '@tanstack/react-router';
import NexoraSidebar from '@/nexora/NexoraSidebar';
import NexoraTopbar from '@/nexora/NexoraTopbar';
import NexoraDashboard from '@/nexora/dashboard/NexoraDashboard';
import ServerConsole from '@/nexora/server/ServerConsole';
import ServerOverview from '@/nexora/server/ServerOverview';
import PluginInstaller from '@/nexora/plugins/PluginInstaller';
import PlayersPage from '@/nexora/minecraft/PlayersPage';
import PropertiesPage from '@/nexora/minecraft/PropertiesPage';
import MapPage from '@/nexora/minecraft/MapPage';
import ArtifactsPage from '@/nexora/fivem/ArtifactsPage';
import RustPage from '@/nexora/rust/RustPage';
import RustWipesPage from '@/nexora/rust/RustWipesPage';
import RustPlayersPage from '@/nexora/rust/RustPlayersPage';
import DayzPage from '@/nexora/dayz/DayzPage';
import SubdomainsPage from '@/nexora/server/SubdomainsPage';
import SoftwarePage from '@/nexora/minecraft/SoftwarePage';
import EggSwitchPage from '@/nexora/server/EggSwitchPage';
import TransferPage from '@/nexora/server/TransferPage';
import WorldPage from '@/nexora/minecraft/WorldPage';
import RecycleBinPage from '@/nexora/recycle/RecycleBinPage';
import FilesPage from '@/nexora/files/FilesPage';
import StoragePage from '@/nexora/storage/StoragePage';
import { PremiumGlobalPage, PremiumOverlays, PremiumServerPage, PremiumSlot, bootPremium, premiumPage, usePremiumVersion } from '@/nexora/premium/runtime';
import { useCurrentUser } from '@/api/account/queries';
import PremiumPromo from '@/nexora/admin/PremiumPromo';
import PremiumAdmin, { ExtensionsTabs } from '@/nexora/admin/PremiumAdmin';

import EditorTree from '@/nexora/files/EditorTree';
import AdminOverview from '@/nexora/admin/AdminOverview';
import AdminStrip from '@/nexora/admin/AdminStrip';
import AdminActivity from '@/nexora/admin/AdminActivity';
import WatchdogPage from '@/nexora/watchdog/WatchdogPage';
import AdminLicense from '@/nexora/admin/AdminLicense';
import ExtensionsNotice from '@/nexora/admin/ExtensionsNotice';
import LicenseGuard from '@/nexora/admin/LicenseGuard';
import AdminServerBar from '@/nexora/server/AdminServerBar';
import SuspendedNotice from '@/nexora/server/SuspendedNotice';
import AdminBulkSelect from '@/nexora/admin/AdminBulkSelect';
import AdminServerActions from '@/nexora/admin/AdminServerActions';
import RolesAdmin from '@/nexora/admin/RolesAdmin';
import UpdateNotice from '@/nexora/admin/UpdateNotice';
import PromoPopup from '@/nexora/demo/PromoPopup';
import AdminNodes from '@/nexora/admin/AdminNodes';
import AdminServerLooks from '@/nexora/admin/AdminServerLooks';
import AdminServers from '@/nexora/admin/AdminServers';
import AdminLocations from '@/nexora/admin/AdminLocations';
import NodePools from '@/nexora/admin/NodePools';
import NodeSftpAlias from '@/nexora/admin/NodeSftpAlias';
import ActivityPage from '@/nexora/activity/ActivityPage';
import TicketsPage from '@/nexora/tickets/TicketsPage';
import NotificationsPage from '@/nexora/notifications/NotificationsPage';
import SystemStatus from '@/nexora/admin/SystemStatus';
import FreeServersPage from '@/nexora/free/FreeServersPage';
import BillingPage from '@/nexora/billing/BillingPage';
import BillingAdmin from '@/nexora/billing/BillingAdmin';
import WebsiteAdmin from '@/nexora/website/WebsiteAdmin';
import MailTemplatesAdmin from '@/nexora/mails/MailTemplatesAdmin';
import ForumPage from '@/nexora/forum/ForumPage';
import ForumAdmin from '@/nexora/forum/ForumAdmin';
import AiAssistant from '@/nexora/ai/AiAssistant';
import ServerTypeSwitch from '@/nexora/proxmox/ServerTypeSwitch';
import ProxmoxCreate from '@/nexora/proxmox/ProxmoxCreate';
import AdminVpsList from '@/nexora/proxmox/AdminVpsList';
import VpsPage from '@/nexora/proxmox/VpsPage';
import VpsListPage from '@/nexora/proxmox/VpsListPage';
import DatabasesPage from '@/nexora/databases/DatabasesPage';
import BackupsPage from '@/nexora/server/BackupsPage';
import NetworkPage from '@/nexora/server/NetworkPage';
import StartupPage from '@/nexora/server/StartupPage';
import SettingsPage from '@/nexora/server/SettingsPage';
import UsersPage from '@/nexora/server/UsersPage';
import SchedulesPage from '@/nexora/server/SchedulesPage';
import useHidePanelServerNav, { useHidePanelAccountNav } from '@/nexora/useHidePanelServerNav';
import AccountOverview from '@/nexora/account/AccountOverview';
import ApiKeysPage from '@/nexora/account/ApiKeysPage';
import SshKeysPage from '@/nexora/account/SshKeysPage';
import ServerBar from '@/nexora/server/ServerBar';
import { useServerDetails, useServerId } from '@/nexora/useServer';
import { getNexoraConfig, isPanelStaff, staffCanOpen } from '@/nexora/config';
import { useQueuedNotice } from '@/nexora/notice';
import Announcements from '@/nexora/Announcements';
import DemoBanner from '@/nexora/demo/DemoBanner';
import { queryParams } from '@/nexora/query';
import AdSlot from '@/nexora/AdSlot';
import { installSocketMask } from '@/nexora/ipmask';

// 1.8.40: the code editor (CodeMirror and its languages) loads only when a file is opened.
const CodeEditor = lazy(() => import('@/nexora/files/CodeEditor'));

// 1.8.33: the demo account with "Hide IP addresses" gets the console without IP addresses.
installSocketMask();

/**
 * The page content. Nexora pages are rendered here instead of the panel's route:
 *   /                       the Nexora dashboard (Theme Editor → Layout → Dashboard)
 *   /?tickets=1             the Ticket System (Theme Editor → Addons → Ticket System)
 *   /?free=1, /?free=new    Free Servers and the Create Server wizard (Theme Editor → Addons → Free Servers)
 *   /?billing=dashboard|games|plans|invoices   Billing Module for users, /?billing=admin for admins (Theme Editor → Addons → Billing Module)
 *   /?vps=list, /?vps=<id>  Proxmox VPS & Dedicated: the user's machines and the VPS dashboard (Theme Editor → Addons → Proxmox)
 *   /?mails=admin           Admin → Mail Templates: design and text of every e-mail
 *   /?forum=1, /?forum=admin  Community Forum (Theme Editor → Addons) and Admin → Forum (works while the addon is off)
 *   /server/<id>/overview   the server Overview
 *   /server/<id>            the Nexora console (Theme Editor → Layout → Console Style)
 *   /server/<id>/plugins    the plugin installer (Theme Editor → Addons)
 *   /server/<id>/players    Players Manager (Theme Editor → Addons)
 *   /server/<id>/properties Server Properties (Theme Editor → Addons)
 *   /server/<id>/hytale     Hytale Plugins (Modtale / CurseForge)
 *   /server/<id>/mods       Mods Manager, /map World Viewer, /artifacts FiveM Manager (Theme Editor → Addons)
 *   /server/<id>/rust       Rust Mods: uMod plugins, Oxide / Carbon (Theme Editor → Addons)
 *   /server/<id>/rust-wipes Rust Wipes: wipe now and wipe schedules; /rust-players Rust Players (inventories, moderation)
 *   /server/<id>/dayz       DayZ Mods: Steam Workshop mods, load order, keys (Theme Editor → Addons)
 *   /server/<id>/artifacts  FiveM Manager: game build, txAdmin, cache and FXServer artifacts
 *   /server/<id>/world      Worlds: Minecraft maps from CurseForge (Theme Editor → Addons)
 *   /server/<id>/egg-switch Egg Switcher: change the egg (game) of a server (Theme Editor → Addons)
 *   /server/<id>/transfer   Server Transfer: copy files from another host over SFTP (Theme Editor → Addons)
 *   /server/<id>/subdomains Subdomains: name.play.example.com in Cloudflare DNS (Theme Editor → Addons)
 *   /?notifications=1       Notifications: everything the bell in the top bar collected
 *   /server/<id>/watchdog   Server Watchdog + Public Status Page (Theme Editor → Addons, 1.8.29)
 *   /panel/activity         Admin → Activity: the Nexora activity centre (Theme Editor → Addons → Activity Log, 1.8.29)
 * Everything else is the panel's own page (`page`: <Outlet /> on the 2.0 development panel, the children
 * of the `layout.app` view on 2.0 beta).
 */
function Content({ page, hidePanelNav }: { page: ReactNode; hidePanelNav: boolean }) {
    const location = useLocation();
    const { pathname } = location;
    const config = getNexoraConfig();
    const serverId = useServerId();
    const ref = useRef<HTMLDivElement>(null);

    const path = pathname.replace(/\/+$/, '') || '/';
    // 1.8.28: staff (an own role with admin area permissions) get the panel's own admin pages only, not the
    // Nexora admin tools (those stay with root administrators).
    const staffView = isPanelStaff();
    // Ticket System (Theme Editor → Addons): lives on /?tickets=... so it needs no extra panel route.
    const ticketsPage = Boolean(config.tickets) && path === '/' && queryParams().has('tickets');
    // Free Servers (Theme Editor → Addons): /?free=1 (list) and /?free=new (Create Server wizard).
    const freePage = Boolean(config.freeServers) && path === '/' && !ticketsPage && queryParams().has('free');
    // Billing Module (Theme Editor → Addons): /?billing=dashboard|games|plans|invoices, and /?billing=admin for admins
    // (the admin page also works while the addon is off, so it can be set up first).
    const billingView = path === '/' && !ticketsPage && !freePage ? queryParams().get('billing') : null;
    const billingAdmin = billingView === 'admin';
    const billingPage = Boolean(config.billingModule) && billingView !== null && !billingAdmin;
    // All-in-One Website: Admin → Manage Website (/?website=admin).
    const websiteAdmin = path === '/' && !ticketsPage && !freePage && queryParams().get('website') === 'admin';
    // Admin → Mail Templates (/?mails=admin): branded e-mails of the panel.
    const mailsAdmin = path === '/' && !ticketsPage && !freePage && queryParams().get('mails') === 'admin';
    // 1.8.22: Admin → Roles (/?roles=admin).
    const rolesAdmin = path === '/' && !ticketsPage && !freePage && queryParams().get('roles') === 'admin';
    // Community Forum: /?forum=1 (…&c=<category>, &t=<thread>, /?forum=new) and Admin → Forum (/?forum=admin, also while the addon is off).
    const forumView = path === '/' && !ticketsPage && !freePage ? queryParams().get('forum') : null;
    const forumAdmin = forumView === 'admin';
    const forumPage = Boolean(config.forum) && forumView !== null && !forumAdmin;
    // Proxmox VPS & Dedicated (Theme Editor → Addons): /?vps=list (all machines) and /?vps=<id> (one machine).
    const vpsView = config.proxmox && path === '/' && !ticketsPage && !freePage ? queryParams().get('vps') : null;
    // Admin → Servers → New server: "Game Server" (the panel's form) or "Proxmox VPS / Dedicated" (?type=proxmox).
    // Notifications (1.56.0): /?notifications=1 (&f=unread|servers|billing|support|account).
    const notificationsPage = path === '/' && !ticketsPage && !freePage && queryParams().has('notifications');
    const createPage = Boolean(config.proxmox) && path === '/panel/servers/new';
    const proxmoxCreate = createPage && queryParams().get('type') === 'proxmox';
    // 1.8.43 Premium Addons: their own pages outside the server area live on /?x=<page>.
    const premiumGlobal = path === '/' && !ticketsPage && !freePage ? queryParams().get('x') : null;
    const isRootAdmin = Boolean(useCurrentUser()?.rootAdmin);
    const dashboard = !premiumGlobal && config.dashboard.style === 'nexora' && path === '/' && !ticketsPage && !freePage && !billingPage && !billingAdmin && !websiteAdmin && !vpsView && !mailsAdmin && !rolesAdmin && !forumPage && !forumAdmin && !notificationsPage;

    // Admin pages get a marker on <html>, the Nexora admin styling hangs on it.
    useEffect(() => {
        const admin = path === '/panel' || path.startsWith('/panel/');
        document.documentElement.toggleAttribute('data-nx-admin', admin);
        return () => document.documentElement.removeAttribute('data-nx-admin');
    }, [path]);
    const overview = Boolean(serverId) && path === `/server/${serverId}/overview`;
    const section = serverId ? path.slice(`/server/${serverId}/`.length).split('/')[0] : '';
    const exact = Boolean(serverId) && path === `/server/${serverId}/${section}`;
    // Nexora addon pages inside a server.
    const nexoraSections = ['plugins', 'mods', 'hytale', 'players', 'properties', 'map', 'artifacts', 'software', 'rust', 'rust-wipes', 'rust-players', 'dayz', 'subdomains', 'egg-switch', 'transfer', 'world', 'recycle-bin', 'watchdog'];
    if (config.pages?.databases !== false) nexoraSections.push('databases');
    if (config.pages?.files !== false) nexoraSections.push('files');
    if (config.pages?.activity !== false) nexoraSections.push('activity');
    // Backups, Schedules, Network, Startup, Settings, Users (Theme Editor → Addons → Server Pages).
    const sp = config.pages?.server;
    if (sp) (['backups', 'schedules', 'network', 'startup', 'settings', 'users'] as const).forEach((k) => sp[k] !== false && nexoraSections.push(k));
    // A schedule's own page: /server/<id>/schedules/<number>.
    const scheduleMatch = serverId && sp?.schedules !== false && sp ? path.match(new RegExp(`^/server/${serverId}/schedules/(\\d+)$`)) : null;
    const scheduleId = scheduleMatch ? Number(scheduleMatch[1]) : undefined;
    // The panel's code editor (and the new file page): a file explorer is shown next to it.
    const editorPage = Boolean(serverId) && config.pages?.files !== false && (path === `/server/${serverId}/files/edit` || path === `/server/${serverId}/files/new`);
    const addon = (exact && nexoraSections.includes(section)) || scheduleId ? section : null;
    // 1.8.41 Premium Addons: their server pages live on /server/<id>/x-<page>.
    usePremiumVersion();
    const premiumSection = serverId && exact && section.startsWith('x-') ? section : null;
    const premiumDef = premiumSection ? premiumPage(premiumSection) : null;
    // Account pages: Nexora versions of Overview / API Credentials / SSH Keys, the panel's menu is hidden.
    const accountArea = path === '/account' || path.startsWith('/account/');
    const accountPage =
        path === '/account'
            ? 'overview'
            : path === '/account/api'
              ? 'api'
              : path === '/account/ssh'
                ? 'ssh'
                : path === '/account/activity' && config.pages?.activity !== false
                  ? 'activity'
                  : null;
    // The Nexora console replaces the panel's console page, only when the server menu is in the sidebar.
    const consolePage =
        Boolean(serverId) && config.server.sidebar && config.server.console === 'nexora' && path === `/server/${serverId}`;
    // 1.8.40 Storage Hosting: on a storage box the console (and Overview) is the Storage page.
    const storageCandidate = Boolean(config.storage) && Boolean(serverId) && (path === `/server/${serverId}` || overview);
    const storageQuery = useServerDetails(storageCandidate ? serverId : null);
    const storagePage = storageCandidate && Boolean(storageQuery.data?.storage_page);
    const storageWait = storageCandidate && !storageQuery.data && !storageQuery.isError;

    // Browser tab title for the pages Nexora renders itself. The panel's own pages set it
    // through PageContentBlock; without this the title of the last panel page stayed
    // (e.g. "Admin Overview" on the account page).
    const serverName = useServerDetails(serverId && (consolePage || overview || addon || premiumSection) ? serverId : null).data?.name;
    const ADDON_TITLES: Record<string, string> = {
        plugins: 'Plugin Manager', mods: 'Mods Manager', players: 'Players Manager', properties: 'Server Properties', map: 'World Viewer',
        artifacts: 'FiveM Manager', 'rust-wipes': 'Rust Wipes', 'rust-players': 'Rust Players', dayz: 'DayZ Mods', 'egg-switch': 'Egg Switcher', transfer: 'Server Transfer', world: 'World Manager', 'recycle-bin': 'Recycle Bin', watchdog: 'Watchdog', software: 'Versions Manager', rust: 'Rust Mods', subdomains: 'Subdomains', databases: 'Databases', files: 'Files', activity: 'Activity',
        backups: 'Backups', network: 'Network', startup: 'Startup', settings: 'Settings', users: 'Users', schedules: 'Schedules',
    };
    const ACCOUNT_TITLES: Record<string, string> = { overview: 'Account Overview', api: 'API Credentials', ssh: 'SSH Keys', activity: 'Account Activity' };
    const serverTitle = (page: string) => (serverName ? `${serverName} | ${page}` : page);
    const pageTitle = notificationsPage
        ? null
        : mailsAdmin
        ? 'Mail Templates'
        : rolesAdmin
        ? 'Roles'
        : forumAdmin
        ? 'Forum | Admin'
        : vpsView
        ? config.proxmox?.title || 'Virtual Servers'
        : proxmoxCreate
          ? 'New Proxmox Server'
          : dashboard
        ? 'Dashboard'
        : storagePage
          ? serverTitle(storageQuery.data?.storage_page?.title || 'Storage')
          : consolePage
          ? serverTitle('Console')
          : overview
            ? serverTitle('Overview')
            : addon
              ? serverTitle(ADDON_TITLES[addon] ?? addon)
              : premiumDef
              ? serverTitle(premiumDef.label)
              : config.layout.style === 'sidebar' && accountPage
                ? ACCOUNT_TITLES[accountPage]
                : null;
    useEffect(() => {
        if (pageTitle) document.title = pageTitle;
    }, [pageTitle]);

    // 1.8.22: Admin → Servers → a server (any of its tabs).
    // Only on its Manage tab, next to the panel's own Suspend button (the panel's Delete tab already asks for the name).
    const adminServerMatch = path.match(/^\/panel\/servers\/(\d+)\/manage$/);
    const adminServerId = adminServerMatch ? Number(adminServerMatch[1]) : null;
    // Admin → Nodes → a node → Allocation: the Nexora allocation pools above the panel's allocation table.
    const poolsMatch = path.match(/^\/panel\/nodes\/(\d+)\/allocation$/);
    const poolsNode = poolsMatch ? Number(poolsMatch[1]) : null;
    // Admin → Nodes → a node → Settings: the SFTP Alias field below the FQDN.
    const sftpMatch = path.match(/^\/panel\/nodes\/(\d+)\/settings$/);
    const sftpNode = sftpMatch ? Number(sftpMatch[1]) : null;
    // 1.8.29: Admin → Activity is the Nexora activity centre (root administrators and roles with the activity permission).
    // 1.8.33: Admin → Servers is the Nexora server table (root administrators; staff keep the panel's list).
    const serverTable = path === '/panel/servers' && config.adminServerTable !== false && !staffView;
    // 1.8.42 Admin → Extensions → Nexora Premium Addons (/panel/extensions?nexora=premium).
    const extensionsPage = path === '/panel/extensions' && !staffView;
    const premiumAdmin = extensionsPage && queryParams().get('nexora') === 'premium';
    const adminActivity = path === '/panel/activity' && config.pages?.adminActivity !== false && (!staffView || staffCanOpen('activity'));

    // Only while the panel's page is shown (the ref'd wrapper is mounted).
    // Panels without thin area layouts (2.0 development): hide the panel's own menus by DOM. On 2.0 beta the
    // area layouts are replaced instead (nexora/beta/AreaLayouts), so nothing is searched here.
    useHidePanelServerNav(ref, hidePanelNav && config.server.sidebar && !overview && !consolePage && !storagePage && !addon && !premiumSection ? serverId : null);
    useHidePanelAccountNav(ref, hidePanelNav && config.layout.style === 'sidebar' && accountArea && !accountPage);

    if (ticketsPage) {
        return <TicketsPage />;
    }
    if (premiumGlobal) {
        return <PremiumGlobalPage key={premiumGlobal} id={premiumGlobal} admin={isRootAdmin} />;
    }
    if (freePage) {
        return <FreeServersPage />;
    }
    if (notificationsPage) {
        return <NotificationsPage />;
    }
    if (websiteAdmin) {
        return <WebsiteAdmin />;
    }
    if (mailsAdmin) {
        return <MailTemplatesAdmin />;
    }
    if (rolesAdmin) {
        return <RolesAdmin />;
    }
    if (forumAdmin) {
        return <ForumAdmin />;
    }
    if (forumPage) {
        return <ForumPage />;
    }
    if (billingAdmin) {
        return <BillingAdmin />;
    }
    if (billingPage) {
        return <BillingPage />;
    }
    if (vpsView) {
        return vpsView === 'list' ? <VpsListPage /> : <VpsPage key={vpsView} id={vpsView} />;
    }
    if (dashboard) {
        return <NexoraDashboard />;
    }
    if (storageWait) {
        return <div className={'nx-page nx-st'} aria-busy />;
    }
    if (storagePage && serverId) {
        return (
            <>
                <SuspendedNotice />
                <StoragePage key={serverId} id={serverId} />
            </>
        );
    }
    if (consolePage && serverId) {
        return <ServerConsole key={serverId} id={serverId} />;
    }
    // Server Navigation Bar (Theme Editor -> Sidebar): 1.76.0 every server page shows the server banner with the bar at
    // the top (also Overview and pages where the server bar is switched off); without the bar the server bar setting decides.
    const tabsOn = Boolean(config.server.tabs);
    const showBar = config.server.bar !== false || tabsOn;

    if (overview && serverId) {
        return (
            <>
                {tabsOn && <ServerBar id={serverId} />}
                <ServerOverview key={serverId} id={serverId} banner={tabsOn} />
            </>
        );
    }
    if (premiumSection && serverId) {
        return (
            <>
                {showBar && <ServerBar id={serverId} />}
                <PremiumServerPage key={`${serverId}-${premiumSection}`} serverId={serverId} section={premiumSection} />
            </>
        );
    }
    if (addon && serverId) {
        const page =
            addon === 'plugins' ? (
                <PluginInstaller key={serverId} id={serverId} />
            ) : addon === 'mods' ? (
                <PluginInstaller key={`${serverId}-mods`} id={serverId} kind={'mods'} />
            ) : addon === 'hytale' ? (
                <PluginInstaller key={`${serverId}-hytale`} id={serverId} kind={'hytale'} />
            ) : addon === 'players' ? (
                <PlayersPage key={serverId} id={serverId} />
            ) : addon === 'properties' ? (
                <PropertiesPage key={serverId} id={serverId} />
            ) : addon === 'databases' ? (
                <DatabasesPage key={serverId} id={serverId} />
            ) : addon === 'activity' ? (
                <ActivityPage key={serverId} serverId={serverId} />
            ) : addon === 'files' ? (
                <FilesPage key={serverId} id={serverId} />
            ) : addon === 'backups' ? (
                <BackupsPage key={serverId} id={serverId} />
            ) : addon === 'network' ? (
                <NetworkPage key={serverId} id={serverId} />
            ) : addon === 'startup' ? (
                <StartupPage key={serverId} id={serverId} />
            ) : addon === 'settings' ? (
                <SettingsPage key={serverId} id={serverId} />
            ) : addon === 'users' ? (
                <UsersPage key={serverId} id={serverId} />
            ) : addon === 'schedules' ? (
                <SchedulesPage key={`${serverId}-${scheduleId ?? 'list'}`} id={serverId} scheduleId={scheduleId} />
            ) : addon === 'software' ? (
                <SoftwarePage key={serverId} id={serverId} />
            ) : addon === 'world' ? (
                <WorldPage key={serverId} id={serverId} />
            ) : addon === 'recycle-bin' ? (
                <RecycleBinPage key={serverId} id={serverId} />
            ) : addon === 'watchdog' ? (
                <WatchdogPage key={serverId} id={serverId} />
            ) : addon === 'egg-switch' ? (
                <EggSwitchPage key={serverId} id={serverId} />
            ) : addon === 'transfer' ? (
                <TransferPage key={serverId} id={serverId} />
            ) : addon === 'artifacts' ? (
                <ArtifactsPage key={serverId} id={serverId} />
            ) : addon === 'rust' ? (
                <RustPage key={serverId} id={serverId} />
            ) : addon === 'rust-wipes' ? (
                <RustWipesPage key={serverId} id={serverId} />
            ) : addon === 'rust-players' ? (
                <RustPlayersPage key={serverId} id={serverId} />
            ) : addon === 'dayz' ? (
                <DayzPage key={serverId} id={serverId} />
            ) : addon === 'subdomains' ? (
                <SubdomainsPage key={serverId} id={serverId} />
            ) : (
                <MapPage key={serverId} id={serverId} />
            );
        return (
            <>
                {showBar && <ServerBar id={serverId} />}
                {page}
            </>
        );
    }
    if (config.layout.style === 'sidebar' && accountPage === 'overview') {
        return (
            <>
                <PremiumSlot name={'account.top'} />
                <AccountOverview />
            </>
        );
    }
    if (config.layout.style === 'sidebar' && accountPage === 'api') {
        return <ApiKeysPage />;
    }
    if (config.layout.style === 'sidebar' && accountPage === 'ssh') {
        return <SshKeysPage />;
    }
    if (config.layout.style === 'sidebar' && accountPage === 'activity') {
        return <ActivityPage key={'account'} />;
    }

    return (
        <div
            ref={ref}
            data-nexora-content={''}
            data-section={serverId ? section || 'console' : accountArea ? 'account' : undefined}
            className={'nx-content' + (serverId || accountArea ? ' nx-skin' : '')}
        >
            {serverId && showBar && (section !== '' || tabsOn) && section !== 'overview' && <ServerBar id={serverId} />}
            {accountArea && <PremiumSlot name={'account.top'} />}
            {(path === '/panel' || path.startsWith('/panel/')) && config.admin?.strip !== false && <AdminStrip path={path} staff={staffView} />}
            {(path === '/panel' || path.startsWith('/panel/')) && <LicenseGuard />}
            {path === '/panel' && config.adminStats !== false && !staffView && <AdminOverview />}
            {path === '/panel' && config.admin?.system !== false && !staffView && <SystemStatus />}
            {path === '/panel' && <AdminLicense />}
            {path === '/panel' && !staffView && <PremiumPromo />}
            {extensionsPage && <ExtensionsTabs premium={premiumAdmin} />}
            {(path === '/panel/extensions' || path.startsWith('/panel/extensions/')) && !premiumAdmin && <ExtensionsNotice />}
            {path === '/panel/nodes' && config.adminNodes !== false && !staffView && <AdminNodes />}
            {path === '/panel/servers' && config.proxmox && !staffView && !serverTable && <AdminVpsList />}
            {path === '/panel/servers' && config.adminServers !== false && !staffView && !serverTable && <AdminServerLooks />}
            {/* 1.8.22: several servers / users at once, and quick actions on a server's admin page. */}
            {path === '/panel/servers' && !staffView && !serverTable && <AdminBulkSelect key={'servers'} kind={'servers'} />}
            {path === '/panel/users' && !staffView && <AdminBulkSelect key={'users'} kind={'users'} />}
            {adminServerId !== null && !staffView && <AdminServerActions key={adminServerId} id={adminServerId} />}
            {createPage && !staffView && <ServerTypeSwitch active={proxmoxCreate ? 'proxmox' : 'game'} />}
            {path === '/panel/locations' && config.adminLocations !== false && !staffView && <AdminLocations />}
            {poolsNode !== null && !staffView && <NodePools key={poolsNode} node={poolsNode} />}
            {sftpNode !== null && !staffView && <NodeSftpAlias key={sftpNode} node={sftpNode} />}
            {premiumAdmin ? (
                <PremiumAdmin />
            ) : serverTable ? (
                <AdminServers before={config.proxmox ? <AdminVpsList /> : null} />
            ) : adminActivity ? (
                <AdminActivity />
            ) : proxmoxCreate && !staffView ? (
                <ProxmoxCreate />
            ) : editorPage && serverId ? (
                <EditorTree key={serverId} id={serverId}>
                    {config.pages?.ide ? (
                        <Suspense fallback={<div className={'nxc nxc-loading'} aria-busy />}>
                            <CodeEditor key={serverId} id={serverId} />
                        </Suspense>
                    ) : (
                        page
                    )}
                </EditorTree>
            ) : (
                page
            )}
        </div>
    );
}

export interface NexoraShellProps {
    /** The panel's routed page: <Outlet /> on the 2.0 development panel, the `layout.app` children on 2.0 beta. */
    page: ReactNode;
    /** Hide the panel's own server / account menus by DOM (panels without replaceable area layouts). */
    hidePanelNav: boolean;
    /** Frames the content with the panel's navigation bar (layout style "Top Bar"). */
    topBar: (content: ReactNode) => ReactNode;
    /** Wraps the content of the sidebar layout, e.g. in the panel's <Main> landmark. */
    main?: (content: ReactNode) => ReactNode;
    /** Rendered under the top bar of the sidebar layout (the panel's navigation slots for extensions). */
    topbarExtras?: ReactNode;
}

const same = (content: ReactNode) => content;

/** The Nexora shell around every signed-in page: sidebar + top bar, or the panel's navigation bar. */
export default function NexoraShell({ page, hidePanelNav, topBar, main = same, topbarExtras }: NexoraShellProps) {
    // 1.8.41 Premium Addons: load the scripts of the installed, licensed addons once.
    useEffect(() => bootPremium(), []);
    useQueuedNotice('panel');
    const content = <Content page={page} hidePanelNav={hidePanelNav} />;

    if (getNexoraConfig().layout.style === 'sidebar') {
        return (
            <div className={'nx-shell'}>
                <NexoraSidebar />
                <div className={'nx-shell-main'}>
                    <NexoraTopbar />
                    {topbarExtras}
                    <DemoBanner />
                    <Announcements />
                    <PremiumSlot name={'page.top'} />
                    <AdSlot place={'top'} />
                    <AdminServerBar />
                    <SuspendedNotice />
                    {main(content)}
                    <AdSlot place={'bottom'} />
                </div>
                <AiAssistant />
                <UpdateNotice />
                <PromoPopup />
                <PremiumOverlays />
            </div>
        );
    }

    return (
        <>
            {topBar(
                <>
                    <DemoBanner />
                    <Announcements />
                    <PremiumSlot name={'page.top'} />
                    <AdSlot place={'top'} />
                    <AdminServerBar />
                    <SuspendedNotice />
                    {content}
                    <AdSlot place={'bottom'} />
                </>
            )}
            <AiAssistant />
            <UpdateNotice />
            <PromoPopup />
            <PremiumOverlays />
        </>
    );
}
