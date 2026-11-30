/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:8d6c0e811c
 */
import { useRef, useState } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import Fa from '@/nexora/Fa';
import { request } from '@/nexora/dashboard/api';
import { getNexoraConfig } from '@/nexora/config';
import { getSystem, healthText, systemKey } from '@/nexora/admin/SystemStatus';

interface Stats {
    totals: {
        users: number;
        admins: number;
        servers: number;
        nodes: number;
        locations: number;
        eggs: number;
        databases: number;
        allocations: number;
        allocations_used: number;
    };
    status: { active: number; suspended: number; installing: number; failed: number };
    growth: {
        days: { date: string; users: number; servers: number }[];
        users: number;
        servers: number;
        users_before: number;
        servers_before: number;
    };
    nodes: {
        id: number;
        name: string;
        location: string;
        servers: number;
        memory: number;
        memory_total: number;
        disk: number;
        disk_total: number;
        maintenance: boolean;
    }[];
    eggs: { name: string; servers: number }[];
    revenue?: Revenue | null;
    period?: number;
    generated: string;
}

interface Revenue {
    currency: string;
    paid: number;
    paid_before: number;
    days: number[];
    mrr: number;
    unpaid: number;
    unpaid_total: number;
    services: number;
}

type Period = 7 | 30 | 90;
const PERIODS: Period[] = [7, 30, 90];
const ZERO_DECIMAL = ['HUF', 'JPY', 'TWD'];

