/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:6dd8db47c7
 */
import { premiumFilter, usePremiumVersion } from '@/nexora/premium/runtime';
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, DragEvent, MouseEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useNavigate } from '@tanstack/react-router';
import Fa from '@/nexora/Fa';
import { useCopy } from '@/nexora/clipboard';
import { getNexoraConfig } from '@/nexora/config';
import { EggArt, EggLogo, hasArt } from '@/nexora/eggs';
import type { DashFolder, DashServer, ServerStats } from '@/nexora/dashboard/api';
import { getStats, sendPower } from '@/nexora/dashboard/api';
import LocationBadge from '@/nexora/dashboard/Location';
import { FreeBadge, FreeChip } from '@/nexora/free/FreeTimer';
import { percent, size, sizeLimit } from '@/nexora/dashboard/format';
import { t, useLang } from '@/nexora/i18n';

interface Props {
    server: DashServer;
    folders: DashFolder[];
    folderId: number | null;
    imageOpacity: number;
    onMove: (server: string, folder: number | null) => void;
    /** 1.8.30: usage from the dashboard's one request for all cards (undefined: not in it). */
    live?: ServerStats;
    /** 1.8.30: state of that request; 'failed' or missing from it -> the card asks on its own. */
    batch?: 'loading' | 'ready' | 'failed';
}

