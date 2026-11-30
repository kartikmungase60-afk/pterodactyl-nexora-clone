/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:7e646b4a1c
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import type { Sample } from '@/nexora/server/liveStats';
import { getNexoraConfig } from '@/nexora/config';

export type SeriesKey = 'cpu' | 'memory' | 'disk' | 'rx' | 'tx';

export interface ChartSeries {
    key: SeriesKey;
    color: string;
    label: string;
}

interface Props {
    samples: Sample[];
    series: ChartSeries[];
    /** Hard upper bound (a limit, e.g. 200% CPU or the memory limit); 0 = none. */
    limit?: number;
    /** Smallest top of the scale, so a nearly idle server does not look busy. */
    floor?: number;
    format: (value: number) => string;
    height?: number;
    /** Small version for the console cards: no axis, no tooltip text box. */
    compact?: boolean;
    /** Console charts (1.42): own style, time window and grid instead of the global chart settings. */
    styleOverride?: 'area' | 'line' | 'bars' | null;
    rangeOverride?: number | null;
    gridOverride?: boolean | null;
    /** Line width in px and strength (0..1) of the area fill: console charts (1.68.7). */
    lineWidth?: number | null;
    fillOpacity?: number | null;
}

const W = 600;

/** Anything that is not a normal number must never reach an SVG path (one NaN breaks the whole chart). */
const safe = (v: unknown): number => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
};

/** 1, 2, 2.5, 5 × 10^n just above the value. */
function nice(v: number): number {
    if (v <= 0) return 1;
    const p = 10 ** Math.floor(Math.log10(v));
    for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p;
    return 10 * p;
}

/** Monotone cubic (no overshoot) path through the points. */
function smoothPath(pts: [number, number][]): string {
    const n = pts.length;
    if (n < 3) return pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
    const dx: number[] = [];
    const m: number[] = [];
    for (let i = 0; i < n - 1; i++) {
        dx[i] = pts[i + 1][0] - pts[i][0] || 1e-6;
        m[i] = (pts[i + 1][1] - pts[i][1]) / dx[i];
    }
    const t: number[] = [m[0]];
    for (let i = 1; i < n - 1; i++) {
        if (m[i - 1] * m[i] <= 0) t[i] = 0;
        else {
            const w1 = 2 * dx[i] + dx[i - 1];
            const w2 = dx[i] + 2 * dx[i - 1];
            t[i] = (w1 + w2) / (w1 / m[i - 1] + w2 / m[i]);
        }
    }
    t[n - 1] = m[n - 2];
    let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < n - 1; i++) {
        const h = dx[i] / 3;
        d += ` C${(pts[i][0] + h).toFixed(1)},${(pts[i][1] + t[i] * h).toFixed(1)} ${(pts[i + 1][0] - h).toFixed(1)},${(pts[i + 1][1] - t[i + 1] * h).toFixed(1)} ${pts[i + 1][0].toFixed(1)},${pts[i + 1][1].toFixed(1)}`;
    }
    return d;
}

/** Slow at the end, like the panel's own transitions. */
/** Visitors that asked their system for less motion get the step-by-step chart. */
const reducedMotion = (): boolean => {
    try {
        return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
        return false;
    }
};

/** How far the newest value is drawn on past the right edge, so no gap opens before the next sample. */
const EXTEND_MS = 15_000;

/**
 * Time based live chart: the newest sample is at the right edge and older ones move to the left.
 *
 * With "Smooth Live Movement" (Theme Editor → Server Pages) the whole line group is slid left
 * every animation frame with a single DOM transform write — React is NOT re-rendered on frames,
 * so there is no per-frame reconciliation to stutter against. React only re-renders about once a
 * second, when a new sample actually arrives, and because the group's transform is reset to the
 * matching offset in the same render, the newest point lands exactly where the sliding line was,
 * so nothing jumps. The y-scale is rounded and "sticky" (it only grows, or shrinks when the values
 * drop a lot), so it changes rarely and the line stays steady between samples.
 */
