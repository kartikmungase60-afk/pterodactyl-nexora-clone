/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:bdebe5520b
 */
import WelcomeHero from '@/nexora/dashboard/WelcomeHero';
import { PremiumSlot } from '@/nexora/premium/runtime';
import { useMemo, useRef, useState } from 'react';
import type { CSSProperties, DragEvent, ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import Fa from '@/nexora/Fa';
import { toast } from 'sonner';
import CardStylePicker, { useCardStyle } from '@/nexora/dashboard/CardStylePicker';
import AdSlot from '@/nexora/AdSlot';
import ServerCard from '@/nexora/dashboard/ServerCard';
import ActivityCard from '@/nexora/dashboard/ActivityCard';
import DiscordCard from '@/nexora/dashboard/DiscordCard';
import { VpsSection, useVpsList } from '@/nexora/proxmox/VpsCards';
import type { DashData, DashFolder, DashServer, ServerStats } from '@/nexora/dashboard/api';
import { createFolder, dashboardKey, deleteFolder, getDashboard, getStatsBatch, moveServer, renameFolder } from '@/nexora/dashboard/api';
import FolderModal, { folderVars } from '@/nexora/dashboard/FolderModal';
import type { FolderLook } from '@/nexora/dashboard/FolderModal';
import { getNexoraConfig } from '@/nexora/config';
import type { PromoCard } from '@/nexora/config';
import { useCurrentUser } from '@/api/account/queries';
import { t, useLang } from '@/nexora/i18n';
import { useSearch } from '@/nexora/search';
import Credits from '@/nexora/Credits';
import { askConfirm } from '@/nexora/dialog';

const DRAG_TYPE = 'application/x-nexora-server';
const COLLAPSED_KEY = 'nexora:dashboard:collapsed';
const TYPE_KEY = 'nexora:dashboard:type';

function readStorage<T>(key: string, fallback: T): T {
    try {
        const raw = window.localStorage.getItem(key);
        return raw === null ? fallback : (JSON.parse(raw) as T);
    } catch {
        return fallback;
    }
}

function writeStorage(key: string, value: unknown) {
    try {
        window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
        // Storage can be unavailable (private mode); the setting just is not remembered.
    }
}

interface SectionProps {
    id: string;
    title: ReactNode;
    count: number;
    icon: ReactNode;
    /** Folder colour (tints the section). */
    color?: string;
    collapsed: boolean;
    dropTarget: boolean;
    onToggle: () => void;
    onDrop: (server: string) => void;
    onDragState: (over: boolean) => void;
    actions?: ReactNode;
    /** Replaces the title with an editor (rename). Rendered outside the toggle button. */
    editor?: ReactNode;
    children: ReactNode;
}

function Section({ id, title, count, icon, color, collapsed, dropTarget, onToggle, onDrop, onDragState, actions, editor, children }: SectionProps) {
    const accepts = (e: DragEvent) => Array.from(e.dataTransfer.types).includes(DRAG_TYPE);

    return (
        <section
            className={'nx-section' + (dropTarget ? ' is-drop' : '') + (color ? ' has-color' : '')}
            data-section={id}
            style={color ? folderVars(color) : undefined}
            onDragOver={(e) => {
                if (!accepts(e)) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (!dropTarget) onDragState(true);
            }}
            onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) onDragState(false);
            }}
            onDrop={(e) => {
                if (!accepts(e)) return;
                e.preventDefault();
                onDragState(false);
                const server = e.dataTransfer.getData(DRAG_TYPE);
                if (server) onDrop(server);
            }}
        >
            <header className={'nx-section-head'}>
                {editor ? (
                    <div className={'nx-section-toggle'}>
                        <Fa icon={'chevron-right'} className={'nx-chevron' + (collapsed ? '' : ' is-open')} />
                        {icon}
                        {editor}
                    </div>
                ) : (
                    <button type={'button'} className={'nx-section-toggle'} onClick={onToggle} aria-expanded={!collapsed}>
                        <Fa icon={'chevron-right'} className={'nx-chevron' + (collapsed ? '' : ' is-open')} />
                        {icon}
                        <span className={'nx-section-title'}>{title}</span>
                        <span className={'nx-count'}>{count}</span>
                    </button>
                )}
                {actions && <div className={'nx-section-actions'}>{actions}</div>}
            </header>
            {!collapsed && children}
        </section>
    );
}

