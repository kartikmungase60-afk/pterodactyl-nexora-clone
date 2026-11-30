/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:96a7d42ec0
 */
import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { getNexoraConfig } from '@/nexora/config';
import { useLang } from '@/nexora/i18n';
import { useServerDetails } from '@/nexora/useServer';
import type { McItem, McPlayer, PlayerDetails, PlayerStats } from '@/nexora/minecraft/api';
import { deletePlayerData, getPlayer, getPlayers, playerAction } from '@/nexora/minecraft/api';
import { itemIcon, itemName, McText } from '@/nexora/minecraft/motd';
import { askConfirm, askText } from '@/nexora/dialog';
import type { McBridge } from '@/nexora/minecraft/api';
import { BridgeNote, ChunkMap, ClientBadge, ConnectionCard } from '@/nexora/minecraft/PlayerIntel';

type Filter = 'all' | 'online' | 'ops' | 'banned' | 'whitelist' | 'ipbans';

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');
const fmt = (n: number) => Math.round(n).toLocaleString();
const dimName = (d?: string) => (d ?? 'minecraft:overworld').replace(/^minecraft:/, '').replace(/^the_/, '').replace(/_/g, ' ');

function ago(date: string): string {
    const t = Date.parse(date);
    if (!t) return '';
    const m = Math.floor((Date.now() - t) / 60000);
    if (m < 1) return 'just now';
    if (m < 60) return `${m}m ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h ago`;
    const d = Math.floor(h / 24);
    if (d < 30) return `${d}d ago`;
    return new Date(t).toLocaleDateString();
}

function playTime(ticks: number): string {
    const min = Math.floor(ticks / 20 / 60);
    const h = Math.floor(min / 60);
    if (h >= 24) return `${Math.floor(h / 24)} d, ${h % 24} h`;
    return h ? `${h} h, ${min % 60} min` : `${min} min`;
}

/* ---------------------------------------------------------------- pieces */

function Head({ player, size = 44 }: { player: { uuid: string; name: string }; size?: number }) {
    const [broken, setBroken] = useState(false);
    const heads = getNexoraConfig().addons?.playerHeads !== false;
    const ref = player.uuid || player.name;
    if (!heads || broken || !ref) {
        return (
            <span className={'mc-head is-empty'} style={{ width: size, height: size }} aria-hidden>
                {(player.name || '?').slice(0, 1).toUpperCase()}
            </span>
        );
    }
    return (
        <img
            className={'mc-head'}
            src={`https://mc-heads.net/avatar/${encodeURIComponent(ref)}/${size * 2}`}
            width={size}
            height={size}
            alt={''}
            loading={'lazy'}
            onError={() => setBroken(true)}
        />
    );
}

function Body({ player }: { player: { uuid: string; name: string } }) {
    const [broken, setBroken] = useState(false);
    const heads = getNexoraConfig().addons?.playerHeads !== false;
    const ref = player.uuid || player.name;
    if (!heads || broken || !ref) return <span className={'pm-body is-empty'}><Fa icon={'user'} /></span>;
    return (
        <span className={'pm-body'}>
            <img src={`https://mc-heads.net/body/${encodeURIComponent(ref)}/180`} alt={''} loading={'lazy'} onError={() => setBroken(true)} />
        </span>
    );
}

function ItemSlot({ item, selected, label }: { item?: McItem | null; selected?: boolean; label?: string }) {
    const [broken, setBroken] = useState(false);
    const icons = getNexoraConfig().addons?.itemIcons !== false;
    if (!item) {
        return <span className={'mc-slot' + (selected ? ' is-selected' : '')} title={label} data-empty={label || undefined} />;
    }
    const icon = icons && !broken ? itemIcon(item.id) : null;
    const title = [item.name || itemName(item.id), ...item.enchantments.map((e) => `${itemName(e.id)} ${e.level}`), item.count > 1 ? `×${item.count}` : '']
        .filter(Boolean)
        .join('\n');
    return (
        <span className={'mc-slot has-item' + (selected ? ' is-selected' : '') + (item.enchantments.length ? ' is-enchanted' : '')} title={title}>
            {icon ? (
                <img src={icon} alt={''} loading={'lazy'} onError={() => setBroken(true)} />
            ) : (
                <span className={'mc-slot-text'}>
                    {itemName(item.id)
                        .split(' ')
                        .map((w) => w[0])
                        .join('')
                        .slice(0, 3)}
                </span>
            )}
            {item.count > 1 && <b>{item.count}</b>}
        </span>
    );
}