export default function Chart({ samples, series, limit = 0, floor = 0, format, height = 150, compact = false, styleOverride = null, rangeOverride = null, gridOverride = null, lineWidth = null, fillOpacity = null }: Props) {
    const cfg = getNexoraConfig().charts;
    const style = styleOverride ?? cfg?.style ?? 'area';
    const windowMs = (rangeOverride ?? cfg?.range ?? 120) * 1000;
    const smooth = cfg?.smooth !== false;
    const grid = gridOverride !== null ? gridOverride : cfg?.grid !== false && !compact;
    const tooltip = cfg?.tooltip !== false;
    const [flow] = useState(() => cfg?.flow !== false && !reducedMotion());

    const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
    const top = useRef(0);
    const box = useRef<HTMLDivElement>(null);
    const moving = useRef<SVGGElement>(null);
    const [hover, setHover] = useState<number | null>(null);
    const H = compact ? 60 : 200;

    // Time of the newest sample: the lines are drawn relative to it and moved left as time passes.
    const anchor = samples.length ? samples[samples.length - 1].t : Date.now();
    const anchorRef = useRef(anchor);
    anchorRef.current = anchor;
    const delayRef = useRef(0);
    const visible = useMemo(() => {
        const from = anchor - windowMs - 2000;
        const i = samples.findIndex((s) => s.t >= from);
        if (i === -1) return [];
        // Time order and finite values only: a duplicate or backwards timestamp makes the curve loop.
        const out: Sample[] = [];
        for (const s of samples.slice(Math.max(0, i - 1))) {
            if (!Number.isFinite(s.t) || (out.length && s.t <= out[out.length - 1].t)) continue;
            out.push({ t: s.t, cpu: safe(s.cpu), memory: safe(s.memory), disk: safe(s.disk), rx: safe(s.rx), tx: safe(s.tx) });
        }
        return out;
    }, [samples, anchor, windowMs]);

    // Scale
    let highest = 0;
    for (const s of visible) for (const se of series) if (s[se.key] > highest) highest = s[se.key];
    let wanted = nice(Math.max(highest * 1.15, floor, 1e-9));
    if (limit > 0 && wanted > limit && highest <= limit) wanted = limit;
    if (wanted > top.current || highest < top.current * 0.35 || top.current === 0) top.current = wanted;
    const max = top.current || 1;

    // Average time between samples. The visible right edge is held one sample behind wall-clock
    // ("delay"), so each new value is first drawn just off-screen to the right and then scrolls
    // smoothly into view, instead of appearing at the edge in a step once a second.
    const avgDt = visible.length > 1 ? (visible[visible.length - 1].t - visible[0].t) / (visible.length - 1) : 1000;
    const delay = flow ? Math.min(3000, Math.max(700, avgDt * 1.25)) : 0;
    delayRef.current = delay;

    // x inside the moving group: sample time → viewBox x (newest sample at W, before the delay shift).
    const xa = (t: number) => W + ((t - anchor) / windowMs) * W;
    const shift = (clock: number) => (flow ? -((clock - delayRef.current - anchorRef.current) / windowMs) * W : 0);
    const y = (v: number) => H - 2 - (Math.min(Math.max(v, 0), max) / max) * (H - 6);
    const valueAt = (i: number, key: SeriesKey) => visible[i][key];

    // Slide the line group left on every animation frame. This is the ONLY per-frame work and it
    // writes one SVG attribute directly, so React never re-renders on a frame (that was the stutter).
    useEffect(() => {
        if (!flow) return;
        const g = moving.current;
        if (!g) return;
        let raf = 0;
        const loop = () => {
            g.setAttribute('transform', `translate(${shift(Date.now()).toFixed(2)} 0)`);
            raf = requestAnimationFrame(loop);
        };
        raf = requestAnimationFrame(loop);
        return () => cancelAnimationFrame(raf);
        // shift() reads the live anchor through anchorRef, so the loop never needs re-binding per sample.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [flow, windowMs]);

    const barW = Math.max(1.5, ((avgDt / windowMs) * W * 0.7) / series.length);

    const clockNow = flow ? Date.now() : anchor;
    const onMove = (e: MouseEvent<HTMLDivElement>) => {
        if (!tooltip || !box.current || visible.length === 0) return;
        const r = box.current.getBoundingClientRect();
        const clock = flow ? Date.now() : anchor;
        const t = clock - windowMs + ((e.clientX - r.left) / r.width) * windowMs;
        let best = 0;
        let dist = Infinity;
        visible.forEach((s, i) => {
            const d = Math.abs(s.t - t);
            if (d < dist) {
                dist = d;
                best = i;
            }
        });
        setHover(best);
    };

    const hv = hover !== null && hover < visible.length ? visible[hover] : null;
    const hx = hv ? Math.max(0, Math.min(100, ((xa(hv.t) + shift(clockNow)) / W) * 100)) : 0;

    return (
        <div className={'nx-chart' + (compact ? ' is-compact' : '')} style={{ height, minHeight: compact ? undefined : height }}>
            {!compact && (
                <div className={'nx-chart-axis'} aria-hidden>
                    <span>{format(max)}</span>
                    <span>{format(max / 2)}</span>
                    <span>{format(0)}</span>
                </div>
            )}
            <div className={'nx-chart-plot'} ref={box} onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
                <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio={'none'} className={'nx-chart-svg'} role={'img'} aria-label={series.map((s) => s.label).join(', ')}>
                    <defs>
                        {series.map((s, i) => (
                            <linearGradient key={i} id={`g${uid}${i}`} x1={'0'} x2={'0'} y1={'0'} y2={'1'}>
                                <stop offset={'0%'} stopColor={s.color} stopOpacity={fillOpacity ?? 0.32} />
                                <stop offset={'100%'} stopColor={s.color} stopOpacity={0} />
                            </linearGradient>
                        ))}
                        {/* The moving lines (and the last value drawn on to the right) stay inside the plot. */}
                        <clipPath id={`c${uid}`}>
                            <rect x={0} y={-4} width={W} height={H + 8} />
                        </clipPath>
                    </defs>
                    {grid &&
                        [0.25, 0.5, 0.75, 1].map((f) => (
                            <line key={f} x1={0} x2={W} y1={y(max * f)} y2={y(max * f)} className={'nx-chart-grid'} />
                        ))}
                    <line x1={0} x2={W} y1={H - 2} y2={H - 2} className={'nx-chart-base'} />
                    <g clipPath={`url(#c${uid})`}>
                    <g ref={moving} transform={`translate(${shift(clockNow).toFixed(2)} 0)`}>
                        {visible.length > 0 &&
                            series.map((s, si) => {
                                if (style === 'bars') {
                                    return (
                                        <g key={s.key} fill={s.color}>
                                            {visible.map((p, i) => {
                                                const bx = xa(p.t) - barW * (series.length - si);
                                                const by = y(valueAt(i, s.key));
                                                return <rect key={p.t} x={bx} y={by} width={barW} height={Math.max(0, H - 2 - by)} rx={1} opacity={0.85} />;
                                            })}
                                        </g>
                                    );
                                }
                                const pts: [number, number][] = visible.map((p, i) => [xa(p.t), y(valueAt(i, s.key))]);
                                if (pts.length === 1) pts.unshift([pts[0][0] - 8, pts[0][1]]);
                                // Smooth movement: the last value continues to the right, so no gap opens
                                // at the edge before the next value arrives.
                                if (flow) pts.push([xa(anchor + EXTEND_MS), pts[pts.length - 1][1]]);
                                const line = smooth ? smoothPath(pts) : pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
                                const first = pts[0][0].toFixed(1);
                                const last = pts[pts.length - 1][0].toFixed(1);
                                return (
                                    <g key={s.key}>
                                        {style === 'area' && <path d={`${line} L${last},${H} L${first},${H} Z`} fill={`url(#g${uid}${si})`} />}
                                        <path d={line} fill={'none'} stroke={s.color} strokeWidth={lineWidth ?? (compact ? 1.6 : 2)} vectorEffect={'non-scaling-stroke'} strokeLinejoin={'round'} strokeLinecap={'round'} />
                                    </g>
                                );
                            })}
                    </g>
                    </g>
                </svg>
                {visible.length === 0 && !compact && <span className={'nx-chart-wait'}>Waiting for data…</span>}
                {hv && (
                    <>
                        <span className={'nx-chart-cross'} style={{ left: `${hx}%` }} />
                        {style !== 'bars' &&
                            series.map((s) => (
                                <span
                                    key={s.key}
                                    className={'nx-chart-dot'}
                                    style={{ left: `${hx}%`, top: `${(y(hv[s.key]) / H) * 100}%`, background: s.color }}
                                />
                            ))}
                        {!compact && (
                            <div className={'nx-chart-tip' + (hx > 60 ? ' is-left' : '')} style={{ left: `${hx}%` }}>
                                <time>{new Date(hv.t).toLocaleTimeString()}</time>
                                {series.map((s) => (
                                    <span key={s.key}>
                                        <i style={{ background: s.color }} /> {s.label} <b>{format(hv[s.key])}</b>
                                    </span>
                                ))}
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}
