/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:4f6b049101
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { useCopy } from '@/nexora/clipboard';
import { getNexoraConfig } from '@/nexora/config';
import { askConfirm } from '@/nexora/dialog';
import type { McBridge, McChunk, McChunkMap, McClient, McPlayer } from '@/nexora/minecraft/api';
import { getChunks, getConnection, installBridge } from '@/nexora/minecraft/api';

/*
 * 1.8.31 Players Manager:
 *   ConnectionCard  IP addresses (logs + Nexora Bridge), other accounts on the same address, the client
 *                   (Lunar, Badlion, Feather, LabyMod, Forge, Fabric, Bedrock...), version and ping
 *   ChunkMap        top-down map of the chunks around the player, read from the region files: other players,
 *                   bed / respawn point, last death, chunks with player time and likely bases
 */

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');
const when = (unix: number) => {
    if (!unix) return '—';
    const s = Math.max(0, Date.now() / 1000 - unix);
    if (s < 90) return 'just now';
    if (s < 3600) return `${Math.round(s / 60)} min ago`;
    if (s < 86400) return `${Math.round(s / 3600)} h ago`;
    if (s < 86400 * 30) return `${Math.round(s / 86400)} days ago`;
    return new Date(unix * 1000).toLocaleDateString();
};
const playTime = (seconds: number) => (seconds < 60 ? `${seconds}s` : seconds < 3600 ? `${Math.round(seconds / 60)} min` : `${(seconds / 3600).toFixed(1)} h`);
const label = (id: string) => id.replace(/_/g, ' ');

/** A client name as a small badge (text, no made-up logos). */
export function ClientBadge({ client, compact }: { client?: McClient | null; compact?: boolean }) {
    if (!client || client.key === 'unknown') return null;
    return (
        <span className={'pm-client'} data-client={client.key} title={client.detail ? `${client.name} · ${client.detail}` : client.name}>
            {client.key === 'bedrock' ? <Fa icon={'mobile-screen'} /> : <Fa icon={'display'} />}
            {compact ? client.name.replace(/ Client$/, '') : client.name}
        </span>
    );
}

/* ------------------------------------------------------------------ Nexora Bridge */

export function BridgeNote({ id, bridge, canInstall, compact }: { id: string; bridge?: McBridge; canInstall: boolean; compact?: boolean }) {
    const queryClient = useQueryClient();
    const install = useMutation({
        mutationFn: () => installBridge(id),
        onSuccess: () => {
            toast.success('Nexora Bridge was put into plugins/. Restart the server to load it.');
            void queryClient.invalidateQueries({ queryKey: ['nexora', 'mc-players', id] });
        },
        onError: (e) => toast.error(errorText(e)),
    });
    if (!bridge || bridge.running || !bridge.possible) return null;
    if (bridge.installed) {
        return (
            <p className={'pm-bridge'} data-compact={compact || undefined}>
                <Fa icon={'plug-circle-exclamation'} />
                <span>
                    <b>Nexora Bridge is installed but not running.</b> Restart the server (it is loaded on start).
                </span>
            </p>
        );
    }
    return (
        <p className={'pm-bridge'} data-compact={compact || undefined}>
            <Fa icon={'plug'} />
            <span>
                <b>Live positions and the client of each player</b> need the free Nexora Bridge plugin (Spigot, Paper, Purpur). It only writes two files in its own
                folder.
            </span>
            {canInstall && (
                <button
                    type={'button'}
                    className={'nx-btn nx-btn-sm'}
                    disabled={install.isPending}
                    onClick={() =>
                        void askConfirm({
                            title: 'Install Nexora Bridge?',
                            text: 'NexoraBridge.jar is put into the plugins folder. It is loaded the next time the server starts.',
                            icon: 'plug',
                            confirm: 'Install',
                        }).then((ok) => {
                            if (ok) install.mutate();
                        })
                    }
                >
                    <Fa icon={install.isPending ? 'circle-notch' : 'download'} className={install.isPending ? 'fa-spin' : undefined} /> Install
                </button>
            )}
        </p>
    );
}

/* ------------------------------------------------------------------ connection */

