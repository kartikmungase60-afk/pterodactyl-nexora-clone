/* nxw:NXW-DF8D8908298B */
/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:409dec69c7
 */
import { useId, useMemo, useRef, useState } from 'react';
import type { MouseEvent } from 'react';

/*
 * History chart of a VPS (Proxmox RRD data: 1 hour … 1 year). Same look as the live charts of the
 * theme (nx-chart classes), but the time axis is fixed: oldest point left, newest right.
 */

export interface HistorySeries {
    key: string;
    label: string;
    color: string;
}

export interface HistoryPoint {
    t: number;
    [key: string]: number | null;
}

interface Props {
    points: HistoryPoint[];
    series: HistorySeries[];
    format: (v: number) => string;
    /** Smallest top of the scale. */
    floor?: number;
    /** Fixed top of the scale (e.g. 100 for percent). */
    max?: number;
    height?: number;
    /** Long ranges show dates instead of times on the axis. */
    long?: boolean;
}

const W = 600;
const H = 200;

function nice(v: number): number {
    if (v <= 0) return 1;
    const p = 10 ** Math.floor(Math.log10(v));
    for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p;
    return 10 * p;
}

export default function HistoryChart({ points, series, format, floor = 0, max: fixedMax, height = 170, long = false }: Props) {
    const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
    const box = useRef<HTMLDivElement>(null);
    const [hover, setHover] = useState<number | null>(null);

    const clean = useMemo(() => points.filter((p) => Number.isFinite(p.t)).sort((a, b) => a.t - b.t), [points]);
    const t0 = clean.length ? clean[0].t : 0;
    const t1 = clean.length ? clean[clean.length - 1].t : 1;
    let highest = 0;
    for (const p of clean) for (const s of series) highest = Math.max(highest, Number(p[s.key] ?? 0) || 0);
    const max = fixedMax ?? nice(Math.max(highest * 1.12, floor, 1e-9));

    const x = (t: number) => (t1 === t0 ? W : ((t - t0) / (t1 - t0)) * W);
    const y = (v: number) => H - 2 - (Math.min(Math.max(v, 0), max) / max) * (H - 6);

    const paths = series.map((s) => {
        const pts = clean.filter((p) => p[s.key] !== null && p[s.key] !== undefined).map((p) => [x(p.t), y(Number(p[s.key]))] as [number, number]);
        if (pts.length === 0) return { line: '', area: '' };
        const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
        return { line, area: `${line} L${pts[pts.length - 1][0].toFixed(1)},${H} L${pts[0][0].toFixed(1)},${H} Z` };
    });

    const onMove = (e: MouseEvent<HTMLDivElement>) => {
        if (!box.current || clean.length === 0) return;
        const r = box.current.getBoundingClientRect();
        const t = t0 + ((e.clientX - r.left) / r.width) * (t1 - t0);
        let best = 0;
        let d = Infinity;
        clean.forEach((p, i) => {
            const dd = Math.abs(p.t - t);
            if (dd < d) {
                d = dd;
                best = i;
            }
        });
        setHover(best);
    };

    const when = (t: number) => {
        const d = new Date(t * 1000);
        return long ? d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
    };
    const hv = hover !== null ? clean[hover] : null;
    const hx = hv ? (x(hv.t) / W) * 100 : 0;

    return (
        <div className={'nx-px-hist'}>
            <div className={'nx-chart'} style={{ height }}>
                <div className={'nx-chart-axis'} aria-hidden>
                    <span>{format(max)}</span>
                    <span>{format(max / 2)}</span>
                    <span>{format(0)}</span>
                </div>
                <div className={'nx-chart-plot'} ref={box} onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
                    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio={'none'} className={'nx-chart-svg'} role={'img'} aria-label={series.map((s) => s.label).join(', ')}>
                        <defs>
                            {series.map((s, i) => (
                                <linearGradient key={s.key} id={`h${uid}${i}`} x1={'0'} x2={'0'} y1={'0'} y2={'1'}>
                                    <stop offset={'0%'} stopColor={s.color} stopOpacity={0.3} />
                                    <stop offset={'100%'} stopColor={s.color} stopOpacity={0} />
                                </linearGradient>
                            ))}
                        </defs>
                        {[0.25, 0.5, 0.75, 1].map((f) => (
                            <line key={f} x1={0} x2={W} y1={y(max * f)} y2={y(max * f)} className={'nx-chart-grid'} />
                        ))}
                        <line x1={0} x2={W} y1={H - 2} y2={H - 2} className={'nx-chart-base'} />
                        {series.map((s, i) => (
                            <g key={s.key}>
                                {paths[i].area && <path d={paths[i].area} fill={`url(#h${uid}${i})`} />}
                                {paths[i].line && <path d={paths[i].line} fill={'none'} stroke={s.color} strokeWidth={2} vectorEffect={'non-scaling-stroke'} strokeLinejoin={'round'} strokeLinecap={'round'} />}
                            </g>
                        ))}
                    </svg>
                    {clean.length === 0 && <span className={'nx-chart-wait'}>No data yet</span>}
                    {hv && (
                        <>
                            <span className={'nx-chart-cross'} style={{ left: `${hx}%` }} />
                            {series.map((s) =>
                                hv[s.key] === null || hv[s.key] === undefined ? null : (
                                    <span key={s.key} className={'nx-chart-dot'} style={{ left: `${hx}%`, top: `${(y(Number(hv[s.key])) / H) * 100}%`, background: s.color }} />
                                ),
                            )}
                            <div className={'nx-chart-tip' + (hx > 60 ? ' is-left' : '')} style={{ left: `${hx}%` }}>
                                <time>{new Date(hv.t * 1000).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</time>
                                {series.map((s) => (
                                    <span key={s.key}>
                                        <i style={{ background: s.color }} /> {s.label} <b>{hv[s.key] === null || hv[s.key] === undefined ? '—' : format(Number(hv[s.key]))}</b>
                                    </span>
                                ))}
                            </div>
                        </>
                    )}
                </div>
            </div>
            {clean.length > 1 && (
                <div className={'nx-px-hist-x'} aria-hidden>
                    <span>{when(t0)}</span>
                    <span>{when(t0 + (t1 - t0) / 2)}</span>
                    <span>{when(t1)}</span>
                </div>
            )}
        </div>
    );
}
