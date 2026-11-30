/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:caccc82f7b
 */
import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import Fa from '@/nexora/Fa';
import PageHeader from '@/nexora/PageHeader';
import { request } from '@/nexora/dashboard/api';
import { ActorAvatar, CATEGORY, Sentence, ago, dayLabel, device } from '@/nexora/activity/ActivityPage';
import type { ActivityEntry } from '@/nexora/activity/ActivityPage';

/*
 * Admin → Activity (1.8.29, Theme Editor → Addons → Activity Log → Nexora Admin → Activity).
 * Every event of the panel: statistics, a 14 day chart, filters (what, user, server, IP, dates), readable lines with
 * links to the server and user, and a CSV export of the current filter.
 */

interface Subject {
    type: string;
    id: number;
    name: string;
    short: string;
}

interface AdminEntry extends ActivityEntry {
    subjects: Subject[];
    failed: boolean;
}

interface AdminPage {
    items: AdminEntry[];
    page: number;
    more: boolean;
}

interface Stats {
    day: { total: number; admin: number; signins: number; failed: number; power: number; users: number };
    series: { date: string; total: number; admin: number; auth: number; failed: number }[];
    top_users: { id: number; username: string; admin: boolean; avatar: string; count: number }[];
    failed_ips: { ip: string; count: number; last: string }[];
}

type Scope = 'all' | 'admin' | 'auth' | 'failed' | 'servers' | 'accounts';

interface Filters {
    scope: Scope;
    q: string;
    user: string;
    userId: string;
    server: string;
    ip: string;
    from: string;
    to: string;
}

const EMPTY: Filters = { scope: 'all', q: '', user: '', userId: '', server: '', ip: '', from: '', to: '' };

const SCOPES: { id: Scope; label: string; icon: string }[] = [
    { id: 'all', label: 'Everything', icon: 'layer-group' },
    { id: 'admin', label: 'Admin actions', icon: 'user-shield' },
    { id: 'auth', label: 'Sign ins', icon: 'right-to-bracket' },
    { id: 'failed', label: 'Failed sign ins', icon: 'shield-halved' },
    { id: 'servers', label: 'Servers', icon: 'server' },
    { id: 'accounts', label: 'Accounts', icon: 'user-gear' },
];

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

function params(f: Filters, page?: number): URLSearchParams {
    const p = new URLSearchParams();
    if (page) p.set('page', String(page));
    if (f.scope !== 'all') p.set('scope', f.scope);
    if (f.q) p.set('q', f.q);
    if (f.userId) p.set('user_id', f.userId);
    else if (f.user) p.set('user', f.user);
    if (f.server) p.set('server', f.server);
    if (f.ip) p.set('ip', f.ip);
    if (f.from) p.set('from', f.from);
    if (f.to) p.set('to', f.to);
    return p;
}

function Tile({ icon, label, value, tone, onClick, active }: { icon: string; label: string; value: number | undefined; tone?: string; onClick?: () => void; active?: boolean }) {
    return (
        <button type={'button'} className={'aa-tile'} data-tone={tone} data-active={active || undefined} onClick={onClick} disabled={!onClick}>
            <span className={'aa-tile-icon'}>
                <Fa icon={icon} />
            </span>
            <span className={'aa-tile-text'}>
                <small>{label}</small>
                <strong>{value === undefined ? '–' : value.toLocaleString()}</strong>
            </span>
        </button>
    );
}

