/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:963cbc538a
 */
import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import PageHeader from '@/nexora/PageHeader';
import { askConfirm, askText } from '@/nexora/dialog';
import { copyText } from '@/nexora/clipboard';
import { Btn, Modal, Search, Toggle, errorText, relTime } from '@/nexora/server/ui';
import {
    addPlayerNote,
    deletePlayerNote,
    getItemDefs,
    getPlayer,
    getPlayers,
    installBridge,
    itemIcon,
    playerAction,
} from '@/nexora/rust/api';
import type { InvContainer, ItemDef, PlayerAction, PlayersCan, PlayersList, RustItem, RustPlayer, RustPlayerDetail } from '@/nexora/rust/api';

/*
 * Rust Players addon: /server/<id>/rust-players
 *   left    online and sleeping players (search, filter)
 *   right   the picked player: health, calories, hydration, radiation, temperature, scrap,
 *           inventory (inspect a slot, give an item, clear), sleeping bags, tool cupboards,
 *           blueprints, admin notes, god mode, freeze, heal, feed, resurrect, kill, kick, ban
 * The data comes from the NexoraBridge Oxide / Carbon plugin the panel installs.
 */

type Filter = 'all' | 'online' | 'sleeping';
type Tab = 'inventory' | 'bags' | 'cupboards' | 'blueprints' | 'notes';

const LIST_KEY = (id: string) => ['nexora', 'rust-players', id];
const PLAYER_KEY = (id: string, steam: string) => ['nexora', 'rust-player', id, steam];

const CONTAINER_LABEL: Record<InvContainer, string> = { main: 'Main', belt: 'Belt', wear: 'Clothing' };

function duration(seconds: number): string {
    if (!seconds || seconds < 60) return 'just now';
    const m = Math.floor(seconds / 60);
    const h = Math.floor(m / 60);
    return h > 0 ? `${h}h ${m % 60}m` : `${m}m`;
}

function initials(name: string): string {
    const parts = name.replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/);
    return ((parts[0]?.[0] ?? '?') + (parts[1]?.[0] ?? '')).toUpperCase();
}

function hue(id: string): number {
    let h = 0;
    for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 360;
    return h;
}

const amountText = (n: number) => (n >= 10_000 ? `${Math.round(n / 1000)}k` : n.toLocaleString());

function statusOf(p: RustPlayer): { label: string; tone: string } {
    if (p.dead) return { label: 'Dead', tone: 'bad' };
    if (p.wounded) return { label: 'Wounded', tone: 'warn' };
    if (p.online) return { label: 'Online', tone: 'ok' };
    return { label: 'Sleeping', tone: 'muted' };
}