const ARMOR: Record<string, [number, number, number, number]> = {
    // boots, leggings, chestplate, helmet
    leather: [1, 2, 3, 1], chainmail: [1, 4, 5, 2], iron: [2, 5, 6, 2], golden: [1, 3, 5, 2], diamond: [3, 6, 8, 3], netherite: [3, 6, 8, 3], copper: [1, 3, 4, 2],
};
function armorPoints(armor: Record<string, McItem>): number {
    let total = 0;
    [0, 1, 2, 3].forEach((slot) => {
        const id = armor[String(slot)]?.id.replace('minecraft:', '') ?? '';
        if (id === 'turtle_helmet') total += 2;
        const m = id.match(/^([a-z]+)_(boots|leggings|chestplate|helmet)$/);
        if (m && ARMOR[m[1]]) total += ARMOR[m[1]][slot];
    });
    return Math.min(20, total);
}

/** Ten icons, each worth two points (full, half or empty), like the in-game HUD. */
function Icons({ value, icon, kind, reverse }: { value: number; icon: string; kind: string; reverse?: boolean }) {
    return (
        <span className={'pm-icons'} data-kind={kind} data-reverse={reverse || undefined} title={`${value} / 20`}>
            {Array.from({ length: 10 }, (_, i) => {
                const n = reverse ? 9 - i : i;
                const state = value >= (n + 1) * 2 ? 'full' : value >= n * 2 + 1 ? 'half' : 'empty';
                return (
                    <i key={i} data-state={state}>
                        <Fa icon={icon} />
                        {state === 'half' && (
                            <span className={'pm-half'} data-reverse={reverse || undefined}>
                                <Fa icon={icon} />
                            </span>
                        )}
                    </i>
                );
            })}
        </span>
    );
}

function Switch({ on, disabled, onClick, label }: { on: boolean; disabled?: boolean; onClick: () => void; label: string }) {
    return (
        <button type={'button'} className={'nx-switch'} role={'switch'} aria-checked={on} aria-label={label} disabled={disabled} onClick={onClick}>
            <span />
        </button>
    );
}

/* ---------------------------------------------------------------- one player */