function money(cents: number, currency: string): string {
    const digits = ZERO_DECIMAL.includes(currency) ? 0 : 2;
    try {
        return new Intl.NumberFormat(undefined, { style: 'currency', currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(cents / 100);
    } catch {
        return `${(cents / 100).toFixed(digits)} ${currency}`;
    }
}

const fmt = (n: number) => n.toLocaleString();
const mib = (v: number) => (v >= 1024 * 1024 ? `${(v / 1024 / 1024).toFixed(1)} TiB` : v >= 1024 ? `${(v / 1024).toFixed(v >= 10240 ? 0 : 1)} GiB` : `${v} MiB`);
const pct = (a: number, b: number) => (b > 0 ? Math.min(100, Math.round((a / b) * 100)) : 0);

function Trend({ now, before, days }: { now: number; before: number; days: number }) {
    if (now === 0 && before === 0) return <span className={'nx-ao-trend'}>No change</span>;
    const diff = before === 0 ? 100 : Math.round(((now - before) / before) * 100);
    const up = diff >= 0;
    return (
        <span className={'nx-ao-trend'} data-dir={diff === 0 ? undefined : up ? 'up' : 'down'}>
            <Fa icon={up ? 'arrow-trend-up' : 'arrow-trend-down'} /> {up ? '+' : ''}
            {diff}% <small>vs previous {days} days</small>
        </span>
    );
}

function GrowthChart({ days }: { days: Stats['growth']['days'] }) {
    const box = useRef<HTMLDivElement>(null);
    const [hover, setHover] = useState<number | null>(null);
    const W = 600;
    const H = 200;
    const max = Math.max(4, ...days.map((d) => Math.max(d.users, d.servers)));
    const top = Math.ceil(max / 4) * 4;
    const x = (i: number) => (days.length > 1 ? (i / (days.length - 1)) * W : W / 2);
    const y = (v: number) => H - 4 - (v / top) * (H - 12);
    const path = (key: 'users' | 'servers') => days.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d[key]).toFixed(1)}`).join(' ');
    const area = (key: 'users' | 'servers') => `${path(key)} L${W},${H} L0,${H} Z`;

    const onMove = (e: MouseEvent<HTMLDivElement>) => {
        const r = box.current?.getBoundingClientRect();
        if (!r || !days.length) return;
        const i = Math.round(((e.clientX - r.left) / r.width) * (days.length - 1));
        setHover(Math.max(0, Math.min(days.length - 1, i)));
    };
    const h = hover !== null ? days[hover] : null;
    const hx = hover !== null ? (x(hover) / W) * 100 : 0;
    const label = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

    return (
        <div className={'nx-ao-growth'}>
            <div className={'nx-ao-axis'} aria-hidden>
                <span>{top}</span>
                <span>{top / 2}</span>
                <span>0</span>
            </div>
            <div className={'nx-ao-plot'} ref={box} onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
                <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio={'none'} role={'img'} aria-label={'New users and new servers per day'}>
                    <defs>
                        <linearGradient id={'nx-ao-gu'} x1={'0'} x2={'0'} y1={'0'} y2={'1'}>
                            <stop offset={'0%'} stopColor={'var(--nx-ao-users)'} stopOpacity={0.28} />
                            <stop offset={'100%'} stopColor={'var(--nx-ao-users)'} stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id={'nx-ao-gs'} x1={'0'} x2={'0'} y1={'0'} y2={'1'}>
                            <stop offset={'0%'} stopColor={'var(--nx-ao-servers)'} stopOpacity={0.22} />
                            <stop offset={'100%'} stopColor={'var(--nx-ao-servers)'} stopOpacity={0} />
                        </linearGradient>
                    </defs>
                    {[0.25, 0.5, 0.75, 1].map((f) => (
                        <line key={f} x1={0} x2={W} y1={y(top * f)} y2={y(top * f)} className={'nx-chart-grid'} />
                    ))}
                    <line x1={0} x2={W} y1={H - 4} y2={H - 4} className={'nx-chart-base'} />
                    <path d={area('users')} fill={'url(#nx-ao-gu)'} />
                    <path d={area('servers')} fill={'url(#nx-ao-gs)'} />
                    <path d={path('users')} fill={'none'} stroke={'var(--nx-ao-users)'} strokeWidth={2} vectorEffect={'non-scaling-stroke'} strokeLinejoin={'round'} />
                    <path d={path('servers')} fill={'none'} stroke={'var(--nx-ao-servers)'} strokeWidth={2} vectorEffect={'non-scaling-stroke'} strokeLinejoin={'round'} />
                </svg>
                {h && (
                    <>
                        <span className={'nx-chart-cross'} style={{ left: `${hx}%` }} />
                        <span className={'nx-chart-dot'} style={{ left: `${hx}%`, top: `${(y(h.users) / H) * 100}%`, background: 'var(--nx-ao-users)' }} />
                        <span className={'nx-chart-dot'} style={{ left: `${hx}%`, top: `${(y(h.servers) / H) * 100}%`, background: 'var(--nx-ao-servers)' }} />
                        <div className={'nx-chart-tip' + (hx > 60 ? ' is-left' : '')} style={{ left: `${hx}%` }}>
                            <time>{label(h.date)}</time>
                            <span>
                                <i style={{ background: 'var(--nx-ao-users)' }} /> New users <b>{h.users}</b>
                            </span>
                            <span>
                                <i style={{ background: 'var(--nx-ao-servers)' }} /> New servers <b>{h.servers}</b>
                            </span>
                        </div>
                    </>
                )}
            </div>
            <div className={'nx-ao-xlabels'} aria-hidden>
                <span>{days[0] ? label(days[0].date) : ''}</span>
                <span>{days[Math.floor(days.length / 2)] ? label(days[Math.floor(days.length / 2)].date) : ''}</span>
                <span>Today</span>
            </div>
        </div>
    );
}

function Meter({ value, total, label }: { value: number; total: number; label: string }) {
    const p = pct(value, total);
    return (
        <div className={'nx-ao-meter'} title={`${label}: ${mib(value)} of ${mib(total)} (${p}%)`}>
            <div className={'nx-ao-meter-top'}>
                <span>{label}</span>
                <b>
                    {mib(value)} <small>/ {total > 0 ? mib(total) : '∞'}</small>
                </b>
            </div>
            <span className={'nx-ao-meter-bar'}>
                <span style={{ width: `${p}%` }} data-level={p >= 90 ? 'high' : p >= 75 ? 'mid' : 'low'} />
            </span>
        </div>
    );
}

/** Admin Overview (/panel): totals, growth, node capacity and eggs, above the panel's own overview. */
export default function AdminOverview() {
    const queryClient = useQueryClient();
    const navigate = useNavigate();
    const [refreshing, setRefreshing] = useState(false);
    const opts = getNexoraConfig().admin;
    const [period, setPeriod] = useState<Period>(() => {
        try {
            const saved = Number(localStorage.getItem('nexora:admin-period'));
            if (PERIODS.includes(saved as Period)) return saved as Period;
        } catch {
            /* storage blocked */
        }
        return (opts?.period ?? 30) as Period;
    });
    const pick = (p: Period) => {
        setPeriod(p);
        try {
            localStorage.setItem('nexora:admin-period', String(p));
        } catch {
            /* storage blocked */
        }
    };
    const go = (e: MouseEvent<HTMLAnchorElement>, to: string) => {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        navigate({ to: to as never });
    };
    const statsKey = ['nexora', 'admin-stats', period] as const;
    const { data, isLoading, isError, isFetching } = useQuery({
        queryKey: statsKey,
        queryFn: () => request<Stats>('GET', `/nexora/api/admin/stats?days=${period}`),
        staleTime: 60_000,
        retry: 0,
        placeholderData: (prev) => prev,
    });
    // Same data as the System Status card below (one request).
    const system = useQuery({ queryKey: systemKey, queryFn: () => getSystem(), staleTime: 30_000, retry: 0 });
    const health = healthText(system.data?.summary);

    if (isError) return null;

    const t = data?.totals;
    const s = data?.status;
    const g = data?.growth;
    const show = {
        growth: opts?.growth !== false,
        eggs: opts?.eggs !== false,
        nodes: opts?.nodes !== false,
        revenue: opts?.revenue !== false && Boolean(data?.revenue),
    };
    const r = data?.revenue ?? null;
    const eggTotal = (data?.eggs ?? []).reduce((n, e) => n + e.servers, 0);
    const refresh = () => {
        setRefreshing(true);
        request<Stats>('GET', `/nexora/api/admin/stats?days=${period}&fresh=1`)
            .then((d) => queryClient.setQueryData(statsKey, d))
            .catch(() => undefined)
            .finally(() => setRefreshing(false));
    };
    const num = (v: number | undefined) => (isLoading || v === undefined ? <span className={'nx-skel'} style={{ width: 56, height: 22 }} /> : fmt(v));
    const cells: { label: string; value: ReactNode; sub: ReactNode; href: string }[] = [
        { label: 'Users', value: num(t?.users), sub: g ? <Trend now={g.users} before={g.users_before} days={period} /> : null, href: '/panel/users' },
        { label: 'Servers', value: num(t?.servers), sub: g ? <Trend now={g.servers} before={g.servers_before} days={period} /> : null, href: '/panel/servers' },
        { label: 'Nodes', value: num(t?.nodes), sub: t ? `${fmt(t.locations)} location${t.locations === 1 ? '' : 's'}` : null, href: '/panel/nodes' },
        { label: 'Allocations', value: t ? `${pct(t.allocations_used, t.allocations)}%` : num(undefined), sub: t ? `${fmt(t.allocations_used)} of ${fmt(t.allocations)} used` : null, href: '/panel/nodes' },
    ];
    if (show.revenue && r) {
        cells.push(
            { label: `Paid · ${period} days`, value: money(r.paid, r.currency), sub: <Trend now={r.paid} before={r.paid_before} days={period} />, href: '/?billing=admin' },
            { label: 'Monthly recurring', value: money(r.mrr, r.currency), sub: `${fmt(r.services)} active service${r.services === 1 ? '' : 's'}${r.unpaid ? ` · ${fmt(r.unpaid)} unpaid` : ''}`, href: '/?billing=admin' },
        );
    }

    return (
        <section className={'nx-ao'} aria-label={'Panel statistics'}>
            <header className={'nx-ao-top'}>
                <div>
                    <h1>Overview</h1>
                    <p>
                        <a
                            className={'nx-ao-health'}
                            data-tone={health.tone}
                            href={'#system-status'}
                            onClick={(e) => {
                                e.preventDefault();
                                document.getElementById('system-status')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            }}
                        >
                            <i /> {health.text}
                        </a>
                        {data && <span>Updated {new Date(data.generated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>}
                    </p>
                </div>
                <div className={'nx-ao-top-act'}>
                    <div className={'nx-ao-period'} role={'group'} aria-label={'Period'}>
                        {PERIODS.map((p) => (
                            <button key={p} type={'button'} aria-pressed={period === p} onClick={() => pick(p)}>
                                {p}d
                            </button>
                        ))}
                    </div>
                    <button type={'button'} className={'nx-btn nx-ao-refresh'} disabled={isFetching || refreshing} title={'Refresh'} aria-label={'Refresh the statistics'} onClick={refresh}>
                        <Fa icon={'rotate'} className={isFetching || refreshing ? 'fa-spin' : undefined} />
                    </button>
                    <a className={'nx-btn'} href={'/panel/users/new'} onClick={(e) => go(e, '/panel/users/new')}>
                        New user
                    </a>
                    <a className={'nx-btn nx-btn-primary'} href={'/panel/servers/new'} onClick={(e) => go(e, '/panel/servers/new')}>
                        <Fa icon={'plus'} /> New server
                    </a>
                </div>
            </header>

            <div className={'nx-ao-strip'} style={{ ['--n' as string]: cells.length }}>
                {cells.map((c) => (
                    <a key={c.label} className={'nx-ao-cell'} href={c.href} onClick={c.href.startsWith('/panel') ? (e) => go(e, c.href) : undefined}>
                        <span className={'nx-ao-cell-label'}>{c.label}</span>
                        <strong>{c.value}</strong>
                        <span className={'nx-ao-cell-sub'}>{c.sub}</span>
                    </a>
                ))}
            </div>

            {show.growth && (
                <section className={'nx-ao-panel'}>
                    <header>
                        <h2>Growth</h2>
                        <span>New users and servers per day, last {period} days</span>
                        <div className={'nx-ao-legend'}>
                            <span>
                                <i style={{ background: 'var(--nx-ao-users)' }} /> Users <b>{fmt(g?.users ?? 0)}</b>
                            </span>
                            <span>
                                <i style={{ background: 'var(--nx-ao-servers)' }} /> Servers <b>{fmt(g?.servers ?? 0)}</b>
                            </span>
                        </div>
                    </header>
                    {g ? <GrowthChart days={g.days} /> : <div className={'nx-ao-loading'} />}
                </section>
            )}

            {show.nodes && (
                <section className={'nx-ao-panel'}>
                    <header>
                        <h2>Nodes</h2>
                        <span>Memory and disk given to servers, overallocation included</span>
                        {s && (
                            <div className={'nx-ao-status'}>
                                <span data-s={'active'}>
                                    <i /> {fmt(s.active)} running
                                </span>
                                <span data-s={'suspended'}>
                                    <i /> {fmt(s.suspended)} suspended
                                </span>
                                <span data-s={'installing'}>
                                    <i /> {fmt(s.installing)} installing
                                </span>
                                {s.failed > 0 && (
                                    <span data-s={'failed'}>
                                        <i /> {fmt(s.failed)} failed
                                    </span>
                                )}
                            </div>
                        )}
                    </header>
                    <div className={'nx-ao-table'} role={'table'}>
                        <div className={'nx-ao-tr is-head'} role={'row'}>
                            <span role={'columnheader'}>Node</span>
                            <span role={'columnheader'}>Servers</span>
                            <span role={'columnheader'}>Memory</span>
                            <span role={'columnheader'}>Disk</span>
                        </div>
                        {(data?.nodes ?? []).map((n) => (
                            <a key={n.id} className={'nx-ao-tr'} role={'row'} href={`/panel/nodes/${n.id}`} onClick={(e) => go(e, `/panel/nodes/${n.id}`)}>
                                <span className={'nx-ao-node'} role={'cell'}>
                                    <strong>{n.name}</strong>
                                    <small>{n.location ? n.location.toUpperCase() : '—'}</small>
                                    {n.maintenance && <em>Maintenance</em>}
                                </span>
                                <span role={'cell'} className={'nx-ao-num'}>
                                    {fmt(n.servers)}
                                </span>
                                <span role={'cell'}>
                                    <Meter label={'Memory'} value={n.memory} total={n.memory_total} />
                                </span>
                                <span role={'cell'}>
                                    <Meter label={'Disk'} value={n.disk} total={n.disk_total} />
                                </span>
                            </a>
                        ))}
                        {data && data.nodes.length === 0 && <p className={'nx-ao-empty'}>No nodes yet.</p>}
                    </div>
                </section>
            )}

            {show.eggs && (
                <section className={'nx-ao-panel'}>
                    <header>
                        <h2>Servers by egg</h2>
                        <span>{fmt(eggTotal)} servers</span>
                    </header>
                    {eggTotal > 0 ? (
                        <>
                            <div className={'nx-ao-split'} aria-hidden>
                                {(data?.eggs ?? []).map((e, i) => (
                                    <i key={e.name} style={{ flexGrow: e.servers, ['--i' as string]: i }} title={`${e.name}: ${e.servers}`} />
                                ))}
                            </div>
                            <ul className={'nx-ao-eggs'}>
                                {(data?.eggs ?? []).map((e, i) => (
                                    <li key={e.name} style={{ ['--i' as string]: i }}>
                                        <i />
                                        <span>{e.name}</span>
                                        <b>{fmt(e.servers)}</b>
                                        <small>{pct(e.servers, eggTotal)}%</small>
                                    </li>
                                ))}
                            </ul>
                        </>
                    ) : (
                        <p className={'nx-ao-empty'}>No servers yet.</p>
                    )}
                </section>
            )}
        </section>
    );
}
