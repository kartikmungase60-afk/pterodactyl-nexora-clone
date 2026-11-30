/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:718669a1fe
 */
import { useEffect, useMemo, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import Fa from '@/nexora/Fa';
import { request } from '@/nexora/dashboard/api';
import { initialsOf } from '@/components/Avatar';

/* Nexora activity log: /account/activity and /server/<id>/activity */

export interface ActivityEntry {
    id: string;
    event: string;
    category: string;
    text: string;
    actor: { id: number; username: string; name: string; avatar: string; you: boolean } | null;
    api: boolean;
    ip: string | null;
    agent: string;
    properties: Record<string, string>;
    timestamp: string;
}

interface ActivityPageData {
    items: ActivityEntry[];
    page: number;
    more: boolean;
    actors: { id: number; username: string }[] | null;
}

export const CATEGORY: Record<string, { label: string; icon: string; tone: string }> = {
    power: { label: 'Power', icon: 'power-off', tone: '#f59e0b' },
    console: { label: 'Console', icon: 'terminal', tone: '#a3a3a3' },
    files: { label: 'Files', icon: 'folder-open', tone: '#38bdf8' },
    backups: { label: 'Backups', icon: 'cloud-arrow-up', tone: '#a78bfa' },
    databases: { label: 'Databases', icon: 'database', tone: '#2dd4bf' },
    schedules: { label: 'Schedules', icon: 'calendar-days', tone: '#f472b6' },
    users: { label: 'Users', icon: 'users', tone: '#60a5fa' },
    network: { label: 'Network', icon: 'network-wired', tone: '#34d399' },
    settings: { label: 'Settings', icon: 'sliders', tone: '#fb923c' },
    auth: { label: 'Sign in', icon: 'right-to-bracket', tone: '#22c55e' },
    account: { label: 'Account', icon: 'user-gear', tone: '#818cf8' },
    admin: { label: 'Admin', icon: 'user-shield', tone: '#e879f9' },
    other: { label: 'Other', icon: 'circle-dot', tone: '#71717a' },
};

const SERVER_CATS = ['power', 'console', 'files', 'backups', 'databases', 'schedules', 'users', 'network', 'settings'];
const ACCOUNT_CATS = ['auth', 'account'];

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

export function dayLabel(ts: string): string {
    const d = new Date(ts);
    const today = new Date();
    const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = Math.round((start(today) - start(d)) / 86_400_000);
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Yesterday';
    return d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
}

export function ago(ts: string): string {
    const s = Math.max(0, Math.round((Date.now() - Date.parse(ts)) / 1000));
    if (s < 45) return 'just now';
    if (s < 3600) return `${Math.round(s / 60)}m ago`;
    if (s < 86_400) return `${Math.round(s / 3600)}h ago`;
    return new Date(ts).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

export function device(agent: string): { icon: string; label: string } | null {
    if (!agent) return null;
    const os = /windows/i.test(agent) ? 'Windows' : /android/i.test(agent) ? 'Android' : /iphone|ipad|ios/i.test(agent) ? 'iOS' : /mac os/i.test(agent) ? 'macOS' : /linux/i.test(agent) ? 'Linux' : '';
    const browser = /edg\//i.test(agent) ? 'Edge' : /opr\//i.test(agent) ? 'Opera' : /firefox/i.test(agent) ? 'Firefox' : /chrome/i.test(agent) ? 'Chrome' : /safari/i.test(agent) ? 'Safari' : /curl|python|okhttp|axios|java/i.test(agent) ? 'Script' : '';
    if (!os && !browser) return { icon: 'display', label: 'Unknown device' };
    return { icon: /android|ios/i.test(os) ? 'mobile-screen' : 'display', label: [browser, os].filter(Boolean).join(' on ') };
}

/** Highlights quoted parts and paths in the sentence. */
export function Sentence({ text }: { text: string }) {
    const parts = text.split(/("[^"]+"|\/[\w.\-/]+)/g);
    return (
        <>
            {parts.map((p, i) =>
                i % 2 === 1 ? (
                    <code key={i} className={'nx-act-code'}>
                        {p.replace(/^"|"$/g, '')}
                    </code>
                ) : (
                    <span key={i}>{p}</span>
                )
            )}
        </>
    );
}

export function ActorAvatar({ actor }: { actor: ActivityEntry['actor'] }) {
    if (!actor) {
        return (
            <span className={'nx-act-avatar is-system'} title={'System'}>
                <Fa icon={'gear'} />
            </span>
        );
    }
    if (actor.avatar) {
        return <img className={'nx-act-avatar'} src={actor.avatar} alt={''} />;
    }
    const [first, ...rest] = (actor.name || '').split(' ');
    return <span className={'nx-act-avatar'}>{initialsOf(first, rest.join(' '), actor.username)}</span>;
}

function Entry({ item, showActor }: { item: ActivityEntry; showActor: boolean }) {
    const [open, setOpen] = useState(false);
    const cat = CATEGORY[item.category] ?? CATEGORY.other;
    const dev = device(item.agent);
    const details = Object.entries(item.properties);
    const failed = /fail|blocked/.test(item.event);

    return (
        <li className={'nx-act-item' + (open ? ' is-open' : '')} style={{ ['--tone' as string]: failed ? '#ef4444' : cat.tone }}>
            <span className={'nx-act-dot'} aria-hidden>
                <Fa icon={failed ? 'triangle-exclamation' : cat.icon} />
            </span>
            <div className={'nx-act-card'}>
                <div className={'nx-act-main'}>
                    {showActor && <ActorAvatar actor={item.actor} />}
                    <div className={'nx-act-text'}>
                        <p>
                            {showActor && (
                                <strong className={'nx-act-who'}>
                                    {item.actor ? (item.actor.you ? 'You' : item.actor.username) : 'System'}
                                </strong>
                            )}
                            <Sentence text={item.text} />
                        </p>
                        <div className={'nx-act-meta'}>
                            <span className={'nx-act-tag'}>{cat.label}</span>
                            <time dateTime={item.timestamp} title={new Date(item.timestamp).toLocaleString()}>
                                {ago(item.timestamp)}
                            </time>
                            {item.api && (
                                <span className={'nx-act-chip is-api'} title={'Done with an API key'}>
                                    <Fa icon={'key'} /> API
                                </span>
                            )}
                            {item.ip && (
                                <span className={'nx-act-chip'} title={'IP address'}>
                                    <Fa icon={'location-dot'} /> <span className={'nx-ip'}>{item.ip}</span>
                                </span>
                            )}
                            {dev && (
                                <span className={'nx-act-chip'} title={item.agent}>
                                    <Fa icon={dev.icon} /> {dev.label}
                                </span>
                            )}
                        </div>
                    </div>
                    {details.length > 0 && (
                        <button type={'button'} className={'nx-act-more'} onClick={() => setOpen((v) => !v)} aria-expanded={open} title={'Details'}>
                            <Fa icon={'chevron-down'} />
                        </button>
                    )}
                </div>
                {open && details.length > 0 && (
                    <dl className={'nx-act-details'}>
                        <div>
                            <dt>event</dt>
                            <dd>
                                <code>{item.event}</code>
                            </dd>
                        </div>
                        {details.map(([k, v]) => (
                            <div key={k}>
                                <dt>{k}</dt>
                                <dd>{v.includes('\n') ? <pre>{v}</pre> : <code>{v}</code>}</dd>
                            </div>
                        ))}
                    </dl>
                )}
            </div>
        </li>
    );
}

export default function ActivityPage({ serverId }: { serverId?: string }) {
    const [category, setCategory] = useState('');
    const [input, setInput] = useState('');
    const [q, setQ] = useState('');
    const [actor, setActor] = useState('');
    const [actors, setActors] = useState<{ id: number; username: string }[]>([]);

    useEffect(() => {
        const t = setTimeout(() => setQ(input.trim()), 350);
        return () => clearTimeout(t);
    }, [input]);

    const base = serverId ? `/nexora/api/servers/${encodeURIComponent(serverId)}/activity` : '/nexora/api/activity';
    const query = useInfiniteQuery({
        queryKey: ['nexora', 'activity', serverId ?? 'account', category, q, actor],
        initialPageParam: 1,
        queryFn: ({ pageParam }: { pageParam: number }) => {
            const params = new URLSearchParams({ page: String(pageParam) });
            if (category) params.set('category', category);
            if (q) params.set('q', q);
            if (actor) params.set('actor', actor);
            return request<ActivityPageData>('GET', `${base}?${params.toString()}`);
        },
        getNextPageParam: (last: ActivityPageData) => (last.more ? last.page + 1 : undefined),
        refetchInterval: 30_000,
        retry: 0,
    });

    const pages: ActivityPageData[] = query.data?.pages ?? [];
    useEffect(() => {
        const list = pages[0]?.actors;
        if (list && list.length) setActors(list);
    }, [pages]);

    const items = useMemo(() => pages.flatMap((p) => p.items), [pages]);
    const groups = useMemo(() => {
        const out: { day: string; items: ActivityEntry[] }[] = [];
        items.forEach((it) => {
            const day = dayLabel(it.timestamp);
            const last = out[out.length - 1];
            if (last && last.day === day) last.items.push(it);
            else out.push({ day, items: [it] });
        });
        return out;
    }, [items]);

    const cats = serverId ? SERVER_CATS : ACCOUNT_CATS;
    const filtered = Boolean(category || q || actor);

    return (
        <div className={'nx-page nx-act'}>
            <div className={'nx-plg-hero nx-act-hero'}>
                <span className={'nx-plg-hero-icon'} aria-hidden>
                    <Fa icon={'clock-rotate-left'} />
                </span>
                <div className={'nx-plg-hero-text'}>
                    <h1>Activity</h1>
                    <p>{serverId ? 'Everything that happened on this server, newest first.' : 'Sign ins and changes to your account, newest first.'}</p>
                </div>
                <span className={'nx-act-live'} title={'Updates every 30 seconds'}>
                    <i /> Live
                </span>
            </div>

            <div className={'nx-act-toolbar'}>
                <label className={'nx-search'}>
                    <Fa icon={'magnifying-glass'} />
                    <input type={'search'} placeholder={'Search activity, files, IPs…'} value={input} onChange={(e) => setInput(e.target.value)} />
                    {input && (
                        <button type={'button'} className={'nx-icon-btn'} onClick={() => setInput('')} aria-label={'Clear'}>
                            <Fa icon={'xmark'} />
                        </button>
                    )}
                </label>
                {serverId && actors.length > 1 && (
                    <label className={'nx-select'} title={'User'}>
                        <Fa icon={'user'} />
                        <select value={actor} onChange={(e) => setActor(e.target.value)}>
                            <option value={''}>Everyone</option>
                            {actors.map((a) => (
                                <option key={a.id} value={String(a.id)}>
                                    {a.username}
                                </option>
                            ))}
                        </select>
                    </label>
                )}
            </div>

            <div className={'nx-act-cats'} role={'tablist'}>
                <button type={'button'} data-active={category === ''} onClick={() => setCategory('')}>
                    All
                </button>
                {cats.map((c) => (
                    <button key={c} type={'button'} data-active={category === c} onClick={() => setCategory(c)} style={{ ['--tone' as string]: CATEGORY[c].tone }}>
                        <Fa icon={CATEGORY[c].icon} /> {CATEGORY[c].label}
                    </button>
                ))}
            </div>

            {query.isError && (
                <div className={'nx-empty'}>
                    <p>{errorText(query.error)}</p>
                    <button type={'button'} className={'nx-btn'} onClick={() => query.refetch()}>
                        Try again
                    </button>
                </div>
            )}

            {query.isLoading && (
                <ul className={'nx-act-list'}>
                    {[0, 1, 2, 3, 4].map((i) => (
                        <li key={i} className={'nx-act-item is-skeleton'}>
                            <span className={'nx-act-dot'} />
                            <div className={'nx-act-card'}>
                                <span className={'nx-skel'} style={{ width: `${60 - i * 6}%` }} />
                                <span className={'nx-skel short'} style={{ width: '30%', marginTop: 10 }} />
                            </div>
                        </li>
                    ))}
                </ul>
            )}

            {!query.isLoading && !query.isError && items.length === 0 && (
                <div className={'nx-act-empty'}>
                    <Fa icon={filtered ? 'filter-circle-xmark' : 'clock-rotate-left'} />
                    <strong>{filtered ? 'Nothing matches these filters' : 'No activity yet'}</strong>
                    <p>{filtered ? 'Try another category or search.' : serverId ? 'Actions taken on this server will appear here.' : 'Sign ins and account changes will appear here.'}</p>
                    {filtered && (
                        <button
                            type={'button'}
                            className={'nx-btn nx-btn-sm'}
                            onClick={() => {
                                setCategory('');
                                setInput('');
                                setActor('');
                            }}
                        >
                            Clear filters
                        </button>
                    )}
                </div>
            )}

            {groups.map((g) => (
                <section key={g.day} className={'nx-act-day'}>
                    <h3>
                        {g.day} <span>{g.items.length}</span>
                    </h3>
                    <ul className={'nx-act-list'}>
                        {g.items.map((it) => (
                            <Entry key={it.id} item={it} showActor={Boolean(serverId)} />
                        ))}
                    </ul>
                </section>
            ))}

            {query.hasNextPage && (
                <button type={'button'} className={'nx-btn nx-act-load'} onClick={() => query.fetchNextPage()} disabled={query.isFetchingNextPage}>
                    {query.isFetchingNextPage ? <Fa icon={'circle-notch'} className={'fa-spin'} /> : <Fa icon={'arrow-down'} />} Load older activity
                </button>
            )}
        </div>
    );
}