function Chart({ series }: { series: Stats['series'] }) {
    const max = Math.max(1, ...series.map((s) => s.total));
    return (
        <div className={'aa-chart'}>
            <div className={'aa-chart-bars'}>
                {series.map((s) => {
                    const other = Math.max(0, s.total - s.admin - s.auth);
                    const date = new Date(`${s.date}T12:00:00`);
                    return (
                        <div
                            key={s.date}
                            className={'aa-chart-col'}
                            title={`${date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}\n${s.total} events · ${s.admin} admin · ${s.auth} sign in${s.failed ? ` · ${s.failed} failed` : ''}`}
                        >
                            <div className={'aa-chart-stack'} style={{ height: `${(s.total / max) * 100}%` }}>
                                {s.failed > 0 && <i data-k={'failed'} style={{ flexGrow: s.failed }} />}
                                {s.auth - s.failed > 0 && <i data-k={'auth'} style={{ flexGrow: s.auth - s.failed }} />}
                                {s.admin > 0 && <i data-k={'admin'} style={{ flexGrow: s.admin }} />}
                                {other > 0 && <i data-k={'other'} style={{ flexGrow: other }} />}
                            </div>
                            <span>{date.toLocaleDateString(undefined, { day: 'numeric' })}</span>
                        </div>
                    );
                })}
            </div>
            <div className={'aa-legend'}>
                <span data-k={'other'}>Servers & accounts</span>
                <span data-k={'admin'}>Admin</span>
                <span data-k={'auth'}>Sign ins</span>
                <span data-k={'failed'}>Failed sign ins</span>
            </div>
        </div>
    );
}

function Side({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section className={'aa-side'}>
            <h3>{title}</h3>
            {children}
        </section>
    );
}

function Entry({ item, onFilter }: { item: AdminEntry; onFilter: (patch: Partial<Filters>) => void }) {
    const navigate = useNavigate();
    const [open, setOpen] = useState(false);
    const cat = CATEGORY[item.category] ?? CATEGORY.other;
    const dev = device(item.agent);
    const details = Object.entries(item.properties);
    const go = (to: string) => navigate({ to: to as never } as never);

    return (
        <li className={'aa-row' + (open ? ' is-open' : '') + (item.failed ? ' is-failed' : '')} style={{ ['--tone' as string]: item.failed ? 'var(--nx-bad)' : cat.tone }}>
            <div className={'aa-row-main'}>
                <span className={'aa-row-avatar'}>
                    <ActorAvatar actor={item.actor} />
                    <i className={'aa-row-cat'} title={cat.label}>
                        <Fa icon={item.failed ? 'triangle-exclamation' : cat.icon} />
                    </i>
                </span>
                <div className={'aa-row-text'}>
                    <p>
                        {item.actor ? (
                            <button type={'button'} className={'aa-who'} onClick={() => onFilter({ userId: String(item.actor!.id), user: item.actor!.username })} title={'Only this user'}>
                                {item.actor.you ? 'You' : item.actor.username}
                            </button>
                        ) : (
                            <strong className={'aa-who is-system'}>System</strong>
                        )}
                        <Sentence text={item.text} />
                    </p>
                    <div className={'aa-meta'}>
                        <span className={'aa-tag'}>{item.failed ? 'Failed' : cat.label}</span>
                        {item.subjects.map((s) =>
                            s.type === 'server' ? (
                                <button key={`s${s.id}`} type={'button'} className={'aa-chip is-link'} onClick={() => go(`/panel/servers/${s.id}`)} title={'Open the server in the admin area'}>
                                    <Fa icon={'server'} /> {s.name}
                                </button>
                            ) : s.type === 'user' ? (
                                <button key={`u${s.id}`} type={'button'} className={'aa-chip is-link'} onClick={() => go(`/panel/users/${s.id}`)} title={'Open the user'}>
                                    <Fa icon={'user'} /> {s.name}
                                </button>
                            ) : (
                                <span key={`${s.type}${s.id}`} className={'aa-chip'}>
                                    <Fa icon={'cube'} /> {s.name}
                                </span>
                            ),
                        )}
                        {item.api && (
                            <span className={'aa-chip'} title={'Done with an API key'}>
                                <Fa icon={'key'} /> API
                            </span>
                        )}
                        {item.ip && (
                            <button type={'button'} className={'aa-chip is-link'} onClick={() => onFilter({ ip: item.ip ?? '' })} title={'Everything from this IP'}>
                                <Fa icon={'location-dot'} /> <span className={'nx-ip'}>{item.ip}</span>
                            </button>
                        )}
                        {dev && (
                            <span className={'aa-chip'} title={item.agent}>
                                <Fa icon={dev.icon} /> {dev.label}
                            </span>
                        )}
                    </div>
                </div>
                <time className={'aa-time'} dateTime={item.timestamp} title={new Date(item.timestamp).toLocaleString()}>
                    {ago(item.timestamp)}
                </time>
                <button type={'button'} className={'aa-more'} onClick={() => setOpen((v) => !v)} aria-expanded={open} title={'Details'}>
                    <Fa icon={'chevron-down'} />
                </button>
            </div>
            {open && (
                <dl className={'aa-details'}>
                    <div>
                        <dt>event</dt>
                        <dd>
                            <code>{item.event}</code>
                        </dd>
                    </div>
                    <div>
                        <dt>time</dt>
                        <dd>
                            <code>{new Date(item.timestamp).toLocaleString()}</code>
                        </dd>
                    </div>
                    {details.map(([k, v]) => (
                        <div key={k}>
                            <dt>{k}</dt>
                            <dd>{v.includes('\n') ? <pre>{v}</pre> : <code>{v}</code>}</dd>
                        </div>
                    ))}
                    {item.agent && (
                        <div>
                            <dt>user agent</dt>
                            <dd>
                                <code>{item.agent}</code>
                            </dd>
                        </div>
                    )}
                </dl>
            )}
        </li>
    );
}

