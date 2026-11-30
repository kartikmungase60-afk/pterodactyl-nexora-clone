/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:5d0233594b
 */
import type { CSSProperties, ReactNode } from 'react';
import Fa from '@/nexora/Fa';
import { EggArt, hasArt } from '@/nexora/eggs';
import Chart from '@/nexora/server/Chart';
import type { ChartSeries } from '@/nexora/server/Chart';
import RingGauge from '@/nexora/server/RingGauge';
import type { ServerDetails } from '@/nexora/dashboard/api';
import type { Sample } from '@/nexora/server/liveStats';

/*
 * 1.8.15: pieces of the Hub and Stage console layouts (Theme Editor -> Console -> Page Layout).
 * Stat tiles in a row under the header and the server info card left of the console.
 */

export type TileStyle = 'watermark' | 'spark' | 'meter' | 'ring' | 'badge';

export interface TileData {
    key: 'cpu' | 'memory' | 'disk' | 'network';
    icon: string;
    label: string;
    value: string;
    sub: string;
    /** Used part in percent, null when there is no limit. */
    fill: number | null;
    color: string;
    series: ChartSeries[];
    limit: number;
    floor: number;
    format: (v: number) => string;
}

const level = (fill: number | null) => (fill === null ? 'low' : fill >= 90 ? 'high' : fill >= 70 ? 'mid' : 'low');

/** Twenty small blocks, the used ones coloured. */
function Segments({ fill }: { fill: number | null }) {
    const on = fill === null ? 0 : Math.round((Math.min(100, Math.max(0, fill)) / 100) * 20);
    return (
        <span className={'nx-tile-seg'} data-level={level(fill)} aria-hidden>
            {Array.from({ length: 20 }, (_, i) => (
                <i key={i} data-on={i < on || undefined} />
            ))}
        </span>
    );
}

export function StatTile({
    tile,
    style,
    server,
    picture,
    samples,
    charts,
    chartStyle,
}: {
    tile: TileData;
    style: TileStyle;
    server: ServerDetails | undefined;
    /** Server picture / game artwork behind the tile. */
    picture: boolean;
    samples: Sample[];
    /** False when the admin or the user turned the charts off: no graph and no ring. */
    charts: boolean;
    chartStyle: 'area' | 'line' | 'bars' | null;
}) {
    const shown: TileStyle = !charts && (style === 'spark' || style === 'ring') ? 'watermark' : style;
    const withImage = picture && Boolean(server?.image);
    const withArt = picture && !server?.image && hasArt(server);
    return (
        <div
            className={'nx-tile'}
            data-style={shown}
            data-kind={tile.key}
            data-level={level(tile.fill)}
            style={{ '--nx-tile-base': tile.color } as CSSProperties}
        >
            {withImage && <span className={'nx-tile-pic'} style={{ backgroundImage: `url("${server?.image}")` }} aria-hidden />}
            {withArt && (
                <span className={'nx-tile-pic is-art'} aria-hidden>
                    <EggArt kind={server?.kind} />
                </span>
            )}
            {shown === 'watermark' && <Fa icon={tile.icon} className={'nx-tile-mark'} />}
            {shown === 'badge' && (
                <span className={'nx-tile-badge'} aria-hidden>
                    <Fa icon={tile.icon} />
                </span>
            )}

            {shown === 'ring' && (
                <span className={'nx-tile-ring'}>
                    <RingGauge value={tile.fill} color={tile.color} size={58} thickness={6} round levels center={tile.fill === null ? '—' : `${Math.round(tile.fill)}%`} label={tile.label} />
                </span>
            )}

            {shown === 'badge' ? (
                <div className={'nx-tile-body'}>
                    <span className={'nx-tile-label'}>{tile.key === 'network' ? 'Network:' : `${tile.label} Usage:`}</span>
                    <strong className={'nx-tile-value'}>
                        {tile.value} <span className={'nx-tile-sub'}>{tile.sub}</span>
                    </strong>
                </div>
            ) : (
            <div className={'nx-tile-body'}>
                <span className={'nx-tile-label'}>
                    <Fa icon={tile.icon} /> {tile.label}
                    {tile.fill !== null && shown !== 'ring' && <b className={'nx-tile-pct'}>{Math.round(tile.fill)}%</b>}
                </span>
                <strong className={'nx-tile-value'}>{tile.value}</strong>
                <span className={'nx-tile-sub'}>{tile.sub}</span>
                {shown === 'meter' && tile.fill !== null && <Segments fill={tile.fill} />}
            </div>
            )}

            {shown === 'spark' && (
                <div className={'nx-tile-spark'}>
                    <Chart
                        samples={samples}
                        series={tile.series}
                        limit={tile.limit}
                        floor={tile.floor}
                        format={tile.format}
                        height={46}
                        styleOverride={chartStyle ?? 'area'}
                        rangeOverride={null}
                        gridOverride={null}
                        lineWidth={null}
                        fillOpacity={null}
                        compact
                    />
                </div>
            )}
            {(shown === 'watermark' || shown === 'badge') && tile.fill !== null && (
                <span className={'nx-tile-bar'} aria-hidden>
                    <span style={{ width: `${Math.min(100, Math.max(0, tile.fill))}%` }} />
                </span>
            )}
        </div>
    );
}

