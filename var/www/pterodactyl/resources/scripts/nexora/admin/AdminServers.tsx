/* nxw:NXW-DF8D8908298B */
/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:1c99231a5b
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, MouseEvent, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import Fa from '@/nexora/Fa';
import { EggLogo, kindVars } from '@/nexora/eggs';
import { getAdminServers, getAdminServersLive } from '@/nexora/admin/adminApi';
import type { AdminServerLive, AdminServerQuery, AdminServerRow } from '@/nexora/admin/adminApi';
import { ServerActionDialog } from '@/nexora/admin/BulkDialogs';
import type { ServerAction } from '@/nexora/admin/bulkApi';
import { mib, pct } from '@/nexora/admin/nodesApi';

/*
 * 1.8.33 Admin → Servers (/panel/servers): the Nexora server table instead of the panel's own list
 * (Theme Editor → Addons → Allocation Pools → Nexora Server Table).
 *
 * One request per page (search, filters, sorting and paging run in the database), then the live state and usage
 * of the servers on the page (Wings is asked once per node, every 15 seconds). Bulk actions: suspend, unsuspend
 * and delete the picked servers.
 */

const STORE = 'nexora:admin-servers';

const DEFAULT: AdminServerQuery = { q: '', status: '', node: 0, egg: 0, sort: 'id', dir: 'desc', page: 1, per: 25 };

function loadQuery(): AdminServerQuery {
    try {
        const saved = JSON.parse(sessionStorage.getItem(STORE) ?? 'null') as Partial<AdminServerQuery> | null;
        return saved ? { ...DEFAULT, ...saved } : DEFAULT;
    } catch {
        return DEFAULT;
    }
}

const GiB = 1024 * 1024 * 1024;
const bytesText = (b: number) => (b >= GiB ? `${(b / GiB).toFixed(b >= 10 * GiB ? 0 : 1)} GiB` : `${Math.round(b / 1024 / 1024)} MiB`);

function uptimeText(ms: number): string {
    const s = Math.floor(ms / 1000);
    if (s < 60) return `${s}s`;
    const m = Math.floor(s / 60);
    if (m < 60) return `${m}m`;
    const h = Math.floor(m / 60);
    if (h < 48) return `${h}h ${m % 60}m`;
    return `${Math.floor(h / 24)}d ${h % 24}h`;
}