function PromoCards({ cards }: { cards: PromoCard[] }) {
    const look = { art: true, artOpacity: 12, tint: true, pattern: true, hover: true, ...(getNexoraConfig().dashboard.promoLook ?? {}) };
    const BRANDS = ['discord', 'github', 'x-twitter', 'twitter', 'youtube', 'tiktok', 'instagram', 'telegram', 'reddit', 'steam', 'twitch', 'facebook', 'patreon', 'paypal', 'whatsapp'];
    return (
        <div
            className={'nx-promos'}
            data-art={look.art ? undefined : 'off'}
            data-tint={look.tint ? undefined : 'off'}
            data-pattern={look.pattern ? undefined : 'off'}
            data-hover={look.hover ? undefined : 'off'}
            style={{ '--nx-promo-count': Math.min(cards.length, 4), '--nx-promo-art-op': look.artOpacity / 100 } as CSSProperties}
        >
            {cards.map((c, i) => {
                const external = /^https?:\/\//i.test(c.link);
                const brand = BRANDS.includes(c.icon);
                const style = c.color ? ({ '--nx-promo': c.color } as CSSProperties) : undefined;
                const body = (
                    <>
                        {look.art && <Fa icon={c.icon} brand={brand} className={'nx-promo-art'} />}
                        <span className={'nx-promo-text'}>
                            <Fa icon={c.icon} brand={brand} />
                            <span>{c.text}</span>
                        </span>
                        <strong className={'nx-promo-title'}>{c.title}</strong>
                        <span className={'nx-promo-go'}>
                            {c.button || t('dash.visit')} <Fa icon={'arrow-right'} />
                        </span>
                    </>
                );
                return c.link ? (
                    <a
                        key={i}
                        href={c.link}
                        className={'nx-promo'}
                        data-style={c.style}
                        style={style}
                        {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                    >
                        {body}
                    </a>
                ) : (
                    <div key={i} className={'nx-promo'} data-style={c.style} style={style}>
                        {body}
                    </div>
                );
            })}
        </div>
    );
}

export default function NexoraDashboard() {
    const config = getNexoraConfig();
    const navigate = useNavigate();
    const queryClient = useQueryClient();

    const [type, setType] = useState<'mine' | 'all'>(() => readStorage(TYPE_KEY, 'mine'));
    // Proxmox VPS & Dedicated: users with only VPS do not see "no servers yet".
    const { data: vpsData } = useVpsList(type);
    const hasVps = (vpsData?.servers.length ?? 0) > 0;
    const [search, setSearch] = useSearch();
    useLang();
    const user = useCurrentUser();
    const topbar = Boolean(config.topbar?.enabled);
    const [collapsed, setCollapsed] = useState<string[]>(() => readStorage<string[]>(COLLAPSED_KEY, []));
    const [creating, setCreating] = useState(false);
    const [editing, setEditing] = useState<DashFolder | null>(null);
    const [renaming, setRenaming] = useState<{ id: number; name: string } | null>(null);
    const [dropOn, setDropOn] = useState<string | null>(null);
    const renameDone = useRef(false);

    const key = dashboardKey(type);
    const { data, isLoading, isError, refetch } = useQuery({
        queryKey: key,
        queryFn: () => getDashboard(type),
        staleTime: 30_000,
    });

    // 1.8.30 (speed): the live usage of every card with one request (one Wings request per node on the panel).
    // Before, every card asked for its own usage every 30 seconds: 50 servers = 100 requests a minute, which also
    // hit the Nexora Captcha request limit. Cards the answer misses ask on their own (ServerCard).
    const statIds = useMemo(() => (data?.servers ?? []).filter((s) => !s.status).map((s) => s.id), [data]);
    const batch = useQuery({
        queryKey: ['nexora', 'stats-batch', type, statIds.join(',')],
        queryFn: () => getStatsBatch(statIds),
        enabled: statIds.length > 0,
        refetchInterval: 30_000,
        staleTime: 15_000,
        retry: 1,
    });
    const live: Record<string, ServerStats> | undefined = batch.data;
    const batchState: 'loading' | 'ready' | 'failed' = batch.isError ? 'failed' : batch.isSuccess ? 'ready' : 'loading';
    const liveFor = (id: string): ServerStats | undefined => live?.[id];

        const update = (fn: (d: DashData) => DashData) =>
        queryClient.setQueryData<DashData>(key, (old) => (old ? fn(old) : old));
    const reload = () => queryClient.invalidateQueries({ queryKey: ['nexora', 'dashboard'] });

    const fail = (error: unknown) => {
        toast.error(error instanceof Error ? error.message : 'Something went wrong.');
        reload();
    };

    const toggle = (id: string) => {
        setCollapsed((c) => {
            const next = c.includes(id) ? c.filter((x) => x !== id) : [...c, id];
            writeStorage(COLLAPSED_KEY, next);
            return next;
        });
    };

    const switchType = (next: 'mine' | 'all') => {
        setType(next);
        writeStorage(TYPE_KEY, next);
    };

    const move = (server: string, folder: number | null) => {
        update((d) => ({
            ...d,
            folders: d.folders.map((f) => ({
                ...f,
                servers: f.id === folder ? [...f.servers.filter((s) => s !== server), server] : f.servers.filter((s) => s !== server),
            })),
        }));
        moveServer(server, folder).catch(fail);
    };

    const saveNewFolder = (look: FolderLook) =>
        createFolder(look.name, look.color, look.icon)
            .then((folder) => {
                update((d) => ({ ...d, folders: [...d.folders, { color: look.color, icon: look.icon, ...folder, servers: [] }] }));
                setCreating(false);
            })
            .catch((e) => toast.error(e instanceof Error ? e.message : 'Something went wrong.'));

    const saveFolder = (folder: DashFolder, look: FolderLook) => {
        update((d) => ({ ...d, folders: d.folders.map((f) => (f.id === folder.id ? { ...f, ...look } : f)) }));
        setEditing(null);
        return renameFolder(folder.id, look.name, look.color, look.icon).catch(fail);
    };

    const submitRename = (e?: { preventDefault: () => void }) => {
        e?.preventDefault();
        if (!renaming || renameDone.current) return;
        renameDone.current = true;
        const { id, name } = renaming;
        if (!name.trim() || name.trim() === data?.folders.find((f) => f.id === id)?.name) {
            setRenaming(null);
            return;
        }
        update((d) => ({ ...d, folders: d.folders.map((f) => (f.id === id ? { ...f, name: name.trim() } : f)) }));
        setRenaming(null);
        renameFolder(id, name.trim()).catch(fail);
    };

    const removeFolder = async (folder: DashFolder) => {
        if (!(await askConfirm({ title: `Delete the folder "${folder.name}"?`, text: 'Its servers are kept and move back to Servers.', tone: 'danger', icon: 'folder-minus', confirm: 'Delete folder' }))) return;
        update((d) => ({ ...d, folders: d.folders.filter((f) => f.id !== folder.id) }));
        deleteFolder(folder.id).catch(fail);
    };

    // ------------------------------------------------------------- grouping
    const { groups, loose, total, shown } = useMemo(() => {
        const servers = data?.servers ?? [];
        const q = search.trim().toLowerCase();
        const match = (s: DashServer) =>
            !q || [s.name, s.address, s.description, s.id].some((v) => v.toLowerCase().includes(q));

        const byId = new Map(servers.map((s) => [s.id, s]));
        const inFolder = new Set<string>();
        // 1.8.30: Layout -> Server Cards (more) -> Order of the Servers.
        const order = config.layout.cardSort ?? 'name';
        const RANK: Record<string, number> = { running: 0, starting: 1, stopping: 2, offline: 3 };
        const rank = (x: DashServer) => (x.status ? 9 : (RANK[liveFor(x.id)?.state ?? ''] ?? 5));
        const sorted = (list: DashServer[]) => {
            if (order === 'name') return list;
            const copy = [...list];
            if (order === 'status') copy.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
            if (order === 'newest') copy.sort((a, b) => (b.created ?? 0) - (a.created ?? 0));
            if (order === 'oldest') copy.sort((a, b) => (a.created ?? 0) - (b.created ?? 0));
            return copy;
        };
        const groups = (data?.folders ?? []).map((folder) => {
            const list = folder.servers.map((id) => byId.get(id)).filter((s): s is DashServer => Boolean(s));
            list.forEach((s) => inFolder.add(s.id));
            return { folder, all: list.length, servers: sorted(list.filter(match)) };
        });
        const loose = sorted(servers.filter((s) => !inFolder.has(s.id) && match(s)));
        const shown = groups.reduce((n, g) => n + g.servers.length, 0) + loose.length;
        return { groups, loose, total: servers.length, shown };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [data, search, config.layout.cardSort === 'status' ? live : null]);

    const searching = search.trim() !== '';
    const opacity = config.layout.cardImageOpacity;
    // 1.57.0: the user's own card style (Card style button), else the admin's default.
    const [variant, ownStyle, setOwnStyle] = useCardStyle();
    const welcome = config.dashboard.welcome ?? null;
    const promo = config.dashboard.promo ?? [];
    const activity = config.dashboard.activity && config.pages?.activity !== false ? config.dashboard.activity : null;
    const discord = config.dashboard.discord ?? null;
    const u = user as unknown as { nameFirst?: string; name_first?: string; firstName?: string; username?: string };
    const firstName = getNexoraConfig().me?.first || u.nameFirst || u.name_first || u.firstName || u.username || '';
    const welcomeTitle = welcome
        ? (welcome.title === 'Welcome back, {name}' ? t('dash.welcome', { name: firstName }) : welcome.title.split('{name}').join(firstName))
        : '';
    const welcomeSubtitle = welcome
        ? (welcome.subtitle === 'Manage all your instances here.' ? t('dash.subtitle') : welcome.subtitle)
        : '';
    const folders = data?.folders ?? [];

    // 1.8.30: columns, space, corners and hover of Layout -> Server Cards (more).
    const lay = config.layout;
    const gridProps = {
        className: 'nx-grid',
        'data-variant': variant,
        'data-status': lay.cardStatus ?? 'all',
        'data-status-style': lay.cardStatusStyle ?? 'full',
        'data-cols': lay.cardColumns ? String(lay.cardColumns) : undefined,
        'data-radius': lay.cardRadius != null ? '' : undefined,
        'data-hover': lay.cardHover === false ? 'off' : undefined,
        'data-gap': lay.cardGap != null && lay.cardGap !== 14 ? '' : undefined,
        style: {
            '--nx-status-glow': (lay.cardStatusGlow ?? 60) / 100,
            ...(lay.cardColumns ? { '--nx-cols': lay.cardColumns } : {}),
            ...(lay.cardRadius != null ? { '--nx-card-radius': `${lay.cardRadius}px` } : {}),
            ...(lay.cardGap != null && lay.cardGap !== 14 ? { '--nx-gap': `${lay.cardGap}px` } : {}),
        } as CSSProperties,
    };
    const stats = lay.cardStats ?? 'all';
    const tableHead =
        variant === 'table' ? (
            <div className={'nx-grid-head'} aria-hidden>
                <span className={'is-server'}>{t('dash.colServer')}</span>
                <span className={'is-addr'}>{t('dash.colAddress')}</span>
                <span className={'is-loc'}>{t('dash.colLocation')}</span>
                {stats !== 'none' && <span className={'is-memory'}>{t('card.memory')}</span>}
                {stats === 'all' && <span className={'is-disk'}>{t('card.disk')}</span>}
                {(stats === 'all' || stats === 'memcpu') && <span className={'is-cpu'}>{t('card.cpu')}</span>}
                <span className={'is-actions'} />
            </div>
        ) : null;

    const cards = (list: DashServer[], folderId: number | null) =>
        list.length === 0 ? (
            <p className={'nx-drop-hint'}>{searching ? t('dash.noMatching') : t('dash.dragHere')}</p>
        ) : (
            <div {...gridProps} data-stats={stats}>
                {tableHead}
                {list.map((s) => (
                    <ServerCard
                        key={s.id}
                        server={s}
                        folders={folders}
                        folderId={folderId}
                        imageOpacity={opacity}
                        onMove={move}
                        live={liveFor(s.id)}
                        batch={batchState}
                    />
                ))}
            </div>
        );

    return (
        <div className={'nx-dash'}>
            <div className={'nx-main'}>
                {welcome?.style === 'hero' && (
                    <WelcomeHero
                        title={welcome.title}
                        subtitle={welcomeSubtitle}
                        name={firstName}
                        topbar={topbar}
                        admin={data?.admin ? { on: type === 'all', toggle: () => switchType(type === 'all' ? 'mine' : 'all') } : null}
                        options={{
                            label: welcome.label ?? '',
                            clock: welcome.clock !== false,
                            clockFormat: welcome.clockFormat ?? 'auto',
                            jump: welcome.jump !== false,
                            news: welcome.news !== false,
                            newsTitle: welcome.newsTitle ?? '',
                            shapes: welcome.shapes !== false,
                        }}
                    />
                )}
                {welcome && welcome.style !== 'hero' && (
                    <div className={'nx-welcome'}>
                        <div>
                            <h1>{welcomeTitle}</h1>
                            {welcomeSubtitle && <p>{welcomeSubtitle}</p>}
                        </div>
                        {data?.admin && (
                            <label className={'nx-welcome-switch'}>
                                <span>{t('dash.others')}</span>
                                <button
                                    type={'button'}
                                    className={'nx-switch'}
                                    role={'switch'}
                                    aria-checked={type === 'all'}
                                    onClick={() => switchType(type === 'all' ? 'mine' : 'all')}
                                >
                                    <span />
                                </button>
                            </label>
                        )}
                    </div>
                )}

                <PremiumSlot name={'dashboard.top'} />
                {promo.length > 0 && <PromoCards cards={promo} />}

                <div className={'nx-dash-body'} data-side={activity || discord ? '' : undefined}>
                <div className={'nx-dash-list'}>
                <div className={'nx-toolbar'}>
                    {!topbar && (
                    <label className={'nx-search'}>
                        <Fa icon={'magnifying-glass'} />
                        <input
                            type={'search'}
                            placeholder={t('top.search')}
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                        {searching && (
                            <button type={'button'} className={'nx-icon-btn'} onClick={() => setSearch('')} aria-label={'Clear'}>
                                <Fa icon={'xmark'} />
                            </button>
                        )}
                    </label>
                    )}
                    {topbar && <div className={'nx-toolbar-spacer'} />}
                    {data?.admin && !welcome && (
                        <div className={'nx-segment'} role={'tablist'}>
                            <button type={'button'} data-active={type === 'mine'} onClick={() => switchType('mine')}>
                                Mine
                            </button>
                            <button type={'button'} data-active={type === 'all'} onClick={() => switchType('all')}>
                                All
                            </button>
                        </div>
                    )}
                    {config.billingModule && config.billingModule.dashboard !== false && (
                        <button type={'button'} className={'nx-btn nx-btn-create'} onClick={() => navigate({ to: '/', search: { billing: 'games' } as never })}>
                            <Fa icon={'cart-shopping'} /> Order Server
                        </button>
                    )}
                    {config.freeServers && (
                        <button type={'button'} className={'nx-btn nx-btn-create'} onClick={() => navigate({ to: '/', search: { free: 'new' } as never })}>
                            <Fa icon={'plus'} /> Create Server
                        </button>
                    )}
                    {config.layout.cardStyleUser !== false && <CardStylePicker current={variant} own={ownStyle} onPick={setOwnStyle} />}
                    <button type={'button'} className={'nx-btn'} onClick={() => setCreating(true)}>
                        <Fa icon={'folder-plus'} /> {t('dash.newFolder')}
                    </button>
                </div>

                {creating && <FolderModal editing={false} onSave={saveNewFolder} onClose={() => setCreating(false)} />}
                {editing && <FolderModal editing initial={{ name: editing.name, color: editing.color ?? '', icon: editing.icon ?? '' }} onSave={(look) => saveFolder(editing, look)} onClose={() => setEditing(null)} />}

                {isLoading && (
                    <div {...gridProps}>
                        {[0, 1, 2].map((i) => (
                            <div key={i} className={'nx-card is-skeleton'}>
                                <span className={'nx-card-dot'} data-state={'loading'} />
                                <span className={'nx-card-icon'} />
                                <div className={'nx-card-title'}>
                                    <span className={'nx-skel'} style={{ width: '40%' }} />
                                    <span className={'nx-skel short'} />
                                </div>
                                <span className={'nx-skel'} style={{ width: 120, flex: 'none' }} />
                            </div>
                        ))}
                    </div>
                )}

                {isError && (
                    <div className={'nx-empty'}>
                        <p>{t('dash.loadError')}</p>
                        <button type={'button'} className={'nx-btn'} onClick={() => refetch()}>
                            {t('dash.retry')}
                        </button>
                    </div>
                )}

                {data && total === 0 && !hasVps && (
                    <div className={'nx-empty'}>
                        <Fa icon={'server'} />
                        <p>{type === 'all' ? t('dash.noneAll') : t('dash.none')}</p>
                    </div>
                )}

                {data && total > 0 && (
                    <>
                        {groups.map(({ folder, all, servers }) => {
                            if (searching && servers.length === 0) return null;
                            const id = `f${folder.id}`;
                            const isRenaming = renaming?.id === folder.id;
                            return (
                                <Section
                                    key={folder.id}
                                    id={id}
                                    icon={
                                        <span className={'nx-folder-tile'} style={folderVars(folder.color)}>
                                            <Fa icon={folder.icon || (collapsed.includes(id) && !searching ? 'folder' : 'folder-open')} />
                                        </span>
                                    }
                                    color={folder.color || undefined}
                                    title={folder.name}
                                    editor={
                                        isRenaming ? (
                                            <form onSubmit={submitRename}>
                                                <input
                                                    autoFocus
                                                    className={'nx-rename'}
                                                    maxLength={48}
                                                    value={renaming?.name ?? ''}
                                                    onChange={(e) => setRenaming({ id: folder.id, name: e.target.value })}
                                                    onBlur={() => submitRename()}
                                                    onKeyDown={(e) => {
                                                        if (e.key === 'Escape') {
                                                            renameDone.current = true;
                                                            setRenaming(null);
                                                        }
                                                    }}
                                                />
                                            </form>
                                        ) : undefined
                                    }
                                    count={all}
                                    collapsed={collapsed.includes(id) && !searching}
                                    dropTarget={dropOn === id}
                                    onToggle={() => toggle(id)}
                                    onDrop={(server) => move(server, folder.id)}
                                    onDragState={(over) => setDropOn(over ? id : null)}
                                    actions={
                                        <>
                                            <button
                                                type={'button'}
                                                className={'nx-icon-btn'}
                                                title={t('dash.editFolder')}
                                                onClick={() => setEditing(folder)}
                                            >
                                                <Fa icon={'pen'} />
                                            </button>
                                            <button
                                                type={'button'}
                                                className={'nx-icon-btn is-danger'}
                                                title={'Delete folder'}
                                                onClick={() => removeFolder(folder)}
                                            >
                                                <Fa icon={'trash-can'} />
                                            </button>
                                        </>
                                    }
                                >
                                    {cards(servers, folder.id)}
                                </Section>
                            );
                        })}

                        {(!searching || loose.length > 0) && (
                            <Section
                                id={'loose'}
                                icon={<Fa icon={'server'} />}
                                title={folders.length ? t('dash.otherServers') : t('dash.servers')}
                                count={loose.length}
                                collapsed={collapsed.includes('loose') && !searching}
                                dropTarget={dropOn === 'loose'}
                                onToggle={() => toggle('loose')}
                                onDrop={(server) => move(server, null)}
                                onDragState={(over) => setDropOn(over ? 'loose' : null)}
                            >
                                {loose.length === 0 ? (
                                    <p className={'nx-drop-hint'}>{t('dash.allInFolders')}</p>
                                ) : (
                                    cards(loose, null)
                                )}
                            </Section>
                        )}

                        {searching && shown === 0 && (
                            <div className={'nx-empty'}>
                                <p>{t('dash.noMatch', { q: search.trim() })}</p>
                            </div>
                        )}
                    </>
                )}

                {/* Proxmox VPS & Dedicated (Theme Editor → Addons → Proxmox): the user's machines. */}
                {!searching && <VpsSection type={type} />}

                {/* Google AdSense (Theme Editor -> Addons): the "Server list" spot, under the servers. */}
                {!searching && <AdSlot place={'list'} />}

                </div>
                {(activity || discord) && (
                    <aside className={'nx-dash-side'}>
                        {discord ? <DiscordCard cfg={discord} /> : activity && <ActivityCard count={activity.count} />}
                    </aside>
                )}
                </div>

                {config.layout.style !== 'sidebar' && <Credits className={'nx-footnote'} />}
            </div>

        </div>
    );
}
