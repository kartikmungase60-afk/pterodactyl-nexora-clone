/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:d1b793f72b
 */
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, FormEvent, KeyboardEvent, ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { EggArt, EggLogo, hasArt } from '@/nexora/eggs';
import { useCopy } from '@/nexora/clipboard';
import { can, sendPower } from '@/nexora/dashboard/api';
import type { PowerSignal } from '@/nexora/dashboard/api';
import { bytes, duration, mib, percent } from '@/nexora/dashboard/format';
import { serverState, useServerDetails, useServerStats } from '@/nexora/useServer';
import type { ConsoleLine } from '@/nexora/server/useConsoleSocket';
import type { Segment } from '@/nexora/server/ansi';
import useConsoleSocket from '@/nexora/server/useConsoleSocket';
import Chart from '@/nexora/server/Chart';
import RingGauge from '@/nexora/server/RingGauge';
import ConsoleAddress from '@/nexora/server/ConsoleAddress';
import type { ChartSeries } from '@/nexora/server/Chart';
import { useLiveStats } from '@/nexora/server/liveStats';
import { getNexoraConfig } from '@/nexora/config';
import { askConfirm } from '@/nexora/dialog';
import ConsoleLoader from '@/nexora/server/ConsoleLoader';
import { FreeNotice, FreeRenewControl } from '@/nexora/free/FreeTimer';
import { useResourceAlerts } from '@/nexora/server/ResourceAlerts';
import { BannerTabs } from '@/nexora/server/ServerTabs';
import ServerSwitcher from '@/nexora/server/ServerSwitcher';
import { DockBar, HubCharts, InfoCard, StatTile } from '@/nexora/server/ConsoleHub';
import type { InfoRow, TileData } from '@/nexora/server/ConsoleHub';
import LocationBadge from '@/nexora/dashboard/Location';
import { DoctorCard, ShareLogModal, useLogDoctor } from '@/nexora/logdoctor/LogDoctor';

type Filter = 'all' | 'warn' | 'error';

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
        // not remembered, that is all
    }
}

/* ------------------------------------------------------------------ pieces */

const MINECRAFT = ['vanilla', 'paper', 'spigot', 'bukkit', 'purpur', 'folia', 'pufferfish', 'leaves', 'leaf', 'divinemc', 'canvas', 'pluto', 'aspaper', 'sponge',
    'arclight', 'youer', 'magma', 'mohist', 'neoforge', 'forge', 'legacyfabric', 'fabric', 'quilt', 'velocity', 'velocityctd', 'waterfall', 'bungeecord', 'limbo'];

/** Does a quick command ([game] Label = command) belong to a server of this kind? */
function gameMatches(game: string, kind?: string): boolean {
    if (!game) return true;
    if (!kind) return false;
    if (game === kind) return true;
    if (game === 'minecraft' || game === 'mc' || game === 'java') return MINECRAFT.includes(kind);
    if (game === 'source') return kind === 'cs' || kind === 'gmod';
    return false;
}

const CARETS: Record<string, string> = { dollar: '$', hash: '#', arrow: '➜', lambda: 'λ', angle: '>', slash: '/' };