export interface InfoRow {
    key: string;
    icon: string;
    label: string;
    value: ReactNode;
    tone?: string;
    onClick?: () => void;
    title?: string;
}

/** Server info card of the Hub layout: one row per fact, copyable rows are buttons. */
export function InfoCard({ name, rows, children }: { name: string; rows: InfoRow[]; children?: ReactNode }) {
    return (
        <section className={'nx-hub-info'} aria-label={'Server information'}>
            {name && (
                <h2 className={'nx-hub-info-name'} title={name}>
                    {name}
                </h2>
            )}
            <ul>
                {rows.map((r) => (
                    <li key={r.key} data-row={r.key} data-tone={r.tone}>
                        {r.onClick ? (
                            <button type={'button'} onClick={r.onClick} title={r.title}>
                                <Fa icon={r.icon} />
                                <span>{r.value}</span>
                                <Fa icon={'copy'} className={'nx-hub-info-copy'} />
                            </button>
                        ) : (
                            <span className={'nx-hub-info-row'} title={r.label}>
                                <Fa icon={r.icon} />
                                <span>{r.value}</span>
                            </span>
                        )}
                    </li>
                ))}
            </ul>
            {children}
        </section>
    );
}

/** Dock layout: every value in one slim bar above the console (1.8.17). */
export function DockBar({ tiles, children }: { tiles: TileData[]; children?: ReactNode }) {
    return (
        <div className={'nx-dock'} role={'group'} aria-label={'Server usage'}>
            {tiles.map((t) => (
                <div key={t.key} className={'nx-dock-item'} data-kind={t.key} data-level={level(t.fill)} style={{ '--nx-tile-base': t.color } as CSSProperties} title={`${t.label}: ${t.value} ${t.sub}`}>
                    <span className={'nx-dock-ico'} aria-hidden>
                        <Fa icon={t.icon} />
                    </span>
                    <span className={'nx-dock-text'}>
                        <small>{t.label}</small>
                        <strong>
                            {t.value} <span>{t.sub}</span>
                        </strong>
                    </span>
                    {t.fill !== null && (
                        <span className={'nx-dock-bar'} aria-hidden>
                            <span style={{ width: `${Math.min(100, Math.max(0, t.fill))}%` }} />
                        </span>
                    )}
                </div>
            ))}
            {children && <div className={'nx-dock-extra'}>{children}</div>}
        </div>
    );
}

/** Big live charts in the side column of the Hub layout (1.8.18). */
export function HubCharts({
    metrics,
    look,
    height,
    axis,
    samples,
    chartStyle,
    range,
    grid,
    lineWidth,
    fill,
}: {
    metrics: TileData[];
    look: 'cards' | 'stack' | 'bare';
    height: number;
    axis: boolean;
    samples: Sample[];
    chartStyle: 'area' | 'line' | 'bars' | null;
    range: number | null;
    grid: boolean | null;
    lineWidth: number | null;
    fill: number | null;
}) {
    const items = metrics.map((m) => (
        <div key={m.key} className={'nx-hc'} data-kind={m.key} data-level={level(m.fill)} style={{ '--nx-tile-base': m.color } as CSSProperties}>
            <div className={'nx-hc-head'}>
                <span className={'nx-hc-label'}>
                    <Fa icon={m.icon} /> {m.label}
                </span>
                <span className={'nx-hc-value'}>
                    <b>{m.value}</b> <small>{m.sub}</small>
                </span>
            </div>
            <Chart
                samples={samples}
                series={m.series}
                limit={m.limit}
                floor={m.floor}
                format={m.format}
                height={height}
                styleOverride={chartStyle ?? 'area'}
                rangeOverride={range}
                gridOverride={grid}
                lineWidth={lineWidth}
                fillOpacity={fill}
                compact={!axis}
            />
        </div>
    ));
    return (
        <div className={'nx-hcs'} data-look={look}>
            {items}
        </div>
    );
}
