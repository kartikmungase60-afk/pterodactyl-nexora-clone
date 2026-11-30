/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:d483d64b9e
 */
import { useEffect, useState } from 'react';
import type { DragEvent, MouseEvent, ReactNode } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import GameLogo from '@/nexora/GameLogo';
import type { Game } from '@/nexora/GameLogo';
import { EggArt, EggLogo, hasArt } from '@/nexora/eggs';
import { useCopy } from '@/nexora/clipboard';
import Chart from '@/nexora/server/Chart';
import RingGauge from '@/nexora/server/RingGauge';
import BillingCard from '@/nexora/server/BillingCard';
import type { ChartSeries } from '@/nexora/server/Chart';
import { useLiveStats } from '@/nexora/server/liveStats';
import { can, sendPower } from '@/nexora/dashboard/api';
import type { PowerSignal } from '@/nexora/dashboard/api';
import { getNexoraConfig } from '@/nexora/config';
import type { OverviewBlock } from '@/nexora/config';
import { bytes, duration, mib, percent } from '@/nexora/dashboard/format';
import { serverState, useServerDetails } from '@/nexora/useServer';
import { ResourceAlertBanner, useResourceAlerts } from '@/nexora/server/ResourceAlerts';
import { askConfirm } from '@/nexora/dialog';
import LocationBadge from '@/nexora/dashboard/Location';
import { FreeNotice, FreeRenewControl } from '@/nexora/free/FreeTimer';
import { arrangeOverview, toUserLayout, useUserOverviewLayout } from '@/nexora/server/useOverviewLayout';
import type { ArrangedBlock } from '@/nexora/server/useOverviewLayout';

const BLOCK_LABELS: Record<string, string> = {
    hero: 'Banner',
    stats: 'Stat Cards',
    billing: 'Billing',
    cpu: 'CPU',
    memory: 'Memory',
    disk: 'Disk',
    network: 'Network',
    info: 'Server Information',
    actions: 'Quick Actions',
};
const WIDTHS: [number, string, string][] = [
    [3, '\u00BC', 'A quarter of the width'],
    [4, '\u2153', 'A third of the width'],
    [6, '\u00BD', 'Half of the width'],
    [8, '\u2154', 'Two thirds of the width'],
    [12, 'Full', 'Full width'],
];

/** 1.8.46: 'wide' (12 columns), 'tablet' (two columns) or 'phone' (one column), from the window width. */
function useOverviewWidth(): 'wide' | 'tablet' | 'phone' {
    const read = () => (typeof window === 'undefined' ? 'wide' : window.innerWidth <= 640 ? 'phone' : window.innerWidth <= 1100 ? 'tablet' : 'wide');
    const [mode, setMode] = useState<'wide' | 'tablet' | 'phone'>(read);
    useEffect(() => {
        const on = () => setMode(read());
        window.addEventListener('resize', on);
        return () => window.removeEventListener('resize', on);
    }, []);
    return mode;
}

/**
 * 1.8.46: the widths the blocks really get, so every row is filled edge to edge: when the next block does not fit in
 * the row any more, the last block of the row grows to the end of it (no empty holes, whatever widths were picked).
 * On tablets small blocks become half width and two-thirds blocks full width; on phones every block is full width.
 */
export function fitSpans(spans: number[], mode: 'wide' | 'tablet' | 'phone'): number[] {
    const wanted = spans.map((s) => {
        const v = Math.max(1, Math.min(12, s || 12));
        if (mode === 'phone') return 12;
        if (mode === 'tablet') return v <= 6 ? 6 : 12;
        return v;
    });
    const out = [...wanted];
    let used = 0;
    let last = -1;
    wanted.forEach((w, i) => {
        if (used + w > 12 && last >= 0) {
            out[last] += 12 - used;
            used = 0;
        }
        used += w;
        last = i;
        if (used === 12) used = 0;
    });
    if (used > 0 && last >= 0) out[last] += 12 - used;
    return out;
}