function PlayerView({
    id,
    player,
    canAct,
    act,
    busy,
    onBack,
    hasMap,
    canIps,
    canChunks,
    canBridge,
    bridge,
    onSelect,
}: {
    id: string;
    player: McPlayer;
    canAct: boolean;
    act: (action: string, player?: McPlayer, extra?: Record<string, string | number>) => Promise<void>;
    busy: boolean;
    onBack: () => void;
    hasMap: boolean;
    canIps: boolean;
    canChunks: boolean;
    canBridge: boolean;
    bridge?: McBridge;
    onSelect: (key: string) => void;
}) {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { data, isLoading, isError, error } = useQuery({
        queryKey: ['nexora', 'mc-player', id, player.uuid],
        queryFn: () => getPlayer(id, player.uuid),
        enabled: Boolean(player.uuid),
        retry: 0,
        refetchInterval: player.online ? 15_000 : false,
    });
    const [ender, setEnder] = useState(false);
    const [xp, setXp] = useState('');
    const [pos, setPos] = useState<{ x: string; y: string; z: string; dim: string }>({ x: '', y: '', z: '', dim: 'minecraft:overworld' });
    const [allTravel, setAllTravel] = useState(false);
    const [deleting, setDeleting] = useState(false);

    useEffect(() => {
        if (!data) return;
        setXp(String(data.xp_level));
        setPos({ x: String(data.position[0] ?? ''), y: String(data.position[1] ?? ''), z: String(data.position[2] ?? ''), dim: data.dimension });
    }, [data?.uuid]);

    const online = player.online;
    const offlineHint = online ? undefined : 'The player has to be online';
    const st = data?.stats;
    const travelTotal = st?.travel.reduce((s, t) => s + t.blocks, 0) ?? 0;

    const tp = (p: number[], dimension: string) => act('teleport', player, { x: p[0], y: p[1], z: p[2], dimension });

    const remove = async () => {
        const ok = await askConfirm({
            title: `Delete all saved data of ${player.name || player.uuid}?`,
            text: 'Inventory, ender chest, position, experience, statistics and advancements are deleted. This cannot be undone.',
            tone: 'danger',
            icon: 'trash-can',
            confirm: 'Delete data',
        });
        if (!ok) return;
        setDeleting(true);
        deletePlayerData(id, player.uuid)
            .then(() => {
                toast.success('Player data deleted.');
                queryClient.invalidateQueries({ queryKey: ['nexora', 'mc-players', id] });
                queryClient.removeQueries({ queryKey: ['nexora', 'mc-player', id, player.uuid] });
                onBack();
            })
            .catch((e) => toast.error(errorText(e)))
            .finally(() => setDeleting(false));
    };

    return (
        <div className={'pm-view'}>
            <div className={'pm-col'}>
                <button type={'button'} className={'pm-back'} onClick={onBack}>
                    <Fa icon={'chevron-left'} /> All players
                </button>

                <section className={'pm-head'}>
                    <Head player={player} size={52} />
                    <div className={'pm-head-name'}>
                        <strong>
                            {player.name || 'Unknown player'}
                            {online && <span className={'nx-badge is-ok'}>Online</span>}
                            {player.op > 0 && <span className={'nx-badge is-accent'}>OP</span>}
                            {player.banned && <span className={'nx-badge is-bad'}>Banned</span>}
                        </strong>
                        <code>{player.uuid || 'no uuid'}</code>
                        {player.client && <ClientBadge client={player.client} />}
                    </div>
                    {data && (
                        <div className={'pm-head-facts'}>
                            <span>
                                <small>Mode</small>
                                <b>{data.gamemode}</b>
                            </span>
                            <span>
                                <small>Dimension</small>
                                <b>{dimName(data.dimension)}</b>
                            </span>
                            <span>
                                <small>Total XP</small>
                                <b>{fmt(data.xp_total ?? 0)}</b>
                            </span>
                        </div>
                    )}
                    {hasMap && (
                        <button type={'button'} className={'nx-btn nx-btn-sm pm-map'} onClick={() => navigate({ to: `/server/${id}/map` as never })}>
                            <Fa icon={'map'} /> Open map
                        </button>
                    )}
                </section>

                {!player.uuid && <div className={'pm-card pm-note'}>This player has no UUID yet, so there is no saved data.</div>}
                {isLoading && <div className={'pm-card'}><span className={'nx-skel'} /></div>}
                {isError && <div className={'pm-card pm-note'}>{errorText(error)}</div>}

                {data && (
                    <>
                        <section className={'pm-card pm-hud'}>
                            <div className={'pm-hud-left'}>
                                <Icons value={armorPoints(data.armor)} icon={'shield'} kind={'armor'} />
                                <Icons value={data.health} icon={'heart'} kind={'health'} />
                            </div>
                            <div className={'pm-level'} title={`Level ${data.xp_level}`}>
                                {data.xp_level}
                            </div>
                            <div className={'pm-hud-right'}>
                                <Icons value={data.food} icon={'drumstick-bite'} kind={'food'} reverse />
                            </div>
                            <span className={'pm-xpbar'} title={`${Math.round(data.xp_progress * 100)}% to the next level`}>
                                <span style={{ width: `${Math.round(data.xp_progress * 100)}%` }} />
                            </span>
                        </section>

                        {canChunks && player.uuid && <ChunkMap id={id} player={player} canAct={canAct} busy={busy} act={act} />}

                        <section className={'pm-card pm-inv-card'}>
                            <div className={'pm-inv-tabs'}>
                                <button type={'button'} data-active={!ender || undefined} onClick={() => setEnder(false)}>
                                    <Fa icon={'shirt'} /> Inventory
                                </button>
                                <button type={'button'} data-active={ender || undefined} onClick={() => setEnder(true)}>
                                    <Fa icon={'box-archive'} /> Ender chest
                                </button>
                            </div>
                            <div className={'pm-inv'}>
                                {!ender ? (
                                    <>
                                        <div className={'pm-inv-top'}>
                                            <div className={'pm-armor'}>
                                                {[3, 2, 1, 0].map((i) => (
                                                    <ItemSlot key={i} item={data.armor[String(i)]} label={['Boots', 'Leggings', 'Chestplate', 'Helmet'][i]} />
                                                ))}
                                            </div>
                                            <Body player={player} />
                                            <div className={'pm-offhand'}>
                                                <ItemSlot item={data.offhand} label={'Off hand'} />
                                            </div>
                                        </div>
                                        <div className={'pm-grid'}>
                                            {Array.from({ length: 27 }, (_, i) => (
                                                <ItemSlot key={i} item={data.inventory[String(i + 9)]} />
                                            ))}
                                        </div>
                                        <div className={'pm-grid pm-hotbar'}>
                                            {Array.from({ length: 9 }, (_, i) => (
                                                <ItemSlot key={i} item={data.inventory[String(i)]} selected={data.selected_slot === i} />
                                            ))}
                                        </div>
                                    </>
                                ) : (
                                    <div className={'pm-grid'}>
                                        {Array.from({ length: 27 }, (_, i) => (
                                            <ItemSlot key={i} item={data.ender[String(i)]} />
                                        ))}
                                    </div>
                                )}
                            </div>
                        </section>

                        <section className={'pm-card'}>
                            <h3>Statistics</h3>
                            {!st ? (
                                <p className={'pm-note'}>No statistics saved for this player yet.</p>
                            ) : (
                                <>
                                    <div className={'pm-stats'}>
                                        {(
                                            [
                                                ['Play time', playTime(st.play_time)],
                                                ['Player kills', fmt(st.player_kills)],
                                                ['Deaths', fmt(st.deaths)],
                                                ['K/D', st.deaths ? (st.player_kills / st.deaths).toFixed(2) : st.player_kills.toFixed(2)],
                                                ['Mob kills', fmt(st.mob_kills)],
                                                ['Jumps', fmt(st.jumps)],
                                                ['Damage dealt', st.damage_dealt.toLocaleString()],
                                                ['Damage taken', st.damage_taken.toLocaleString()],
                                            ] as [string, string][]
                                        ).map(([label, value]) => (
                                            <div key={label}>
                                                <small>{label}</small>
                                                <b>{value}</b>
                                            </div>
                                        ))}
                                    </div>

                                    {st.travel.length > 0 && (
                                        <div className={'pm-list-block'}>
                                            <div className={'pm-list-head'}>
                                                <span>Distance travelled</span>
                                                <b>
                                                    {fmt(travelTotal)} <small>blocks</small>
                                                </b>
                                            </div>
                                            {(allTravel ? st.travel : st.travel.slice(0, 6)).map((t) => (
                                                <div key={t.label} className={'pm-list-row'}>
                                                    <span>{t.label}</span>
                                                    <span className={'pm-list-bar'}>
                                                        <span style={{ width: `${(t.blocks / (st.travel[0]?.blocks || 1)) * 100}%` }} />
                                                    </span>
                                                    <b>{fmt(t.blocks)}</b>
                                                </div>
                                            ))}
                                            {st.travel.length > 6 && (
                                                <button type={'button'} className={'nx-link-btn'} onClick={() => setAllTravel((v) => !v)}>
                                                    {allTravel ? 'Show less' : `Show all ${st.travel.length}`}
                                                </button>
                                            )}
                                        </div>
                                    )}

                                    {(
                                        [
                                            ['Blocks mined', st.mined],
                                            ['Mobs killed', st.killed],
                                            ['Items crafted', st.crafted],
                                        ] as [string, PlayerStats['mined']][]
                                    )
                                        .filter(([, v]) => v.total > 0)
                                        .map(([label, v]) => (
                                            <div key={label} className={'pm-list-block'}>
                                                <div className={'pm-list-head'}>
                                                    <span>{label}</span>
                                                    <b>{fmt(v.total)}</b>
                                                </div>
                                                <div className={'pm-chips'}>
                                                    {v.top.map((t) => (
                                                        <span key={t.id} className={'pm-chip'} title={itemName(t.id)}>
                                                            <ItemSlot item={{ id: t.id, count: 1, name: '', enchantments: [], damage: 0 }} />
                                                            <span>{itemName(t.id)}</span>
                                                            <b>{fmt(t.count)}</b>
                                                        </span>
                                                    ))}
                                                </div>
                                            </div>
                                        ))}
                                </>
                            )}
                        </section>
                    </>
                )}
            </div>

            <aside className={'pm-side'}>
                {canIps && (player.uuid || player.name) && (
                    <ConnectionCard id={id} player={player} canAct={canAct} canInstall={canBridge} bridge={bridge} act={act} busy={busy} onSelect={onSelect} />
                )}
                {canAct && player.name && (
                    <section className={'pm-card'}>
                        <h3>Control</h3>
                        <label className={'pm-field'}>
                            <span>Game mode</span>
                            <select
                                className={'prop-input'}
                                value={data?.gamemode ?? 'survival'}
                                disabled={busy || !online}
                                title={offlineHint}
                                onChange={(e) => act('gamemode', player, { value: e.target.value })}
                            >
                                {['survival', 'creative', 'adventure', 'spectator'].map((m) => (
                                    <option key={m} value={m}>
                                        {m[0].toUpperCase() + m.slice(1)}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label className={'pm-field'}>
                            <span>Experience levels</span>
                            <input className={'prop-input is-number'} type={'number'} min={0} max={24791} value={xp} onChange={(e) => setXp(e.target.value)} />
                        </label>
                        <div className={'pm-xp-btns'}>
                            <button type={'button'} className={'nx-btn nx-btn-sm'} disabled={busy || !online || !xp} title={offlineHint} onClick={() => act('xp-add', player, { value: -Math.abs(Number(xp) || 0) })}>
                                −{xp || 0}
                            </button>
                            <button type={'button'} className={'nx-btn nx-btn-sm nx-btn-primary'} disabled={busy || !online || xp === ''} title={offlineHint} onClick={() => act('xp-set', player, { value: Number(xp) || 0 })}>
                                Set
                            </button>
                            <button type={'button'} className={'nx-btn nx-btn-sm'} disabled={busy || !online || !xp} title={offlineHint} onClick={() => act('xp-add', player, { value: Math.abs(Number(xp) || 0) })}>
                                +{xp || 0}
                            </button>
                        </div>
                        <div className={'pm-quick'}>
                            <button type={'button'} data-tone={'ok'} disabled={busy || !online} title={offlineHint} onClick={() => act('heal', player)}>
                                <Fa icon={'heart'} /> Heal
                            </button>
                            <button type={'button'} data-tone={'bad'} disabled={busy || !online} title={offlineHint} onClick={() => void askConfirm({ title: `Kill ${player.name}?`, text: 'The player dies and drops their items (unless keepInventory is on).', tone: 'danger', icon: 'skull', confirm: 'Kill' }).then((ok) => { if (ok) void act('kill', player); })}>
                                <Fa icon={'skull'} /> Kill
                            </button>
                            <button type={'button'} data-tone={'ok'} disabled={busy || !online} title={offlineHint} onClick={() => act('feed', player)}>
                                <Fa icon={'drumstick-bite'} /> Feed
                            </button>
                            <button type={'button'} data-tone={'bad'} disabled={busy || !online} title={offlineHint} onClick={() => act('starve', player)}>
                                <Fa icon={'utensils'} /> Starve
                            </button>
                        </div>
                        <div className={'pm-toggles'}>
                            <div>
                                <Fa icon={'crown'} /> <span>Operator</span>
                                <Switch on={player.op > 0} disabled={busy} label={'Operator'} onClick={() => act(player.op > 0 ? 'deop' : 'op', player)} />
                            </div>
                            <div>
                                <Fa icon={'list-check'} /> <span>Whitelisted</span>
                                <Switch on={player.whitelisted} disabled={busy} label={'Whitelisted'} onClick={() => act(player.whitelisted ? 'whitelist-remove' : 'whitelist-add', player)} />
                            </div>
                            <div>
                                <Fa icon={'ban'} /> <span>Banned</span>
                                <Switch
                                    on={Boolean(player.banned)}
                                    disabled={busy}
                                    label={'Banned'}
                                    onClick={() => {
                                        if (player.banned) return void act('pardon', player);
                                        void askText({ title: `Ban ${player.name}?`, text: 'The player is kicked and cannot join again until pardoned.', label: 'Reason', placeholder: 'Griefing, cheating…', optional: true, maxLength: 200, tone: 'danger', icon: 'ban', confirm: 'Ban' }).then(
                                            (r) => {
                                                if (r !== null) void act('ban', player, { reason: r });
                                            },
                                        );
                                    }}
                                />
                            </div>
                        </div>
                        <div className={'pm-more'}>
                            <button type={'button'} className={'nx-btn nx-btn-sm'} disabled={busy || !online} title={offlineHint} onClick={() => void askText({ title: `Message ${player.name}`, text: 'Sent privately in chat (/tell).', label: 'Message', placeholder: 'Hey!', maxLength: 256, icon: 'comment', confirm: 'Send' }).then((r) => { if (r) void act('message', player, { value: r }); })}>
                                <Fa icon={'comment'} /> Message
                            </button>
                            <button type={'button'} className={'nx-btn nx-btn-sm'} disabled={busy || !online} title={offlineHint} onClick={() => void askText({ title: `Kick ${player.name}?`, text: 'The player is disconnected and can join again.', label: 'Reason', placeholder: 'Shown on their screen', optional: true, maxLength: 200, tone: 'warn', icon: 'door-open', confirm: 'Kick' }).then((r) => { if (r !== null) void act('kick', player, { reason: r }); })}>
                                <Fa icon={'door-open'} /> Kick
                            </button>
                            <button type={'button'} className={'nx-btn nx-btn-sm'} disabled={busy || !online} title={offlineHint} onClick={() => void askConfirm({ title: `Clear the inventory of ${player.name}?`, text: 'Every item is removed. This cannot be undone.', tone: 'danger', icon: 'broom', confirm: 'Clear inventory' }).then((ok) => { if (ok) void act('clear', player); })}>
                                <Fa icon={'broom'} /> Clear inventory
                            </button>
                        </div>
                        {!online && <p className={'pm-note'}>Most actions need the player to be online. Operator, whitelist and ban work any time.</p>}
                    </section>
                )}

                {canAct && player.name && data && (
                    <section className={'pm-card'}>
                        <h3 className={'pm-small-title'}>Current position</h3>
                        <div className={'pm-xyz'}>
                            {(['x', 'y', 'z'] as const).map((k) => (
                                <label key={k}>
                                    <span>{k.toUpperCase()}</span>
                                    <input className={'prop-input'} type={'number'} step={'any'} value={pos[k]} onChange={(e) => setPos((p) => ({ ...p, [k]: e.target.value }))} />
                                </label>
                            ))}
                        </div>
                        <label className={'pm-field'}>
                            <span>Dimension</span>
                            <select className={'prop-input'} value={pos.dim} onChange={(e) => setPos((p) => ({ ...p, dim: e.target.value }))}>
                                {!['minecraft:overworld', 'minecraft:the_nether', 'minecraft:the_end'].includes(pos.dim) && <option value={pos.dim}>{pos.dim}</option>}
                                <option value={'minecraft:overworld'}>Overworld</option>
                                <option value={'minecraft:the_nether'}>The Nether</option>
                                <option value={'minecraft:the_end'}>The End</option>
                            </select>
                        </label>
                        <button
                            type={'button'}
                            className={'nx-btn nx-btn-primary pm-wide'}
                            disabled={busy || !online || pos.x === '' || pos.y === '' || pos.z === ''}
                            title={offlineHint}
                            onClick={() => tp([Number(pos.x), Number(pos.y), Number(pos.z)], pos.dim)}
                        >
                            <Fa icon={'location-dot'} /> Teleport
                        </button>
                        {(data.respawn || data.last_death) && (
                            <div className={'pm-points'}>
                                {(
                                    [
                                        ['Respawn point', data.respawn],
                                        ['Last death', data.last_death],
                                    ] as [string, PlayerDetails['respawn']][]
                                )
                                    .filter(([, p]) => p)
                                    .map(([label, p]) => (
                                        <div key={label}>
                                            <small>{label}</small>
                                            <code>{p!.pos.join(', ')}</code>
                                            <em>{dimName(p!.dimension)}</em>
                                            <button type={'button'} className={'nx-btn nx-btn-sm'} disabled={busy || !online} title={offlineHint} onClick={() => tp(p!.pos, p!.dimension)}>
                                                Teleport here
                                            </button>
                                        </div>
                                    ))}
                            </div>
                        )}
                    </section>
                )}

                {canAct && player.uuid && player.has_data && (
                    <section className={'pm-card pm-danger'}>
                        <h3>Danger zone</h3>
                        <p>Deletes their inventory, ender chest, position, experience, statistics and advancements. They keep their op, ban and whitelist status and start as a new player.</p>
                        <button type={'button'} className={'nx-btn pm-wide pm-danger-btn'} disabled={deleting || online} title={online ? 'Kick the player first' : undefined} onClick={remove}>
                            {deleting ? <Fa icon={'circle-notch'} className={'fa-spin'} /> : <Fa icon={'trash-can'} />} Delete player data
                        </button>
                        {online && <p className={'pm-note'}>The player is online – kick them first, or the game writes the data back.</p>}
                    </section>
                )}
            </aside>
        </div>
    );
}

/* ---------------------------------------------------------------- page */

export default function PlayersPage({ id }: { id: string }) {
    useLang();
    const queryClient = useQueryClient();
    const { data: server } = useServerDetails(id);
    const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
        queryKey: ['nexora', 'mc-players', id],
        queryFn: () => getPlayers(id),
        refetchInterval: 20_000,
        retry: 0,
    });
    const [filter, setFilter] = useState<Filter>('all');
    const [q, setQ] = useState('');
    const [selected, setSelected] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const players = data?.players ?? [];
    const canAct = Boolean(data?.can.actions);
    const keyOf = (p: McPlayer) => p.uuid || `name:${p.name}`;
    const current = players.find((p) => keyOf(p) === selected) ?? null;

    const counts = useMemo(
        () => ({
            all: players.length,
            online: players.filter((p) => p.online).length,
            ops: players.filter((p) => p.op > 0).length,
            banned: players.filter((p) => p.banned).length,
            whitelist: players.filter((p) => p.whitelisted).length,
            ipbans: data?.ip_bans.length ?? 0,
        }),
        [players, data?.ip_bans.length]
    );

    const list = useMemo(() => {
        const needle = q.trim().toLowerCase();
        return players.filter((p) => {
            if (filter === 'online' && !p.online) return false;
            if (filter === 'ops' && !(p.op > 0)) return false;
            if (filter === 'banned' && !p.banned) return false;
            if (filter === 'whitelist' && !p.whitelisted) return false;
            return !needle || p.name.toLowerCase().includes(needle) || p.uuid.includes(needle);
        });
    }, [players, filter, q]);

    const act = (action: string, player?: McPlayer, extra: Record<string, string | number> = {}) => {
        setBusy(true);
        return playerAction(id, { action, player: player?.name, ...extra })
            .then((r) => {
                toast.success(`Sent: /${r.sent}`);
                setTimeout(() => {
                    queryClient.invalidateQueries({ queryKey: ['nexora', 'mc-players', id] });
                    if (player?.uuid) queryClient.invalidateQueries({ queryKey: ['nexora', 'mc-player', id, player.uuid] });
                }, 1500);
            })
            .catch((e) => {
                toast.error(errorText(e));
            })
            .finally(() => setBusy(false));
    };

    /**
     * 1.62.0: the whitelist only changes when the user asks for it. Turning it on is confirmed first (only
     * whitelisted players can join after that), and the switch shows the new state right away.
     */
    const toggleWhitelist = async (on: boolean) => {
        if (on) {
            const ok = await askConfirm({
                title: 'Turn the whitelist on?',
                text: 'Only players on the whitelist can join the server after this. Players who are not on it can not connect.',
                icon: 'list-check',
                confirm: 'Turn on',
            });
            if (!ok) return;
        }
        setBusy(true);
        try {
            const r = (await playerAction(id, { action: on ? 'whitelist-on' : 'whitelist-off' })) as { sent: string; live?: boolean };
            queryClient.setQueryData(['nexora', 'mc-players', id], (old: unknown) => (old && typeof old === 'object' ? { ...(old as object), whitelist_enabled: on } : old));
            toast.success((on ? 'Whitelist is on.' : 'Whitelist is off.') + (r.live === false ? ' Saved in server.properties, the server uses it when it starts.' : ''));
            setTimeout(() => queryClient.invalidateQueries({ queryKey: ['nexora', 'mc-players', id] }), 1500);
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setBusy(false);
        }
    };

    const ping = data?.server;
    const filters: [Filter, string][] = [
        ['all', 'All'],
        ['online', 'Online'],
        ['ops', 'OP'],
        ['banned', 'Banned'],
        ['whitelist', 'Whitelist'],
        ['ipbans', 'IP bans'],
    ];

    let main: ReactNode;
    if (filter === 'ipbans') {
        main = (
            <div className={'pm-card'}>
                <h3>Banned IP addresses</h3>
                {(data?.ip_bans ?? []).length === 0 && <p className={'pm-note'}>No banned IP addresses.</p>}
                {(data?.ip_bans ?? []).map((b) => (
                    <div key={b.ip} className={'pm-ipban'}>
                        <Fa icon={'ban'} />
                        <div>
                            <code>{b.ip}</code>
                            <small>{[b.reason, b.created && `since ${ago(b.created)}`].filter(Boolean).join(' · ')}</small>
                        </div>
                        {canAct && (
                            <button type={'button'} className={'nx-btn nx-btn-sm'} disabled={busy} onClick={() => void act('pardon-ip', undefined, { ip: b.ip })}>
                                <Fa icon={'lock-open'} /> Unban
                            </button>
                        )}
                    </div>
                ))}
            </div>
        );
    } else if (current) {
        main = (
            <PlayerView
                key={keyOf(current)}
                id={id}
                player={current}
                canAct={canAct}
                act={act}
                busy={busy}
                onBack={() => setSelected(null)}
                hasMap={Boolean(server?.map)}
                canIps={Boolean(data?.can.ips)}
                canChunks={Boolean(data?.can.chunks)}
                canBridge={Boolean(data?.can.bridge)}
                bridge={data?.bridge}
                onSelect={(k) => {
                    const hit = players.find((p) => p.uuid === k || keyOf(p) === k || `name:${p.name.toLowerCase()}` === k);
                    if (hit) setSelected(keyOf(hit));
                }}
            />
        );
    } else {
        main = (
            <div className={'pm-card pm-empty'}>
                <Fa icon={'user'} />
                <strong>Nobody selected</strong>
                <small>Pick somebody from the list to see what they are carrying and what they have done.</small>
            </div>
        );
    }

    return (
        <div className={'nx-page mc-page pm'} data-selected={current || filter === 'ipbans' ? '' : undefined}>
            <div className={'pm-top'}>
                <div className={'pm-top-stat'}>
                    <span data-tone={ping ? 'ok' : 'bad'}>
                        <Fa icon={'user-group'} />
                    </span>
                    <div>
                        <small>Players online</small>
                        <b>{ping ? `${ping.online} / ${ping.max}` : isLoading ? '…' : 'Server offline'}</b>
                    </div>
                </div>
                <div className={'pm-top-stat'}>
                    <span>
                        <Fa icon={'signal'} />
                    </span>
                    <div>
                        <small>Version</small>
                        <b>{ping?.version || '—'}</b>
                    </div>
                </div>
                <div className={'pm-top-stat'}>
                    <span data-tone={data?.whitelist_enabled ? 'ok' : undefined}>
                        <Fa icon={'list-check'} />
                    </span>
                    <div>
                        <small>Whitelist</small>
                        <b>{data ? (data.whitelist_enabled ? 'On' : 'Off') : '…'}</b>
                    </div>
                    {canAct && data && (
                        <Switch on={data.whitelist_enabled} disabled={busy} label={'Whitelist'} onClick={() => void toggleWhitelist(!data.whitelist_enabled)} />
                    )}
                </div>
                {ping?.motd && (
                    <div className={'pm-top-motd'}>
                        <McText text={ping.motd} />
                    </div>
                )}
                <div className={'pm-top-actions'}>
                    {canAct && (
                        <>
                            <button type={'button'} className={'nx-btn nx-btn-sm'} disabled={busy} onClick={() => void askText({ title: 'Whitelist a player', text: 'They can join while the whitelist is on.', label: 'Player name', placeholder: 'Notch', maxLength: 16, icon: 'user-plus', confirm: 'Add to whitelist' }).then((n) => { if (n) void act('whitelist-add', { name: n } as McPlayer); })}>
                                <Fa icon={'user-plus'} /> Whitelist player
                            </button>
                            <button type={'button'} className={'nx-btn nx-btn-sm'} disabled={busy} onClick={() => void askText({ title: 'Broadcast', text: 'Every online player sees this in chat.', label: 'Message', placeholder: 'Server restarts in 5 minutes!', multiline: true, maxLength: 256, icon: 'bullhorn', confirm: 'Broadcast' }).then((m) => { if (m) void act('say', undefined, { value: m }); })}>
                                <Fa icon={'bullhorn'} /> Broadcast
                            </button>
                        </>
                    )}
                    <button type={'button'} className={'nx-icon-btn'} onClick={() => refetch()} title={'Refresh'}>
                        <Fa icon={'arrows-rotate'} className={isFetching ? 'fa-spin' : undefined} />
                    </button>
                </div>
            </div>

            <div className={'pm-layout'}>
                <aside className={'pm-list'}>
                    <label className={'nx-search'}>
                        <Fa icon={'magnifying-glass'} />
                        <input type={'search'} placeholder={'Search players'} value={q} onChange={(e) => setQ(e.target.value)} />
                    </label>
                    <div className={'pm-filters'}>
                        {filters.map(([k, label]) => (
                            <button key={k} type={'button'} data-active={filter === k || undefined} onClick={() => setFilter(k)}>
                                {label}
                                {counts[k] > 0 && <span>{counts[k]}</span>}
                            </button>
                        ))}
                    </div>
                    {data?.can.ips && <BridgeNote id={id} bridge={data.bridge} canInstall={Boolean(data.can.bridge)} compact />}
                    <div className={'pm-rows'}>
                        {isError && <p className={'pm-note'}>{errorText(error)}</p>}
                        {isLoading &&
                            [0, 1, 2, 3, 4].map((i) => (
                                <div key={i} className={'pm-row is-skeleton'}>
                                    <span className={'mc-head is-empty'} style={{ width: 32, height: 32 }} />
                                    <span className={'nx-skel'} />
                                </div>
                            ))}
                        {data && filter !== 'ipbans' && list.length === 0 && <p className={'pm-note'}>{players.length ? 'No players match.' : 'No players have joined yet.'}</p>}
                        {filter !== 'ipbans' &&
                            list.map((p) => (
                                <button key={keyOf(p)} type={'button'} className={'pm-row'} data-active={selected === keyOf(p) || undefined} onClick={() => setSelected(keyOf(p))}>
                                    <span className={'pm-row-head'}>
                                        <Head player={p} size={32} />
                                        {p.online && <i className={'mc-online-dot'} />}
                                    </span>
                                    <span className={'pm-row-text'}>
                                        <strong>
                                            {p.name || 'Unknown player'}
                                            {p.client && <ClientBadge client={p.client} compact />}
                                        </strong>
                                        <small>{p.has_data ? (p.online ? 'Playing now' : p.uuid.slice(0, 8) + (p.last_played ? ` · ${ago(p.last_played)}` : '')) : 'No saved data'}</small>
                                        {p.ip && <small className={'pm-row-ip'}>{p.ip}</small>}
                                    </span>
                                    <span className={'pm-row-flags'}>
                                        {p.op > 0 && <Fa icon={'crown'} title={'Operator'} />}
                                        {p.banned && <Fa icon={'ban'} title={'Banned'} />}
                                    </span>
                                </button>
                            ))}
                    </div>
                </aside>
                <main className={'pm-main'}>{main}</main>
            </div>

            <p className={'pm-foot'}>
                Read from the server's own files, which are written when the world saves, so a player who is online right now may show what they had a few minutes ago. Actions are console commands, so the server has to be running for them to land.
            </p>
        </div>
    );
}