export function ConnectionCard({
    id,
    player,
    canAct,
    canInstall,
    bridge,
    act,
    busy,
    onSelect,
}: {
    id: string;
    player: McPlayer;
    canAct: boolean;
    canInstall: boolean;
    bridge?: McBridge;
    act: (action: string, player?: McPlayer, extra?: Record<string, string | number>) => Promise<void>;
    busy: boolean;
    onSelect: (key: string) => void;
}) {
    const key = player.uuid || `name:${player.name.toLowerCase()}`;
    const { data, isLoading, isError, error } = useQuery({
        queryKey: ['nexora', 'mc-conn', id, key],
        queryFn: () => getConnection(id, key),
        refetchInterval: player.online ? 15_000 : false,
        retry: 0,
    });
    const [hidden, setHidden] = useState(() => {
        try {
            return window.localStorage.getItem('nx-pm-hide-ip') === '1';
        } catch {
            return false;
        }
    });
    const { copied, copy } = useCopy();
    const toggleHidden = () => {
        setHidden((h) => {
            try {
                window.localStorage.setItem('nx-pm-hide-ip', h ? '0' : '1');
            } catch {
                /* private mode */
            }
            return !h;
        });
    };
    const ip = (v: string) => (hidden ? v.replace(/[0-9a-f]/gi, '•') : v);
    const current = data?.ips[0];

    return (
        <section className={'pm-card pm-conn'}>
            <h3>
                Connection
                <button type={'button'} className={'nx-icon-btn'} onClick={toggleHidden} title={hidden ? 'Show IP addresses' : 'Hide IP addresses (for streaming)'}>
                    <Fa icon={hidden ? 'eye' : 'eye-slash'} />
                </button>
            </h3>
            {isLoading && <span className={'nx-skel'} />}
            {isError && <p className={'pm-note'}>{errorText(error)}</p>}
            {data && (
                <>
                    <div className={'pm-conn-facts'}>
                        <span>
                            <small>Client</small>
                            <b>{data.client ? <ClientBadge client={data.client} /> : player.online ? 'Unknown' : '—'}</b>
                            {data.client?.detail && <em>{data.client.detail}</em>}
                        </span>
                        <span>
                            <small>Version</small>
                            <b>{data.version || '—'}</b>
                        </span>
                        <span>
                            <small>Ping</small>
                            <b>{data.ping != null && data.ping >= 0 ? `${data.ping} ms` : '—'}</b>
                        </span>
                        {data.joined && (
                            <span>
                                <small>Online since</small>
                                <b>{when(data.joined)}</b>
                            </span>
                        )}
                    </div>

                    {current ? (
                        <div className={'pm-conn-ip'}>
                            <Fa icon={'network-wired'} />
                            <div>
                                <small>{player.online && data.live ? 'IP address now' : 'Last IP address'}</small>
                                <code>{ip(current.ip)}</code>
                                {current.proxy && <em>Local address: the server is behind a proxy (BungeeCord / Velocity) without IP forwarding.</em>}
                            </div>
                            <button type={'button'} className={'nx-icon-btn'} onClick={() => copy('ip', current.ip)} title={'Copy'}>
                                <Fa icon={copied === 'ip' ? 'check' : 'copy'} />
                            </button>
                            {canAct && !current.proxy && (
                                <button
                                    type={'button'}
                                    className={'nx-icon-btn'}
                                    data-tone={'bad'}
                                    disabled={busy}
                                    title={'Ban this IP address'}
                                    onClick={() =>
                                        void askConfirm({
                                            title: `Ban ${current.ip}?`,
                                            text: 'Nobody can join from this address any more, also with other accounts.',
                                            tone: 'danger',
                                            icon: 'ban',
                                            confirm: 'Ban IP',
                                        }).then((ok) => {
                                            if (ok) void act('ban-ip', undefined, { ip: current.ip });
                                        })
                                    }
                                >
                                    <Fa icon={'ban'} />
                                </button>
                            )}
                        </div>
                    ) : (
                        <p className={'pm-note'}>No login of this player was found in the server logs.</p>
                    )}

                    {data.ips.length > 1 && (
                        <div className={'pm-conn-list'}>
                            <small>All addresses ({data.ips.length})</small>
                            {data.ips.map((i) => (
                                <div key={i.ip}>
                                    <code>{ip(i.ip)}</code>
                                    <span>{i.joins > 0 ? `${i.joins}× · ` : ''}{when(i.last)}</span>
                                </div>
                            ))}
                        </div>
                    )}

                    {data.alts.length > 0 && (
                        <div className={'pm-conn-list'}>
                            <small>Same IP address as</small>
                            {data.alts.map((a) => (
                                <button key={a.key} type={'button'} onClick={() => onSelect(a.uuid || a.key)} title={a.shared.map(ip).join(', ')}>
                                    {a.uuid && getNexoraConfig().addons?.playerHeads !== false ? (
                                        <img src={`https://mc-heads.net/avatar/${a.uuid}/40`} alt={''} width={20} height={20} loading={'lazy'} />
                                    ) : (
                                        <Fa icon={'user'} />
                                    )}
                                    <b>{a.name || 'Unknown'}</b>
                                    <span>{when(a.last)}</span>
                                </button>
                            ))}
                        </div>
                    )}

                    {data.channels.length > 0 && (
                        <details className={'pm-conn-channels'}>
                            <summary>
                                Brand <code>{data.brand || '—'}</code> · {data.channels.length} channels
                            </summary>
                            <div>
                                {data.channels.map((c) => (
                                    <code key={c}>{c}</code>
                                ))}
                            </div>
                        </details>
                    )}
                    <BridgeNote id={id} bridge={bridge} canInstall={canInstall} compact />
                </>
            )}
        </section>
    );
}