/** Used when the panel sends no layout (old cached config): the same look as before the layout editor. */
const FALLBACK_LAYOUT: OverviewBlock[] = [
    { id: 'hero', on: true, span: 12 },
    { id: 'stats', on: true, span: 12 },
    { id: 'billing', on: true, span: 12 },
    { id: 'cpu', on: true, span: 4, style: 'chart' },
    { id: 'memory', on: true, span: 4, style: 'chart' },
    { id: 'disk', on: true, span: 4, style: 'ring' },
    { id: 'network', on: true, span: 12 },
    { id: 'info', on: true, span: 6 },
    { id: 'actions', on: true, span: 6 },
];

function Stat({ icon, value, limit, label, fill, onClick, action, alert }: {
    icon: string;
    value: ReactNode;
    limit?: string;
    label: string;
    fill?: number;
    onClick?: () => void;
    action?: ReactNode;
    alert?: 'warn' | 'crit';
}) {
    const content = (
        <>
            <span className={'nx-stat-icon'}>
                <Fa icon={icon} />
            </span>
            <span className={'nx-stat-body'}>
                <span className={'nx-stat-value'}>
                    {value}
                    {limit && <small> / {limit}</small>}
                </span>
                <span className={'nx-stat-label'}>{label}</span>
            </span>
            {action}
            {fill !== undefined && (
                <span className={'nx-stat-bar'}>
                    <span style={{ width: `${fill}%` }} data-level={fill >= 90 ? 'high' : fill >= 70 ? 'mid' : 'low'} />
                </span>
            )}
        </>
    );

    return onClick ? (
        <button type={'button'} className={'nx-stat is-button'} data-alert={alert} onClick={onClick}>
            {content}
        </button>
    ) : (
        <div className={'nx-stat'} data-alert={alert}>
            {content}
        </div>
    );
}

/**
 * banner (1.76.0): the server banner with the navigation bar is shown above this page (Theme Editor -> Sidebar ->
 * Server Navigation Bar), so the title bar keeps only the "Customize" button.
 */