export default function RustPlayersPage({ id }: { id: string }) {
    const queryClient = useQueryClient();
    const list = useQuery({
        queryKey: LIST_KEY(id),
        queryFn: () => getPlayers(id),
        staleTime: 10_000,
        refetchInterval: (q) => ((q.state.data as PlayersList | undefined)?.status === 'ok' ? 20_000 : false),
        refetchOnWindowFocus: false,
        retry: 0,
    });
    const [selected, setSelected] = useState<string | null>(null);
    const [filter, setFilter] = useState<Filter>('all');
    const [q, setQ] = useState('');
    const [installing, setInstalling] = useState(false);
    const data = list.data;

    const players = useMemo(() => {
        const s = q.trim().toLowerCase();
        return (data?.players ?? [])
            .filter((p) => (filter === 'online' ? p.online : filter === 'sleeping' ? !p.online : true))
            .filter((p) => !s || p.name.toLowerCase().includes(s) || p.id.includes(s))
            .sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name));
    }, [data?.players, filter, q]);

    useEffect(() => {
        if (!data || data.status !== 'ok') return;
        if (selected && data.players.some((p) => p.id === selected)) return;
        const first = data.players.find((p) => p.online) ?? data.players[0];
        setSelected(first ? first.id : null);
    }, [data]);

    const reinstall = async () => {
        setInstalling(true);
        try {
            const r = await installBridge(id);
            toast.success(`NexoraBridge ${r.bridge.version || ''} installed.`, { description: 'Oxide / Carbon loads it in a few seconds.' });
            setTimeout(() => void queryClient.invalidateQueries({ queryKey: LIST_KEY(id) }), 4000);
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setInstalling(false);
        }
    };

    const online = (data?.players ?? []).filter((p) => p.online).length;
    const sleeping = (data?.players ?? []).length - online;
    const current = data?.players.find((p) => p.id === selected) ?? null;

    return (
        <div className={'nx-page nx-rust rp-page'}>
            <PageHeader
                game={'rust'}
                icon={'user-group'}
                eyebrow={'Rust'}
                title={'Rust Players'}
                description={'Who is online, every inventory, sleeping bags and tool cupboards – and heal, feed, freeze, kick or ban with one click.'}
                actions={
                    <>
                        {data?.bridge.can_install && data.bridge.installed && (
                            <button type={'button'} className={'nx-btn nx-btn-sm'} onClick={() => void reinstall()} disabled={installing} title={`NexoraBridge ${data.bridge.version}`}>
                                <Fa icon={installing ? 'circle-notch' : 'plug'} className={installing ? 'fa-spin' : undefined} /> Reinstall plugin
                                {data.bridge.outdated && <span className={'rp-dot'} />}
                            </button>
                        )}
                        <button type={'button'} className={'nx-btn nx-btn-sm'} onClick={() => void list.refetch()} disabled={list.isFetching}>
                            <Fa icon={'rotate'} className={list.isFetching ? 'fa-spin' : undefined} /> Refresh
                        </button>
                    </>
                }
            />

            {list.isError ? (
                <div className={'nx-empty'}>
                    <Fa icon={'triangle-exclamation'} />
                    <p>{errorText(list.error)}</p>
                    <button type={'button'} className={'nx-btn'} onClick={() => list.refetch()}>
                        Try again
                    </button>
                </div>
            ) : !data ? (
                <div className={'rp-layout'}>
                    <aside className={'rp-list'}>
                        {[0, 1, 2, 3].map((i) => (
                            <div key={i} className={'rp-row is-skeleton'}>
                                <span className={'nx-skel'} style={{ width: 34, height: 34, borderRadius: 10 }} />
                                <span className={'nx-skel'} style={{ width: '60%', height: 12 }} />
                            </div>
                        ))}
                    </aside>
                    <section className={'rp-detail is-empty'}>
                        <Fa icon={'circle-notch'} className={'fa-spin'} /> Asking the server…
                    </section>
                </div>
            ) : data.status !== 'ok' ? (
                <StatusCard data={data} busy={installing} onInstall={() => void reinstall()} onRetry={() => void list.refetch()} />
            ) : (
                <>
                    {data.bridge.outdated && (
                        <div className={'fxa-alert is-warn'}>
                            <Fa icon={'circle-up'} /> A newer NexoraBridge ({data.bridge.latest}) comes with the theme. Use “Reinstall plugin” to update it.
                        </div>
                    )}
                    <div className={'rp-layout'}>
                        <aside className={'rp-list'}>
                            <div className={'rp-list-head'}>
                                <Search value={q} onChange={setQ} placeholder={'Name or SteamID'} />
                                <div className={'rp-seg'} role={'tablist'}>
                                    {(
                                        [
                                            ['all', `All ${data.players.length}`],
                                            ['online', `Online ${online}`],
                                            ['sleeping', `Sleeping ${sleeping}`],
                                        ] as [Filter, string][]
                                    ).map(([f, label]) => (
                                        <button key={f} type={'button'} role={'tab'} aria-selected={filter === f} data-active={filter === f} onClick={() => setFilter(f)}>
                                            {label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <div className={'rp-rows'}>
                                {players.length === 0 && <p className={'rp-none'}>{data.players.length === 0 ? 'Nobody is on the server.' : 'No player matches.'}</p>}
                                {players.map((p) => {
                                    const st = statusOf(p);
                                    return (
                                        <button key={p.id} type={'button'} className={'rp-row'} data-active={selected === p.id || undefined} onClick={() => setSelected(p.id)}>
                                            <span className={'rp-avatar'} style={{ ['--h' as string]: hue(p.id) }}>
                                                {initials(p.name)}
                                                <i data-tone={st.tone} />
                                            </span>
                                            <span className={'rp-row-text'}>
                                                <strong>
                                                    {p.name}
                                                    {p.admin && <Fa icon={'user-shield'} title={'Admin'} />}
                                                    {p.god && <Fa icon={'shield-heart'} title={'God mode'} />}
                                                    {p.frozen && <Fa icon={'snowflake'} title={'Frozen'} />}
                                                </strong>
                                                <small>
                                                    {st.label}
                                                    {p.grid ? ` · ${p.grid}` : ''}
                                                    {p.online && p.ping >= 0 ? ` · ${p.ping} ms` : ''}
                                                </small>
                                            </span>
                                            <span className={'rp-row-hp'} title={`${Math.round(p.health)} / ${Math.round(p.max_health)} HP`}>
                                                <span style={{ width: `${Math.max(0, Math.min(100, (p.health / (p.max_health || 100)) * 100))}%` }} />
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </aside>
                        {current ? (
                            <PlayerDetail key={current.id} id={id} summary={current} can={data.can} onChanged={() => void queryClient.invalidateQueries({ queryKey: LIST_KEY(id) })} />
                        ) : (
                            <section className={'rp-detail is-empty'}>
                                <Fa icon={'user'} /> Pick a player.
                            </section>
                        )}
                    </div>
                </>
            )}
        </div>
    );
}

/* ---------------------------------------------------------------- status */

function StatusCard({ data, busy, onInstall, onRetry }: { data: PlayersList; busy: boolean; onInstall: () => void; onRetry: () => void }) {
    const info: Record<Exclude<PlayersList['status'], 'ok'>, { icon: string; title: string; text: string }> = {
        vanilla: { icon: 'leaf', title: 'Oxide or Carbon is needed', text: 'Vanilla Rust can not show inventories. Pick Oxide or Carbon on the Rust Mods page and start the server once.' },
        no_bridge: {
            icon: 'plug',
            title: 'Install the NexoraBridge plugin',
            text: 'A small plugin that lets the panel read players and inventories and run the admin tools. It only answers commands from the server console.',
        },
        offline: { icon: 'power-off', title: 'The server is not running', text: 'Start the server to see who is online.' },
        no_console: { icon: 'lock', title: 'No console permission', text: 'You need the console permission of this server to see players.' },
        no_answer: { icon: 'hourglass-half', title: 'The plugin did not answer', text: 'The plugin may still be loading, or it failed to compile – check the console.' },
    };
    const i = info[data.status as Exclude<PlayersList['status'], 'ok'>];
    return (
        <div className={'rw-empty rp-status'}>
            <span className={'nx-rust-empty-art'}>
                <Fa icon={i.icon} />
            </span>
            <strong>{i.title}</strong>
            <p>{data.message || i.text}</p>
            <div className={'rp-status-actions'}>
                {(data.status === 'no_bridge' || data.status === 'no_answer') && data.bridge.can_install && (
                    <Btn icon={'plug'} primary busy={busy} onClick={onInstall}>
                        {data.bridge.installed ? 'Reinstall plugin' : 'Install plugin'}
                    </Btn>
                )}
                <Btn icon={'rotate'} onClick={onRetry}>
                    Try again
                </Btn>
            </div>
        </div>
    );
}

/* ---------------------------------------------------------------- detail */

function PlayerDetail({ id, summary, can, onChanged }: { id: string; summary: RustPlayer; can: PlayersCan; onChanged: () => void }) {
    const queryClient = useQueryClient();
    const key = PLAYER_KEY(id, summary.id);
    const detail = useQuery({
        queryKey: key,
        queryFn: () => getPlayer(id, summary.id),
        staleTime: 5_000,
        refetchInterval: 15_000,
        refetchOnWindowFocus: false,
        retry: 0,
    });
    const [tab, setTab] = useState<Tab>('inventory');
    const [busy, setBusy] = useState<string | null>(null);
    const p: RustPlayer | RustPlayerDetail = detail.data?.player ?? summary;
    const full = detail.data?.player;
    const st = statusOf(p);

    const refresh = () => {
        void queryClient.invalidateQueries({ queryKey: key });
        onChanged();
    };

    const act = async (label: string, body: PlayerAction, after?: () => void) => {
        setBusy(label);
        try {
            const r = await playerAction(id, p.id, body);
            toast.success(r.message || 'Done.');
            after?.();
            refresh();
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setBusy(null);
        }
    };

    const kick = async () => {
        const reason = await askText({ title: `Kick ${p.name}?`, label: 'Reason', placeholder: 'Shown to the player', optional: true, maxLength: 120, icon: 'person-walking-arrow-right', confirm: 'Kick' });
        if (reason !== null) await act('kick', { action: 'kick', reason });
    };
    const ban = async () => {
        const reason = await askText({ title: `Ban ${p.name}?`, label: 'Reason', placeholder: 'Shown to the player', optional: true, maxLength: 120, icon: 'gavel', tone: 'danger', confirm: 'Ban' });
        if (reason !== null) await act('ban', { action: 'ban', reason, name: p.name });
    };
    const kill = async () => {
        const ok = await askConfirm({ title: `Kill ${p.name}?`, text: 'The player drops their loot where they stand.', tone: 'danger', icon: 'skull', confirm: 'Kill' });
        if (ok) await act('kill', { action: 'kill' });
    };

    const pct = (v?: number, max?: number) => Math.max(0, Math.min(100, ((v ?? 0) / (max || 1)) * 100));

    return (
        <section className={'rp-detail'}>
            <header className={'rp-head'}>
                <span className={'rp-avatar is-big'} style={{ ['--h' as string]: hue(p.id) }}>
                    {initials(p.name)}
                    <i data-tone={st.tone} />
                </span>
                <div className={'rp-head-text'}>
                    <h2>
                        {p.name}
                        <span className={'rp-status'} data-tone={st.tone}>
                            {st.label}
                        </span>
                        {p.admin && (
                            <span className={'rp-status'} data-tone={'accent'}>
                                <Fa icon={'user-shield'} /> Admin
                            </span>
                        )}
                    </h2>
                    <small>
                        {p.online ? `Connected ${duration(p.connected)}` : 'Sleeping on the map'}
                        {detail.isFetching && <Fa icon={'circle-notch'} className={'fa-spin'} />}
                    </small>
                </div>
                {can.actions && (
                    <div className={'rp-head-actions'}>
                        <Btn icon={'person-walking-arrow-right'} busy={busy === 'kick'} disabled={!p.online} onClick={() => void kick()}>
                            Kick
                        </Btn>
                        <Btn icon={'gavel'} danger busy={busy === 'ban'} onClick={() => void ban()}>
                            Ban
                        </Btn>
                    </div>
                )}
            </header>

            <div className={'rp-stats'}>
                <Stat icon={'heart-pulse'} tone={'hp'} label={'Health'} value={Math.round(p.health)} max={Math.round(p.max_health)} pct={pct(p.health, p.max_health)} />
                <Stat icon={'burger'} tone={'food'} label={'Calories'} value={Math.round(p.calories ?? 0)} max={Math.round(p.max_calories ?? 500)} pct={pct(p.calories, p.max_calories ?? 500)} />
                <Stat icon={'droplet'} tone={'water'} label={'Hydration'} value={Math.round(p.hydration ?? 0)} max={Math.round(p.max_hydration ?? 250)} pct={pct(p.hydration, p.max_hydration ?? 250)} />
                <Stat icon={'radiation'} tone={'rad'} label={'Radiation'} value={Math.round(p.radiation ?? 0)} unit={'rads'} pct={pct(p.radiation, 500)} />
                <Stat icon={'temperature-half'} tone={'temp'} label={'Temperature'} value={Math.round(p.temperature ?? 0)} unit={'°C'} />
                <Stat icon={'gears'} tone={'scrap'} label={'Scrap'} value={p.scrap ?? 0} />
            </div>

            <div className={'rp-body'}>
                <div className={'rp-main'}>
                    <div className={'nx-tabs rp-tabs'} role={'tablist'}>
                        <button type={'button'} role={'tab'} data-active={tab === 'inventory'} onClick={() => setTab('inventory')}>
                            <Fa icon={'box-open'} /> Inventory
                        </button>
                        <button type={'button'} role={'tab'} data-active={tab === 'bags'} onClick={() => setTab('bags')}>
                            <Fa icon={'bed'} /> Sleeping bags <span>{full?.bags.length ?? '–'}</span>
                        </button>
                        <button type={'button'} role={'tab'} data-active={tab === 'cupboards'} onClick={() => setTab('cupboards')}>
                            <Fa icon={'toolbox'} /> Tool cupboards <span>{full?.cupboards.length ?? '–'}</span>
                        </button>
                        <button type={'button'} role={'tab'} data-active={tab === 'blueprints'} onClick={() => setTab('blueprints')}>
                            <Fa icon={'scroll'} /> Blueprints <span>{full?.blueprints.length ?? '–'}</span>
                        </button>
                        {can.notes && (
                            <button type={'button'} role={'tab'} data-active={tab === 'notes'} onClick={() => setTab('notes')}>
                                <Fa icon={'note-sticky'} /> Notes {full && full.notes.length > 0 && <span>{full.notes.length}</span>}
                            </button>
                        )}
                    </div>

                    {detail.isError ? (
                        <div className={'esp-error'}>
                            <span>{errorText(detail.error)}</span>
                            <Btn icon={'rotate'} onClick={() => void detail.refetch()}>
                                Try again
                            </Btn>
                        </div>
                    ) : !full ? (
                        <div className={'rp-loading'}>
                            <Fa icon={'circle-notch'} className={'fa-spin'} /> Reading the player…
                        </div>
                    ) : tab === 'inventory' ? (
                        <Inventory id={id} player={full} can={can} icons={detail.data?.icons ?? true} onChanged={refresh} />
                    ) : tab === 'bags' ? (
                        <PlaceList
                            empty={'No sleeping bags or beds.'}
                            rows={full.bags.map((b) => ({ icon: b.kind === 'bed' ? 'bed' : b.kind === 'towel' ? 'rug' : 'bed', title: b.name, sub: b.kind === 'bed' ? 'Bed' : b.kind === 'towel' ? 'Beach towel' : 'Sleeping bag', grid: b.grid, pos: b.position }))}
                        />
                    ) : tab === 'cupboards' ? (
                        <PlaceList
                            empty={'Not authorised on any tool cupboard.'}
                            rows={full.cupboards.map((c) => ({
                                icon: 'toolbox',
                                title: c.owner ? 'Own tool cupboard' : 'Tool cupboard',
                                sub: `${c.authorized} authorised · ${c.protected_minutes > 0 ? `upkeep for ${duration(c.protected_minutes * 60)}` : 'decaying'}`,
                                grid: c.grid,
                                pos: c.position,
                            }))}
                        />
                    ) : tab === 'blueprints' ? (
                        <Blueprints list={full.blueprints} icons={detail.data?.icons ?? true} />
                    ) : (
                        <Notes id={id} steam={p.id} notes={full.notes} onChanged={() => void queryClient.invalidateQueries({ queryKey: key })} />
                    )}
                </div>

                <aside className={'rp-side'}>
                    <div className={'rp-card'}>
                        <dl className={'rp-facts'}>
                            <dt>SteamID</dt>
                            <dd>
                                <code>{p.id}</code>
                                <button
                                    type={'button'}
                                    className={'fxa-icon-btn'}
                                    title={'Copy'}
                                    onClick={() =>
                                        void copyText(p.id)
                                            .then(() => toast.success('SteamID copied.'))
                                            .catch(() => toast.error('Could not copy.'))
                                    }
                                >
                                    <Fa icon={'copy'} />
                                </button>
                            </dd>
                            <dt>Grid</dt>
                            <dd>
                                <b>{p.grid || '—'}</b>
                            </dd>
                            <dt>Position</dt>
                            <dd>{p.position ? `${Math.round(p.position[0])}, ${Math.round(p.position[2])}` : '—'}</dd>
                            <dt>Team</dt>
                            <dd>
                                {p.team && p.team.members.length > 1 ? (
                                    <span className={'rp-team'}>
                                        {p.team.members.map((m) => (
                                            <em key={m.id} data-online={m.online || undefined} title={m.leader ? 'Team leader' : undefined}>
                                                {m.leader && <Fa icon={'crown'} />} {m.name}
                                            </em>
                                        ))}
                                    </span>
                                ) : (
                                    'Solo'
                                )}
                            </dd>
                            <dt>Ping</dt>
                            <dd>{p.online && p.ping >= 0 ? `${p.ping} ms` : '—'}</dd>
                        </dl>
                    </div>

                    {can.actions && (
                        <div className={'rp-card'}>
                            <h3>
                                <Fa icon={'wand-magic-sparkles'} /> Control
                            </h3>
                            <div className={'rp-controls'}>
                                <Btn icon={'hand-holding-medical'} busy={busy === 'heal'} disabled={p.dead} onClick={() => void act('heal', { action: 'heal' })}>
                                    Heal
                                </Btn>
                                <Btn icon={'burger'} busy={busy === 'feed'} disabled={p.dead} onClick={() => void act('feed', { action: 'feed' })}>
                                    Feed
                                </Btn>
                                <Btn icon={'heart-pulse'} busy={busy === 'resurrect'} disabled={!p.dead && !p.wounded} onClick={() => void act('resurrect', { action: 'resurrect' })}>
                                    Resurrect
                                </Btn>
                                <Btn icon={'skull'} danger busy={busy === 'kill'} disabled={p.dead} onClick={() => void kill()}>
                                    Kill
                                </Btn>
                            </div>
                            <label className={'rp-switch'}>
                                <span>
                                    <Fa icon={'shield-heart'} /> God mode
                                </span>
                                <Toggle on={p.god} disabled={busy !== null} onChange={(on) => void act('god', { action: 'god', on })} label={'God mode'} />
                            </label>
                            <label className={'rp-switch'}>
                                <span>
                                    <Fa icon={'snowflake'} /> Frozen in place
                                </span>
                                <Toggle on={p.frozen} disabled={busy !== null || !p.online} onChange={(on) => void act('freeze', { action: 'freeze', on })} label={'Frozen in place'} />
                            </label>
                        </div>
                    )}

                    <div className={'rp-card'}>
                        <h3>
                            <Fa icon={'signal'} /> Connection
                        </h3>
                        <dl className={'rp-facts'}>
                            <dt>Status</dt>
                            <dd>
                                <span className={'rp-status'} data-tone={p.online ? 'ok' : 'muted'}>
                                    {p.online ? 'Online' : 'Offline'}
                                </span>
                            </dd>
                            <dt>IP address</dt>
                            <dd>{p.ip ? <code>{p.ip}</code> : <span className={'is-muted'}>{can.ip ? '—' : 'Hidden'}</span>}</dd>
                        </dl>
                    </div>
                </aside>
            </div>
        </section>
    );
}

function Stat({ icon, tone, label, value, max, unit, pct }: { icon: string; tone: string; label: string; value: number; max?: number; unit?: string; pct?: number }) {
    return (
        <div className={'rp-stat'} data-tone={tone}>
            <span className={'rp-stat-label'}>
                <Fa icon={icon} /> {label}
            </span>
            <span className={'rp-stat-value'}>
                <b>{value.toLocaleString()}</b>
                {max !== undefined && <small>/ {max.toLocaleString()}</small>}
                {unit && <small>{unit}</small>}
            </span>
            {pct !== undefined && (
                <span className={'rp-stat-bar'}>
                    <span style={{ width: `${pct}%` }} />
                </span>
            )}
        </div>
    );
}

/* ---------------------------------------------------------------- inventory */

function ItemPicture({ shortname, name, icons, size = 46 }: { shortname: string; name: string; icons: boolean; size?: number }) {
    const [broken, setBroken] = useState(false);
    if (icons && !broken) {
        return <img src={itemIcon(shortname)} alt={name} title={name} width={size} height={size} loading={'lazy'} draggable={false} onError={() => setBroken(true)} />;
    }
    return (
        <span className={'rp-item-txt'} title={name}>
            {name
                .split(/\s+/)
                .slice(0, 2)
                .map((w) => w[0])
                .join('')
                .toUpperCase()}
        </span>
    );
}

function Inventory({ id, player, can, icons, onChanged }: { id: string; player: RustPlayerDetail; can: PlayersCan; icons: boolean; onChanged: () => void }) {
    const [inspect, setInspect] = useState<{ container: InvContainer; item: RustItem } | null>(null);
    const [give, setGive] = useState<{ container: InvContainer | 'auto'; slot: number } | null>(null);
    const [clearing, setClearing] = useState(false);
    const stacks = player.inventory.main.items.length + player.inventory.belt.items.length + player.inventory.wear.items.length;

    const clear = async () => {
        const ok = await askConfirm({ title: `Clear ${player.name}'s inventory?`, text: 'Every item in main, belt and clothing is deleted.', tone: 'danger', icon: 'trash-can', confirm: 'Clear' });
        if (!ok) return;
        setClearing(true);
        try {
            const r = await playerAction(id, player.id, { action: 'clear', container: 'all' });
            toast.success(r.message);
            onChanged();
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setClearing(false);
        }
    };

    const grid = (c: InvContainer, columns: number) => {
        const inv = player.inventory[c];
        const cap = Math.max(inv.capacity, c === 'main' ? 24 : c === 'belt' ? 6 : 7);
        const bySlot = new Map(inv.items.map((i) => [i.slot, i]));
        return (
            <div className={'rp-inv-group'}>
                <span className={'rp-inv-label'}>{CONTAINER_LABEL[c]}</span>
                <div className={'rp-slots'} style={{ ['--cols' as string]: columns }} data-container={c}>
                    {Array.from({ length: cap }, (_, slot) => {
                        const item = bySlot.get(slot);
                        if (!item) {
                            return (
                                <button key={slot} type={'button'} className={'rp-slot is-empty'} disabled={!can.actions} onClick={() => setGive({ container: c, slot })} aria-label={`Empty ${CONTAINER_LABEL[c]} slot ${slot + 1}`}>
                                    <Fa icon={'plus'} />
                                </button>
                            );
                        }
                        return (
                            <button key={slot} type={'button'} className={'rp-slot'} onClick={() => setInspect({ container: c, item })} title={`${item.name}${item.blueprint ? ' (blueprint)' : ''}`}>
                                <ItemPicture shortname={item.blueprint ?? item.shortname} name={item.name} icons={icons} />
                                {item.blueprint && <span className={'rp-bp'} />}
                                {item.amount > 1 && <span className={'rp-amount'}>x{amountText(item.amount)}</span>}
                                {item.condition >= 0 && (
                                    <span className={'rp-cond'}>
                                        <span style={{ height: `${Math.round(item.condition * 100)}%` }} />
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>
            </div>
        );
    };

    return (
        <div className={'rp-inv'}>
            <div className={'rp-inv-bar'}>
                <p>
                    <b>{stacks} stacks.</b> {can.actions ? 'Pick a slot to inspect it, or an empty one to put something there.' : 'Pick a slot to inspect it.'}
                </p>
                {can.actions && (
                    <div className={'rp-inv-actions'}>
                        <Btn icon={'trash-can'} danger busy={clearing} disabled={stacks === 0} onClick={() => void clear()}>
                            Clear
                        </Btn>
                        <Btn icon={'gift'} primary onClick={() => setGive({ container: 'auto', slot: -1 })}>
                            Give item
                        </Btn>
                    </div>
                )}
            </div>
            {grid('main', 6)}
            <div className={'rp-inv-split'}>
                {grid('belt', 6)}
                {grid('wear', 8)}
            </div>

            {inspect && <SlotModal id={id} player={player} container={inspect.container} item={inspect.item} can={can} icons={icons} onClose={() => setInspect(null)} onChanged={onChanged} />}
            {give && <GiveModal id={id} player={player} target={give} icons={icons} onClose={() => setGive(null)} onChanged={onChanged} />}
        </div>
    );
}

function SlotModal({
    id,
    player,
    container,
    item,
    can,
    icons,
    onClose,
    onChanged,
}: {
    id: string;
    player: RustPlayerDetail;
    container: InvContainer;
    item: RustItem;
    can: PlayersCan;
    icons: boolean;
    onClose: () => void;
    onChanged: () => void;
}) {
    const [amount, setAmount] = useState(String(item.amount));
    const [busy, setBusy] = useState<string | null>(null);
    const run = async (label: string, body: PlayerAction) => {
        setBusy(label);
        try {
            const r = await playerAction(id, player.id, body);
            toast.success(r.message);
            onChanged();
            onClose();
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setBusy(null);
        }
    };
    const n = Number(amount);
    return (
        <Modal
            title={item.name}
            text={`${CONTAINER_LABEL[container]} · slot ${item.slot + 1}`}
            onClose={onClose}
            busy={busy !== null}
            footer={
                can.actions ? (
                    <>
                        <Btn icon={'trash-can'} danger busy={busy === 'remove'} onClick={() => void run('remove', { action: 'remove', container, slot: item.slot })}>
                            Remove
                        </Btn>
                        <Btn
                            icon={'floppy-disk'}
                            primary
                            busy={busy === 'amount'}
                            disabled={!Number.isFinite(n) || n < 1 || n === item.amount}
                            onClick={() => void run('amount', { action: 'amount', container, slot: item.slot, amount: n })}
                        >
                            Save amount
                        </Btn>
                    </>
                ) : undefined
            }
        >
            <div className={'rp-inspect'}>
                <span className={'rp-inspect-pic'}>
                    <ItemPicture shortname={item.blueprint ?? item.shortname} name={item.name} icons={icons} size={84} />
                    {item.blueprint && <span className={'rp-bp'} />}
                </span>
                <dl className={'rp-facts'}>
                    <dt>Short name</dt>
                    <dd>
                        <code>{item.blueprint ? `${item.blueprint} (blueprint)` : item.shortname}</code>
                    </dd>
                    <dt>Amount</dt>
                    <dd>
                        {can.actions ? (
                            <input className={'fxm-input rp-amount-input'} inputMode={'numeric'} value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} />
                        ) : (
                            item.amount.toLocaleString()
                        )}
                    </dd>
                    {item.condition >= 0 && (
                        <>
                            <dt>Condition</dt>
                            <dd>
                                <span className={'rp-cond-bar'}>
                                    <span style={{ width: `${Math.round(item.condition * 100)}%` }} />
                                </span>
                                {Math.round(item.condition * 100)}%
                            </dd>
                        </>
                    )}
                    {item.skin !== '0' && (
                        <>
                            <dt>Skin</dt>
                            <dd>
                                <code>{item.skin}</code>
                            </dd>
                        </>
                    )}
                    {item.contents > 0 && (
                        <>
                            <dt>Attachments</dt>
                            <dd>{item.contents}</dd>
                        </>
                    )}
                </dl>
            </div>
        </Modal>
    );
}

function GiveModal({
    id,
    player,
    target,
    icons,
    onClose,
    onChanged,
}: {
    id: string;
    player: RustPlayerDetail;
    target: { container: InvContainer | 'auto'; slot: number };
    icons: boolean;
    onClose: () => void;
    onChanged: () => void;
}) {
    const items = useQuery({ queryKey: ['nexora', 'rust-items', id], queryFn: () => getItemDefs(id), staleTime: 30 * 60_000, retry: 0 });
    const [q, setQ] = useState('');
    const [cat, setCat] = useState('');
    const [pick, setPick] = useState<ItemDef | null>(null);
    const [amount, setAmount] = useState('1');
    const [busy, setBusy] = useState(false);
    const categories = useMemo(() => Array.from(new Set((items.data?.items ?? []).map((i) => i.category))).sort(), [items.data]);
    const shown = useMemo(() => {
        const s = q.trim().toLowerCase();
        return (items.data?.items ?? []).filter((i) => (!cat || i.category === cat) && (!s || i.name.toLowerCase().includes(s) || i.shortname.includes(s))).slice(0, 120);
    }, [items.data, q, cat]);

    const give = async () => {
        if (!pick) return;
        const n = Math.max(1, Number(amount) || 1);
        setBusy(true);
        try {
            const r = await playerAction(id, player.id, { action: 'give', shortname: pick.shortname, amount: n, container: target.container, slot: target.slot });
            toast.success(r.message);
            onChanged();
            onClose();
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setBusy(false);
        }
    };

    return (
        <Modal
            title={`Give ${player.name} an item`}
            text={target.slot >= 0 && target.container !== 'auto' ? `Into ${CONTAINER_LABEL[target.container]} slot ${target.slot + 1}` : 'Into the first free slot'}
            onClose={onClose}
            busy={busy}
            wide
            footer={
                <>
                    <input className={'fxm-input rp-give-amount'} inputMode={'numeric'} value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} aria-label={'Amount'} />
                    {pick && pick.stack > 1 && (
                        <button type={'button'} className={'fxm-link'} onClick={() => setAmount(String(pick.stack))}>
                            Full stack ({pick.stack.toLocaleString()})
                        </button>
                    )}
                    <Btn icon={'gift'} primary busy={busy} disabled={!pick} onClick={() => void give()}>
                        {pick ? `Give ${pick.name}` : 'Pick an item'}
                    </Btn>
                </>
            }
        >
            <div className={'rp-give'}>
                <div className={'rp-give-bar'}>
                    <Search value={q} onChange={setQ} placeholder={'Search items: rifle, wood, scrap…'} />
                    <select className={'fxm-input'} value={cat} onChange={(e) => setCat(e.target.value)}>
                        <option value={''}>All categories</option>
                        {categories.map((c) => (
                            <option key={c} value={c}>
                                {c}
                            </option>
                        ))}
                    </select>
                </div>
                {items.isError ? (
                    <p className={'rp-none'}>{errorText(items.error)}</p>
                ) : !items.data ? (
                    <p className={'rp-none'}>
                        <Fa icon={'circle-notch'} className={'fa-spin'} /> Loading the item list…
                    </p>
                ) : (
                    <div className={'rp-give-grid'}>
                        {shown.map((i) => (
                            <button key={i.shortname} type={'button'} className={'rp-give-item'} data-active={pick?.shortname === i.shortname || undefined} onClick={() => setPick(i)} title={i.shortname}>
                                <ItemPicture shortname={i.shortname} name={i.name} icons={icons} size={40} />
                                <span>{i.name}</span>
                            </button>
                        ))}
                        {shown.length === 0 && <p className={'rp-none'}>No item matches “{q}”.</p>}
                    </div>
                )}
            </div>
        </Modal>
    );
}

/* ---------------------------------------------------------------- lists */

function PlaceList({ rows, empty }: { rows: { icon: string; title: string; sub: string; grid: string; pos: [number, number, number] }[]; empty: string }) {
    if (rows.length === 0) return <p className={'rp-none is-box'}>{empty}</p>;
    return (
        <div className={'rp-places'}>
            {rows.map((r, i) => (
                <div key={i} className={'rp-place'}>
                    <span className={'rp-place-icon'}>
                        <Fa icon={r.icon} />
                    </span>
                    <span className={'rp-place-text'}>
                        <strong>{r.title}</strong>
                        <small>{r.sub}</small>
                    </span>
                    <span className={'rp-grid-chip'}>{r.grid}</span>
                    <code className={'rp-place-pos'}>
                        {Math.round(r.pos[0])}, {Math.round(r.pos[2])}
                    </code>
                </div>
            ))}
        </div>
    );
}

function Blueprints({ list, icons }: { list: { shortname: string; name: string }[]; icons: boolean }) {
    const [q, setQ] = useState('');
    const shown = list.filter((b) => !q || b.name.toLowerCase().includes(q.toLowerCase()));
    if (list.length === 0) return <p className={'rp-none is-box'}>No blueprints learned yet.</p>;
    return (
        <div className={'rp-bps'}>
            <Search value={q} onChange={setQ} placeholder={`Search ${list.length} blueprints`} />
            <div className={'rp-bp-grid'}>
                {shown.map((b) => (
                    <span key={b.shortname} className={'rp-bp-item'} title={b.shortname}>
                        <ItemPicture shortname={b.shortname} name={b.name} icons={icons} size={34} />
                        <span>{b.name}</span>
                    </span>
                ))}
            </div>
        </div>
    );
}

function Notes({ id, steam, notes, onChanged }: { id: string; steam: string; notes: RustPlayerDetail['notes']; onChanged: () => void }) {
    const [text, setText] = useState('');
    const [busy, setBusy] = useState(false);
    const add = async () => {
        if (!text.trim()) return;
        setBusy(true);
        try {
            await addPlayerNote(id, steam, text.trim());
            setText('');
            onChanged();
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setBusy(false);
        }
    };
    const remove = async (note: number) => {
        try {
            await deletePlayerNote(id, steam, note);
            onChanged();
        } catch (e) {
            toast.error(errorText(e));
        }
    };
    return (
        <div className={'rp-notes'}>
            <div className={'rp-note-new'}>
                <textarea className={'fxm-input'} rows={3} maxLength={1000} placeholder={'Write a note for the other admins (warnings, reports, deals…)'} value={text} onChange={(e) => setText(e.target.value)} />
                <Btn icon={'plus'} primary busy={busy} disabled={!text.trim()} onClick={() => void add()}>
                    Add note
                </Btn>
            </div>
            {notes.length === 0 ? (
                <p className={'rp-none is-box'}>No notes about this player yet.</p>
            ) : (
                notes.map((n) => (
                    <NoteRow key={n.id} author={n.author} when={n.created_at} onDelete={() => void remove(n.id)}>
                        {n.text}
                    </NoteRow>
                ))
            )}
        </div>
    );
}

function NoteRow({ author, when, children, onDelete }: { author: string; when: string; children: ReactNode; onDelete: () => void }) {
    return (
        <article className={'rp-note'}>
            <header>
                <strong>{author}</strong>
                <small>{relTime(when)}</small>
                <button type={'button'} className={'fxa-icon-btn'} title={'Delete note'} onClick={onDelete}>
                    <Fa icon={'xmark'} />
                </button>
            </header>
            <p>{children}</p>
        </article>
    );
}
