/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:684855aff6
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { DragEvent, KeyboardEvent, ReactNode } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Fa from '@/nexora/Fa';
import { copyText, useCopy } from '@/nexora/clipboard';
import { getNexoraConfig } from '@/nexora/config';
import { can, request } from '@/nexora/dashboard/api';
import type { PowerSignal } from '@/nexora/dashboard/api';
import { EggLogo } from '@/nexora/eggs';
import { FlagImage, useCountry } from '@/nexora/dashboard/Location';
import { SidebarPower } from '@/nexora/server/ServerBar';
import { useLiveStats } from '@/nexora/server/liveStats';
import usePower from '@/nexora/server/usePower';
import { t, useLang } from '@/nexora/i18n';
import { serverState, useServerDetails, useServerStats } from '@/nexora/useServer';
import { SbLink, TagBadge } from '@/nexora/sidebar/link';
import type { Group, Item } from '@/nexora/sidebar/link';
import { toast } from 'sonner';

/* ======================================================================
   Server box at the top of the sidebar inside a server
   (Theme Editor → Layout → Server Box in the Sidebar)
   ====================================================================== */

function useStatus(id: string) {
    const { data: server } = useServerDetails(id);
    const { data: polled, isError } = useServerStats(id);
    const live = useLiveStats(id);
    return serverState(server?.status, live.state || polled?.state, isError && !live.state);
}

/** Compact: ‹ Dashboard, status circle + egg logo + name, flag + location + status under it. */
function CompactBox({ id, onHome }: { id: string; onHome: () => void }) {
    useLang();
    const settings = getNexoraConfig().server;
    const { data: server } = useServerDetails(id);
    const { state, label } = useStatus(id);
    const { code, name: place } = useCountry(server?.location);

    return (
        <div className={'nx-sb-server nx-sb-srv'} data-state={state}>
            <div className={'nx-sb-server-mini'} title={[server?.name, label].filter(Boolean).join(' – ')}>
                <EggLogo server={server} fallback={'server'} />
                <span className={'nx-sb-server-dot'} data-state={state} />
            </div>
            {settings.sidebarBack !== false && (
                <a
                    href={'/'}
                    className={'nx-sb-srv-back'}
                    onClick={(e) => {
                        if (e.button !== 0 || e.metaKey || e.ctrlKey) return;
                        e.preventDefault();
                        onHome();
                    }}
                >
                    <Fa icon={'chevron-left'} /> {t('nav.dashboard')}
                </a>
            )}
            <div className={'nx-sb-srv-row'}>
                <span className={'nx-sb-srv-dot'} data-state={state} title={label} aria-label={label} role={'img'} />
                <span className={'nx-sb-srv-logo'}>
                    <EggLogo server={server} fallback={'server'} />
                </span>
                <div className={'nx-sb-srv-text'}>
                    <strong title={server?.name}>{server?.name ?? <span className={'nx-skel'} />}</strong>
                    <span className={'nx-sb-srv-sub'}>
                        {settings.sidebarLocation !== false && server?.location && (code || place) && (
                            <span className={'nx-sb-srv-loc'} title={[server.location.long, server.node].filter(Boolean).join(' · ')}>
                                <FlagImage code={code} label={place} />
                                <span>{place || server.node}</span>
                            </span>
                        )}
                        {label && (
                            <span className={'nx-sb-srv-state'} data-state={state}>
                                {label}
                            </span>
                        )}
                    </span>
                </div>
            </div>
            {settings.sidebarPower && <SidebarPower id={id} />}
        </div>
    );
}