/** Uptime from milliseconds: 3d 4h, 2h 5m, 4m. */
function uptimeText(ms: number): string {
    const s = Math.floor(Math.max(0, ms) / 1000);
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    const m = Math.floor((s % 3600) / 60);
    return d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m}m` : `${Math.max(1, m)}m`;
}

const STATE_KEY = { running: 'state.running', starting: 'state.starting', stopping: 'state.stopping', offline: 'state.offline' } as const;

function cores(limit: number): string {
    if (limit <= 0) return '∞';
    const n = Math.round(limit) / 100;
    return `${n} ${n === 1 ? t('card.core') : t('card.cores')}`;
}

function Stat({ label, icon, used, limit, fill, kind }: { label: string; icon: string; used: string; limit: string; fill: number; kind: string }) {
    return (
        <div className={'nx-cstat'} data-kind={kind} title={`${label}: ${used} / ${limit}`}>
            <span className={'nx-cstat-label'}>
                <Fa icon={icon} className={'nx-cstat-icon'} />
                <span>{label}</span>
            </span>
            <span className={'nx-cstat-value'}>
                <b>{used}</b>
                <span> / {limit}</span>
            </span>
            <span className={'nx-cstat-bar'} aria-hidden>
                <span data-level={fill >= 90 ? 'high' : fill >= 70 ? 'mid' : 'low'} style={{ width: `${fill}%` }} />
            </span>
        </div>
    );
}

export default function ServerCard({ server, folders, folderId, imageOpacity, onMove, live, batch }: Props) {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const [menu, setMenu] = useState(false);
    const [powering, setPowering] = useState(false);
    const { copied: copiedKey, copy: copyAddress } = useCopy();
    const copied = copiedKey === 'address';
    const menuRef = useRef<HTMLDivElement>(null);

    // Installing / suspended servers have no live stats worth asking for.
    const blocked = server.status !== null && server.status !== '';
    // 1.8.30: the dashboard asks for all cards at once; a card only asks on its own when that answer misses it
    // (a node that did not answer, an older Wings) or failed. Without the dashboard request (batch undefined) as before.
    const own = !blocked && (batch === undefined || batch === 'failed' || (batch === 'ready' && !live));
    const { data: ownStats, isError: ownError } = useQuery({
        queryKey: ['nexora', 'stats', server.id],
        queryFn: () => getStats(server.id),
        enabled: own,
        refetchInterval: 30_000,
        staleTime: 15_000,
        retry: 1,
    });
    const stats = live ?? (own ? ownStats : undefined);
    const isError = own && ownError;

    useEffect(() => {
        if (!menu) return;
        const close = (e: globalThis.MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenu(false);
        };
        document.addEventListener('mousedown', close);
        return () => document.removeEventListener('mousedown', close);
    }, [menu]);

    const { server: serverPages, layout } = getNexoraConfig();
    const shownStats = layout.cardStats ?? 'all';
    const showFlag = layout.cardFlag !== false;
    const showAddress = layout.cardAddress !== false;
    useLang();
    const buttonLabel = !layout.cardButton || layout.cardButton === 'Manage' ? t('card.manage') : layout.cardButton;
    const href = `/server/${server.id}${serverPages.sidebar && serverPages.landing === 'overview' ? '/overview' : ''}`;
    const open = (e: MouseEvent<HTMLAnchorElement>) => {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        navigate({ to: href as never });
    };

    const stop = (e: MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
    };

    const copy = (e: MouseEvent) => {
        stop(e);
        copyAddress('address', server.address);
    };

    const onDragStart = (e: DragEvent<HTMLAnchorElement>) => {
        e.dataTransfer.setData('application/x-nexora-server', server.id);
        e.dataTransfer.setData('text/plain', server.name);
        e.dataTransfer.effectAllowed = 'move';
    };

    let state = 'unknown';
    let stateLabel = t('state.unknown');
    if (server.status === 'suspended') {
        state = 'suspended';
        stateLabel = t('state.suspended');
    } else if (server.status === 'installing' || server.status === 'restoring_backup') {
        state = 'installing';
        stateLabel = server.status === 'installing' ? t('state.installing') : t('state.restoring');
    } else if (server.status === 'install_failed') {
        state = 'suspended';
        stateLabel = t('state.failed');
    } else if (stats) {
        state = stats.state;
        stateLabel = stats.state in STATE_KEY ? t(STATE_KEY[stats.state as keyof typeof STATE_KEY]) : stats.state;
    } else if (!isError) {
        state = 'loading';
        stateLabel = '';
    }
    // 1.8.40 Storage Hosting: a box is reachable over SFTP whether its container runs or not.
    if (server.storage && stats && !blocked) {
        state = 'running';
        stateLabel = 'Ready';
    }

    // 1.8.43 Premium Addons (Server Branding): the server's own banner, icon, colour and tagline.
    usePremiumVersion();
    const brandImage = premiumFilter('server.image', server.id, server.image ?? null) ?? null;
    const brandIcon = premiumFilter('server.icon', server.id, null) ?? null;
    const brandAccent = premiumFilter('server.accent', server.id, null) ?? null;
    const brandTagline = premiumFilter('server.tagline', server.id, null) ?? null;

    const art = hasArt(server);
    const style: CSSProperties | undefined = brandImage || art
        ? ({ '--nx-card-image': `url("${brandImage}")`, '--nx-card-image-opacity': imageOpacity / 100 } as CSSProperties)
        : undefined;

    // 1.8.30: quick start / stop on the card (Layout -> Server Cards (more)).
    const running = state === 'running' || state === 'starting';
    const powerSignal: 'start' | 'stop' | null =
        layout.cardPower && server.power && !blocked && !server.storage && ['running', 'starting', 'stopping', 'offline'].includes(state)
            ? running || state === 'stopping'
                ? server.power.stop
                    ? 'stop'
                    : null
                : server.power.start
                  ? 'start'
                  : null
            : null;
    const quickPower = (e: MouseEvent) => {
        stop(e);
        if (!powerSignal || powering) return;
        setPowering(true);
        sendPower(server.id, powerSignal)
            .then(() => {
                toast.success(powerSignal === 'start' ? t('card.starting', { name: server.name }) : t('card.stopping', { name: server.name }));
                window.setTimeout(() => {
                    void queryClient.invalidateQueries({ queryKey: ['nexora', 'stats-batch'] });
                    void queryClient.invalidateQueries({ queryKey: ['nexora', 'stats', server.id] });
                }, 1500);
            })
            .catch((err: unknown) => toast.error(err instanceof Error ? err.message : 'Something went wrong.'))
            .finally(() => window.setTimeout(() => setPowering(false), 1500));
    };

    const cpuLimit = server.limits.cpu;
    // Suspended / installing servers show the status in place of the usage, like the reference design.
    const showStatus = blocked || (isError && !stats);
    return (
        <a
            href={href}
            onClick={open}
            draggable
            onDragStart={onDragStart}
            className={'nx-card' + (brandImage ? ' has-image' : '') + (art && !brandImage ? ' has-art' : '') + (menu ? ' menu-open' : '')}
            data-state={state}
            data-storage={server.storage ? '' : undefined}
            data-brand={brandAccent ? '' : undefined}
            style={brandAccent ? { ...style, ['--nx-brand' as string]: brandAccent } : style}
            aria-label={server.name}
        >
            <span
                className={'nx-card-cover'}
                style={brandImage ? { backgroundImage: `url("${brandImage}")` } : undefined}
                aria-hidden
            >
                {art && !brandImage && <EggArt kind={server.kind} />}
            </span>
            <span className={'nx-card-dot'} data-state={state} title={stateLabel || 'Loading'} aria-hidden />

            <span className={'nx-card-icon'} aria-hidden>
                {brandIcon ? <img className={'nx-card-brandicon'} src={brandIcon} alt={''} /> : <EggLogo server={server} />}
            </span>

            <div className={'nx-card-title'}>
                <strong title={server.name}>
                    {server.free && <FreeBadge />}
                    {server.name}
                </strong>
                {brandTagline && <span className={'nx-card-tagline'}>{brandTagline}</span>}
                {!showAddress ? null : server.address ? (
                    <button type={'button'} className={'nx-address'} onClick={copy} title={t('card.copy')}>
                        <span className={'nx-ip'}>{server.address}</span>
                        {copied ? <Fa icon={'check'} /> : <Fa icon={'copy'} />}
                    </button>
                ) : (
                    <span className={'nx-address is-empty'}>{server.description || t('card.noAllocation')}</span>
                )}
                {/* Grid / image cards (1.56.0): status and location under the name. */}
                <span className={'nx-card-meta'}>
                    {state !== 'loading' && stateLabel && (
                        <span className={'nx-card-pill'} data-state={state}>
                            <i aria-hidden />
                            {stateLabel}
                        </span>
                    )}
                    {showFlag && <LocationBadge location={server.location} />}
                </span>
                {/* 1.8.30: Layout -> Server Cards (more) -> Show Uptime */}
                {layout.cardUptime && stats && state === 'running' && stats.uptime > 0 && (
                    <span className={'nx-card-up'} title={t('card.uptime')}>
                        <Fa icon={'clock'} /> {uptimeText(stats.uptime)}
                    </span>
                )}
                {server.free && <FreeChip id={server.id} free={server.free} compact />}
                {/* 1.8.22: why it is suspended (written by the administrator). */}
                {server.status === 'suspended' && server.suspend_reason && (
                    <span className={'nx-card-reason'} title={server.suspend_reason}>
                        <Fa icon={'ban'} /> {server.suspend_reason}
                    </span>
                )}
                {server.admin_owner && !server.owner && server.admin_owner.username && (
                    <span className={'nx-card-owner'} title={'Admin only: the owner of this server'}>
                        <Fa icon={'user'} /> {server.admin_owner.username}
                    </span>
                )}
            </div>

            {/* Grid / image cards (1.56.0): the address on its own line, readable and copyable. */}
            {showAddress && (
                <button
                    type={'button'}
                    className={'nx-card-addr'}
                    data-empty={server.address ? undefined : ''}
                    data-copied={copied ? '' : undefined}
                    onClick={server.address ? copy : stop}
                    title={server.address ? t('card.copy') : undefined}
                >
                    <Fa icon={server.address ? 'network-wired' : 'circle-info'} className={'nx-card-addr-icon'} />
                    <span className={'nx-ip'}>{server.address || server.description || t('card.noAllocation')}</span>
                    {server.address && (
                        <span className={'nx-card-addr-copy'}>
                            <Fa icon={copied ? 'check' : 'copy'} />
                        </span>
                    )}
                </button>
            )}

            <div className={'nx-card-info'}>
                {showFlag && <LocationBadge location={server.location} />}
                {showStatus ? (
                    <span className={'nx-card-status'} data-state={state}>
                        {stateLabel || 'Unavailable'}
                    </span>
                ) : server.storage ? (
                    // 1.8.40 Storage Hosting: a storage box shows how full it is instead of memory / CPU.
                    <div className={'nx-card-storage'}>
                        <span className={'nx-card-storage-top'}>
                            <span className={'nx-card-storage-tag'}>
                                <Fa icon={'box-archive'} /> {getNexoraConfig().storage?.title || 'Storage'}
                            </span>
                            <span className={'nx-card-storage-num'}>
                                <b>{stats ? size(stats.disk) : '—'}</b> / {sizeLimit(server.limits.disk)}
                            </span>
                        </span>
                        <span className={'nx-cstat-bar'} aria-hidden>
                            {(() => {
                                const fill = stats ? percent(stats.disk, server.limits.disk * 1024 * 1024) : 0;
                                return <span data-level={fill >= 90 ? 'high' : fill >= 70 ? 'mid' : 'low'} style={{ width: `${fill}%` }} />;
                            })()}
                        </span>
                    </div>
                ) : (
                    shownStats !== 'none' && (
                    <div className={'nx-cstats'} data-count={shownStats === 'all' ? 3 : shownStats === 'memcpu' ? 2 : 1}>
                        <Stat
                            kind={'memory'}
                            icon={'memory'}
                            label={t('card.memory')}
                            used={stats ? size(stats.memory) : '—'}
                            limit={sizeLimit(server.limits.memory)}
                            fill={stats ? percent(stats.memory, server.limits.memory * 1024 * 1024) : 0}
                        />
                        {shownStats === 'all' && (
                        <Stat
                            kind={'disk'}
                            icon={'hard-drive'}
                            label={t('card.disk')}
                            used={stats ? size(stats.disk) : '—'}
                            limit={sizeLimit(server.limits.disk)}
                            fill={stats ? percent(stats.disk, server.limits.disk * 1024 * 1024) : 0}
                        />
                        )}
                        {(shownStats === 'all' || shownStats === 'memcpu') && (
                        <Stat
                            kind={'cpu'}
                            icon={'microchip'}
                            label={t('card.cpu')}
                            used={stats ? `${stats.cpu.toFixed(1)}%` : '—'}
                            limit={cores(cpuLimit)}
                            fill={stats ? percent(stats.cpu, cpuLimit) : 0}
                        />
                        )}
                    </div>
                    )
                )}
            </div>

            <div className={'nx-card-actions'}>
                {server.admin_id ? (
                    <button
                        type={'button'}
                        className={'nx-admin-manage'}
                        title={'Admin only: manage this server in the admin area'}
                        onClick={(e) => {
                            stop(e);
                            navigate({ to: `/panel/servers/${server.admin_id}` as never });
                        }}
                    >
                        <Fa icon={'shield-halved'} /> <span>Manage</span>
                    </button>
                ) : null}
                {powerSignal && (
                    <button
                        type={'button'}
                        className={'nx-card-power'}
                        data-signal={powerSignal}
                        onClick={quickPower}
                        disabled={powering}
                        title={powerSignal === 'start' ? t('card.start') : t('card.stop')}
                        aria-label={powerSignal === 'start' ? t('card.start') : t('card.stop')}
                    >
                        <Fa icon={powering ? 'circle-notch' : powerSignal === 'start' ? 'play' : 'stop'} className={powering ? 'fa-spin' : undefined} />
                    </button>
                )}
                <span className={'nx-manage'} title={buttonLabel}>
                    <span className={'nx-manage-text'}>{buttonLabel}</span> <Fa icon={'sliders'} />
                </span>
                <div className={'nx-menu-wrap'} ref={menuRef}>
                    <button
                        type={'button'}
                        className={'nx-icon-btn'}
                        aria-label={t('card.options')}
                        onClick={(e) => {
                            stop(e);
                            setMenu((v) => !v);
                        }}
                    >
                        <Fa icon={'ellipsis-vertical'} />
                    </button>
                    {menu && (
                        <div className={'nx-menu'} role={'menu'} onClick={stop}>
                            {server.admin_id ? (
                                <>
                                    <p className={'nx-menu-title nx-menu-admin'}>
                                        <Fa icon={'shield-halved'} /> Admin only
                                    </p>
                                    {[
                                        { icon: 'sliders', label: 'Manage server', to: `/panel/servers/${server.admin_id}` },
                                        server.admin_node ? { icon: 'server', label: 'Open node', to: `/panel/nodes/${server.admin_node}` } : null,
                                        server.admin_owner ? { icon: 'user', label: server.admin_owner.username ? `Owner: ${server.admin_owner.username}` : 'Owner', to: `/panel/users/${server.admin_owner.id}` } : null,
                                    ]
                                        .filter((x): x is { icon: string; label: string; to: string } => x !== null)
                                        .map((x) => (
                                            <button
                                                key={x.to}
                                                type={'button'}
                                                role={'menuitem'}
                                                onClick={(e) => {
                                                    stop(e);
                                                    setMenu(false);
                                                    navigate({ to: x.to as never });
                                                }}
                                            >
                                                <Fa icon={x.icon} /> {x.label}
                                            </button>
                                        ))}
                                    <span className={'nx-menu-sep'} aria-hidden />
                                </>
                            ) : null}
                            <p className={'nx-menu-title'}>{t('card.moveTo')}</p>
                            {folders.length === 0 && <p className={'nx-menu-empty'}>{t('card.createFirst')}</p>}
                            {folders.map((f) => (
                                <button
                                    key={f.id}
                                    type={'button'}
                                    role={'menuitem'}
                                    disabled={f.id === folderId}
                                    onClick={(e) => {
                                        stop(e);
                                        setMenu(false);
                                        onMove(server.id, f.id);
                                    }}
                                >
                                    <Fa icon={'folder'} /> {f.name}
                                </button>
                            ))}
                            {folderId !== null && (
                                <button
                                    type={'button'}
                                    role={'menuitem'}
                                    onClick={(e) => {
                                        stop(e);
                                        setMenu(false);
                                        onMove(server.id, null);
                                    }}
                                >
                                    <Fa icon={'folder-minus'} /> {t('card.removeFolder')}
                                </button>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </a>
    );
}