function dateText(raw: string | null): string {
    if (!raw) return '—';
    const d = new Date(raw.replace(' ', 'T') + (/[zZ]|[+-]\d\d:?\d\d$/.test(raw) ? '' : 'Z'));
    if (Number.isNaN(d.getTime())) return raw.slice(0, 10);
    return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

type Shown = { key: string; label: string; icon: string };

/** What the status cell says: the panel's status first, then the live state from Wings. */
function statusOf(row: AdminServerRow, live: AdminServerLive | null | undefined, loading: boolean): Shown {
    switch (row.status) {
        case 'suspended':
            return { key: 'suspended', label: 'Suspended', icon: 'ban' };
        case 'installing':
            return { key: 'installing', label: 'Installing', icon: 'download' };
        case 'install_failed':
        case 'reinstall_failed':
            return { key: 'failed', label: 'Install failed', icon: 'triangle-exclamation' };
        case 'restoring_backup':
            return { key: 'installing', label: 'Restoring', icon: 'clock-rotate-left' };
        case 'transferring':
            return { key: 'installing', label: 'Transferring', icon: 'right-left' };
    }
    if (live === undefined) return loading ? { key: 'checking', label: 'Checking', icon: '' } : { key: 'unknown', label: 'Unknown', icon: '' };
    if (live === null) return { key: 'unknown', label: row.node.maintenance ? 'Maintenance' : 'Node offline', icon: '' };
    switch (live.state) {
        case 'running':
            return { key: 'running', label: 'Running', icon: '' };
        case 'starting':
            return { key: 'starting', label: 'Starting', icon: '' };
        case 'stopping':
            return { key: 'starting', label: 'Stopping', icon: '' };
        default:
            return { key: 'offline', label: 'Offline', icon: '' };
    }
}

function Usage({ used, limit, text, title }: { used: number; limit: number; text: ReactNode; title: string }) {
    const p = limit > 0 ? pct(used, limit) : 0;
    return (
        <div className={'nx-ast-use'} title={title}>
            <span>{text}</span>
            <i aria-hidden>
                <b style={{ width: `${limit > 0 ? p : 0}%` }} data-level={p >= 90 ? 'bad' : p >= 70 ? 'warn' : undefined} />
            </i>
        </div>
    );
}

function Flag({ country, custom }: { country: string; custom: string }) {
    const [src, setSrc] = useState(custom || (country ? `/nexora/flags/${country}.svg` : ''));
    if (!src) return null;
    return <img className={'nx-ast-flag'} src={src} alt={''} onError={() => setSrc('')} />;
}

export default function AdminServers({ before }: { before?: ReactNode }) {
    const navigate = useNavigate();
    const [query, setQuery] = useState<AdminServerQuery>(loadQuery);
    const [search, setSearch] = useState(query.q);
    const [picked, setPicked] = useState<number[]>([]);
    const [dialog, setDialog] = useState<ServerAction | null>(null);
    const searchRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        try {
            sessionStorage.setItem(STORE, JSON.stringify(query));
        } catch {
            // not remembered
        }
    }, [query]);

    // Search as you type (300 ms after the last key).
    useEffect(() => {
        if (search === query.q) return;
        const t = window.setTimeout(() => setQuery((q) => ({ ...q, q: search.trim(), page: 1 })), 300);
        return () => window.clearTimeout(t);
    }, [search]);

    useEffect(() => {
        document.title = 'Servers | Admin';
        const key = (e: globalThis.KeyboardEvent) => {
            const el = e.target as HTMLElement | null;
            if (e.key === '/' && !e.ctrlKey && !e.metaKey && !(el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)))) {
                e.preventDefault();
                searchRef.current?.focus();
            }
            if (e.key === 'Escape' && !document.querySelector('.nx-modal-wrap')) setPicked([]);
        };
        window.addEventListener('keydown', key);
        return () => window.removeEventListener('keydown', key);
    }, []);

    const { data, isLoading, isError, error, isFetching, refetch } = useQuery({
        queryKey: ['nexora', 'admin-servers', query],
        queryFn: () => getAdminServers(query),
        placeholderData: keepPreviousData,
        staleTime: 10_000,
        retry: 1,
    });

    const rows = data?.servers ?? [];
    const ids = useMemo(() => rows.map((r) => r.id), [rows]);
    const live = useQuery({
        queryKey: ['nexora', 'admin-servers-live', ids.join(',')],
        queryFn: () => getAdminServersLive(ids),
        enabled: ids.length > 0,
        refetchInterval: 15_000,
        staleTime: 10_000,
        retry: 0,
    });

    const set = (patch: Partial<AdminServerQuery>) => setQuery((q) => ({ ...q, page: 1, ...patch }));
    const sortBy = (key: AdminServerQuery['sort']) =>
        setQuery((q) => ({ ...q, page: 1, sort: key, dir: q.sort === key ? (q.dir === 'asc' ? 'desc' : 'asc') : key === 'name' || key === 'owner' || key === 'node' || key === 'egg' ? 'asc' : 'desc' }));

    const go = (e: MouseEvent<HTMLElement>, to: string) => {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        navigate({ to: to as never });
    };
    const openRow = (e: MouseEvent<HTMLTableRowElement> | KeyboardEvent<HTMLTableRowElement>, id: number) => {
        const target = e.target as HTMLElement;
        if (target.closest('a, button, input, label')) return;
        if ('key' in e && e.key !== 'Enter') return;
        if ('metaKey' in e && (e.metaKey || e.ctrlKey)) {
            window.open(`/panel/servers/${id}`, '_blank', 'noopener');
            return;
        }
        navigate({ to: `/panel/servers/${id}` as never });
    };

    const toggle = (id: number, on: boolean) => setPicked((p) => (on ? [...new Set([...p, id])] : p.filter((x) => x !== id)));
    const allOnPage = ids.length > 0 && ids.every((id) => picked.includes(id));
    const someOnPage = !allOnPage && ids.some((id) => picked.includes(id));
    const pickPage = (on: boolean) => setPicked((p) => (on ? [...new Set([...p, ...ids])] : p.filter((x) => !ids.includes(x))));

    const headBox = useRef<HTMLInputElement>(null);
    useEffect(() => {
        if (headBox.current) headBox.current.indeterminate = someOnPage;
    }, [someOnPage]);

    const facets = data?.facets;
    const tabs: { key: AdminServerQuery['status']; label: string; count?: number }[] = [
        { key: '', label: 'All', count: facets?.status.all },
        { key: 'active', label: 'Active', count: facets?.status.active },
        { key: 'suspended', label: 'Suspended', count: facets?.status.suspended },
        { key: 'installing', label: 'Installing', count: facets?.status.installing },
        { key: 'failed', label: 'Failed', count: facets?.status.failed },
    ];

    const liveMap = live.data ?? {};
    const running = rows.filter((r) => liveMap[String(r.id)]?.state === 'running').length;
    const from = data && data.total > 0 ? (data.page - 1) * data.per + 1 : 0;
    const to = data ? Math.min(data.total, data.page * data.per) : 0;
    const filtered = query.q !== '' || query.status !== '' || query.node > 0 || query.egg > 0;

    const SortHead = ({ k, label, className }: { k: AdminServerQuery['sort']; label: string; className?: string }) => (
        <th className={className} aria-sort={query.sort === k ? (query.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
            <button type={'button'} className={'nx-ast-sort'} data-on={query.sort === k || undefined} onClick={() => sortBy(k)}>
                {label}
                <Fa icon={query.sort === k ? (query.dir === 'asc' ? 'arrow-up' : 'arrow-down') : 'sort'} />
            </button>
        </th>
    );

    const pageButtons = (() => {
        if (!data || data.pages <= 1) return [];
        const out: (number | '…')[] = [];
        const { page, pages } = data;
        for (let i = 1; i <= pages; i++) {
            if (i === 1 || i === pages || Math.abs(i - page) <= 1) out.push(i);
            else if (out[out.length - 1] !== '…') out.push('…');
        }
        return out;
    })();

    const bar =
        picked.length > 0 ? (
            <div className={'nx-bulk-bar'} role={'toolbar'} aria-label={'Selected servers'}>
                <button type={'button'} className={'nx-bulk-all'} onClick={() => pickPage(!allOnPage)} disabled={!ids.length} title={allOnPage ? 'Unselect this page' : 'Select this page'}>
                    <span className={'nx-bulk-tick'} data-on={allOnPage || undefined} data-some={someOnPage || undefined} />
                    <span>{`${picked.length} selected`}</span>
                </button>
                <span className={'nx-bulk-sep'} aria-hidden />
                <button type={'button'} className={'nx-bulk-act'} onClick={() => setDialog('suspend')}>
                    <Fa icon={'ban'} /> <span>Suspend</span>
                </button>
                <button type={'button'} className={'nx-bulk-act'} onClick={() => setDialog('unsuspend')}>
                    <Fa icon={'play'} /> <span>Unsuspend</span>
                </button>
                <button type={'button'} className={'nx-bulk-act is-danger'} onClick={() => setDialog('delete')}>
                    <Fa icon={'trash-can'} /> <span>Delete</span>
                </button>
                <button type={'button'} className={'nx-bulk-act is-icon'} onClick={() => setPicked([])} title={'Clear the selection (Esc)'} aria-label={'Clear the selection'}>
                    <Fa icon={'xmark'} />
                </button>
            </div>
        ) : null;

    return (
        <section className={'nx-ast'} aria-label={'Servers'}>
            <header className={'nx-an-head nx-ast-head'}>
                <div>
                    <h1>Servers</h1>
                    <p>
                        {data ? (
                            <>
                                {(facets?.status.all ?? data.total).toLocaleString()} server{(facets?.status.all ?? data.total) === 1 ? '' : 's'}
                                {rows.length > 0 && live.data && <> · {running} of {rows.length} on this page running</>}
                            </>
                        ) : (
                            'Every server of the panel, with its live status.'
                        )}
                    </p>
                </div>
                <div className={'nx-an-head-actions'}>
                    <button type={'button'} className={'nx-btn nx-btn-sm nx-btn-ghost'} onClick={() => { void refetch(); void live.refetch(); }} disabled={isFetching} title={'Refresh'}>
                        <Fa icon={'rotate'} className={isFetching ? 'fa-spin' : undefined} />
                    </button>
                    <a className={'nx-btn nx-btn-sm nx-btn-primary'} href={'/panel/servers/new'} onClick={(e) => go(e, '/panel/servers/new')}>
                        <Fa icon={'plus'} /> New server
                    </a>
                </div>
            </header>

            {before}

            <div className={'nx-ast-card'}>
                <div className={'nx-ast-tools'}>
                    <div className={'nx-ast-tabs'} role={'tablist'} aria-label={'Status'}>
                        {tabs.map((t) => (
                            <button key={t.key || 'all'} type={'button'} role={'tab'} aria-selected={query.status === t.key} data-on={query.status === t.key || undefined} onClick={() => set({ status: t.key })}>
                                {t.label}
                                {t.count !== undefined && <small>{t.count.toLocaleString()}</small>}
                            </button>
                        ))}
                    </div>
                    <div className={'nx-ast-filters'}>
                        <label className={'esp-search nx-ast-search'}>
                            <Fa icon={'magnifying-glass'} />
                            <input
                                ref={searchRef}
                                type={'search'}
                                placeholder={'Name, ID, owner, IP:port…'}
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                aria-label={'Search servers'}
                            />
                            <kbd>/</kbd>
                        </label>
                        <select className={'nx-ast-select'} value={query.node} onChange={(e) => set({ node: Number(e.target.value) })} aria-label={'Node'}>
                            <option value={0}>All nodes</option>
                            {facets?.nodes.map((n) => (
                                <option key={n.id} value={n.id}>
                                    {n.name} ({n.servers})
                                </option>
                            ))}
                        </select>
                        <select className={'nx-ast-select'} value={query.egg} onChange={(e) => set({ egg: Number(e.target.value) })} aria-label={'Egg'}>
                            <option value={0}>All eggs</option>
                            {facets?.eggs.map((g) => (
                                <option key={g.id} value={g.id}>
                                    {g.name} ({g.servers})
                                </option>
                            ))}
                        </select>
                        {filtered && (
                            <button type={'button'} className={'nx-btn nx-btn-sm nx-btn-ghost'} onClick={() => { setSearch(''); setQuery((q) => ({ ...DEFAULT, sort: q.sort, dir: q.dir, per: q.per })); }}>
                                <Fa icon={'xmark'} /> Clear
                            </button>
                        )}
                    </div>
                </div>

                <div className={'nx-ast-scroll'} data-busy={(isFetching && !isLoading) || undefined}>
                    <table className={'nx-ast-table'}>
                        <thead>
                            <tr>
                                <th className={'is-pick'}>
                                    <label className={'nx-ast-box'} title={'Select this page'}>
                                        <input ref={headBox} type={'checkbox'} checked={allOnPage} onChange={(e) => pickPage(e.target.checked)} aria-label={'Select this page'} />
                                        <i />
                                    </label>
                                </th>
                                <SortHead k={'name'} label={'Server'} />
                                <th className={'is-status'}>Status</th>
                                <SortHead k={'owner'} label={'Owner'} className={'is-owner'} />
                                <SortHead k={'node'} label={'Node'} className={'is-node'} />
                                <th className={'is-addr'}>Address</th>
                                <SortHead k={'memory'} label={'Memory'} className={'is-num'} />
                                <SortHead k={'cpu'} label={'CPU'} className={'is-num is-cpu'} />
                                <SortHead k={'disk'} label={'Disk'} className={'is-num is-disk'} />
                                <SortHead k={'created'} label={'Created'} className={'is-date'} />
                                <th className={'is-actions'}>
                                    <span className={'nx-sr-only'}>Actions</span>
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {isLoading &&
                                Array.from({ length: 6 }, (_, i) => (
                                    <tr key={`s${i}`} className={'is-skeleton'}>
                                        <td colSpan={11}>
                                            <span className={'nx-skel'} style={{ width: `${40 + ((i * 17) % 40)}%` }} />
                                        </td>
                                    </tr>
                                ))}
                            {rows.map((r) => {
                                const l = liveMap[String(r.id)];
                                const st = statusOf(r, l, live.isLoading);
                                const on = picked.includes(r.id);
                                const memLimit = r.limits.memory;
                                const diskLimit = r.limits.disk;
                                const vars = (kindVars(r.look.kind) ?? {}) as CSSProperties;
                                const address = r.allocation ? `${r.allocation.alias || r.allocation.ip}:${r.allocation.port}` : '';
                                return (
                                    <tr key={r.id} data-picked={on || undefined} data-status={st.key} tabIndex={0} onClick={(e) => openRow(e, r.id)} onKeyDown={(e) => openRow(e, r.id)}>
                                        <td className={'is-pick'}>
                                            <label className={'nx-ast-box'} title={'Select'}>
                                                <input type={'checkbox'} checked={on} onChange={(e) => toggle(r.id, e.target.checked)} aria-label={`Select ${r.name}`} />
                                                <i />
                                            </label>
                                        </td>
                                        <td className={'is-server'}>
                                            <div className={'nx-ast-server'}>
                                                <span className={'nx-ast-logo'} style={vars} title={r.egg.name}>
                                                    <EggLogo server={r.look} fallback={'server'} />
                                                </span>
                                                <div>
                                                    <a href={`/panel/servers/${r.id}`} onClick={(e) => go(e, `/panel/servers/${r.id}`)} className={'nx-ast-name'}>
                                                        {r.name}
                                                    </a>
                                                    <small>
                                                        <code>{r.identifier}</code> · #{r.id} · {r.egg.name || 'No egg'}
                                                        {r.external_id && <> · ext {r.external_id}</>}
                                                    </small>
                                                </div>
                                            </div>
                                        </td>
                                        <td className={'is-status'}>
                                            <span className={'nx-ast-state'} data-s={st.key}>
                                                {st.icon ? <Fa icon={st.icon} /> : <i aria-hidden />}
                                                {st.label}
                                            </span>
                                            {l && l.state === 'running' && l.uptime > 0 && <small className={'nx-ast-sub'}>up {uptimeText(l.uptime)}</small>}
                                        </td>
                                        <td className={'is-owner'}>
                                            <a href={`/panel/users/${r.owner.id}`} onClick={(e) => go(e, `/panel/users/${r.owner.id}`)} className={'nx-ast-link'}>
                                                {r.owner.username || `#${r.owner.id}`}
                                            </a>
                                            {r.owner.admin && <span className={'nx-ast-tag'}>Admin</span>}
                                            <small className={'nx-ast-sub'}>{r.owner.email}</small>
                                        </td>
                                        <td className={'is-node'}>
                                            <span className={'nx-ast-node'}>
                                                <Flag country={r.node.country} custom={r.node.flag} />
                                                <a href={`/panel/nodes/${r.node.id}`} onClick={(e) => go(e, `/panel/nodes/${r.node.id}`)} className={'nx-ast-link'}>
                                                    {r.node.name || `#${r.node.id}`}
                                                </a>
                                            </span>
                                            {(r.node.short || r.node.maintenance) && <small className={'nx-ast-sub'}>{r.node.maintenance ? 'Maintenance' : r.node.short}</small>}
                                        </td>
                                        <td className={'is-addr'}>
                                            {address ? (
                                                <button
                                                    type={'button'}
                                                    className={'nx-ast-addr'}
                                                    title={'Copy'}
                                                    onClick={() => {
                                                        void navigator.clipboard?.writeText(address).then(() => toast.success(`Copied ${address}`), () => undefined);
                                                    }}
                                                >
                                                    <code>{address}</code>
                                                </button>
                                            ) : (
                                                <span className={'nx-ast-sub'}>—</span>
                                            )}
                                        </td>
                                        <td className={'is-num'}>
                                            <Usage
                                                used={l ? l.memory / 1024 / 1024 : 0}
                                                limit={memLimit}
                                                title={`Memory: ${l ? bytesText(l.memory) : 'not running'} of ${memLimit > 0 ? mib(memLimit) : 'unlimited'}`}
                                                text={
                                                    <>
                                                        {l && l.state !== 'offline' ? <b>{bytesText(l.memory)}</b> : null}
                                                        <em>{l && l.state !== 'offline' ? ' / ' : ''}{memLimit > 0 ? mib(memLimit) : '∞'}</em>
                                                    </>
                                                }
                                            />
                                        </td>
                                        <td className={'is-num is-cpu'}>
                                            <Usage
                                                used={l?.cpu ?? 0}
                                                limit={r.limits.cpu}
                                                title={`CPU: ${l ? `${l.cpu}%` : 'not running'} of ${r.limits.cpu > 0 ? `${r.limits.cpu}%` : 'unlimited'}`}
                                                text={
                                                    <>
                                                        {l && l.state !== 'offline' ? <b>{Math.round(l.cpu)}%</b> : null}
                                                        <em>{l && l.state !== 'offline' ? ' / ' : ''}{r.limits.cpu > 0 ? `${r.limits.cpu}%` : '∞'}</em>
                                                    </>
                                                }
                                            />
                                        </td>
                                        <td className={'is-num is-disk'}>
                                            <Usage
                                                used={l ? l.disk / 1024 / 1024 : 0}
                                                limit={diskLimit}
                                                title={`Disk: ${l ? bytesText(l.disk) : 'unknown'} of ${diskLimit > 0 ? mib(diskLimit) : 'unlimited'}`}
                                                text={
                                                    <>
                                                        {l ? <b>{bytesText(l.disk)}</b> : null}
                                                        <em>{l ? ' / ' : ''}{diskLimit > 0 ? mib(diskLimit) : '∞'}</em>
                                                    </>
                                                }
                                            />
                                        </td>
                                        <td className={'is-date'}>{dateText(r.created)}</td>
                                        <td className={'is-actions'}>
                                            <a className={'nx-ast-icon'} href={`/server/${r.identifier}`} onClick={(e) => go(e, `/server/${r.identifier}`)} title={'Open as user'} aria-label={`Open ${r.name}`}>
                                                <Fa icon={'terminal'} />
                                            </a>
                                            <a className={'nx-ast-icon'} href={`/panel/servers/${r.id}`} onClick={(e) => go(e, `/panel/servers/${r.id}`)} title={'Manage'} aria-label={`Manage ${r.name}`}>
                                                <Fa icon={'gear'} />
                                            </a>
                                        </td>
                                    </tr>
                                );
                            })}
                            {!isLoading && !isError && rows.length === 0 && (
                                <tr className={'is-empty'}>
                                    <td colSpan={11}>
                                        <Fa icon={'server'} />
                                        <p>{filtered ? 'No server matches these filters.' : 'No servers yet.'}</p>
                                    </td>
                                </tr>
                            )}
                            {isError && (
                                <tr className={'is-empty'}>
                                    <td colSpan={11}>
                                        <Fa icon={'triangle-exclamation'} />
                                        <p>{error instanceof Error ? error.message : 'The servers could not be loaded.'}</p>
                                        <button type={'button'} className={'nx-btn nx-btn-sm'} onClick={() => void refetch()}>
                                            Try again
                                        </button>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>

                {data && data.total > 0 && (
                    <footer className={'nx-ast-foot'}>
                        <span>
                            {from.toLocaleString()}–{to.toLocaleString()} of {data.total.toLocaleString()}
                        </span>
                        <div className={'nx-ast-pages'}>
                            <select className={'nx-ast-select'} value={query.per} onChange={(e) => set({ per: Number(e.target.value) })} aria-label={'Per page'}>
                                {[10, 25, 50, 100].map((n) => (
                                    <option key={n} value={n}>
                                        {n} / page
                                    </option>
                                ))}
                            </select>
                            <button type={'button'} className={'nx-ast-page'} disabled={data.page <= 1} onClick={() => setQuery((q) => ({ ...q, page: data.page - 1 }))} aria-label={'Previous page'}>
                                <Fa icon={'chevron-left'} />
                            </button>
                            {pageButtons.map((p, i) =>
                                p === '…' ? (
                                    <span key={`gap${i}`} className={'nx-ast-gap'}>
                                        …
                                    </span>
                                ) : (
                                    <button key={p} type={'button'} className={'nx-ast-page'} data-on={p === data.page || undefined} onClick={() => setQuery((q) => ({ ...q, page: p }))}>
                                        {p}
                                    </button>
                                )
                            )}
                            <button type={'button'} className={'nx-ast-page'} disabled={data.page >= data.pages} onClick={() => setQuery((q) => ({ ...q, page: data.page + 1 }))} aria-label={'Next page'}>
                                <Fa icon={'chevron-right'} />
                            </button>
                        </div>
                    </footer>
                )}
            </div>

            {bar && createPortal(bar, document.body)}
            {dialog && (
                <ServerActionDialog
                    action={dialog}
                    ids={picked}
                    onClose={() => setDialog(null)}
                    onDone={(r) => {
                        if (r.some((x) => x.ok)) {
                            setPicked([]);
                            void refetch();
                        }
                    }}
                />
            )}
        </section>
    );
}