/** Card: the classic box (name + status pill, address, power buttons). */
function CardBox({ id }: { id: string }) {
    const { data: server } = useServerDetails(id);
    const { copied, copy } = useCopy();
    const { state, label } = useStatus(id);
    const address = server?.hostname || server?.address;

    return (
        <div className={'nx-sb-server'}>
            <div className={'nx-sb-server-mini'} title={[server?.name, label].filter(Boolean).join(' – ')}>
                <EggLogo server={server} fallback={'server'} />
                <span className={'nx-sb-server-dot'} data-state={state} />
            </div>
            <div className={'nx-sb-server-row'}>
                <strong title={server?.name}>{server?.name ?? <span className={'nx-skel'} />}</strong>
                {label && (
                    <span className={'nx-state nx-sb-state'} data-state={state}>
                        <span className={'nx-dot'} /> {label}
                    </span>
                )}
            </div>
            {getNexoraConfig().server.sidebarAddress !== false && address && (
                <button type={'button'} className={'nx-sb-address'} onClick={() => copy('address', address)} title={'Copy address'}>
                    <Fa icon={server?.hostname ? 'globe' : 'network-wired'} className={'nx-sb-address-ico'} />
                    <span className={'nx-ip'}>{address}</span>
                    <Fa icon={copied === 'address' ? 'check' : 'copy'} className={'nx-sb-address-copy'} />
                </button>
            )}
            {getNexoraConfig().server.sidebarPower && <SidebarPower id={id} />}
        </div>
    );
}

export function ServerBox({ id, onHome }: { id: string; onHome: () => void }) {
    return getNexoraConfig().server.sidebarStyle === 'card' ? <CardBox id={id} /> : <CompactBox id={id} onHome={onHome} />;
}

/* ======================================================================
   Menu order: saved per user (nexora_user_prefs "server_menu"), cached in the browser
   ====================================================================== */

export interface MenuLayout {
    groups: { id: string; items: string[] }[];
    collapsed: string[];
}

const LOCAL = 'nexora:server-menu';
const EMPTY: MenuLayout = { groups: [], collapsed: [] };

function readLocal(): MenuLayout {
    try {
        const v = JSON.parse(localStorage.getItem(LOCAL) || 'null');
        if (v && Array.isArray(v.groups) && Array.isArray(v.collapsed)) return v as MenuLayout;
    } catch {
        // ignore
    }
    return EMPTY;
}

function writeLocal(layout: MenuLayout) {
    try {
        localStorage.setItem(LOCAL, JSON.stringify(layout));
    } catch {
        // not remembered in this browser, still saved on the account
    }
}

function useMenuLayout(): [MenuLayout, (next: MenuLayout | null) => void] {
    const queryClient = useQueryClient();
    const [layout, setLayout] = useState<MenuLayout>(readLocal);
    const remote = useQuery({
        queryKey: ['nexora', 'prefs', 'server_menu'],
        queryFn: () => request<{ value: MenuLayout | null }>('GET', '/nexora/api/prefs/server_menu'),
        staleTime: 10 * 60_000,
        retry: 0,
    });
    useEffect(() => {
        if (!remote.data) return;
        const v = remote.data.value ?? EMPTY;
        setLayout(v);
        writeLocal(v);
    }, [remote.data]);

    const timer = useRef<number | undefined>(undefined);
    const save = (next: MenuLayout | null) => {
        const value = next ?? EMPTY;
        setLayout(value);
        writeLocal(value);
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => {
            request('POST', '/nexora/api/prefs/server_menu', { value: next })
                .then(() => queryClient.setQueryData(['nexora', 'prefs', 'server_menu'], { value: next }))
                .catch(() => {
                    // kept in this browser; the account copy is updated next time
                });
        }, 600);
    };
    return [layout, save];
}

/** The default groups put in the saved order; new pages land in their default group. */
export function applyLayout(groups: Group[], layout: MenuLayout): Group[] {
    const items = new Map<string, Item>();
    groups.forEach((g) => g.items.forEach((i) => i.id && items.set(i.id, i)));
    const used = new Set<string>();
    const out: Group[] = [];
    for (const saved of layout.groups) {
        const base = groups.find((g) => g.id === saved.id);
        if (!base || out.some((g) => g.id === base.id)) continue;
        const list: Item[] = [];
        for (const id of saved.items) {
            const item = items.get(id);
            if (item && !used.has(id)) {
                used.add(id);
                list.push(item);
            }
        }
        out.push({ ...base, items: list });
    }
    for (const base of groups) {
        if (!out.some((g) => g.id === base.id)) out.push({ ...base, items: [] });
    }
    for (const base of groups) {
        const target = out.find((g) => g.id === base.id) as Group;
        base.items.forEach((item) => {
            if (!item.id) {
                target.items.push(item);
            } else if (!used.has(item.id)) {
                used.add(item.id);
                target.items.push(item);
            }
        });
    }
    return out;
}