export default function AdminActivity() {
    const [f, setF] = useState<Filters>(EMPTY);
    const [draft, setDraft] = useState<Filters>(EMPTY);
    const [more, setMore] = useState(false);

    // Text fields wait a moment before they filter.
    useEffect(() => {
        const t = setTimeout(() => setF((cur) => ({ ...cur, q: draft.q.trim(), user: draft.user.trim(), server: draft.server.trim(), ip: draft.ip.trim() })), 350);
        return () => clearTimeout(t);
    }, [draft.q, draft.user, draft.server, draft.ip]);

    const patch = (p: Partial<Filters>) => {
        setDraft((d) => ({ ...d, ...p }));
        setF((cur) => ({ ...cur, ...p }));
        if (p.user !== undefined || p.server !== undefined || p.ip !== undefined || p.from !== undefined || p.to !== undefined) setMore(true);
    };

    const stats = useQuery({ queryKey: ['nexora', 'admin-activity', 'stats'], queryFn: () => request<Stats>('GET', '/nexora/api/admin/activity/stats'), refetchInterval: 60_000, retry: 0 });
    const list = useInfiniteQuery({
        queryKey: ['nexora', 'admin-activity', f],
        initialPageParam: 1,
        queryFn: ({ pageParam }: { pageParam: number }) => request<AdminPage>('GET', `/nexora/api/admin/activity?${params(f, pageParam).toString()}`),
        getNextPageParam: (last: AdminPage) => (last.more ? last.page + 1 : undefined),
        refetchInterval: 30_000,
        retry: 0,
    });

    const items = useMemo(() => (list.data?.pages ?? []).flatMap((p) => p.items), [list.data]);
    const groups = useMemo(() => {
        const out: { day: string; items: AdminEntry[] }[] = [];
        items.forEach((it) => {
            const day = dayLabel(it.timestamp);
            const last = out[out.length - 1];
            if (last && last.day === day) last.items.push(it);
            else out.push({ day, items: [it] });
        });
        return out;
    }, [items]);

    const filtered = f.scope !== 'all' || Boolean(f.q || f.user || f.userId || f.server || f.ip || f.from || f.to);
    const extraCount = [f.user || f.userId, f.server, f.ip, f.from, f.to].filter(Boolean).length;
    const s = stats.data;

    return (
        <div className={'nx-page aa-page'}>
            <PageHeader
                icon={'clock-rotate-left'}
                title={'Activity'}
                description={'Everything that happens on the panel: admin changes, sign ins, failed sign ins and what users do on their servers.'}
                actions={
                    <>
                        <span className={'aa-live'} title={'Updates every 30 seconds'}>
                            <i /> Live
                        </span>
                        <a className={'esp-btn'} href={`/nexora/api/admin/activity/export?${params(f).toString()}`} download>
                            <Fa icon={'file-csv'} />
                            <span>Export CSV</span>
                        </a>
                    </>
                }
            />

            <div className={'aa-tiles'}>
                <Tile icon={'bolt'} label={'Events · 24 h'} value={s?.day.total} active={f.scope === 'all'} onClick={() => patch({ scope: 'all' })} />
                <Tile icon={'user-shield'} label={'Admin actions'} value={s?.day.admin} active={f.scope === 'admin'} onClick={() => patch({ scope: 'admin' })} />
                <Tile icon={'right-to-bracket'} label={'Sign ins'} value={s?.day.signins} active={f.scope === 'auth'} onClick={() => patch({ scope: 'auth' })} />
                <Tile icon={'shield-halved'} label={'Failed sign ins'} value={s?.day.failed} tone={s && s.day.failed > 0 ? 'bad' : undefined} active={f.scope === 'failed'} onClick={() => patch({ scope: 'failed' })} />
                <Tile icon={'power-off'} label={'Power actions'} value={s?.day.power} active={f.scope === 'servers'} onClick={() => patch({ scope: 'servers' })} />
                <Tile icon={'users'} label={'Active users'} value={s?.day.users} />
            </div>

            <div className={'aa-overview'}>
                <section className={'esp aa-chart-card'}>
                    <div className={'esp-bar'}>
                        <div className={'esp-bar-title'}>
                            <h2>Last 14 days</h2>
                            <p>Events per day. Point at a day for the numbers.</p>
                        </div>
                    </div>
                    {s && s.series.length > 0 ? <Chart series={s.series} /> : <div className={'aa-chart is-empty'}>{stats.isError ? errorText(stats.error) : <span className={'nx-skel'} />}</div>}
                </section>
                <div className={'aa-sides'}>
                    <Side title={'Most active · 7 days'}>
                        {s?.top_users.length ? (
                            <ul className={'aa-list'}>
                                {s.top_users.map((u) => (
                                    <li key={u.id}>
                                        <button type={'button'} onClick={() => patch({ userId: String(u.id), user: u.username })} data-active={f.userId === String(u.id) || undefined}>
                                            {u.avatar ? <img className={'nx-act-avatar'} src={u.avatar} alt={''} /> : <span className={'nx-act-avatar'}>{u.username.slice(0, 1).toUpperCase()}</span>}
                                            <span className={'aa-list-name'}>
                                                {u.username}
                                                {u.admin && <Fa icon={'shield'} title={'Administrator'} />}
                                            </span>
                                            <em>{u.count.toLocaleString()}</em>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p className={'aa-none'}>No activity this week.</p>
                        )}
                    </Side>
                    <Side title={'Failed sign ins by IP · 7 days'}>
                        {s?.failed_ips.length ? (
                            <ul className={'aa-list'}>
                                {s.failed_ips.map((r) => (
                                    <li key={r.ip}>
                                        <button type={'button'} onClick={() => patch({ ip: r.ip, scope: 'failed' })} data-active={f.ip === r.ip || undefined} title={`Last ${new Date(r.last).toLocaleString()}`}>
                                            <span className={'aa-ip-icon'}>
                                                <Fa icon={'location-dot'} />
                                            </span>
                                            <span className={'aa-list-name nx-ip'}>{r.ip}</span>
                                            <em className={'is-bad'}>{r.count}</em>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p className={'aa-none'}>
                                <Fa icon={'circle-check'} /> No failed sign ins this week.
                            </p>
                        )}
                    </Side>
                </div>
            </div>

            <section className={'esp aa-log'}>
                <div className={'aa-filters'}>
                    <div className={'aa-scopes'} role={'tablist'}>
                        {SCOPES.map((sc) => (
                            <button key={sc.id} type={'button'} role={'tab'} aria-selected={f.scope === sc.id} onClick={() => patch({ scope: sc.id })}>
                                <Fa icon={sc.icon} /> {sc.label}
                            </button>
                        ))}
                    </div>
                    <div className={'aa-search-row'}>
                        <label className={'esp-search aa-search'}>
                            <Fa icon={'magnifying-glass'} />
                            <input type={'search'} placeholder={'Search events, files, names…'} value={draft.q} onChange={(e) => setDraft((d) => ({ ...d, q: e.target.value }))} />
                        </label>
                        <button type={'button'} className={'esp-btn' + (more || extraCount ? ' is-on' : '')} onClick={() => setMore((v) => !v)} aria-expanded={more}>
                            <Fa icon={'sliders'} />
                            <span>Filters{extraCount ? ` · ${extraCount}` : ''}</span>
                        </button>
                        {filtered && (
                            <button
                                type={'button'}
                                className={'esp-btn'}
                                onClick={() => {
                                    setDraft(EMPTY);
                                    setF(EMPTY);
                                }}
                            >
                                <Fa icon={'xmark'} />
                                <span>Clear</span>
                            </button>
                        )}
                    </div>
                    {more && (
                        <div className={'aa-more-filters'}>
                            <label>
                                <span>User</span>
                                <input
                                    placeholder={'Username or e-mail'}
                                    value={draft.user}
                                    onChange={(e) => {
                                        setDraft((d) => ({ ...d, user: e.target.value, userId: '' }));
                                        setF((cur) => ({ ...cur, userId: '' }));
                                    }}
                                />
                            </label>
                            <label>
                                <span>Server</span>
                                <input placeholder={'ID or short ID (e.g. 1a2b3c4d)'} value={draft.server} onChange={(e) => setDraft((d) => ({ ...d, server: e.target.value }))} />
                            </label>
                            <label>
                                <span>IP address</span>
                                <input placeholder={'203.0.113.'} value={draft.ip} onChange={(e) => setDraft((d) => ({ ...d, ip: e.target.value }))} />
                            </label>
                            <label>
                                <span>From</span>
                                <input type={'date'} value={draft.from} max={draft.to || undefined} onChange={(e) => patch({ from: e.target.value })} />
                            </label>
                            <label>
                                <span>To</span>
                                <input type={'date'} value={draft.to} min={draft.from || undefined} onChange={(e) => patch({ to: e.target.value })} />
                            </label>
                        </div>
                    )}
                </div>

                {list.isError && (
                    <div className={'esp-error'}>
                        <span>{errorText(list.error)}</span>
                        <button type={'button'} className={'esp-btn'} onClick={() => void list.refetch()}>
                            Try again
                        </button>
                    </div>
                )}
                {list.isLoading && (
                    <ul className={'aa-rows'}>
                        {[0, 1, 2, 3, 4, 5].map((i) => (
                            <li key={i} className={'aa-row is-skeleton'}>
                                <span className={'nx-skel'} style={{ width: `${70 - i * 7}%` }} />
                            </li>
                        ))}
                    </ul>
                )}
                {!list.isLoading && !list.isError && items.length === 0 && (
                    <div className={'esp-empty'}>
                        <span>
                            <Fa icon={filtered ? 'filter-circle-xmark' : 'clock-rotate-left'} />
                        </span>
                        <strong>{filtered ? 'Nothing matches these filters' : 'No activity yet'}</strong>
                        <p>{filtered ? 'Try another filter or a longer time range.' : 'What admins and users do on the panel will appear here.'}</p>
                    </div>
                )}
                {groups.map((g) => (
                    <div key={g.day} className={'aa-day'}>
                        <h4>
                            {g.day} <span>{g.items.length}</span>
                        </h4>
                        <ul className={'aa-rows'}>
                            {g.items.map((it) => (
                                <Entry key={it.id} item={it} onFilter={patch} />
                            ))}
                        </ul>
                    </div>
                ))}
                {list.hasNextPage && (
                    <div className={'aa-load'}>
                        <button type={'button'} className={'esp-btn'} onClick={() => void list.fetchNextPage()} disabled={list.isFetchingNextPage}>
                            <Fa icon={list.isFetchingNextPage ? 'circle-notch' : 'arrow-down'} className={list.isFetchingNextPage ? 'fa-spin' : undefined} />
                            <span>Load older activity</span>
                        </button>
                    </div>
                )}
            </section>
        </div>
    );
}
