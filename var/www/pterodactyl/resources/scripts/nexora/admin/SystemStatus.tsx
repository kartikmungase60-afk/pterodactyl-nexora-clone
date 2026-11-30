/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:a28d09453f
 */
import { useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Fa from '@/nexora/Fa';
import { useCopy } from '@/nexora/clipboard';
import { request } from '@/nexora/dashboard/api';

type State = 'ok' | 'warn' | 'bad' | 'info';

interface Check {
    group: 'php' | 'panel' | 'database' | 'services' | 'storage' | 'nodes';
    id: string;
    label: string;
    value: string;
    state: State;
    help: string;
    fix: string;
}

export interface SystemReport {
    checks: Check[];
    summary: Record<State, number>;
    server: {
        os: string;
        host: string;
        php: string;
        load: number[];
        cpus: number;
        memory_total: number;
        memory_available: number;
        uptime: number;
    };
    generated: string;
}

const GROUPS: { key: Check['group']; label: string; icon: string }[] = [
    { key: 'php', label: 'PHP', icon: 'code' },
    { key: 'panel', label: 'Panel', icon: 'gauge-high' },
    { key: 'services', label: 'Cron, queue & mail', icon: 'gears' },
    { key: 'database', label: 'Database', icon: 'database' },
    { key: 'storage', label: 'Storage', icon: 'hard-drive' },
    { key: 'nodes', label: 'Nodes (Wings)', icon: 'server' },
];

const RANK: Record<State, number> = { bad: 0, warn: 1, ok: 2, info: 3 };
const ICON: Record<State, string> = { ok: 'circle-check', warn: 'triangle-exclamation', bad: 'circle-xmark', info: 'circle-info' };

export const systemKey = ['nexora', 'admin-system'] as const;
export const getSystem = (fresh = false) => request<SystemReport>('GET', `/nexora/api/admin/system${fresh ? '?fresh=1' : ''}`);

const bytes = (b: number) => (b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(1)} GB` : `${Math.round(b / 1024 ** 2)} MB`);
const uptime = (s: number) => (s >= 86400 ? `${Math.floor(s / 86400)} d ${Math.floor((s % 86400) / 3600)} h` : `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`);

/** The panel's health in one sentence. */
export function healthText(s?: Record<State, number>): { tone: State; text: string } {
    if (!s) return { tone: 'info', text: 'Checking…' };
    if (s.bad > 0) return { tone: 'bad', text: `${s.bad} problem${s.bad === 1 ? '' : 's'} need${s.bad === 1 ? 's' : ''} attention` };
    if (s.warn > 0) return { tone: 'warn', text: `Working · ${s.warn} recommendation${s.warn === 1 ? '' : 's'}` };
    return { tone: 'ok', text: 'Everything is working' };
}

function Row({ check, open, onToggle }: { check: Check; open: boolean; onToggle: () => void }) {
    const { copied, copy } = useCopy();
    const more = Boolean(check.help || check.fix);
    return (
        <li className={'nx-ss-row'} data-state={check.state} data-open={open ? '' : undefined}>
            <button type={'button'} className={'nx-ss-line'} onClick={more ? onToggle : undefined} aria-expanded={more ? open : undefined} disabled={!more}>
                <span className={'nx-ss-ico'}>
                    <Fa icon={ICON[check.state]} />
                </span>
                <span className={'nx-ss-label'}>{check.label}</span>
                <span className={'nx-ss-value'} title={check.value}>
                    {check.value}
                </span>
                {more && <Fa icon={'chevron-down'} className={'nx-ss-caret'} />}
            </button>
            {open && more && (
                <div className={'nx-ss-more'}>
                    {check.help && <p>{check.help}</p>}
                    {check.fix && (
                        <div className={'nx-ss-fix'}>
                            <div className={'nx-ss-fix-head'}>
                                <span>
                                    <Fa icon={'terminal'} /> How to fix it (on the panel's server)
                                </span>
                                <button type={'button'} onClick={() => copy(check.id, check.fix)}>
                                    <Fa icon={copied === check.id ? 'check' : 'copy'} /> {copied === check.id ? 'Copied' : 'Copy'}
                                </button>
                            </div>
                            <pre>{check.fix}</pre>
                        </div>
                    )}
                </div>
            )}
        </li>
    );
}

/** Admin Overview: System Status - is everything the panel needs working, and if not, what to do. */
export default function SystemStatus() {
    const client = useQueryClient();
    const [checking, setChecking] = useState(false);
    const [filter, setFilter] = useState<'all' | 'issues'>('all');
    const [opened, setOpened] = useState<Record<string, boolean>>({});
    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: systemKey,
        queryFn: () => getSystem(),
        staleTime: 30_000,
        retry: 0,
    });

    const recheck = () => {
        setChecking(true);
        getSystem(true)
            .then((d) => client.setQueryData(systemKey, d))
            .catch(() => undefined)
            .finally(() => setChecking(false));
    };

    const groups = useMemo(() => {
        const list = data?.checks ?? [];
        return GROUPS.map((g) => {
            const items = list
                .filter((c) => c.group === g.key)
                .filter((c) => filter === 'all' || c.state === 'bad' || c.state === 'warn')
                .sort((a, b) => RANK[a.state] - RANK[b.state]);
            const worst = items.reduce<State>((w, c) => (RANK[c.state] < RANK[w] ? c.state : w), 'info');
            const all = list.filter((c) => c.group === g.key);
            return { ...g, items, worst: all.some((c) => c.state === 'bad') ? 'bad' : all.some((c) => c.state === 'warn') ? 'warn' : worst === 'info' && all.some((c) => c.state === 'ok') ? 'ok' : worst };
        }).filter((g) => g.items.length > 0);
    }, [data, filter]);

    const s = data?.summary;
    const scored = s ? s.ok + s.warn + s.bad : 0;
    const score = s && scored > 0 ? Math.round(((s.ok + s.warn * 0.5) / scored) * 100) : 0;
    const health = healthText(s);
    const m = data?.server;
    const memUsed = m && m.memory_total > 0 ? Math.round(((m.memory_total - m.memory_available) / m.memory_total) * 100) : 0;
    const loadPct = m && m.cpus > 0 && m.load.length ? Math.min(100, Math.round((m.load[0] / m.cpus) * 100)) : 0;
    const isOpen = (c: Check) => opened[c.id] ?? c.state === 'bad';

    return (
        <section className={'nx-ss'} id={'system-status'} aria-label={'System status'}>
            <div className={'nx-box nx-ss-card'}>
                <header className={'nx-ss-head'} data-tone={health.tone}>
                    <div className={'nx-ss-ring'} style={{ '--p': score } as CSSProperties} aria-label={`Health ${score}%`}>
                        <svg viewBox={'0 0 44 44'} aria-hidden>
                            <circle cx={22} cy={22} r={19} className={'nx-ss-ring-track'} />
                            <circle cx={22} cy={22} r={19} className={'nx-ss-ring-bar'} strokeDasharray={`${(score / 100) * 119.4} 119.4`} />
                        </svg>
                        <span>{isLoading ? '…' : `${score}%`}</span>
                    </div>
                    <div className={'nx-ss-title'}>
                        <h2>System Status</h2>
                        <p>
                            <i className={'nx-ss-dot'} /> {isError ? 'The status could not be loaded' : health.text}
                        </p>
                        {s && (
                            <div className={'nx-ss-counts'}>
                                <span data-state={'bad'} data-zero={s.bad === 0 || undefined}>
                                    <Fa icon={ICON.bad} /> {s.bad} {s.bad === 1 ? 'problem' : 'problems'}
                                </span>
                                <span data-state={'warn'} data-zero={s.warn === 0 || undefined}>
                                    <Fa icon={ICON.warn} /> {s.warn} {s.warn === 1 ? 'recommendation' : 'recommendations'}
                                </span>
                                <span data-state={'ok'} data-zero={s.ok === 0 || undefined}>
                                    <Fa icon={ICON.ok} /> {s.ok} OK
                                </span>
                            </div>
                        )}
                    </div>
                    <div className={'nx-ss-actions'}>
                        <div className={'nx-ss-filter'} role={'tablist'}>
                            <button type={'button'} role={'tab'} aria-selected={filter === 'all'} onClick={() => setFilter('all')}>
                                All
                            </button>
                            <button type={'button'} role={'tab'} aria-selected={filter === 'issues'} onClick={() => setFilter('issues')}>
                                Only issues
                            </button>
                        </div>
                        <button type={'button'} className={'nx-btn nx-btn-sm'} onClick={recheck} disabled={checking || isLoading}>
                            <Fa icon={'rotate'} className={checking ? 'fa-spin' : undefined} /> Check again
                        </button>
                    </div>
                </header>

                {m && (
                    <div className={'nx-ss-machine'}>
                        <div>
                            <Fa icon={'microchip'} />
                            <span>CPU load</span>
                            <b>
                                {m.load[0] ?? '–'} <small>/ {m.cpus || '?'} cores</small>
                            </b>
                            <span className={'nx-ss-bar'}>
                                <span style={{ width: `${loadPct}%` }} data-level={loadPct >= 90 ? 'high' : loadPct >= 70 ? 'mid' : 'low'} />
                            </span>
                        </div>
                        <div>
                            <Fa icon={'memory'} />
                            <span>Memory</span>
                            <b>
                                {bytes(m.memory_total - m.memory_available)} <small>/ {bytes(m.memory_total)}</small>
                            </b>
                            <span className={'nx-ss-bar'}>
                                <span style={{ width: `${memUsed}%` }} data-level={memUsed >= 90 ? 'high' : memUsed >= 75 ? 'mid' : 'low'} />
                            </span>
                        </div>
                        <div>
                            <Fa icon={'clock'} />
                            <span>Uptime</span>
                            <b>{m.uptime ? uptime(m.uptime) : '–'}</b>
                        </div>
                        <div>
                            <Fa icon={'desktop'} />
                            <span>System</span>
                            <b title={m.os}>{m.host || m.os}</b>
                            <small>{m.os}</small>
                        </div>
                    </div>
                )}

                {isLoading ? (
                    <div className={'nx-ss-groups'}>
                        {[0, 1, 2, 3].map((i) => (
                            <div key={i} className={'nx-ss-group is-skeleton'} />
                        ))}
                    </div>
                ) : isError ? (
                    <div className={'nx-ss-error'}>
                        <p>{error instanceof Error ? error.message : 'Unknown error'}</p>
                        <button type={'button'} className={'nx-btn nx-btn-sm'} onClick={() => refetch()}>
                            Try again
                        </button>
                    </div>
                ) : groups.length === 0 ? (
                    <div className={'nx-ss-allgood'}>
                        <Fa icon={'circle-check'} /> No issues - everything the panel needs is working.
                    </div>
                ) : (
                    <div className={'nx-ss-groups'}>
                        {groups.map((g) => (
                            <div key={g.key} className={'nx-ss-group'} data-state={g.worst}>
                                <div className={'nx-ss-group-head'}>
                                    <span className={'nx-ss-group-icon'}>
                                        <Fa icon={g.icon} />
                                    </span>
                                    <strong>{g.label}</strong>
                                    <span className={'nx-ss-group-state'}>
                                        <Fa icon={ICON[g.worst]} />
                                    </span>
                                </div>
                                <ul>
                                    {g.items.map((c) => (
                                        <Row key={c.id} check={c} open={isOpen(c)} onToggle={() => setOpened((o) => ({ ...o, [c.id]: !isOpen(c) }))} />
                                    ))}
                                </ul>
                            </div>
                        ))}
                    </div>
                )}
                {data && <p className={'nx-ss-foot'}>Checked {new Date(data.generated).toLocaleTimeString()} · click a row with an arrow for the reason and the fix.</p>}
            </div>
        </section>
    );
}