const toLayout = (groups: Group[], collapsed: string[]): MenuLayout => ({
    groups: groups.filter((g) => g.id).map((g) => ({ id: g.id as string, items: g.items.map((i) => i.id).filter(Boolean) as string[] })),
    collapsed,
});

/* ======================================================================
   The server menu: collapsible groups, arrange mode (drag & drop / arrows), search
   ====================================================================== */

interface Result {
    key: string;
    icon: string;
    label: string;
    hint?: string;
    brand?: boolean;
    run: () => void;
}

type Drag = { kind: 'group'; id: string } | { kind: 'item'; id: string };

export default function ServerMenu({ id, groups: base, admin }: { id: string; groups: Group[]; admin?: ReactNode }) {
    useLang();
    const settings = getNexoraConfig().server;
    const navigate = useNavigate();
    const { data: server } = useServerDetails(id);
    const { power } = usePower(id);
    const { state } = useStatus(id);
    const [layout, saveLayout] = useMenuLayout();
    const reorder = settings.sidebarReorder !== false;
    const groups = useMemo(() => (reorder ? applyLayout(base, layout) : base), [base, layout, reorder]);
    const collapsed = reorder ? layout.collapsed : [];
    const [arranging, setArranging] = useState(false);
    const [drag, setDrag] = useState<Drag | null>(null);
    const [over, setOver] = useState<string | null>(null);
    const [query, setQuery] = useState('');
    const [cursor, setCursor] = useState(0);
    const inputRef = useRef<HTMLInputElement>(null);

    const visible = (g: Group) => g.items.filter((i) => i.show !== false);

    /* ---------------- layout changes */
    const commit = (next: Group[], nextCollapsed = collapsed) => saveLayout(toLayout(next, nextCollapsed));

    const toggleGroup = (gid: string) => {
        const next = collapsed.includes(gid) ? collapsed.filter((c) => c !== gid) : [...collapsed, gid];
        commit(groups, next);
    };

    const moveGroup = (gid: string, before: string | null) => {
        if (gid === before) return;
        const moving = groups.find((g) => g.id === gid);
        if (!moving) return;
        const rest = groups.filter((g) => g.id !== gid);
        const at = before === null ? rest.length : rest.findIndex((g) => g.id === before);
        rest.splice(at < 0 ? rest.length : at, 0, moving);
        commit(rest);
    };

    /** Moves a page into a group, before another page (null: at the end). */
    const moveItem = (iid: string, toGroup: string, before: string | null) => {
        if (iid === before) return;
        let moving: Item | undefined;
        const next = groups.map((g) => {
            const found = g.items.find((i) => i.id === iid);
            if (found) moving = found;
            return { ...g, items: g.items.filter((i) => i.id !== iid) };
        });
        if (!moving) return;
        const target = next.find((g) => g.id === toGroup);
        if (!target) return;
        const at = before === null ? target.items.length : target.items.findIndex((i) => i.id === before);
        target.items.splice(at < 0 ? target.items.length : at, 0, moving);
        commit(next);
    };

    const shown = groups.filter((g) => visible(g).length > 0);

    const stepGroup = (gid: string, dir: -1 | 1) => {
        const i = shown.findIndex((g) => g.id === gid);
        const j = i + dir;
        if (i < 0 || j < 0 || j >= shown.length) return;
        // before the previous group, or before the group after the next one
        moveGroup(gid, dir === -1 ? (shown[j].id as string) : ((shown[j + 1]?.id as string) ?? null));
    };

    const stepItem = (gid: string, iid: string, dir: -1 | 1) => {
        const gi = shown.findIndex((g) => g.id === gid);
        const list = visible(shown[gi]);
        const i = list.findIndex((x) => x.id === iid);
        if (dir === -1) {
            if (i > 0) return moveItem(iid, gid, list[i - 1].id as string);
            const prev = shown[gi - 1];
            if (prev) moveItem(iid, prev.id as string, null);
            return;
        }
        if (i < list.length - 1) return moveItem(iid, gid, (list[i + 2]?.id as string) ?? null);
        const next = shown[gi + 1];
        if (next) moveItem(iid, next.id as string, (visible(next)[0]?.id as string) ?? null);
    };

    /* ---------------- drag & drop (desktop) */
    const onDragStart = (e: DragEvent, d: Drag) => {
        setDrag(d);
        e.dataTransfer.effectAllowed = 'move';
        try {
            e.dataTransfer.setData('text/plain', d.id);
        } catch {
            // some browsers refuse custom data, the state above is enough
        }
    };
    const onDragEnd = () => {
        setDrag(null);
        setOver(null);
    };
    const dropOnItem = (e: DragEvent, gid: string, iid: string) => {
        e.preventDefault();
        e.stopPropagation();
        if (!drag) return;
        if (drag.kind === 'item') {
            const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
            const after = e.clientY > rect.top + rect.height / 2;
            const list = groups.find((g) => g.id === gid)?.items ?? [];
            const idx = list.findIndex((i) => i.id === iid);
            moveItem(drag.id, gid, after ? ((list[idx + 1]?.id as string) ?? null) : iid);
        } else {
            moveGroup(drag.id, gid);
        }
        onDragEnd();
    };
    const dropOnGroup = (e: DragEvent, gid: string) => {
        e.preventDefault();
        if (!drag) return;
        if (drag.kind === 'group') moveGroup(drag.id, gid);
        else moveItem(drag.id, gid, (groups.find((g) => g.id === gid)?.items[0]?.id as string) ?? null);
        onDragEnd();
    };
    const allow = (e: DragEvent, key: string) => {
        if (!drag) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        if (over !== key) setOver(key);
    };

    /* ---------------- search: pages and actions */
    const results = useMemo<Result[]>(() => {
        const q = query.trim().toLowerCase();
        if (!q) return [];
        const p = server?.permissions;
        const running = state === 'running' || state === 'starting';
        const out: Result[] = [];
        groups.forEach((g) =>
            visible(g).forEach((i) => {
                if ((i.label + ' ' + g.title).toLowerCase().includes(q)) {
                    out.push({
                        key: 'p:' + (i.id ?? i.to),
                        icon: i.icon,
                        brand: i.brand,
                        label: i.label,
                        hint: g.title,
                        run: () => {
                            if (i.custom || i.external) { if (i.newtab) window.open(i.to, '_blank', 'noopener,noreferrer'); else window.location.assign(i.to); }
                            else navigate({ to: i.to as never });
                        },
                    });
                }
            }),
        );
        const actions: { signal: PowerSignal; icon: string; ok: boolean }[] = [
            { signal: 'start', icon: 'play', ok: can(p, 'control.start') && !running },
            { signal: 'restart', icon: 'rotate-right', ok: can(p, 'control.restart') && state !== 'offline' },
            { signal: 'stop', icon: 'stop', ok: can(p, 'control.stop') && state !== 'offline' },
            { signal: 'kill', icon: 'skull', ok: can(p, 'control.stop') && state !== 'offline' },
        ];
        actions.forEach((a) => {
            const label = t(`power.${a.signal}` as never);
            if (a.ok && (label.toLowerCase().includes(q) || a.signal.includes(q))) {
                out.push({ key: 'a:' + a.signal, icon: a.icon, label, hint: t('sb.actions'), run: () => power(a.signal) });
            }
        });
        const address = server?.hostname || server?.address;
        const copyLabel = t('sb.copyAddress');
        if (address && (copyLabel.toLowerCase().includes(q) || 'ip address copy'.includes(q) || address.toLowerCase().includes(q))) {
            out.push({
                key: 'a:copy',
                icon: 'copy',
                label: copyLabel,
                hint: address,
                run: () => copyText(address).then(() => toast.success('Address copied.')),
            });
        }
        return out.slice(0, 12);
    }, [query, groups, server, state]);

    useEffect(() => setCursor(0), [query]);

    const run = (r?: Result) => {
        if (!r) return;
        r.run();
        setQuery('');
        inputRef.current?.blur();
    };
    const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setCursor((c) => Math.min(c + 1, results.length - 1));
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setCursor((c) => Math.max(c - 1, 0));
        } else if (e.key === 'Enter') {
            e.preventDefault();
            run(results[cursor]);
        } else if (e.key === 'Escape') {
            setQuery('');
        }
    };

    const searching = query.trim() !== '';

    return (
        <>
            {(settings.sidebarSearch !== false || reorder) && (
                <div className={'nx-sb-tools'}>
                    {settings.sidebarSearch !== false && (
                        <label className={'nx-sb-search'}>
                            <Fa icon={'magnifying-glass'} />
                            <input
                                ref={inputRef}
                                type={'search'}
                                value={query}
                                placeholder={t('sb.search')}
                                aria-label={t('sb.search')}
                                onChange={(e) => setQuery(e.target.value)}
                                onKeyDown={onKey}
                                disabled={arranging}
                            />
                        </label>
                    )}
                    {reorder && (
                        <button
                            type={'button'}
                            className={'nx-sb-arrange-btn'}
                            data-on={arranging || undefined}
                            onClick={() => {
                                setArranging((a) => !a);
                                setQuery('');
                            }}
                            title={arranging ? t('sb.done') : t('sb.arrange')}
                            aria-label={arranging ? t('sb.done') : t('sb.arrange')}
                            aria-pressed={arranging}
                        >
                            <Fa icon={arranging ? 'check' : 'arrows-up-down'} />
                        </button>
                    )}
                </div>
            )}

            <nav className={'nx-sb-nav'} aria-label={'Navigation'} data-arranging={arranging || undefined}>
                {searching ? (
                    <div className={'nx-sb-group nx-sb-results'}>
                        {results.length === 0 && <p className={'nx-sb-empty'}>{t('sb.noResults')}</p>}
                        {results.map((r, i) => (
                            <button
                                key={r.key}
                                type={'button'}
                                className={'nx-sb-link nx-sb-result'}
                                data-cursor={i === cursor || undefined}
                                onMouseEnter={() => setCursor(i)}
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => run(r)}
                            >
                                <Fa icon={r.icon} brand={r.brand} className={'nx-sb-icon'} />
                                <span className={'nx-sb-result-text'}>
                                    <span>{r.label}</span>
                                    {r.hint && <small>{r.hint}</small>}
                                </span>
                                {i === cursor && <Fa icon={'arrow-turn-down'} className={'nx-sb-result-enter'} />}
                            </button>
                        ))}
                    </div>
                ) : (
                    <>
                        {arranging && (
                            <div className={'nx-sb-arrange-bar'}>
                                <span>{t('sb.arrangeHint')}</span>
                                <button type={'button'} onClick={() => saveLayout(null)}>
                                    <Fa icon={'rotate-left'} /> {t('sb.reset')}
                                </button>
                            </div>
                        )}
                        {shown.map((g, gi) => {
                            const gid = g.id ?? g.title;
                            const isCollapsed = !arranging && collapsed.includes(gid);
                            return (
                                <div
                                    key={gid}
                                    className={'nx-sb-group'}
                                    data-collapsed={isCollapsed || undefined}
                                    data-drag={drag?.kind === 'group' && drag.id === gid ? '' : undefined}
                                    data-over={over === 'g:' + gid ? '' : undefined}
                                    onDragOver={(e) => allow(e, 'g:' + gid)}
                                    onDrop={(e) => dropOnGroup(e, gid)}
                                >
                                    {arranging ? (
                                        <div
                                            className={'nx-sb-title nx-sb-gtitle'}
                                            data-tag={g.tag}
                                            draggable
                                            onDragStart={(e) => onDragStart(e, { kind: 'group', id: gid })}
                                            onDragEnd={onDragEnd}
                                        >
                                            <Fa icon={'grip-vertical'} className={'nx-sb-grip'} />
                                            <TagBadge tag={g.tag} />
                                            <span className={'nx-sb-gname'}>{g.title}</span>
                                            <span className={'nx-sb-steps'}>
                                                <button type={'button'} disabled={gi === 0} onClick={() => stepGroup(gid, -1)} aria-label={'Move group up'}>
                                                    <Fa icon={'chevron-up'} />
                                                </button>
                                                <button type={'button'} disabled={gi === shown.length - 1} onClick={() => stepGroup(gid, 1)} aria-label={'Move group down'}>
                                                    <Fa icon={'chevron-down'} />
                                                </button>
                                            </span>
                                        </div>
                                    ) : reorder ? (
                                        <button
                                            type={'button'}
                                            className={'nx-sb-title nx-sb-gtitle is-toggle'}
                                            data-tag={g.tag}
                                            onClick={() => toggleGroup(gid)}
                                            aria-expanded={!isCollapsed}
                                            title={isCollapsed ? t('sb.expand') : t('sb.collapse')}
                                        >
                                            <TagBadge tag={g.tag} />
                                            <span className={'nx-sb-gname'}>{g.title}</span>
                                            <Fa icon={'chevron-down'} className={'nx-sb-caret'} />
                                        </button>
                                    ) : (
                                        <p className={'nx-sb-title nx-sb-gtitle'} data-tag={g.tag}>
                                            <TagBadge tag={g.tag} />
                                            <span className={'nx-sb-gname'}>{g.title}</span>
                                        </p>
                                    )}
                                    <div className={'nx-sb-glist'}>
                                        <div>
                                            {visible(g).map((item, ii, arr) => {
                                                const iid = item.id ?? item.to;
                                                if (!arranging) return <SbLink key={iid} item={item} />;
                                                const first = gi === 0 && ii === 0;
                                                const last = gi === shown.length - 1 && ii === arr.length - 1;
                                                return (
                                                    <div
                                                        key={iid}
                                                        className={'nx-sb-arr-row'}
                                                        draggable
                                                        data-drag={drag?.kind === 'item' && drag.id === iid ? '' : undefined}
                                                        data-over={over === 'i:' + iid ? '' : undefined}
                                                        onDragStart={(e) => {
                                                            e.stopPropagation();
                                                            onDragStart(e, { kind: 'item', id: iid });
                                                        }}
                                                        onDragEnd={onDragEnd}
                                                        onDragOver={(e) => {
                                                            e.stopPropagation();
                                                            allow(e, 'i:' + iid);
                                                        }}
                                                        onDrop={(e) => dropOnItem(e, gid, iid)}
                                                    >
                                                        <Fa icon={'grip-vertical'} className={'nx-sb-grip'} />
                                                        <SbLink item={item} disabled />
                                                        <span className={'nx-sb-steps'}>
                                                            <button type={'button'} disabled={first} onClick={() => stepItem(gid, iid, -1)} aria-label={`Move ${item.label} up`}>
                                                                <Fa icon={'chevron-up'} />
                                                            </button>
                                                            <button type={'button'} disabled={last} onClick={() => stepItem(gid, iid, 1)} aria-label={`Move ${item.label} down`}>
                                                                <Fa icon={'chevron-down'} />
                                                            </button>
                                                        </span>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </>
                )}
                {admin}
            </nav>
        </>
    );
}
