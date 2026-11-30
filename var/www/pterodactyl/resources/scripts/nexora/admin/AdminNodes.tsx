/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:357dac46b4
 */
import { useMemo, useState } from 'react';
import type { CSSProperties, MouseEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import Fa from '@/nexora/Fa';
import { getNodeStatus, getNodes, level, mib, pct } from '@/nexora/admin/nodesApi';
import type { AdminNode, Meter } from '@/nexora/admin/nodesApi';

/*
 * Admin → Nodes (/panel/nodes): one card per node with its live status (Wings online, version,
 * latency), capacity, allocations and allocation pools, above the panel's own node table.
 */

function Flag({ country, custom }: { country: string; custom?: string }) {
    const [src, setSrc] = useState(custom || `/nexora/flags/${country || 'xx'}.svg`);
    return <img className={'nx-an-flag'} src={src} alt={''} onError={() => setSrc('/nexora/flags/xx.svg')} />;
}

function Bar({ label, icon, value, total, text }: { label: string; icon: string; value: number; total: number; text: string }) {
    const p = pct(value, total);
    return (
        <div className={'nx-an-meter'} title={`${label}: ${text}${total > 0 ? ` (${p}%)` : ''}`}>
            <div className={'nx-an-meter-top'}>
                <span>
                    <Fa icon={icon} /> {label}
                </span>
                <b>{text}</b>
            </div>
            <span className={'nx-an-meter-bar'}>
                <span style={{ width: `${total > 0 ? p : 0}%` }} data-level={level(p)} />
            </span>
        </div>
    );
}

const meterText = (m: Meter) => `${mib(m.used)} / ${m.limit > 0 ? mib(m.limit) : '∞'}`;

function Status({ node }: { node: AdminNode }) {
    const { data, isLoading } = useQuery({
        queryKey: ['nexora', 'node-status', node.id],
        queryFn: () => getNodeStatus(node.id),
        refetchInterval: 30_000,
        staleTime: 20_000,
        retry: 0,
    });
    if (node.maintenance) {
        return (
            <span className={'nx-an-status'} data-s={'maintenance'}>
                <i /> Maintenance
            </span>
        );
    }
    if (isLoading || !data) {
        return (
            <span className={'nx-an-status'} data-s={'checking'}>
                <i /> Checking…
            </span>
        );
    }
    return (
        <span className={'nx-an-status'} data-s={data.online ? 'online' : 'offline'} title={data.online ? `${data.os ?? ''} ${data.arch ?? ''} · ${data.kernel ?? ''}`.trim() : data.error}>
            <i /> {data.online ? `Online · ${data.latency} ms` : 'Offline'}
            {data.online && data.version && <em>Wings {data.version}</em>}
        </span>
    );
}

export default function AdminNodes() {
    const navigate = useNavigate();
    const [q, setQ] = useState('');
    const { data, isLoading, isError, refetch, isFetching } = useQuery({ queryKey: ['nexora', 'admin-nodes'], queryFn: getNodes, staleTime: 30_000, retry: 0 });
    const go = (e: MouseEvent<HTMLAnchorElement>, to: string) => {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        navigate({ to: to as never });
    };

    const nodes = useMemo(() => {
        const s = q.trim().toLowerCase();
        return (data?.nodes ?? []).filter((n) => !s || `${n.name} ${n.fqdn} ${n.location.short} ${n.location.long}`.toLowerCase().includes(s));
    }, [data, q]);

    if (isError) return null;

    const totals = (data?.nodes ?? []).reduce(
        (t, n) => ({
            servers: t.servers + n.servers,
            mem: t.mem + n.memory.used,
            memLimit: t.memLimit + (n.memory.limit || n.memory.total),
            alloc: t.alloc + n.allocations.used,
            allocTotal: t.allocTotal + n.allocations.total,
            pools: t.pools + n.pools.length,
            maint: t.maint + (n.maintenance ? 1 : 0),
        }),
        { servers: 0, mem: 0, memLimit: 0, alloc: 0, allocTotal: 0, pools: 0, maint: 0 }
    );

    return (
        <section className={'nx-an'} aria-label={'Nodes overview'}>
            <header className={'nx-an-head'}>
                <div>
                    <h1>Nodes</h1>
                    <p>Live status, capacity, ports and allocation pools of every node.</p>
                </div>
                <div className={'nx-an-head-actions'}>
                    <label className={'esp-search'}>
                        <Fa icon={'magnifying-glass'} />
                        <input type={'search'} placeholder={'Find a node'} value={q} onChange={(e) => setQ(e.target.value)} />
                    </label>
                    <button type={'button'} className={'nx-btn nx-btn-sm'} onClick={() => refetch()} disabled={isFetching}>
                        <Fa icon={'rotate'} className={isFetching ? 'fa-spin' : undefined} /> Refresh
                    </button>
                </div>
            </header>

            <div className={'nx-an-tiles'}>
                <div className={'nx-an-tile'} data-k={'nodes'}>
                    <span className={'nx-an-tile-icon'}>
                        <Fa icon={'network-wired'} />
                    </span>
                    <small>Nodes</small>
                    <strong>{isLoading ? '—' : data?.nodes.length ?? 0}</strong>
                    <em>{totals.maint ? `${totals.maint} in maintenance` : 'all in service'}</em>
                </div>
                <div className={'nx-an-tile'} data-k={'servers'}>
                    <span className={'nx-an-tile-icon'}>
                        <Fa icon={'server'} />
                    </span>
                    <small>Servers</small>
                    <strong>{isLoading ? '—' : totals.servers.toLocaleString()}</strong>
                    <em>on {data?.nodes.length ?? 0} nodes</em>
                </div>
                <div className={'nx-an-tile'} data-k={'memory'}>
                    <span className={'nx-an-tile-icon'}>
                        <Fa icon={'memory'} />
                    </span>
                    <small>Memory given out</small>
                    <strong>{isLoading ? '—' : `${pct(totals.mem, totals.memLimit)}%`}</strong>
                    <em>
                        {mib(totals.mem)} of {mib(totals.memLimit)}
                    </em>
                </div>
                <div className={'nx-an-tile'} data-k={'ports'}>
                    <span className={'nx-an-tile-icon'}>
                        <Fa icon={'ethernet'} />
                    </span>
                    <small>Ports in use</small>
                    <strong>{isLoading ? '—' : `${pct(totals.alloc, totals.allocTotal)}%`}</strong>
                    <em>
                        {totals.alloc.toLocaleString()} of {totals.allocTotal.toLocaleString()} · {totals.pools} pool{totals.pools === 1 ? '' : 's'}
                    </em>
                </div>
            </div>

            <div className={'nx-an-grid'}>
                {isLoading &&
                    [0, 1, 2].map((i) => (
                        <div key={i} className={'nx-an-node is-skeleton'}>
                            <span className={'nx-skel'} style={{ width: '50%', height: 16 }} />
                            <span className={'nx-skel'} />
                            <span className={'nx-skel short'} />
                        </div>
                    ))}
                {nodes.map((n) => {
                    const href = `/panel/nodes/${n.id}`;
                    return (
                        <article key={n.id} className={'nx-an-node'} data-maint={n.maintenance || undefined}>
                            <a className={'nx-an-node-head'} href={href} onClick={(e) => go(e, href)}>
                                <Flag country={n.location.country} custom={n.location.flag} />
                                <div className={'nx-an-node-name'}>
                                    <strong>{n.name}</strong>
                                    <small>
                                        {n.location.long || n.location.short} · {n.fqdn}
                                    </small>
                                </div>
                                {!n.public && <span className={'nx-badge'}>Private</span>}
                            </a>
                            <Status node={n} />
                            <div className={'nx-an-meters'}>
                                <Bar label={'Memory'} icon={'memory'} value={n.memory.used} total={n.memory.limit} text={meterText(n.memory)} />
                                <Bar label={'Disk'} icon={'hard-drive'} value={n.disk.used} total={n.disk.limit} text={meterText(n.disk)} />
                                <Bar
                                    label={'Ports'}
                                    icon={'ethernet'}
                                    value={n.allocations.used}
                                    total={n.allocations.total}
                                    text={`${n.allocations.used.toLocaleString()} / ${n.allocations.total.toLocaleString()}`}
                                />
                            </div>
                            <div className={'nx-an-facts'}>
                                <span>
                                    <b>{n.servers}</b> servers
                                </span>
                                {n.suspended > 0 && (
                                    <span>
                                        <b>{n.suspended}</b> suspended
                                    </span>
                                )}
                                <span>
                                    <b>{n.cpu}%</b> CPU given
                                </span>
                                <span>
                                    <b>{n.allocations.ips}</b> IP{n.allocations.ips === 1 ? '' : 's'}
                                </span>
                            </div>
                            {n.pools.length > 0 && (
                                <div className={'nx-an-pools'}>
                                    {n.pools.map((p) => (
                                        <span key={p.id} className={'nx-an-pool'} style={p.color ? ({ '--pc': p.color } as CSSProperties) : undefined} title={`${p.ports}${p.ip ? ` on ${p.ip}` : ''}`}>
                                            <i />
                                            {p.name}
                                            <b>
                                                {p.usage.used}/{p.usage.total}
                                            </b>
                                        </span>
                                    ))}
                                </div>
                            )}
                            <footer className={'nx-an-node-foot'}>
                                <a className={'nx-btn nx-btn-sm'} href={`${href}/allocation`} onClick={(e) => go(e, `${href}/allocation`)}>
                                    <Fa icon={'layer-group'} /> {n.pools.length ? 'Ports & pools' : 'Add port pools'}
                                </a>
                                <a className={'nx-btn nx-btn-sm nx-btn-ghost'} href={`${href}/servers`} onClick={(e) => go(e, `${href}/servers`)}>
                                    <Fa icon={'server'} /> Servers
                                </a>
                                <a className={'nx-btn nx-btn-sm nx-btn-ghost'} href={`${href}/settings`} onClick={(e) => go(e, `${href}/settings`)} title={'Settings'}>
                                    <Fa icon={'gear'} />
                                </a>
                            </footer>
                        </article>
                    );
                })}
                {data && nodes.length === 0 && <p className={'nx-ao-empty'}>{q ? 'No node matches.' : 'No nodes yet.'}</p>}
            </div>
        </section>
    );
}