function timeOf(at: number, format: 'hms' | 'hm' | 'hms12'): string {
    const d = new Date(at);
    if (format === 'hms12') return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' });
    const pad = (n: number) => String(n).padStart(2, '0');
    return format === 'hm' ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

interface Keywords {
    re: RegExp;
    colors: Map<string, string>;
}

function keywordsOf(list: { text: string; color: string }[] | undefined): Keywords | null {
    if (!list || !list.length) return null;
    const colors = new Map<string, string>();
    for (const k of list) colors.set(k.text.toLowerCase(), k.color);
    const source = list.map((k) => k.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
    try {
        return { re: new RegExp(`(${source})`, 'gi'), colors };
    } catch {
        return null;
    }
}

function styleOf(s: Segment): CSSProperties {
    const style: CSSProperties = {};
    if (s.fg) style.color = s.fg;
    if (s.bg) style.backgroundColor = s.bg;
    if (s.bold) style.fontWeight = 700;
    if (s.dim) style.opacity = 0.65;
    if (s.italic) style.fontStyle = 'italic';
    if (s.underline) style.textDecoration = 'underline';
    return style;
}

const Line = memo(function Line({ line, n, time, tags, keywords, fresh }: {
    line: ConsoleLine;
    /** Arrived while the page is open (not the history sent on connect): only these animate (1.8.17). */
    fresh?: boolean;
    n?: number;
    time?: 'hms' | 'hm' | 'hms12' | null;
    tags: 'badge' | 'text' | 'none';
    keywords: Keywords | null;
}) {
    const parts: ReactNode[] = [];
    line.segments.forEach((s, i) => {
        const style = styleOf(s);
        if (!keywords || line.kind === 'command') {
            parts.push(<span key={i} style={style}>{s.text}</span>);
            return;
        }
        s.text.split(keywords.re).forEach((piece, j) => {
            if (!piece) return;
            const color = keywords.colors.get(piece.toLowerCase());
            parts.push(
                <span key={`${i}-${j}`} style={color ? { ...style, color, fontWeight: 700 } : style} className={color ? 'nx-line-kw' : undefined}>
                    {piece}
                </span>
            );
        });
    });
    const tag = line.kind === 'daemon' ? 'node' : line.kind === 'install' ? 'install' : null;
    return (
        <div className={'nx-line'} data-kind={line.kind} data-level={line.level} data-fresh={fresh || undefined}>
            {n !== undefined && <span className={'nx-line-n'} aria-hidden>{n}</span>}
            {time && <span className={'nx-line-time'}>{timeOf(line.at, time)}</span>}
            {line.kind === 'command' && <span className={'nx-line-prompt'}>›</span>}
            {tag && tags !== 'none' && <span className={tags === 'text' ? 'nx-line-tag is-text' : 'nx-line-tag'}>{tags === 'text' ? `[${tag}]` : tag}</span>}
            {parts.length === 0 ? ' ' : <span className={'nx-line-text'}>{parts}</span>}
        </div>
    );
});

/** A real mouse (not a touch screen): there the console may take the keyboard focus on click. */
function fineMouse(): boolean {
    try {
        return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    } catch {
        return true;
    }
}

function Metric({ icon, label, value, sub, fill, ring, children }: {
    icon: string;
    label: string;
    value: string;
    sub: string;
    fill?: number;
    /** A ring instead of the big number (Theme Editor -> Console -> Show Resources As). */
    ring?: ReactNode;
    children?: ReactNode;
}) {
    return (
        <div className={'nx-metric'}>
            <div className={'nx-metric-head'}>
                <span>
                    <Fa icon={icon} /> {label}
                </span>
                {fill !== undefined && fill > 0 && <span className={'nx-metric-pct'}>{fill.toFixed(0)}%</span>}
            </div>
            {ring ?? (
                <>
                    <div className={'nx-metric-value'}>{value}</div>
                    <div className={'nx-metric-sub'}>{sub}</div>
                </>
            )}
            {children}
            {fill !== undefined && !ring && (
                <span className={'nx-metric-bar'}>
                    <span style={{ width: `${fill}%` }} data-level={fill >= 90 ? 'high' : fill >= 70 ? 'mid' : 'low'} />
                </span>
            )}
        </div>
    );
}

/* -------------------------------------------------------------------- page */

export default function ServerConsole({ id }: { id: string }) {
    const queryClient = useQueryClient();
    const { data: server } = useServerDetails(id);
    const { data: initial, isError: statsFailed } = useServerStats(id);
    const socket = useConsoleSocket(id);
    const live = useLiveStats(id);
    // 1.8.29 Log Doctor: known problems of the output, and Share log.
    const doctor = useLogDoctor(id, socket.lines, socket.state, server?.log_game ?? '');
    const [shareOpen, setShareOpen] = useState(false);
    const shareOn = Boolean(getNexoraConfig().logDoctor?.share);
    const cc = getNexoraConfig().console;
    const cards = cc?.cards ?? ['address', 'cpu', 'memory', 'disk', 'network'];
    const adminGraph = cc?.graph ?? 'small';
    const side = cc?.side ?? 'left';
    // 1.8.15: Classic (cards beside the console), Hub (header, tiles, info column) or Stage (banner, tiles, wide console).
    const layout = cc?.layout ?? 'classic';
    const tilesCfg = cc?.tiles ?? { style: 'watermark' as const, image: true, network: false };
    const netTile = layout === 'stage' || tilesCfg.network;
    const infoOn = layout === 'hub' && cc?.hubInfo !== false;
    // 1.8.18: side column of Hub - big charts and the info card rows.
    const hubCfg = cc?.hub ?? { charts: ['cpu', 'memory'] as const, look: 'cards' as const, height: 96, axis: true, order: 'info' as const, rows: { name: true, uptime: true, address: true, id: true, node: true, location: true } };
    const hubCharts: readonly ('cpu' | 'memory' | 'disk' | 'network')[] = layout === 'hub' ? hubCfg.charts : [];
    const infoRowsOn = hubCfg.rows;
    // No double IP: the address card goes when the info card already shows the address; the network card goes when a
    // tile or a big chart already shows the network.
    const asideCards =
        layout === 'classic'
            ? cards
            : layout === 'hub'
              ? cards.filter((c) => (c === 'address' && !(infoOn && infoRowsOn.address)) || (c === 'network' && !netTile && !hubCharts.includes('network')))
              : [];
    // 1.8.17: the header can be switched off; the power buttons then sit in the console toolbar.
    const headOn = cc?.head?.show !== false;
    // Hub keeps its info column on the left or the right; the other new layouts have no side column.
    const gridSide = layout === 'classic' ? side : layout === 'hub' && side === 'right' ? 'right' : 'left';
    const look = cc?.look;
    const masterCharts = cc?.charts ?? true;
    // What each card shows: a chart, a ring, both or only numbers. The network card always uses a chart.
    const cfgView = (card: 'cpu' | 'memory' | 'disk'): 'chart' | 'ring' | 'both' | 'none' => {
        const own = cc?.views?.[card] ?? 'same';
        return own === 'same' ? cc?.graphType ?? 'chart' : own;
    };
    const anyRing = (['cpu', 'memory', 'disk'] as const).some((c) => ['ring', 'both'].includes(cfgView(c)));
    // Charts switch above the cards: every user can turn all charts off (kept in their browser).
    const canToggleCharts = masterCharts && (cc?.graphUser ?? true) && cards.some((c) => c !== 'address') && (adminGraph !== 'none' || anyRing);
    const [chartsOff, setChartsOff] = useState<boolean>(() => readStorage<unknown>('nexora:console:charts-off', false) === true);
    const chartsOn = masterCharts && !(canToggleCharts && chartsOff);
    const graph = chartsOn ? adminGraph : 'none';
    const showRing = (card: 'cpu' | 'memory' | 'disk') => chartsOn && ['ring', 'both'].includes(cfgView(card));
    const showLine = (card: 'cpu' | 'memory' | 'disk') =>
        graph !== 'none' && ['chart', 'both'].includes(cfgView(card)) && (card !== 'disk' || !!cc?.graphDisk);
    const toggleCharts = () =>
        setChartsOff((off) => {
            writeStorage('nexora:console:charts-off', !off);
            return !off;
        });
    const chartColors = cc?.colors
        ? ({
              ...(cc.colors.cpu ? { ['--nx-chart-cpu' as string]: cc.colors.cpu } : {}),
              ...(cc.colors.memory ? { ['--nx-chart-mem' as string]: cc.colors.memory } : {}),
              ...(cc.colors.disk ? { ['--nx-chart-disk' as string]: cc.colors.disk } : {}),
              ...(cc.colors.rx ? { ['--nx-chart-rx' as string]: cc.colors.rx } : {}),
              ...(cc.colors.tx ? { ['--nx-chart-tx' as string]: cc.colors.tx } : {}),
          } as CSSProperties)
        : {};
    const keywords = useMemo(() => keywordsOf(look?.keywords), [look]);
    const [full, setFull] = useState(false);

    const [filter, setFilter] = useState<Filter>('all');
    const [query, setQuery] = useState('');
    // The size the user picked with - / +, else the one set in the Theme Editor.
    const [fontSize, setFontSizeState] = useState<number>(() => {
        const size = Number(readStorage('nexora:console:font', look?.size ?? 13));
        return Number.isFinite(size) ? Math.min(20, Math.max(10, size)) : 13;
    });
    const setFontSize = (next: (f: number) => number) =>
        setFontSizeState((f) => {
            const v = next(f);
            writeStorage('nexora:console:font', v);
            return v;
        });
    const [command, setCommand] = useState('');
    const [history, setHistory] = useState<string[]>(() => {
        const saved = readStorage<unknown>(`nexora:console:history:${id}`, []);
        return Array.isArray(saved) ? saved.filter((h): h is string => typeof h === 'string') : [];
    });
    const [historyIndex, setHistoryIndex] = useState(-1);
    const [historyOpen, setHistoryOpen] = useState(false);
    const [stick, setStick] = useState(true);
    const [pending, setPending] = useState<PowerSignal | null>(null);
    const { copied, copy } = useCopy();

    const body = useRef<HTMLDivElement>(null);
    const pageRef = useRef<HTMLDivElement>(null);
    const gridRef = useRef<HTMLDivElement>(null);
    // Lines that arrive later than this moment are new (the history arrives right after connecting).
    const freshFrom = useRef<number | null>(null);

    // 1.8.17: the console fills the rest of the screen under the header / tiles, whatever their height
    // (a long description, a tall banner, the navigation bar...). Measured, never guessed.
    useLayoutEffect(() => {
        const page = pageRef.current;
        const grid = gridRef.current;
        if (!page || !grid) return undefined;
        let raf = 0;
        const measure = () => {
            cancelAnimationFrame(raf);
            raf = requestAnimationFrame(() => {
                const top = grid.getBoundingClientRect().top + window.scrollY;
                page.style.setProperty('--nx-con-top', `${Math.max(0, Math.round(top))}px`);
            });
        };
        measure();
        const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
        Array.from(page.children).forEach((c) => {
            if (c !== grid) ro?.observe(c);
        });
        window.addEventListener('resize', measure);
        return () => {
            cancelAnimationFrame(raf);
            ro?.disconnect();
            window.removeEventListener('resize', measure);
        };
    }, [layout, headOn]);
    const input = useRef<HTMLInputElement>(null);

    // The loader stays until the first lines arrive (max. 6 s after the connection is up).
    const [warmedUp, setWarmedUp] = useState(false);
    useEffect(() => {
        if (socket.status !== 'connected' || socket.lines.length > 0) {
            setWarmedUp(false);
            return undefined;
        }
        const timer = window.setTimeout(() => setWarmedUp(true), 6000);
        return () => window.clearTimeout(timer);
    }, [socket.status, socket.lines.length]);

    const p = server?.permissions;
    const liveState = socket.state || live.state || initial?.state;
    const { state, label } = serverState(server?.status, liveState, statsFailed && !socket.state && !live.state);
    const stats = live.updated ? live : socket.stats ?? (initial ? { ...initial, rxRate: 0, txRate: 0 } : null);
    const graphFor = (series: ChartSeries[], limit: number, floor: number, format: (v: number) => string) =>
        graph === 'none' ? null : (
            <div className={'nx-metric-graph'}>
                <Chart
                    samples={live.samples}
                    series={series}
                    limit={limit}
                    floor={floor}
                    format={format}
                    height={cc?.graphHeight ? cc.graphHeight : graph === 'large' ? 74 : 34}
                    styleOverride={cc?.graphStyle ?? null}
                    rangeOverride={cc?.graphRange ?? null}
                    gridOverride={cc?.graphGrid ? true : null}
                    lineWidth={cc?.graphLine ?? null}
                    fillOpacity={cc?.graphFill ?? null}
                    compact
                />
            </div>
        );
    const limits = server?.limits;
    const ringCfg = cc?.ring ?? { size: 76, width: 8, round: true, text: 'percent' as const, levels: true };
    const ringOf = (label: string, color: string, limit: number, used: number | undefined, value: string, sub: string): ReactNode => {
        const pct = stats && limit > 0 ? percent(used ?? 0, limit) : null;
        const middle = ringCfg.text === 'none' ? '' : ringCfg.text === 'value' ? value : pct === null ? '—' : `${Math.round(pct)}%`;
        return (
            <div className={'nx-con-ring'}>
                <RingGauge
                    value={pct}
                    color={color}
                    size={ringCfg.size}
                    thickness={ringCfg.width}
                    round={ringCfg.round}
                    levels={ringCfg.levels}
                    center={middle}
                    label={label}
                />
                <div className={'nx-con-ring-info'}>
                    {ringCfg.text !== 'value' && <strong>{value}</strong>}
                    <span>{sub}</span>
                </div>
            </div>
        );
    };
    // Resource Alerts addon: pop-up when RAM, CPU or disk get close to the limit.
    useResourceAlerts(id, stats ? { cpu: stats.cpu, memory: stats.memory, disk: stats.disk } : null, limits);
    const canConsole = can(p, 'control.console');
    const running = state === 'running' || state === 'starting';

    const counts = useMemo(() => {
        let warn = 0;
        let error = 0;
        for (const l of socket.lines) {
            if (l.level === 'warn') warn++;
            else if (l.level === 'error') error++;
        }
        return { all: socket.lines.length, warn, error };
    }, [socket.lines]);

    if (freshFrom.current === null && socket.lines.length > 0) freshFrom.current = Date.now() + 800;
    const visible = useMemo(() => {
        const q = query.trim().toLowerCase();
        return socket.lines.filter(
            (l) => (filter === 'all' || l.level === filter) && (!q || l.text.toLowerCase().includes(q))
        );
    }, [socket.lines, filter, query]);

    // Keep following the output while the view is at the bottom.
    useLayoutEffect(() => {
        const el = body.current;
        if (el && stick) el.scrollTop = el.scrollHeight;
    }, [visible, stick, fontSize]);


    useEffect(() => {
        if (!full) return undefined;
        const onKey = (e: globalThis.KeyboardEvent) => {
            if (e.key === 'Escape') setFull(false);
        };
        document.addEventListener('keydown', onKey);
        document.documentElement.setAttribute('data-nx-con-full', '');
        return () => {
            document.removeEventListener('keydown', onKey);
            document.documentElement.removeAttribute('data-nx-con-full');
        };
    }, [full]);

    const onScroll = () => {
        const el = body.current;
        if (!el) return;
        const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        if (atBottom !== stick) setStick(atBottom);
    };

    // Theme Editor -> Console -> Button Details -> Ask Before (1.8.15).
    const confirmMode = cc?.confirm ?? 'kill';
    const asks = (signal: PowerSignal): boolean =>
        confirmMode !== 'none' &&
        (signal === 'kill' || (signal === 'stop' && confirmMode !== 'kill') || (signal === 'restart' && confirmMode === 'all'));
    const power = (signal: PowerSignal) => {
        if (!asks(signal)) {
            send(signal);
            return;
        }
        const q =
            signal === 'kill'
                ? { title: 'Kill the server?', text: 'The process is stopped at once, unsaved data may be lost. Use Stop for a clean shutdown.', tone: 'danger' as const, icon: 'skull', confirm: 'Kill' }
                : signal === 'stop'
                  ? { title: 'Stop the server?', text: 'Players are disconnected and the server shuts down.', tone: 'danger' as const, icon: 'stop', confirm: 'Stop' }
                  : { title: 'Restart the server?', text: 'Players are disconnected while the server restarts.', tone: 'warn' as const, icon: 'rotate-right', confirm: 'Restart' };
        void askConfirm(q).then((ok) => {
            if (ok) send(signal);
        });
    };

    const send = (signal: PowerSignal) => {
        setPending(signal);
        sendPower(id, signal)
            .then(() => queryClient.invalidateQueries({ queryKey: ['nexora', 'stats', id] }))
            .catch((e: Error) => toast.error(e.message))
            .finally(() => setPending(null));
    };

    const submit = (e: FormEvent) => {
        e.preventDefault();
        const value = command.trim();
        if (!value) return;
        if (!socket.sendCommand(value)) {
            toast.error('The console is not connected.');
            return;
        }
        const next = [value, ...history.filter((h) => h !== value)].slice(0, 50);
        setHistory(next);
        writeStorage(`nexora:console:history:${id}`, next);
        setCommand('');
        setHistoryIndex(-1);
        setStick(true);
    };

    const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'ArrowUp' && history.length) {
            e.preventDefault();
            const i = Math.min(historyIndex + 1, history.length - 1);
            setHistoryIndex(i);
            setCommand(history[i]);
        } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            const i = historyIndex - 1;
            setHistoryIndex(Math.max(i, -1));
            setCommand(i >= 0 ? history[i] : '');
        } else if (e.key === 'Escape') {
            setHistoryOpen(false);
        }
    };

    const exportText = () => visible.map((l) => (l.kind === 'command' ? `> ${l.text}` : l.text)).join('\n');
    const download = () => {
        const url = URL.createObjectURL(new Blob([exportText()], { type: 'text/plain' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = `${(server?.name || id).replace(/[^\w.-]+/g, '-')}-console.log`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    const address = server?.address ?? '';
    const colon = address.lastIndexOf(':');
    const host = colon > 0 ? address.slice(0, colon) : address;
    const port = colon > 0 ? address.slice(colon + 1) : '';
    const cores = (limits?.cpu ?? 0) / 100;

    // Theme Editor -> Console -> Console Power Buttons: look, glow, size and names are pure CSS (instant preview);
    // the texts and the separate Kill button come from Layout -> Start / Restart / Stop / Kill Buttons.
    const pwCfg = getNexoraConfig().server.power;
    const ptext = (signal: PowerSignal, fallback: string) => pwCfg?.text?.[signal] || fallback;
    const splitKill = Boolean(pwCfg?.kill);
    type PowerBtn = { signal: PowerSignal; icon: string; label: string; tone?: string; show: boolean; disabled: boolean };
    const buttons: PowerBtn[] = [
        { signal: 'start', icon: 'play', label: ptext('start', 'Start'), tone: 'ok', show: can(p, 'control.start'), disabled: running || state === 'stopping' },
        { signal: 'restart', icon: 'rotate-right', label: ptext('restart', 'Restart'), show: can(p, 'control.restart'), disabled: state === 'offline' },
        ...(splitKill
            ? ([
                  { signal: 'stop', icon: 'stop', label: ptext('stop', 'Stop'), tone: 'bad', show: can(p, 'control.stop'), disabled: state === 'offline' || state === 'stopping' },
                  { signal: 'kill', icon: 'skull', label: ptext('kill', 'Kill'), tone: 'bad', show: can(p, 'control.stop'), disabled: state === 'offline' },
              ] as PowerBtn[])
            : state === 'stopping'
              ? ([{ signal: 'kill', icon: 'skull', label: ptext('kill', 'Kill'), tone: 'bad', show: can(p, 'control.stop'), disabled: false }] as PowerBtn[])
              : ([{ signal: 'stop', icon: 'stop', label: ptext('stop', 'Stop'), tone: 'bad', show: can(p, 'control.stop'), disabled: state === 'offline' }] as PowerBtn[])),
    ];
    const blocked = server?.status === 'suspended' || server?.status === 'installing' || server?.status === 'install_failed';

    let empty: { icon: string; title: string; text: string; spin?: boolean } | null = null;
    if (visible.length === 0) {
        if (socket.lines.length > 0) empty = { icon: 'filter', title: 'Nothing here', text: 'No lines match this filter.' };
        else if (socket.status === 'error') empty = { icon: 'plug-circle-xmark', title: 'Console unavailable', text: socket.error };
        else if (socket.status !== 'connected') empty = { icon: 'circle-notch', title: 'Connecting…', text: 'Opening the connection to the node.', spin: true };
        else if (state === 'offline') empty = { icon: 'power-off', title: 'Server offline', text: 'Start the server and its output shows up here.' };
        else empty = { icon: 'terminal', title: 'Waiting for output', text: 'Nothing has been printed yet.' };
    }

    const title = (look ? look.title : '{server} / console')
        .replace(/\{server\}/g, server?.name ?? '')
        .replace(/\{node\}/g, server?.node ?? '')
        .replace(/\{address\}/g, address)
        .replace(/\{game\}/g, server?.kind?.label ?? '');
    const quick = (look?.quick ?? []).filter((q) => gameMatches(q.game, server?.kind?.id));
    const sendQuick = (q: { label: string; command: string }) => {
        const go = () => {
            if (!socket.sendCommand(q.command)) toast.error('The console is not connected.');
            else setStick(true);
        };
        if (look?.quickConfirm) {
            void askConfirm({ title: `${q.label}?`, text: `Sends "${q.command}" to the server.`, icon: 'terminal', confirm: 'Send' }).then((ok) => {
                if (ok) go();
            });
        } else go();
    };
    const cpuSub = cores > 0 ? `/ ${cores % 1 === 0 ? cores : cores.toFixed(1)} ${cores === 1 ? 'core' : 'cores'}` : '/ ∞';
    const allMetrics: TileData[] = [
        {
            key: 'cpu', icon: 'microchip', label: 'CPU', value: stats ? `${stats.cpu.toFixed(2)}%` : '—', sub: cpuSub,
            fill: stats && (limits?.cpu ?? 0) > 0 ? percent(stats.cpu, limits?.cpu ?? 0) : null, color: 'var(--nx-chart-cpu, var(--primary))',
            series: [{ key: 'cpu', label: 'CPU', color: 'var(--nx-chart-cpu, var(--primary))' }], limit: limits?.cpu ?? 0, floor: 10, format: (v) => `${v.toFixed(1)}%`,
        },
        {
            key: 'memory', icon: 'memory', label: 'Memory', value: stats ? bytes(stats.memory) : '—', sub: `/ ${mib(limits?.memory ?? 0)}`,
            fill: stats && (limits?.memory ?? 0) > 0 ? percent(stats.memory, (limits?.memory ?? 0) * 1048576) : null, color: 'var(--nx-chart-mem, #a78bfa)',
            series: [{ key: 'memory', label: 'Memory', color: 'var(--nx-chart-mem, #a78bfa)' }], limit: (limits?.memory ?? 0) * 1048576, floor: 64 * 1048576, format: (v) => bytes(v),
        },
        {
            key: 'disk', icon: 'hard-drive', label: 'Disk', value: stats ? bytes(stats.disk) : '—', sub: `/ ${mib(limits?.disk ?? 0)}`,
            fill: stats && (limits?.disk ?? 0) > 0 ? percent(stats.disk, (limits?.disk ?? 0) * 1048576) : null, color: 'var(--nx-chart-disk, #f59e0b)',
            series: [{ key: 'disk', label: 'Disk', color: 'var(--nx-chart-disk, #f59e0b)' }], limit: (limits?.disk ?? 0) * 1048576, floor: 64 * 1048576, format: (v) => bytes(v),
        },
        {
            key: 'network', icon: 'network-wired', label: 'Network', value: `${bytes(stats?.rxRate ?? 0)}/s`, sub: `↑ ${bytes(stats?.txRate ?? 0)}/s out`,
            fill: null, color: 'var(--nx-chart-rx, var(--nx-ok))',
            series: [
                { key: 'rx', label: 'In', color: 'var(--nx-chart-rx, var(--nx-ok))' },
                { key: 'tx', label: 'Out', color: 'var(--nx-chart-tx, #38bdf8)' },
            ],
            limit: 0, floor: 1024, format: (v: number) => `${bytes(v)}/s`,
        },
    ];
    const tiles = allMetrics.filter((m) => m.key !== 'network' || netTile);
    const infoRows: InfoRow[] = [
        { key: 'state', icon: state === 'running' ? 'circle-play' : state === 'offline' ? 'circle-stop' : 'tower-broadcast', label: 'Status', value: label || '—', tone: state },
        ...(infoRowsOn.uptime && stats && stats.uptime > 0 && state === 'running' ? [{ key: 'uptime', icon: 'clock', label: 'Uptime', value: duration(stats.uptime) }] : []),
        ...(infoRowsOn.address && address ? [{ key: 'address', icon: 'globe', label: 'Address', value: <span className={'nx-ip'}>{copied === 'info' ? 'Copied!' : address}</span>, onClick: () => copy('info', address), title: 'Copy the address' }] : []),
        ...(infoRowsOn.id && server?.id ? [{ key: 'id', icon: 'hashtag', label: 'Server ID', value: copied === 'info-id' ? 'Copied!' : server.id, onClick: () => copy('info-id', server.id), title: 'Copy the server ID' }] : []),
        ...(infoRowsOn.node && server?.node ? [{ key: 'node', icon: 'server', label: 'Node', value: server.node }] : []),
        ...(infoRowsOn.location && server?.location?.short ? [{ key: 'location', icon: 'location-dot', label: 'Location', value: <LocationBadge location={server.location} /> }] : []),
    ];
    const powerEls = (
        <>
                    {buttons
                        .filter((b) => b.show)
                        .map((b) => (
                            <button
                                key={b.signal}
                                type={'button'}
                                className={'nx-power-btn'}
                                data-tone={b.tone}
                                data-signal={b.signal}
                                data-label={''}
                                title={b.label}
                                aria-label={b.label}
                                disabled={blocked || pending !== null || b.disabled}
                                onClick={() => power(b.signal)}
                            >
                                <Fa icon={pending === b.signal ? 'circle-notch' : b.icon} className={pending === b.signal ? 'fa-spin' : undefined} />
                                <span>{b.label}</span>
                            </button>
                        ))}
        </>
    );
    const addressCfg = cc?.address ?? { style: 'tile' as const, title: 'Server address', hint: 'Paste it into your game client', button: 'Copy full address', split: true, dot: false, color: '', size: 14, port: 'accent' as const, mono: true };
    const window_ = look?.window ?? 'modern';
    const showToolbar = !look || look.filters || look.search || look.tools || !headOn;
    const caret = CARETS[look?.caret ?? 'chevron'];

    const inputArea = (
        <>
            {quick.length > 0 && (
                <div className={'nx-quick'} role={'group'} aria-label={'Quick commands'}>
                    {quick.map((q) => (
                        <button
                            key={q.label + q.command}
                            type={'button'}
                            className={'nx-quick-btn'}
                            title={q.command}
                            disabled={!canConsole || socket.status !== 'connected'}
                            onClick={() => sendQuick(q)}
                        >
                            <Fa icon={'bolt'} /> {q.label}
                        </button>
                    ))}
                </div>
            )}
            <form className={'nx-term-input'} onSubmit={submit}>
                {caret ? <span className={'nx-term-caret is-text'}>{caret}</span> : <Fa icon={'chevron-right'} className={'nx-term-caret'} />}
                <input
                    ref={input}
                    value={command}
                    onChange={(e) => {
                        setCommand(e.target.value);
                        setHistoryIndex(-1);
                    }}
                    onKeyDown={onKey}
                    disabled={!canConsole || socket.status !== 'connected'}
                    placeholder={
                        !canConsole
                            ? 'You do not have permission to send commands.'
                            : running
                              ? look?.placeholder || (fineMouse() ? 'Type a command…  (↑ ↓ for history)' : 'Type a command…')
                              : 'The server is not running.'
                    }
                    spellCheck={false}
                    autoComplete={'off'}
                />
                {(!look || look.historyButton) && (
                <div className={'nx-term-history'}>
                    <button
                        type={'button'}
                        className={'nx-tool'}
                        title={'Command history'}
                        onClick={() => setHistoryOpen((o) => !o)}
                        disabled={!history.length}
                    >
                        <Fa icon={'clock-rotate-left'} />
                    </button>
                    {historyOpen && history.length > 0 && (
                        <div className={'nx-menu nx-history-menu'} onMouseLeave={() => setHistoryOpen(false)}>
                            <p className={'nx-menu-title'}>Recent commands</p>
                            {history.slice(0, 12).map((h) => (
                                <button
                                    key={h}
                                    type={'button'}
                                    onClick={() => {
                                        setCommand(h);
                                        setHistoryOpen(false);
                                        input.current?.focus();
                                    }}
                                >
                                    <code>{h}</code>
                                </button>
                            ))}
                        </div>
                    )}
                </div>
                )}
                {(!look || look.send) && (
                <button type={'submit'} className={'nx-term-send'} disabled={!command.trim() || socket.status !== 'connected'}>
                    <Fa icon={'paper-plane'} />
                </button>
                )}
            </form>
        </>
    );

    const loaderOn = Boolean(cc?.loader);
    const showLoader =
        loaderOn &&
        visible.length === 0 &&
        socket.lines.length === 0 &&
        (socket.status === 'connecting' ||
            socket.status === 'reconnecting' ||
            (socket.status === 'connected' && state !== 'offline' && !blocked && !warmedUp));

    return (
        <div
            ref={pageRef}
            className={'nx-page nx-console-page'}
            data-head={headOn ? undefined : 'off'}
            data-window={window_}
            data-input={look?.input ?? 'separate'}
            data-border={look?.border ?? 'subtle'}
            data-shadow={look?.shadow || undefined}
            data-scan={look?.scanlines || window_ === 'retro' || undefined}
            data-image={look?.image || undefined}
            data-zebra={look?.zebra || undefined}
            data-hl={look ? (look.highlight ? 'on' : 'off') : 'on'}
            data-wrap={look ? (look.wrap ? 'on' : 'off') : 'on'}
            data-lig={look && !look.ligatures ? 'off' : undefined}
            data-light={look?.light || undefined}
            data-height={look && look.height !== 'fill' ? look.height : undefined}
            data-full={full || undefined}
            data-layout={layout}
        >
            {/* ---------------------------------------------------------- header (+ Server Navigation Bar, Theme Editor -> Sidebar) */}
            <BannerTabs id={id}>
            {headOn && (
            <header
                className={'nx-con-head' + (server?.image ? ' has-image' : hasArt(server) ? ' has-art' : '')}
            >
                {server?.image && <span className={'nx-con-head-bg'} style={{ backgroundImage: `url("${server.image}")` }} aria-hidden />}
                {!server?.image && hasArt(server) && <EggArt kind={server?.kind} className={'nx-con-head-art'} />}
                <div className={'nx-con-avatar'}>
                    <EggLogo server={server} fallback={'cube'} />
                </div>
                <div className={'nx-con-title'}>
                    <div className={'nx-con-name'}>
                        <h1>{server?.name ?? <span className={'nx-skel'} style={{ width: 180 }} />}</h1>
                        {label && (
                            <span className={'nx-state'} data-state={state}>
                                <span className={'nx-dot'} /> {label}
                            </span>
                        )}
                        {/* 1.76.0: jump to another server, same page (Theme Editor -> Sidebar -> Server Switcher). */}
                        <ServerSwitcher id={id} />
                    </div>
                    {cc?.head?.desc !== false && server?.description && <p className={'nx-con-desc'}>{server.description}</p>}
                    <div className={'nx-con-chips'}>
                        {cc?.head?.id && server?.id && (
                            <button type={'button'} className={'nx-chip nx-chip-id'} data-chip={'id'} onClick={() => copy('id', server.id)} title={'Copy the server ID'}>
                                <Fa icon={copied === 'id' ? 'check' : 'hashtag'} /> {server.id}
                            </button>
                        )}
                        {server?.node && (
                            <span className={'nx-chip'} data-chip={'node'}>
                                <Fa icon={'server'} /> {server.node}
                            </span>
                        )}
                        {host && (cc?.address?.chip ?? true) && (
                            <button type={'button'} className={'nx-ipchip'} onClick={() => copy('head', address)} title={'Copy address'}>
                                <span className={'nx-ipchip-ico'}>
                                    <Fa icon={'network-wired'} />
                                </span>
                                <span className={'nx-ipchip-ip nx-ip'}>{host}</span>
                                {port && <span className={'nx-ipchip-port'}>{port}</span>}
                                <span className={'nx-ipchip-copy'}>
                                    <Fa icon={copied === 'head' ? 'check' : 'copy'} />
                                </span>
                            </button>
                        )}
                        {stats && stats.uptime > 0 && state === 'running' && (
                            <span className={'nx-chip'} data-chip={'uptime'}>
                                <Fa icon={'clock'} /> {duration(stats.uptime)}
                            </span>
                        )}
                    </div>
                </div>
                <div className={'nx-power nx-con-power'}>
                    {powerEls}
                    <FreeRenewControl id={id} />
                </div>
            </header>
            )}
            </BannerTabs>
            <FreeNotice id={id} />

            {layout === 'dock' && (
                <DockBar tiles={tiles}>
                    {cards.includes('address') && address && (
                        <ConsoleAddress cfg={{ ...addressCfg, style: 'pill' }} host={host} port={port} address={address} state={state} label={label} copied={copied} copy={copy} />
                    )}
                </DockBar>
            )}
            {(layout === 'hub' || layout === 'stage' || layout === 'deck') && (
                <div className={'nx-hub-tiles'} data-style={tilesCfg.style} data-count={tiles.length + (layout === 'deck' && !headOn && cards.includes('address') ? 1 : 0)}>
                    {tiles.map((t) => (
                        <StatTile key={t.key} tile={t} style={tilesCfg.style} server={server} picture={tilesCfg.image} samples={live.samples} charts={chartsOn} chartStyle={cc?.graphStyle ?? null} />
                    ))}
                    {layout === 'deck' && !headOn && cards.includes('address') && (
                        <ConsoleAddress cfg={{ ...addressCfg, style: 'tile' }} host={host} port={port} address={address} state={state} label={label} copied={copied} copy={copy} />
                    )}
                </div>
            )}

            <div
                ref={gridRef}
                className={'nx-con-grid'}
                data-side={gridSide}
                data-empty={(asideCards.length === 0 && !infoOn && !(hubCharts.length > 0 && chartsOn)) || undefined}
                data-layout={layout}
                data-cards={cc?.cardStyle ?? 'minimal'}
                data-icons={cc?.cardIcons ? 'on' : 'off'}
                data-bar={cc?.cardBar === false ? 'off' : 'on'}
                data-gfade={cc?.graphFade === false ? undefined : ''}
                style={{ ['--nx-con-side' as string]: `${cc?.width ?? 270}px`, ...chartColors }}
            >
                {/* ---------------------------------------------------- side cards */}
                <aside className={'nx-con-side'}>
                    {infoOn && hubCfg.order === 'info' && <InfoCard name={infoRowsOn.name ? server?.name ?? '' : ''} rows={infoRows} />}
                    {hubCharts.length > 0 && chartsOn && (
                        <HubCharts
                            metrics={allMetrics.filter((m) => hubCharts.includes(m.key))}
                            look={hubCfg.look}
                            height={hubCfg.height}
                            axis={hubCfg.axis}
                            samples={live.samples}
                            chartStyle={cc?.graphStyle ?? null}
                            range={cc?.graphRange ?? null}
                            grid={cc?.graphGrid ? true : null}
                            lineWidth={cc?.graphLine ?? null}
                            fill={cc?.graphFill ?? null}
                        />
                    )}
                    {infoOn && hubCfg.order === 'charts' && <InfoCard name={infoRowsOn.name ? server?.name ?? '' : ''} rows={infoRows} />}
                    {canToggleCharts && (
                    <button
                        type={'button'}
                        className={'nx-con-charts'}
                        role={'switch'}
                        aria-checked={!chartsOff}
                        onClick={toggleCharts}
                        title={chartsOff ? 'Show the charts' : 'Hide all charts'}
                    >
                        <span>
                            <Fa icon={'chart-line'} /> Charts
                        </span>
                        <span className={'nx-con-switch'} data-on={!chartsOff || undefined}>
                            <i />
                        </span>
                    </button>
                    )}

                    {asideCards.includes('address') && (
                    <ConsoleAddress
                        cfg={addressCfg}
                        host={host}
                        port={port}
                        address={address}
                        state={state}
                        label={label}
                        copied={copied}
                        copy={copy}
                    />
                    )}

                    {asideCards.includes('cpu') && (
                    <Metric
                        icon={'microchip'}
                        label={'CPU'}
                        value={stats ? `${stats.cpu.toFixed(1)}%` : '—'}
                        sub={cores > 0 ? `of ${cores % 1 === 0 ? cores : cores.toFixed(1)} ${cores === 1 ? 'core' : 'cores'}` : 'no limit'}
                        fill={stats ? percent(stats.cpu, limits?.cpu ?? 0) : 0}
                        ring={
                            showRing('cpu')
                                ? ringOf(
                                      'CPU',
                                      'var(--nx-chart-cpu, var(--primary))',
                                      limits?.cpu ?? 0,
                                      stats?.cpu,
                                      stats ? `${stats.cpu.toFixed(1)}%` : '—',
                                      cores > 0 ? `of ${cores % 1 === 0 ? cores : cores.toFixed(1)} ${cores === 1 ? 'core' : 'cores'}` : 'no limit'
                                  )
                                : undefined
                        }
                    >
                        {showLine('cpu') && graphFor([{ key: 'cpu', label: 'CPU', color: 'var(--nx-chart-cpu, var(--primary))' }], limits?.cpu ?? 0, 10, (v) => `${v.toFixed(1)}%`)}
                    </Metric>
                    )}
                    {asideCards.includes('memory') && (
                    <Metric
                        icon={'memory'}
                        label={'Memory'}
                        value={stats ? bytes(stats.memory) : '—'}
                        sub={`of ${mib(limits?.memory ?? 0)}`}
                        fill={stats ? percent(stats.memory, (limits?.memory ?? 0) * 1048576) : 0}
                        ring={
                            showRing('memory')
                                ? ringOf(
                                      'Memory',
                                      'var(--nx-chart-mem, #a78bfa)',
                                      (limits?.memory ?? 0) * 1048576,
                                      stats?.memory,
                                      stats ? bytes(stats.memory) : '—',
                                      `of ${mib(limits?.memory ?? 0)}`
                                  )
                                : undefined
                        }
                    >
                        {showLine('memory') &&
                            graphFor([{ key: 'memory', label: 'Memory', color: 'var(--nx-chart-mem, #a78bfa)' }], (limits?.memory ?? 0) * 1048576, 64 * 1048576, (v) => bytes(v))}
                    </Metric>
                    )}
                    {asideCards.includes('disk') && (
                    <Metric
                        icon={'hard-drive'}
                        label={'Disk'}
                        value={stats ? bytes(stats.disk) : '—'}
                        sub={`of ${mib(limits?.disk ?? 0)}`}
                        fill={stats ? percent(stats.disk, (limits?.disk ?? 0) * 1048576) : 0}
                        ring={
                            showRing('disk')
                                ? ringOf(
                                      'Disk',
                                      'var(--nx-chart-disk, #f59e0b)',
                                      (limits?.disk ?? 0) * 1048576,
                                      stats?.disk,
                                      stats ? bytes(stats.disk) : '—',
                                      `of ${mib(limits?.disk ?? 0)}`
                                  )
                                : undefined
                        }
                    >
                        {showLine('disk') &&
                            graphFor([{ key: 'disk', label: 'Disk', color: 'var(--nx-chart-disk, #f59e0b)' }], (limits?.disk ?? 0) * 1048576, 64 * 1048576, (v) => bytes(v))}
                    </Metric>
                    )}
                    {asideCards.includes('network') && (
                    <div className={'nx-metric'}>
                        <div className={'nx-metric-head'}>
                            <span>
                                <Fa icon={'network-wired'} /> Network
                            </span>
                        </div>
                        <div className={'nx-net'}>
                            <div>
                                <strong>{bytes(stats?.rxRate ?? 0)}/s</strong>
                                <small style={{ color: 'var(--nx-chart-rx, var(--nx-ok))' }}>
                                    <Fa icon={'arrow-down'} /> In
                                </small>
                            </div>
                            <div>
                                <strong>{bytes(stats?.txRate ?? 0)}/s</strong>
                                <small style={{ color: 'var(--nx-chart-tx, #38bdf8)' }}>
                                    <Fa icon={'arrow-up'} /> Out
                                </small>
                            </div>
                        </div>
                        {graphFor(
                            [
                                { key: 'rx', label: 'In', color: 'var(--nx-chart-rx, var(--nx-ok))' },
                                { key: 'tx', label: 'Out', color: 'var(--nx-chart-tx, #38bdf8)' },
                            ],
                            0,
                            1024,
                            (v) => `${bytes(v)}/s`
                        )}
                    </div>
                    )}
                </aside>

                {/* ------------------------------------------------------- console */}
                <section className={'nx-con-main'}>
                    {showToolbar && (
                    <div className={'nx-con-toolbar'}>
                        {(!look || look.filters) && (
                        <div className={'nx-tabs'} role={'tablist'}>
                            {([
                                ['all', 'All', counts.all],
                                ['warn', 'Warnings', counts.warn],
                                ['error', 'Errors', counts.error],
                            ] as [Filter, string, number][]).map(([key, text, n]) => (
                                <button key={key} type={'button'} role={'tab'} data-active={filter === key} data-tone={key} onClick={() => setFilter(key)}>
                                    {text} <span>{n}</span>
                                </button>
                            ))}
                        </div>
                        )}
                        {(!look || look.search) && (
                        <label className={'nx-con-search'}>
                            <Fa icon={'magnifying-glass'} />
                            <input placeholder={'Filter output…'} value={query} onChange={(e) => setQuery(e.target.value)} />
                            {query && (
                                <button type={'button'} onClick={() => setQuery('')} aria-label={'Clear filter'}>
                                    <Fa icon={'xmark'} />
                                </button>
                            )}
                        </label>
                        )}
                        {!headOn && (
                            <div className={'nx-con-tbpower'}>
                                <div className={'nx-power'}>{powerEls}</div>
                            </div>
                        )}
                        {(!look || look.tools) && (
                        <div className={'nx-con-tools'}>
                            <button type={'button'} className={'nx-tool'} onClick={() => copy('log', exportText())} title={'Copy output'}>
                                <Fa icon={copied === 'log' ? 'check' : 'copy'} />
                            </button>
                            <button type={'button'} className={'nx-tool'} onClick={download} title={'Download output (.log)'}>
                                <Fa icon={'download'} />
                            </button>
                            {shareOn && (
                                <button type={'button'} className={'nx-tool'} onClick={() => setShareOpen(true)} title={'Share the log as a link'}>
                                    <Fa icon={'share-nodes'} />
                                </button>
                            )}
                            <button type={'button'} className={'nx-tool'} onClick={socket.clear} title={'Clear the view'}>
                                <Fa icon={'broom'} />
                            </button>
                        </div>
                        )}
                    </div>
                    )}

                    {doctor.enabled && (
                        <DoctorCard id={id} server={server} findings={doctor.findings} dismiss={doctor.dismiss} onShare={shareOn ? () => setShareOpen(true) : undefined} />
                    )}
                    <div className={'nx-term'}>
                        {look?.image && <span className={'nx-term-image'} aria-hidden />}
                        <div className={'nx-term-bar'}>
                            {window_ === 'mac' && (
                                <span className={'nx-term-dots'} aria-hidden>
                                    <i />
                                    <i />
                                    <i />
                                </span>
                            )}
                            <span className={'nx-term-live'} data-status={socket.status}>
                                <span className={'nx-dot'} />
                                {socket.status === 'connected' ? 'Live' : socket.status === 'error' ? 'Offline' : 'Connecting'}
                            </span>
                            <span className={'nx-term-title'}>
                                {title && (
                                    <>
                                        <Fa icon={'terminal'} /> {title}
                                    </>
                                )}
                            </span>
                            <span className={'nx-term-font'}>
                                {(!look || look.sizeButtons) && (
                                    <>
                                        <button type={'button'} onClick={() => setFontSize((f) => Math.max(10, f - 1))} aria-label={'Smaller text'}>
                                            <Fa icon={'minus'} />
                                        </button>
                                        <span>{fontSize}px</span>
                                        <button type={'button'} onClick={() => setFontSize((f) => Math.min(20, f + 1))} aria-label={'Larger text'}>
                                            <Fa icon={'plus'} />
                                        </button>
                                    </>
                                )}
                                {(!look || look.fullscreen) && (
                                    <button type={'button'} onClick={() => setFull((f) => !f)} aria-label={full ? 'Exit full screen' : 'Full screen'} title={full ? 'Exit full screen (Esc)' : 'Full screen'}>
                                        <Fa icon={full ? 'compress' : 'expand'} />
                                    </button>
                                )}
                            </span>
                        </div>
                        <div
                            ref={body}
                            className={'nx-term-body'}
                            style={{ fontSize }}
                            onScroll={onScroll}
                            onMouseUp={() => {
                                // Only with a mouse: on phones a tap to scroll the output must not open the keyboard.
                                if (fineMouse() && !window.getSelection()?.toString()) input.current?.focus();
                            }}
                        >
                            {showLoader ? (
                                <ConsoleLoader server={server} sub={socket.status === 'reconnecting' ? 'Reconnecting…' : undefined} />
                            ) : empty ? (
                                <div className={'nx-term-empty'}>
                                    <span>
                                        <Fa icon={empty.icon} className={empty.spin ? 'fa-spin' : undefined} />
                                    </span>
                                    <strong>{empty.title}</strong>
                                    <p>{empty.text}</p>
                                </div>
                            ) : (
                                visible.map((line, i) => (
                                    <Line
                                        key={line.id}
                                        line={line}
                                        n={look?.lineNumbers ? i + 1 : undefined}
                                        time={look?.timestamps}
                                        tags={look?.tags ?? 'badge'}
                                        keywords={keywords}
                                        fresh={freshFrom.current !== null && line.at > freshFrom.current}
                                    />
                                ))
                            )}
                        </div>
                        {!stick && visible.length > 0 && (
                            <button type={'button'} className={'nx-term-jump'} onClick={() => setStick(true)}>
                                <Fa icon={'arrow-down'} /> Latest output
                            </button>
                        )}
                        {look?.input === 'inside' && inputArea}
                    </div>

                    {look?.input !== 'inside' && inputArea}
                </section>
            </div>
            {shareOpen && (
                <ShareLogModal id={id} lines={() => socket.lines.map((l) => (l.kind === 'command' ? `> ${l.text}` : l.text))} onClose={() => setShareOpen(false)} />
            )}
        </div>
    );
}