export default function ServerOverview({ id, banner }: { id: string; banner?: boolean }) {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { data: server, isLoading, isError } = useServerDetails(id);
    const live = useLiveStats(id);
    const stats = live.updated ? live : null;
    const failed = live.failed;
    const ov = getNexoraConfig().overview;
    const { copied, copy } = useCopy();
    const [pending, setPending] = useState<PowerSignal | null>(null);
    // Theme Editor -> Layout -> Overview Page -> Let Users Arrange the Overview.
    const userOpts = ov?.user ?? null;
    const [userLayout, saveUserLayout] = useUserOverviewLayout(Boolean(userOpts));
    const [editing, setEditing] = useState(false);
    const [dragId, setDragId] = useState<string | null>(null);
    const widthMode = useOverviewWidth();
    const [overId, setOverId] = useState<string | null>(null);

    // Resource Alerts addon: pop-ups and banner when RAM, CPU or disk get close to the limit.
    const openPage = (path: string) => navigate({ to: `/server/${id}${path}` as never });
    const alerts = useResourceAlerts(id, stats ? { cpu: stats.cpu, memory: stats.memory, disk: stats.disk } : null, server?.limits, openPage);
    const alertOf = (key: 'cpu' | 'memory' | 'disk') => alerts.find((a) => a.key === key)?.level;

    const go = (path: string) => (e?: MouseEvent) => {
        if (e && (e.button !== 0 || e.metaKey || e.ctrlKey)) return;
        e?.preventDefault();
        navigate({ to: `/server/${id}${path}` as never });
    };

    if (isError) {
        return (
            <div className={'nx-page'}>
                <div className={'nx-empty'}>
                    <Fa icon={'server'} />
                    <p>This server does not exist or you do not have access to it.</p>
                </div>
            </div>
        );
    }

    const p = server?.permissions;
    const { state, label } = serverState(server?.status, stats?.state, failed);
    const limits = server?.limits;
    const blocked = server?.status === 'suspended' || server?.status === 'installing' || server?.status === 'install_failed';

    const power = (signal: PowerSignal) => {
        if (signal === 'kill') {
            void askConfirm({ title: 'Kill the server?', text: 'The process is stopped at once, unsaved data may be lost. Use Stop for a clean shutdown.', tone: 'danger', icon: 'skull', confirm: 'Kill' }).then(
                (ok) => {
                    if (ok) send(signal);
                },
            );
            return;
        }
        send(signal);
    };

    const send = (signal: PowerSignal) => {
        setPending(signal);
        sendPower(id, signal)
            .then(() => {
                toast.success(`${signal.charAt(0).toUpperCase() + signal.slice(1)} signal sent.`);
                setTimeout(() => queryClient.invalidateQueries({ queryKey: ['nexora', 'stats', id] }), 1200);
            })
            .catch((e: Error) => toast.error(e.message))
            .finally(() => setPending(null));
    };

    const running = state === 'running' || state === 'starting';
    // Theme Editor → Layout → Start / Restart / Stop / Kill Buttons: names, separate Kill button.
    const pw = getNexoraConfig().server.power;
    const ptext = (signal: PowerSignal, fallback: string) => pw?.text?.[signal] || fallback;
    const stopButtons: { signal: PowerSignal; icon: string; title: string; show: boolean; tone?: string }[] = pw?.kill
        ? [
              { signal: 'stop', icon: 'stop', title: ptext('stop', 'Stop'), show: can(p, 'control.stop'), tone: 'bad' },
              { signal: 'kill', icon: 'skull', title: ptext('kill', 'Kill'), show: can(p, 'control.stop'), tone: 'bad' },
          ]
        : [
              state === 'stopping'
                  ? { signal: 'kill', icon: 'skull', title: ptext('kill', 'Kill'), show: can(p, 'control.stop'), tone: 'bad' }
                  : { signal: 'stop', icon: 'stop', title: ptext('stop', 'Stop'), show: can(p, 'control.stop'), tone: 'bad' },
          ];
    const powerButtons: { signal: PowerSignal; icon: string; title: string; show: boolean; tone?: string }[] = [
        { signal: 'start', icon: 'play', title: ptext('start', 'Start'), show: can(p, 'control.start'), tone: 'ok' },
        { signal: 'restart', icon: 'rotate-right', title: ptext('restart', 'Restart'), show: can(p, 'control.restart') },
        ...stopButtons,
    ];

    const memLimit = (limits?.memory ?? 0) * 1024 * 1024;
    const diskLimit = (limits?.disk ?? 0) * 1024 * 1024;
    const cpuLimit = limits?.cpu ?? 0;

    const actions = [
        { path: '', icon: 'terminal', label: 'Console', show: true },
        { path: '/files', icon: 'folder-open', label: 'Files', show: can(p, 'file.*') },
        { path: '/recycle-bin', icon: 'trash-can-arrow-up', label: 'Recycle Bin', show: Boolean(server?.recycle) && can(p, 'file.*') },
        { path: '/plugins', icon: 'puzzle-piece', label: 'Plugin Manager', show: Boolean(server?.plugins) },
        { path: '/software', icon: 'code-branch', label: 'Versions Manager', show: Boolean(server?.software) },
        { path: '/world', icon: 'earth-europe', label: 'World Manager', show: Boolean(server?.world) },
        { path: '/mods', icon: 'cubes', label: 'Mods Manager', show: Boolean(server?.mods) },
        { path: '/hytale', icon: 'puzzle-piece', game: 'hytale' as Game, label: 'Hytale Plugins', show: Boolean(server?.hytale) },
        { path: '/players', icon: 'user-group', label: 'Players Manager', show: Boolean(server?.players) },
        { path: '/properties', icon: 'screwdriver-wrench', label: 'Server Properties', show: Boolean(server?.properties) },
        { path: '/map', icon: 'map-location-dot', label: 'World Viewer', show: Boolean(server?.map) },
        { path: '/artifacts', icon: 'sliders', game: 'fivem' as Game, label: 'FiveM Manager', show: Boolean(server?.fivem) },
        { path: '/rust', icon: 'puzzle-piece', game: 'rust' as Game, label: 'Rust Mods', show: Boolean(server?.rust) },
        { path: '/rust-wipes', icon: 'broom', label: 'Rust Wipes', show: Boolean(server?.rust_wipes) },
        { path: '/rust-players', icon: 'user-group', label: 'Rust Players', show: Boolean(server?.rust_players) },
        { path: '/dayz', icon: 'cubes', game: 'dayz' as Game, label: 'DayZ Mods', show: Boolean(server?.dayz) },
        { path: '/subdomains', icon: 'globe', label: 'Subdomains', show: Boolean(server?.subdomains) },
        { path: '/egg-switch', icon: 'right-left', label: 'Egg Switcher', show: Boolean(server?.eggswitch) },
        { path: '/transfer', icon: 'cloud-arrow-down', label: 'Server Transfer', show: Boolean(server?.transfer) },
        { path: '/backups', icon: 'cloud-arrow-up', label: 'Backups', show: can(p, 'backup.*') },
        { path: '/databases', icon: 'database', label: 'Databases', show: can(p, 'database.*') },
        { path: '/schedules', icon: 'calendar-days', label: 'Schedules', show: can(p, 'schedule.*') },
        { path: '/settings', icon: 'sliders', label: 'Settings', show: can(p, ['settings.*', 'file.sftp']) },
    ].filter((a) => a.show);

    const height = ov?.height ?? 150;
    const ringSize = ov?.ringSize ?? 150;
    const ringWidth = ov?.ringWidth ?? 12;
    const ringRound = ov?.ringRound !== false;
    const adminLayout = ov?.layout && ov.layout.length > 0 ? ov.layout : FALLBACK_LAYOUT;
    // The admin's blocks (switched on) in the order, width and visibility the user chose, when the admin allows it.
    const arranged = arrangeOverview(
        adminLayout.filter((b) => b.on),
        userLayout,
        { hide: Boolean(userOpts?.hide), resize: Boolean(userOpts?.resize) },
    );
    const commit = (next: ArrangedBlock[]) => saveUserLayout(toUserLayout(next));
    const moveTo = (fromId: string, toId: string) => {
        const from = arranged.findIndex((b) => b.id === fromId);
        const to = arranged.findIndex((b) => b.id === toId);
        if (from < 0 || to < 0 || from === to) return;
        const next = [...arranged];
        next.splice(to, 0, next.splice(from, 1)[0]);
        commit(next);
    };
    const patchBlock = (blockId: string, change: Partial<ArrangedBlock>) => commit(arranged.map((b) => (b.id === blockId ? { ...b, ...change } : b)));

    /** CPU, memory and disk: same numbers for the chart and for the ring. */
    const cpuPct = !stats ? 0 : cpuLimit > 0 ? percent(stats.cpu, cpuLimit) : Math.min(100, stats.cpu);
    const resources: Record<'cpu' | 'memory' | 'disk', {
        title: string;
        color: string;
        chartValue: ReactNode;
        series: ChartSeries[];
        limit: number;
        floor: number;
        format: (v: number) => string;
        ring: { pct: number | null; center: ReactNode; caption: string; used: string; free: string; max: string };
    }> = {
        cpu: {
            title: 'CPU Load',
            color: 'var(--nx-chart-cpu, var(--primary))',
            chartValue: stats ? `${stats.cpu.toFixed(1)}%` : '',
            series: [{ key: 'cpu', label: 'CPU', color: 'var(--nx-chart-cpu, var(--primary))' }],
            limit: cpuLimit,
            floor: 10,
            format: (v) => `${v < 10 && v > 0 ? v.toFixed(1) : v.toFixed(0)}%`,
            ring: {
                pct: cpuPct,
                center: stats ? `${Math.round(cpuPct)}%` : '—',
                caption: cpuLimit > 0 ? 'of limit' : 'of 1 core',
                used: stats ? `${stats.cpu.toFixed(1)}%` : '—',
                free: stats && cpuLimit > 0 ? `${Math.max(0, cpuLimit - stats.cpu).toFixed(1)}%` : '—',
                max: cpuLimit > 0 ? `${cpuLimit}%` : '∞',
            },
        },
        memory: {
            title: 'Memory',
            color: 'var(--nx-chart-mem, #a78bfa)',
            chartValue: stats ? bytes(stats.memory) : '',
            series: [{ key: 'memory', label: 'Memory', color: 'var(--nx-chart-mem, #a78bfa)' }],
            limit: memLimit,
            floor: 64 * 1048576,
            format: (v) => bytes(v),
            ring: {
                pct: !stats ? 0 : memLimit > 0 ? percent(stats.memory, memLimit) : null,
                center: !stats ? '—' : memLimit > 0 ? `${Math.round(percent(stats.memory, memLimit))}%` : bytes(stats.memory),
                caption: memLimit > 0 ? 'used' : 'no limit',
                used: stats ? bytes(stats.memory) : '—',
                free: stats && memLimit > 0 ? bytes(Math.max(0, memLimit - stats.memory)) : '—',
                max: mib(limits?.memory ?? 0),
            },
        },
        disk: {
            title: 'Disk',
            color: 'var(--nx-chart-disk, #f59e0b)',
            chartValue: stats ? bytes(stats.disk) : '',
            series: [{ key: 'disk', label: 'Disk', color: 'var(--nx-chart-disk, #f59e0b)' }],
            limit: diskLimit,
            floor: 64 * 1048576,
            format: (v) => bytes(v),
            ring: {
                pct: !stats ? 0 : diskLimit > 0 ? percent(stats.disk, diskLimit) : null,
                center: !stats ? '—' : diskLimit > 0 ? `${Math.round(percent(stats.disk, diskLimit))}%` : bytes(stats.disk),
                caption: diskLimit > 0 ? 'full' : 'no limit',
                used: stats ? bytes(stats.disk) : '—',
                free: stats && diskLimit > 0 ? bytes(Math.max(0, diskLimit - stats.disk)) : '—',
                max: mib(limits?.disk ?? 0),
            },
        },
    };

    const resourceBox = (key: 'cpu' | 'memory' | 'disk', style: 'chart' | 'ring' | 'both') => {
        const r = resources[key];
        const ring = (
            <div className={'nx-ring-wrap'}>
                <RingGauge
                    value={r.ring.pct}
                    color={r.color}
                    size={ringSize}
                    thickness={ringWidth}
                    round={ringRound}
                    center={r.ring.center}
                    caption={r.ring.caption}
                    label={r.title}
                />
                <dl className={'nx-ring-legend'}>
                    <div>
                        <dt>
                            <i style={{ background: r.color }} /> Used
                        </dt>
                        <dd>{r.ring.used}</dd>
                    </div>
                    <div>
                        <dt>
                            <i className={'is-free'} /> Free
                        </dt>
                        <dd>{r.ring.free}</dd>
                    </div>
                    <div>
                        <dt>
                            <Fa icon={'lock'} /> Limit
                        </dt>
                        <dd>{r.ring.max}</dd>
                    </div>
                </dl>
            </div>
        );
        const chart = <Chart samples={live.samples} series={r.series} limit={r.limit} floor={r.floor} format={r.format} height={height} />;

        return (
            <div className={'nx-box nx-chart-box' + (style !== 'chart' ? ' has-ring' : '')}>
                <div className={'nx-box-head'}>
                    <h3>{r.title}</h3>
                    <span className={'nx-box-value'}>{style === 'ring' ? r.ring.used : r.chartValue}</span>
                </div>
                {style !== 'chart' && ring}
                {style !== 'ring' && chart}
            </div>
        );
    };

    const networkBox = (
        <div className={'nx-box nx-chart-box'}>
            <div className={'nx-box-head'}>
                <h3>Network</h3>
                <span className={'nx-box-value'}>
                    <span className={'nx-legend'}>
                        <span style={{ color: 'var(--nx-chart-rx, var(--nx-ok))' }}>
                            <Fa icon={'arrow-down'} /> {bytes(live.rxRate)}/s
                        </span>
                        <span style={{ color: 'var(--nx-chart-tx, #38bdf8)' }}>
                            <Fa icon={'arrow-up'} /> {bytes(live.txRate)}/s
                        </span>
                    </span>
                </span>
            </div>
            <Chart
                samples={live.samples}
                series={[
                    { key: 'rx', label: 'In', color: 'var(--nx-chart-rx, var(--nx-ok))' },
                    { key: 'tx', label: 'Out', color: 'var(--nx-chart-tx, #38bdf8)' },
                ]}
                floor={1024}
                format={(v) => `${bytes(v)}/s`}
                height={height}
            />
        </div>
    );

    const infoBox = (
                <div className={'nx-box'}>
                    <div className={'nx-box-head'}>
                        <h3>
                            <Fa icon={'circle-info'} className={'nx-accent'} /> Server Information
                        </h3>
                    </div>
                    <dl className={'nx-info'}>
                        {[
                            { icon: 'server', label: 'Node', value: server?.node },
                            { icon: 'egg', label: 'Egg', value: server?.egg },
                            { icon: 'hashtag', label: 'Server ID', value: server?.id, copy: true },
                            { icon: 'fingerprint', label: 'Server UUID', value: server?.uuid, copy: true },
                            {
                                icon: 'layer-group',
                                label: 'Limits',
                                value: server
                                    ? `${server.feature_limits.databases} databases · ${server.feature_limits.backups} backups · ${server.feature_limits.allocations} ports`
                                    : undefined,
                            },
                        ]
                            .filter((row) => isLoading || row.value)
                            .map((row) => (
                                <div key={row.label} className={'nx-info-row'}>
                                    <dt>
                                        <Fa icon={row.icon} /> {row.label}
                                    </dt>
                                    <dd>
                                        {row.copy && row.value ? (
                                            <button type={'button'} onClick={() => copy(row.label, row.value as string)} title={'Copy'}>
                                                <code>{row.value}</code>
                                                <Fa icon={copied === row.label ? 'check' : 'copy'} />
                                            </button>
                                        ) : (
                                            <code>{row.value ?? '…'}</code>
                                        )}
                                    </dd>
                                </div>
                            ))}
                    </dl>
                </div>
    );

    const actionsBox = (
                <div className={'nx-box'}>
                    <div className={'nx-box-head'}>
                        <h3>
                            <Fa icon={'bolt'} className={'nx-accent'} /> Quick Actions
                        </h3>
                    </div>
                    <div className={'nx-actions'}>
                        {actions.map((a) => (
                            <a key={a.label} href={`/server/${id}${a.path}`} onClick={go(a.path)} className={'nx-action'}>
                                {'game' in a && a.game ? <GameLogo game={a.game} fallback={a.icon} className={'nx-accent nx-act-logo'} /> : <Fa icon={a.icon} className={'nx-accent'} />}
                                <span>{a.label}</span>
                                <Fa icon={'chevron-right'} className={'nx-action-arrow'} />
                            </a>
                        ))}
                    </div>
                </div>
    );

    const heroBlock = (
            <section className={'nx-hero' + (server?.image ? ' has-image' : hasArt(server) ? ' has-art' : '')} style={server?.image ? { backgroundImage: `url("${server.image}")` } : undefined}>
                {!server?.image && hasArt(server) && <EggArt kind={server?.kind} className={'nx-hero-art'} />}
                {server && (
                    <div className={'nx-hero-logo'}>
                        <EggLogo server={server} fallback={'cube'} />
                    </div>
                )}
                <div className={'nx-hero-inner'}>
                    <h2>{server?.name ?? ''}</h2>
                    <div className={'nx-hero-meta'}>
                        <span className={'nx-state nx-hero-state'} data-state={state}>
                            <span className={'nx-dot'} /> {label || 'Loading'}
                        </span>
                        {stats && stats.uptime > 0 && state === 'running' && (
                            <span>
                                Uptime <strong>{duration(stats.uptime)}</strong>
                            </span>
                        )}
                        {server?.egg && (
                            <span>
                                <Fa icon={'egg'} /> {server.egg}
                            </span>
                        )}
                    </div>
                    {server?.description && <p className={'nx-hero-desc'}>{server.description}</p>}
                </div>
            </section>
    );

    const statCards = (
        <div className={'nx-stats-wrap'}>
            <div className={'nx-stats'}>
                <Stat
                    icon={'microchip'}
                    value={stats ? `${stats.cpu.toFixed(2)}%` : '—'}
                    limit={cpuLimit > 0 ? `${cpuLimit}%` : '∞'}
                    label={'CPU'}
                    fill={stats ? percent(stats.cpu, cpuLimit) : 0}
                    alert={alertOf('cpu')}
                />
                <Stat
                    icon={'memory'}
                    value={stats ? bytes(stats.memory) : '—'}
                    limit={mib(limits?.memory ?? 0)}
                    label={'Memory'}
                    fill={stats ? percent(stats.memory, memLimit) : 0}
                    alert={alertOf('memory')}
                />
                <Stat
                    icon={'hard-drive'}
                    value={stats ? bytes(stats.disk) : '—'}
                    limit={mib(limits?.disk ?? 0)}
                    label={'Disk'}
                    fill={stats ? percent(stats.disk, diskLimit) : 0}
                    alert={alertOf('disk')}
                />
                <Stat
                    icon={'network-wired'}
                    value={server?.address ? <span className={'nx-ip'}>{server.address}</span> : '—'}
                    label={copied === 'address' ? 'Copied!' : 'Address'}
                    onClick={server?.address ? () => copy('address', server.address) : undefined}
                    action={server?.address ? <Fa icon={copied === 'address' ? 'check' : 'copy'} className={'nx-stat-action'} /> : undefined}
                />
            </div>
            <ResourceAlertBanner alerts={alerts} onOpen={openPage} />
        </div>
    );

    const render = (b: OverviewBlock): ReactNode => {
        switch (b.id) {
            case 'hero':
                return heroBlock;
            case 'stats':
                return statCards;
            case 'billing':
                return getNexoraConfig().billing || getNexoraConfig().billingModule ? <BillingCard id={id} /> : null;
            case 'cpu':
            case 'memory':
            case 'disk':
                return resourceBox(b.id, b.style ?? (b.id === 'disk' ? 'ring' : 'chart'));
            case 'network':
                return networkBox;
            case 'info':
                return infoBox;
            case 'actions':
                return actionsBox;
            default:
                return null;
        }
    };

    return (
        <div className={'nx-page nx-ov'}>
            {/* title bar with power controls */}
            <div className={'nx-titlebar'} data-banner={banner || undefined} hidden={banner && !userOpts ? true : undefined}>
                <div className={'nx-titlebar-main'}>
                    <h1>{server?.name ?? <span className={'nx-skel'} style={{ width: 160 }} />}</h1>
                    {server && <LocationBadge location={server.location} node={server.node} className={'is-title'} />}
                </div>
                <div className={'nx-power'}>
                    {powerButtons
                        .filter((b) => b.show)
                        .map((b) => (
                            <button
                                key={b.signal}
                                type={'button'}
                                className={'nx-power-btn'}
                                data-tone={b.tone}
                                data-signal={b.signal}
                                data-label={pw?.labels ? '' : undefined}
                                title={b.title}
                                aria-label={b.title}
                                disabled={
                                    blocked ||
                                    pending !== null ||
                                    (b.signal === 'start' && running) ||
                                    ((b.signal === 'stop' || b.signal === 'restart') && state === 'offline') ||
                                    (b.signal === 'kill' && Boolean(pw?.kill) && state === 'offline')
                                }
                                onClick={() => power(b.signal)}
                            >
                                <Fa icon={pending === b.signal ? 'circle-notch' : b.icon} className={pending === b.signal ? 'fa-spin' : undefined} />
                                {pw?.labels && <span>{b.title}</span>}
                            </button>
                        ))}
                    <FreeRenewControl id={id} />
                    {userOpts && (
                        <button
                            type={'button'}
                            className={'nx-power-btn nx-ov-customize' + (editing ? ' is-on' : '')}
                            data-label={''}
                            title={'Customize this page'}
                            aria-pressed={editing}
                            onClick={() => setEditing((v) => !v)}
                        >
                            <Fa icon={editing ? 'check' : 'table-cells-large'} />
                            <span>{editing ? 'Done' : 'Customize'}</span>
                        </button>
                    )}
                </div>
            </div>
            <FreeNotice id={id} />

            {/* blocks: order, width and visibility come from Theme Editor -> Layout -> Overview Page; users may rearrange them when the admin allows it */}
            {editing && userOpts && (
                <div className={'nx-ov-editbar'}>
                    <span>
                        <Fa icon={'arrows-up-down-left-right'} /> Drag the blocks to arrange this page
                        {userOpts.hide ? ', hide the ones you do not need' : ''}
                        {userOpts.resize ? ' and change their width' : ''}. Your layout is saved on your account.
                    </span>
                    <div>
                        <button type={'button'} className={'nx-ov-editbtn'} onClick={() => saveUserLayout(null)} title={'Back to the default layout'}>
                            <Fa icon={'rotate-left'} /> Reset
                        </button>
                        <button type={'button'} className={'nx-ov-editbtn is-primary'} onClick={() => setEditing(false)}>
                            <Fa icon={'check'} /> Done
                        </button>
                    </div>
                </div>
            )}
            <div className={'nx-ov-grid' + (editing ? ' is-editing' : '')}>
                {(() => {
                    const cells = arranged
                        .filter((b) => editing || !b.hidden)
                        .map((b) => ({ b, node: render(b) }))
                        .filter((c) => c.node);
                    // Hidden blocks shown while customizing take their place too, so the editor looks like the result.
                    const spans = fitSpans(cells.map((c) => c.b.span ?? 12), widthMode);
                    return cells.map(({ b, node }, i) => {
                        const swap = (delta: number) => {
                            const other = cells[i + delta];
                            if (other) moveTo(b.id, other.b.id);
                        };
                        return (
                            <div
                                key={b.id}
                                className={'nx-ov-cell' + (editing ? ' is-editing' : '') + (b.hidden ? ' is-hidden' : '') + (overId === b.id && dragId !== b.id ? ' is-over' : '') + (dragId === b.id ? ' is-dragging' : '')}
                                data-block={b.id}
                                data-span={b.span}
                                style={{ ['--span' as string]: spans[i] }}
                                draggable={editing}
                                onDragStart={(e: DragEvent) => {
                                    if (!editing) return;
                                    setDragId(b.id);
                                    try {
                                        e.dataTransfer.effectAllowed = 'move';
                                        e.dataTransfer.setData('text/plain', b.id);
                                    } catch {
                                        // not needed by all browsers
                                    }
                                }}
                                onDragOver={(e: DragEvent) => {
                                    if (!editing || !dragId) return;
                                    e.preventDefault();
                                    if (overId !== b.id) setOverId(b.id);
                                }}
                                onDrop={(e: DragEvent) => {
                                    if (!editing || !dragId) return;
                                    e.preventDefault();
                                    moveTo(dragId, b.id);
                                    setDragId(null);
                                    setOverId(null);
                                }}
                                onDragEnd={() => {
                                    setDragId(null);
                                    setOverId(null);
                                }}
                            >
                                {editing && (
                                    <div className={'nx-ov-tools'}>
                                        <span className={'nx-ov-grip'} title={'Drag to move'}>
                                            <Fa icon={'grip-vertical'} /> {BLOCK_LABELS[b.id] ?? b.id}
                                        </span>
                                        <span className={'nx-ov-toolset'}>
                                            {userOpts?.resize &&
                                                WIDTHS.map(([w, text, hint]) => (
                                                    <button key={w} type={'button'} className={'nx-ov-tool' + (b.span === w ? ' is-active' : '')} title={hint} onClick={() => patchBlock(b.id, { span: w })}>
                                                        {text}
                                                    </button>
                                                ))}
                                            <button type={'button'} className={'nx-ov-tool'} title={'Move earlier'} disabled={i === 0} onClick={() => swap(-1)}>
                                                <Fa icon={'arrow-up'} />
                                            </button>
                                            <button type={'button'} className={'nx-ov-tool'} title={'Move later'} disabled={i === cells.length - 1} onClick={() => swap(1)}>
                                                <Fa icon={'arrow-down'} />
                                            </button>
                                            {userOpts?.hide && (
                                                <button type={'button'} className={'nx-ov-tool'} title={b.hidden ? 'Show this block' : 'Hide this block'} onClick={() => patchBlock(b.id, { hidden: !b.hidden })}>
                                                    <Fa icon={b.hidden ? 'eye-slash' : 'eye'} />
                                                </button>
                                            )}
                                        </span>
                                    </div>
                                )}
                                {node}
                            </div>
                        );
                    });
                })()}
            </div>
        </div>
    );
}
