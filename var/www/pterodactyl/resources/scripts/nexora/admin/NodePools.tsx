/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:862039d8d3
 */
import { useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { askConfirm } from '@/nexora/dialog';
import { Field, Modal, Toggle, errorText } from '@/nexora/server/ui';
import { deletePool, fillPool, getNodePools, pct, savePool, savePoolSettings } from '@/nexora/admin/nodesApi';
import type { Game, Pool, PoolEgg, PoolInput } from '@/nexora/admin/nodesApi';

/*
 * Admin → Nodes → a node → Allocation (/panel/nodes/<id>/allocation): the allocation pools of
 * the node. A pool is a port range for some eggs ("Minecraft 25565-25665"); new servers of those
 * eggs get a free port from it (billing auto deploy, API, admin area, Free Servers).
 */

const COLORS = ['#22c55e', '#65a30d', '#f97316', '#ce422b', '#eab308', '#14b8a6', '#38bdf8', '#6366f1', '#a855f7', '#ec4899', '#ef4444', '#94a3b8'];

function matches(game: Game, egg: PoolEgg): boolean {
    try {
        return new RegExp(game.match, 'i').test(`${egg.name} ${egg.group}`);
    } catch {
        return false;
    }
}

function portCount(ports: string): number {
    let n = 0;
    for (const part of ports.split(/[\s,;]+/)) {
        const m = part.match(/^(\d{1,5})(?:-(\d{1,5}))?$/);
        if (!m) continue;
        const a = Number(m[1]);
        const b = m[2] ? Number(m[2]) : a;
        n += Math.abs(b - a) + 1;
    }
    return n;
}

function Editor({
    node,
    initial,
    eggs,
    ips,
    onClose,
    onSaved,
}: {
    node: number;
    initial: PoolInput;
    eggs: PoolEgg[];
    ips: string[];
    onClose: () => void;
    onSaved: () => void;
}) {
    const [pool, setPool] = useState<PoolInput>(initial);
    const [filter, setFilter] = useState('');
    const [busy, setBusy] = useState(false);
    const shown = useMemo(() => {
        const s = filter.trim().toLowerCase();
        return eggs.filter((e) => !s || `${e.name} ${e.group}`.toLowerCase().includes(s));
    }, [eggs, filter]);
    const count = portCount(pool.ports);
    const toggleEgg = (id: number) => setPool((p) => ({ ...p, eggs: p.eggs.includes(id) ? p.eggs.filter((x) => x !== id) : [...p.eggs, id] }));

    const save = async () => {
        if (!pool.name.trim()) {
            toast.error('Give the pool a name.');
            return;
        }
        if (!count) {
            toast.error('Enter ports like 25565-25665.');
            return;
        }
        setBusy(true);
        try {
            await savePool(node, pool);
            toast.success(pool.id ? 'Pool saved.' : 'Pool added.', { description: 'Press "Create ports" if the allocations do not exist yet.' });
            onSaved();
            onClose();
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setBusy(false);
        }
    };

    return (
        <Modal
            title={pool.id ? `Edit ${initial.name}` : 'New allocation pool'}
            text={'Ports of this pool go to servers of the eggs you pick. Other eggs only get them when nothing else is free.'}
            onClose={onClose}
            busy={busy}
            wide
            footer={
                <>
                    <button type={'button'} className={'nx-btn'} onClick={onClose} disabled={busy}>
                        Cancel
                    </button>
                    <button type={'button'} className={'nx-btn nx-btn-primary'} onClick={() => void save()} disabled={busy}>
                        <Fa icon={busy ? 'circle-notch' : 'check'} className={busy ? 'fa-spin' : undefined} /> {pool.id ? 'Save pool' : 'Add pool'}
                    </button>
                </>
            }
        >
            <div className={'nx-np-form'}>
                <div className={'nx-np-form-row'}>
                    <Field label={'Name'}>
                        <input className={'esp-input'} value={pool.name} maxLength={60} onChange={(e) => setPool({ ...pool, name: e.target.value })} placeholder={'Minecraft'} />
                    </Field>
                    <Field label={'Ports'} hint={count ? `${count.toLocaleString()} port${count === 1 ? '' : 's'}` : 'e.g. 25565-25665 or 25565,25570-25580'}>
                        <input className={'esp-input'} value={pool.ports} maxLength={255} onChange={(e) => setPool({ ...pool, ports: e.target.value })} placeholder={'25565-25665'} />
                    </Field>
                </div>
                <div className={'nx-np-form-row'}>
                    <Field label={'IP address'} hint={'Only ports on this IP belong to the pool.'}>
                        <select value={pool.ip} onChange={(e) => setPool({ ...pool, ip: e.target.value })}>
                            <option value={''}>Every IP of the node</option>
                            {ips.map((ip) => (
                                <option key={ip} value={ip}>
                                    {ip}
                                </option>
                            ))}
                        </select>
                    </Field>
                    <Field label={'Colour'}>
                        <div className={'nx-np-colors'}>
                            {COLORS.map((c) => (
                                <button key={c} type={'button'} aria-label={c} data-active={pool.color === c || undefined} style={{ background: c }} onClick={() => setPool({ ...pool, color: c })} />
                            ))}
                        </div>
                    </Field>
                </div>
                <div className={'nx-np-eggs'}>
                    <div className={'nx-np-eggs-head'}>
                        <strong>
                            Eggs <small>{pool.eggs.length} selected</small>
                        </strong>
                        <input type={'search'} placeholder={'Filter eggs'} value={filter} onChange={(e) => setFilter(e.target.value)} />
                    </div>
                    <div className={'nx-np-eggs-list'}>
                        {shown.map((egg) => {
                            const on = pool.eggs.includes(egg.id);
                            return (
                                <button key={egg.id} type={'button'} className={'nx-np-egg'} data-on={on || undefined} onClick={() => toggleEgg(egg.id)}>
                                    <span className={'nx-np-check'}>{on && <Fa icon={'check'} />}</span>
                                    <span className={'nx-np-egg-name'}>
                                        <b>{egg.name}</b>
                                        <small>
                                            {egg.group ? `${egg.group} · ` : ''}#{egg.id}
                                        </small>
                                    </span>
                                </button>
                            );
                        })}
                        {shown.length === 0 && <p className={'nx-np-none'}>No eggs match.</p>}
                    </div>
                </div>
            </div>
        </Modal>
    );
}

export default function NodePools({ node }: { node: number }) {
    const queryClient = useQueryClient();
    const key = ['nexora', 'node-pools', node];
    const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: key, queryFn: () => getNodePools(node), retry: 0, staleTime: 15_000 });
    const [editing, setEditing] = useState<PoolInput | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const [fillIp, setFillIp] = useState<Record<number, string>>({});
    const refresh = () => {
        void refetch();
        void queryClient.invalidateQueries({ queryKey: ['nexora', 'admin-nodes'] });
    };

    if (isError) {
        return (
            <section className={'nx-np'}>
                <p className={'nx-np-error'}>
                    <Fa icon={'triangle-exclamation'} /> {errorText(error)}
                </p>
            </section>
        );
    }

    const usedPorts = (data?.pools ?? []).map((p) => p.game);
    const fromGame = (g: Game) =>
        setEditing({
            name: g.name,
            color: g.color,
            game: g.id,
            ports: g.ports,
            ip: '',
            eggs: (data?.eggs ?? []).filter((e) => matches(g, e)).map((e) => e.id),
        });

    const setting = async (body: { enabled?: boolean; enforce?: boolean }) => {
        try {
            await savePoolSettings(body);
            refresh();
        } catch (e) {
            toast.error(errorText(e));
        }
    };

    const fill = async (p: Pool) => {
        const ip = p.ip || fillIp[p.id] || data?.ips[0] || '';
        if (!ip) {
            toast.error('Pick the IP address the ports are created on.');
            return;
        }
        setBusy(`fill-${p.id}`);
        try {
            const r = await fillPool(node, p.id, ip, '');
            toast.success(`${p.name}: ${r.ports.toLocaleString()} ports ready on ${ip}.`);
            refresh();
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setBusy(null);
        }
    };

    const remove = async (p: Pool) => {
        const ok = await askConfirm({
            title: `Remove the pool "${p.name}"?`,
            text: 'Only the pool is removed. The allocations and the servers on them stay as they are.',
            tone: 'danger',
            icon: 'trash-can',
            confirm: 'Remove pool',
        });
        if (!ok) return;
        setBusy(`del-${p.id}`);
        try {
            await deletePool(node, p.id);
            refresh();
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setBusy(null);
        }
    };

    return (
        <section className={'nx-np'} aria-label={'Allocation pools'}>
            <header className={'nx-np-head'}>
                <span className={'nx-np-icon'}>
                    <Fa icon={'layer-group'} />
                </span>
                <div>
                    <h2>
                        Allocation Pools <em className={'nx-badge is-accent'}>Nexora</em>
                    </h2>
                    <p>Give every game its own port range on this node. New servers get a free port from the pool of their egg automatically.</p>
                </div>
                {data && (
                    <div className={'nx-np-switches'}>
                        <label>
                            <Toggle on={data.settings.enabled} onChange={(v) => void setting({ enabled: v })} label={'Use pools'} />
                            <span>Use pools</span>
                        </label>
                        <label title={'Ports picked by hand (admin area, API) outside the pool are moved into the pool.'}>
                            <Toggle on={data.settings.enforce} onChange={(v) => void setting({ enforce: v })} label={'Correct picked ports'} disabled={!data.settings.enabled} />
                            <span>Correct picked ports</span>
                        </label>
                    </div>
                )}
            </header>

            <div className={'nx-np-games'}>
                <span>Add a pool:</span>
                {(data?.games ?? []).map((g) => (
                    <button key={g.id} type={'button'} className={'nx-np-game'} style={{ '--gc': g.color } as CSSProperties} disabled={usedPorts.includes(g.id)} onClick={() => fromGame(g)} title={`${g.name}: ${g.ports}`}>
                        <i /> {g.name}
                        <small>{g.ports}</small>
                    </button>
                ))}
                <button type={'button'} className={'nx-np-game is-custom'} onClick={() => setEditing({ name: '', color: COLORS[6], game: '', ports: '', ip: '', eggs: [] })}>
                    <Fa icon={'plus'} /> Custom
                </button>
            </div>

            {data && data.outside > 0 && (
                <p className={'nx-np-note'}>
                    <Fa icon={'circle-info'} /> {data.outside} server{data.outside === 1 ? ' runs' : 's run'} on a port outside the pool of {data.outside === 1 ? 'its' : 'their'} egg.
                    They keep their port; only new servers use the pools.
                </p>
            )}

            <div className={'nx-np-list'}>
                {isLoading &&
                    [0, 1].map((i) => (
                        <div key={i} className={'nx-np-pool is-skeleton'}>
                            <span className={'nx-skel'} style={{ width: '40%' }} />
                        </div>
                    ))}
                {data?.pools.map((p) => {
                    const u = p.usage;
                    const eggNames = p.eggs.map((id) => data.eggs.find((e) => e.id === id)?.name ?? `#${id}`);
                    return (
                        <div key={p.id} className={'nx-np-pool'} style={{ '--pc': p.color || 'var(--primary)' } as CSSProperties}>
                            <div className={'nx-np-pool-main'}>
                                <strong>
                                    <i /> {p.name}
                                </strong>
                                <code>{p.ports}</code>
                                {p.ip && <code>{p.ip}</code>}
                                <div className={'nx-np-chips'}>
                                    {eggNames.length ? eggNames.slice(0, 6).map((n) => <span key={n}>{n}</span>) : <span className={'is-warn'}>No eggs picked</span>}
                                    {eggNames.length > 6 && <span>+{eggNames.length - 6}</span>}
                                </div>
                            </div>
                            <div className={'nx-np-usage'}>
                                <div className={'nx-np-usage-top'}>
                                    <span>
                                        <b>{u.used}</b> used · <b>{u.free}</b> free
                                    </span>
                                    <small>{u.total} ports</small>
                                </div>
                                <span className={'nx-np-bar'}>
                                    <span style={{ width: `${pct(u.used, u.total)}%` }} />
                                </span>
                                {u.missing > 0 && (
                                    <div className={'nx-np-missing'}>
                                        <span>
                                            <Fa icon={'triangle-exclamation'} /> {u.missing.toLocaleString()} port{u.missing === 1 ? '' : 's'} not created yet
                                        </span>
                                        {!p.ip && data.ips.length > 1 && (
                                            <select value={fillIp[p.id] ?? data.ips[0]} onChange={(e) => setFillIp({ ...fillIp, [p.id]: e.target.value })}>
                                                {data.ips.map((ip) => (
                                                    <option key={ip} value={ip}>
                                                        {ip}
                                                    </option>
                                                ))}
                                            </select>
                                        )}
                                        {!p.ip && data.ips.length === 0 && (
                                            <input placeholder={'Node IP'} value={fillIp[p.id] ?? ''} onChange={(e) => setFillIp({ ...fillIp, [p.id]: e.target.value })} />
                                        )}
                                        <button type={'button'} className={'nx-btn nx-btn-sm nx-btn-primary'} disabled={busy !== null} onClick={() => void fill(p)}>
                                            <Fa icon={busy === `fill-${p.id}` ? 'circle-notch' : 'plus'} className={busy === `fill-${p.id}` ? 'fa-spin' : undefined} /> Create ports
                                        </button>
                                    </div>
                                )}
                            </div>
                            <div className={'nx-np-actions'}>
                                <button
                                    type={'button'}
                                    className={'esp-kebab-btn'}
                                    title={'Edit'}
                                    onClick={() => setEditing({ id: p.id, name: p.name, color: p.color, game: p.game, ports: p.ports, ip: p.ip, eggs: p.eggs })}
                                >
                                    <Fa icon={'pen'} />
                                </button>
                                <button type={'button'} className={'esp-kebab-btn is-danger'} title={'Remove'} disabled={busy === `del-${p.id}`} onClick={() => void remove(p)}>
                                    <Fa icon={'trash-can'} />
                                </button>
                            </div>
                        </div>
                    );
                })}
                {data && data.pools.length === 0 && (
                    <div className={'nx-np-empty'}>
                        <Fa icon={'layer-group'} />
                        <p>No pools on this node yet. Press a game above to add its usual port range in one click.</p>
                    </div>
                )}
            </div>

            {editing && data && <Editor node={node} initial={editing} eggs={data.eggs} ips={data.ips} onClose={() => setEditing(null)} onSaved={refresh} />}
        </section>
    );
}