/* ------------------------------------------------------------------ chunk map */

const SCALE = 4; // canvas pixels per block
const DIMS: [string, string][] = [
    ['minecraft:overworld', 'Overworld'],
    ['minecraft:the_nether', 'Nether'],
    ['minecraft:the_end', 'End'],
];

export function ChunkMap({
    id,
    player,
    canAct,
    busy,
    act,
}: {
    id: string;
    player: McPlayer;
    canAct: boolean;
    busy: boolean;
    act: (action: string, player?: McPlayer, extra?: Record<string, string | number>) => Promise<void>;
}) {
    const [radius, setRadius] = useState(5);
    const [view, setView] = useState<{ x?: number; z?: number; dimension?: string }>({});
    const [picked, setPicked] = useState<McChunk | null>(null);
    const [hover, setHover] = useState<{ chunk: McChunk; bx: number; bz: number; left: number; top: number } | null>(null);
    const canvas = useRef<HTMLCanvasElement>(null);
    const live = Boolean(player.live);

    const { data, isLoading, isError, error, isFetching, refetch } = useQuery({
        queryKey: ['nexora', 'mc-chunks', id, player.uuid, radius, view.x, view.z, view.dimension],
        queryFn: () => getChunks(id, player.uuid, { radius, ...view }),
        enabled: Boolean(player.uuid),
        refetchInterval: live && view.x === undefined ? 15_000 : false,
        retry: 0,
        staleTime: 10_000,
    });

    const size = (radius * 2 + 1) * 16;
    const origin = useMemo(() => (data ? { x: (data.center.x - data.radius) * 16, z: (data.center.z - data.radius) * 16 } : { x: 0, z: 0 }), [data]);

    useEffect(() => {
        const el = canvas.current;
        if (!el || !data) return;
        const n = (data.radius * 2 + 1) * 16;
        el.width = n * SCALE;
        el.height = n * SCALE;
        const ctx = el.getContext('2d');
        if (!ctx) return;
        // terrain at 1 px per block, scaled up without smoothing
        const img = ctx.createImageData(n, n);
        img.data.fill(0);
        for (const c of data.chunks) {
            const ox = (c.x - (data.center.x - data.radius)) * 16;
            const oz = (c.z - (data.center.z - data.radius)) * 16;
            const bytes = c.c ? atob(c.c) : '';
            for (let i = 0; i < 256; i++) {
                const px = ox + (i & 15);
                const pz = oz + (i >> 4);
                const o = (pz * n + px) * 4;
                if (bytes) {
                    img.data[o] = bytes.charCodeAt(i * 3);
                    img.data[o + 1] = bytes.charCodeAt(i * 3 + 1);
                    img.data[o + 2] = bytes.charCodeAt(i * 3 + 2);
                    img.data[o + 3] = 255;
                } else {
                    const dark = ((px >> 2) + (pz >> 2)) % 2 === 0;
                    img.data[o] = img.data[o + 1] = img.data[o + 2] = dark ? 26 : 32;
                    img.data[o + 3] = 255;
                }
            }
        }
        const off = document.createElement('canvas');
        off.width = n;
        off.height = n;
        off.getContext('2d')?.putImageData(img, 0, 0);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(off, 0, 0, n * SCALE, n * SCALE);

        // chunk grid, player time and builds
        const S = 16 * SCALE;
        for (const c of data.chunks) {
            const x = (c.x - (data.center.x - data.radius)) * S;
            const z = (c.z - (data.center.z - data.radius)) * S;
            if ((c.i ?? 0) >= 60) {
                ctx.fillStyle = `rgba(255, 196, 0, ${Math.min(0.28, 0.06 + Math.log10((c.i ?? 0) / 60) * 0.08)})`;
                ctx.fillRect(x, z, S, S);
            }
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
            ctx.lineWidth = 1;
            ctx.strokeRect(x + 0.5, z + 0.5, S - 1, S - 1);
        }
        for (const b of data.builds) {
            const x = (b.x - (data.center.x - data.radius)) * S;
            const z = (b.z - (data.center.z - data.radius)) * S;
            ctx.strokeStyle = b.kind === 'base' ? '#f43f5e' : 'rgba(255,255,255,0.75)';
            ctx.lineWidth = b.kind === 'base' ? 3 : 2;
            ctx.setLineDash(b.kind === 'base' ? [] : [6, 4]);
            ctx.strokeRect(x + 2, z + 2, S - 4, S - 4);
            ctx.setLineDash([]);
        }
        if (picked) {
            const x = (picked.x - (data.center.x - data.radius)) * S;
            const z = (picked.z - (data.center.z - data.radius)) * S;
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 2;
            ctx.strokeRect(x + 1, z + 1, S - 2, S - 2);
        }

        const at = (bx: number, bz: number) => [(bx - origin.x) * SCALE, (bz - origin.z) * SCALE] as const;
        const pin = (bx: number, bz: number, color: string, glyph: string) => {
            const [x, z] = at(bx, bz);
            if (x < 0 || z < 0 || x > n * SCALE || z > n * SCALE) return;
            ctx.fillStyle = color;
            ctx.strokeStyle = '#111';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(x, z, 9, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#fff';
            ctx.font = 'bold 11px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(glyph, x, z + 0.5);
        };
        if (data.respawn) pin(data.respawn.pos[0], data.respawn.pos[2], '#2563eb', 'B');
        if (data.death) pin(data.death.pos[0], data.death.pos[2], '#52525b', '✕');
        const arrow = (m: { x: number; z: number; yaw: number; name: string }, color: string, me: boolean) => {
            const [x, z] = at(m.x, m.z);
            if (x < 0 || z < 0 || x > n * SCALE || z > n * SCALE) return;
            ctx.save();
            ctx.translate(x, z);
            ctx.rotate(((m.yaw + 180) * Math.PI) / 180);
            ctx.fillStyle = color;
            ctx.strokeStyle = '#111';
            ctx.lineWidth = 2;
            ctx.beginPath();
            const r = me ? 11 : 8;
            ctx.moveTo(0, -r);
            ctx.lineTo(r * 0.75, r);
            ctx.lineTo(0, r * 0.45);
            ctx.lineTo(-r * 0.75, r);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();
            ctx.font = `${me ? 'bold ' : ''}12px system-ui, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';
            ctx.lineWidth = 3;
            ctx.strokeStyle = 'rgba(0,0,0,.75)';
            ctx.strokeText(m.name, x, z + r + 3);
            ctx.fillStyle = '#fff';
            ctx.fillText(m.name, x, z + r + 3);
        };
        data.players.forEach((m) => arrow(m, '#e4e4e7', false));
        if (data.player.dimension === data.dimension) arrow({ ...data.player, name: player.name || 'Player' }, '#22c55e', true);
    }, [data, picked, origin, player.name]);

    const chunkAt = (e: MouseEvent<HTMLCanvasElement>) => {
        if (!data || !canvas.current) return null;
        const r = canvas.current.getBoundingClientRect();
        const n = (data.radius * 2 + 1) * 16;
        const bx = origin.x + Math.floor(((e.clientX - r.left) / r.width) * n);
        const bz = origin.z + Math.floor(((e.clientY - r.top) / r.height) * n);
        const chunk = data.chunks.find((c) => c.x === bx >> 4 && c.z === bz >> 4) ?? null;
        return chunk ? { chunk, bx, bz, left: e.clientX - r.left, top: e.clientY - r.top } : null;
    };

    const tp = (bx: number, bz: number, y?: number | null) =>
        act('teleport', player, { x: bx, y: (y ?? 100) + 1, z: bz, dimension: data?.dimension ?? 'minecraft:overworld' });

    const me = data?.player;
    const offCenter = view.x !== undefined || view.dimension !== undefined;

    return (
        <section className={'pm-card pm-map'}>
            <div className={'pm-map-head'}>
                <h3>
                    Chunks around {player.name || 'the player'}
                    {me && (
                        <span className={'nx-badge' + (me.source === 'live' ? ' is-ok' : '')} title={me.source === 'live' ? 'From Nexora Bridge, every 2 seconds' : 'From the player file, saved every few minutes and when they leave'}>
                            {me.source === 'live' ? 'Live' : 'Last saved'}
                        </span>
                    )}
                </h3>
                <div className={'pm-map-tools'}>
                    <select className={'prop-input'} value={view.dimension ?? data?.dimension ?? 'minecraft:overworld'} onChange={(e) => setView({ dimension: e.target.value, x: view.x, z: view.z })} title={'Dimension'}>
                        {DIMS.map(([v, l]) => (
                            <option key={v} value={v}>
                                {l}
                            </option>
                        ))}
                    </select>
                    <select className={'prop-input'} value={radius} onChange={(e) => setRadius(Number(e.target.value))} title={'Size'}>
                        {[3, 5, 7, 8].map((r) => (
                            <option key={r} value={r}>
                                {r * 2 + 1} × {r * 2 + 1} chunks
                            </option>
                        ))}
                    </select>
                    {offCenter && (
                        <button type={'button'} className={'nx-btn nx-btn-sm'} onClick={() => setView({})} title={'Back to the player'}>
                            <Fa icon={'location-crosshairs'} /> Player
                        </button>
                    )}
                    <button type={'button'} className={'nx-icon-btn'} onClick={() => void refetch()} title={'Refresh'}>
                        <Fa icon={'arrows-rotate'} className={isFetching ? 'fa-spin' : undefined} />
                    </button>
                </div>
            </div>

            {isError && <p className={'pm-note'}>{errorText(error)}</p>}
            <div className={'pm-map-stage'} style={{ aspectRatio: '1 / 1' }} data-loading={isLoading || undefined}>
                {isLoading && (
                    <div className={'pm-map-wait'}>
                        <Fa icon={'circle-notch'} className={'fa-spin'} /> Reading the world files…
                    </div>
                )}
                <canvas
                    ref={canvas}
                    width={size * SCALE}
                    height={size * SCALE}
                    onMouseMove={(e) => setHover(chunkAt(e))}
                    onMouseLeave={() => setHover(null)}
                    onClick={(e) => setPicked(chunkAt(e)?.chunk ?? null)}
                />
                {hover && (
                    <div className={'pm-map-tip'} style={{ left: hover.left, top: hover.top }}>
                        <b>
                            {hover.bx}, {hover.bz}
                        </b>
                        <span>
                            Chunk {hover.chunk.x}, {hover.chunk.z}
                            {(hover.chunk.i ?? 0) > 0 && ` · ${playTime(hover.chunk.i ?? 0)} of player time`}
                        </span>
                        {hover.chunk.s !== 'ok' && <span>{hover.chunk.s === 'missing' ? 'Not generated yet' : hover.chunk.s === 'lz4' ? 'LZ4 compressed (not readable)' : 'Not fully generated'}</span>}
                    </div>
                )}
            </div>

            <div className={'pm-map-legend'}>
                <span>
                    <i data-k={'me'} /> {player.name || 'Player'}
                </span>
                <span>
                    <i data-k={'other'} /> Other players
                </span>
                <span>
                    <i data-k={'bed'} /> Bed / respawn
                </span>
                <span>
                    <i data-k={'death'} /> Last death
                </span>
                <span>
                    <i data-k={'base'} /> Player build
                </span>
                <span>
                    <i data-k={'structure'} /> Structure?
                </span>
                <span>
                    <i data-k={'time'} /> Player time
                </span>
            </div>

            {picked && data && (
                <div className={'pm-map-pick'}>
                    <div>
                        <b>
                            Chunk {picked.x}, {picked.z}
                        </b>
                        <small>
                            Blocks {picked.x * 16} … {picked.x * 16 + 15}, {picked.z * 16} … {picked.z * 16 + 15}
                            {picked.y != null && ` · ground at y ${picked.y}`} · {playTime(picked.i ?? 0)} of player time
                        </small>
                        {picked.t && Object.keys(picked.t).length > 0 && (
                            <div className={'pm-chips'}>
                                {Object.entries(picked.t).map(([k, v]) => (
                                    <span key={k}>
                                        {label(k)}
                                        {v > 1 ? ` ×${v}` : ''}
                                    </span>
                                ))}
                            </div>
                        )}
                    </div>
                    <div className={'pm-map-pick-actions'}>
                        <button type={'button'} className={'nx-btn nx-btn-sm'} onClick={() => setView({ x: picked.x * 16 + 8, z: picked.z * 16 + 8, dimension: view.dimension })}>
                            <Fa icon={'crosshairs'} /> Center here
                        </button>
                        {canAct && (
                            <button type={'button'} className={'nx-btn nx-btn-sm nx-btn-primary'} disabled={busy || !player.online} title={player.online ? undefined : 'The player has to be online'} onClick={() => void tp(picked.x * 16 + 8, picked.z * 16 + 8, picked.y)}>
                                <Fa icon={'person-walking-arrow-right'} /> Teleport there
                            </button>
                        )}
                    </div>
                </div>
            )}

            {data && data.builds.length > 0 && (
                <div className={'pm-builds'}>
                    <h4>Builds nearby</h4>
                    {data.builds.slice(0, 12).map((b) => (
                        <div key={`${b.x},${b.z}`} className={'pm-build'} data-kind={b.kind}>
                            <Fa icon={b.kind === 'base' ? 'house-chimney' : 'monument'} />
                            <div>
                                <b>
                                    {b.kind === 'base' ? 'Player build' : 'Structure?'} · {b.x * 16 + 8}, {b.z * 16 + 8}
                                </b>
                                <small>
                                    {b.distance} blocks away{b.minutes > 0 ? ` · ${b.minutes} min of player time` : ' · no player time'}
                                </small>
                                <div className={'pm-chips'}>
                                    {Object.entries(b.blocks)
                                        .slice(0, 6)
                                        .map(([k, v]) => (
                                            <span key={k}>
                                                {label(k)}
                                                {v > 1 ? ` ×${v}` : ''}
                                            </span>
                                        ))}
                                </div>
                            </div>
                            <button
                                type={'button'}
                                className={'nx-icon-btn'}
                                title={'Show on the map'}
                                onClick={() => setPicked(data.chunks.find((c) => c.x === b.x && c.z === b.z) ?? null)}
                            >
                                <Fa icon={'location-dot'} />
                            </button>
                        </div>
                    ))}
                </div>
            )}
            {data && data.builds.length === 0 && <p className={'pm-note'}>No builds found in these chunks.</p>}
            <p className={'pm-foot'}>
                Read from {data?.folder ?? 'the world folder'}: chunks change on the map when the world saves. "Player build" = blocks players place (chests, beds,
                furnaces…) where players spent time; "Structure?" = the same blocks without player time (villages, mineshafts).
            </p>
        </section>
    );
}

export type { McChunkMap };
