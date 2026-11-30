/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:136d253e0f
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { sendPower } from '@/nexora/dashboard/api';
import { useLang } from '@/nexora/i18n';
import { deleteIcon, getMotd, getProperties, saveProperties, uploadIcon } from '@/nexora/minecraft/api';
import MotdStudio from '@/nexora/minecraft/MotdStudio';
import { getNexoraConfig } from '@/nexora/config';
import { useServerDetails } from '@/nexora/useServer';

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

type Field =
    | { key: string; label: string; help?: string; type: 'bool'; def: string; invert?: boolean }
    | { key: string; label: string; help?: string; type: 'number'; def: string; min?: number; max?: number }
    | { key: string; label: string; help?: string; type: 'range'; def: string; min: number; max: number }
    | { key: string; label: string; help?: string; type: 'select'; def: string; options: [string, string][] }
    | { key: string; label: string; help?: string; type: 'text'; def: string; secret?: boolean };

interface Group {
    id: string;
    icon: string;
    title: string;
    text: string;
    fields: Field[];
}

const GROUPS: Group[] = [
    {
        id: 'gameplay',
        icon: 'gamepad',
        title: 'Gameplay',
        text: 'Difficulty, game mode, PvP and what spawns.',
        fields: [
            { key: 'difficulty', label: 'Difficulty', help: 'Peaceful removes hostile mobs entirely.', type: 'select', def: 'easy', options: [['peaceful', 'Peaceful'], ['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']] },
            { key: 'gamemode', label: 'Default game mode', help: 'What a player who has never joined before starts in.', type: 'select', def: 'survival', options: [['survival', 'Survival'], ['creative', 'Creative'], ['adventure', 'Adventure'], ['spectator', 'Spectator']] },
            { key: 'force-gamemode', label: 'Force game mode on join', help: 'Puts everyone back into the default mode every time they connect.', type: 'bool', def: 'false' },
            { key: 'hardcore', label: 'Hardcore', help: 'Death is permanent: players are switched to spectator and cannot respawn.', type: 'bool', def: 'false' },
            { key: 'pvp', label: 'Player versus player', help: 'Whether players can damage each other.', type: 'bool', def: 'true' },
            { key: 'allow-flight', label: 'Allow flying', help: 'Survival flight, which mods and plugins need. Leaving it off kicks anyone who flies.', type: 'bool', def: 'false' },
            { key: 'allow-nether', label: 'Allow the Nether', help: 'Turning this off closes every portal on the server.', type: 'bool', def: 'true' },
            { key: 'spawn-monsters', label: 'Spawn monsters', type: 'bool', def: 'true' },
            { key: 'spawn-animals', label: 'Spawn animals', type: 'bool', def: 'true' },
            { key: 'spawn-npcs', label: 'Spawn villagers', type: 'bool', def: 'true' },
            { key: 'enable-command-block', label: 'Command blocks', help: 'Lets operators use command blocks.', type: 'bool', def: 'false' },
            { key: 'enforce-whitelist', label: 'Kick players not on the whitelist', help: 'When the whitelist is reloaded, players who are not on it are kicked.', type: 'bool', def: 'false' },
        ],
    },
    {
        id: 'world',
        icon: 'earth-americas',
        title: 'World and performance',
        text: 'Slots, distances, the world and its seed.',
        fields: [
            { key: 'max-players', label: 'Player slots', help: 'How many players can be online at once.', type: 'number', def: '20', min: 1, max: 10000 },
            { key: 'view-distance', label: 'View distance', help: 'Chunks sent to each player. The single biggest lever on memory use.', type: 'range', def: '10', min: 3, max: 32 },
            { key: 'simulation-distance', label: 'Simulation distance', help: 'How far away mobs, crops and farms keep running.', type: 'range', def: '10', min: 3, max: 32 },
            { key: 'spawn-protection', label: 'Spawn protection', help: 'Blocks around spawn that only operators can change. 0 turns it off.', type: 'number', def: '16', min: 0, max: 1000 },
            { key: 'level-name', label: 'World folder', help: 'Changing it creates or loads another world.', type: 'text', def: 'world' },
            { key: 'level-seed', label: 'Seed', help: 'Used when a new world is generated.', type: 'text', def: '' },
            { key: 'level-type', label: 'World type', help: 'Only used when a new world is generated.', type: 'select', def: 'minecraft:normal', options: [['minecraft:normal', 'Normal'], ['minecraft:flat', 'Flat'], ['minecraft:large_biomes', 'Large biomes'], ['minecraft:amplified', 'Amplified'], ['minecraft:single_biome_surface', 'Single biome']] },
            { key: 'generate-structures', label: 'Generate structures', help: 'Villages, temples, strongholds and other structures.', type: 'bool', def: 'true' },
            { key: 'max-world-size', label: 'World border radius', help: 'In blocks, from the centre of the world.', type: 'number', def: '29999984', min: 1, max: 29999984 },
        ],
    },
    {
        id: 'network',
        icon: 'signal',
        title: 'Network and advanced',
        text: 'Server list, query, RCON and performance.',
        fields: [
            { key: 'hide-online-players', label: 'Hide player names', help: 'The server list shows the count but not who is online.', type: 'bool', def: 'false' },
            { key: 'enable-status', label: 'Show in the server list', help: 'Off: the server looks offline in the multiplayer list.', type: 'bool', def: 'true' },
            { key: 'enable-query', label: 'Query (GameSpy)', help: 'Lets server lists and websites read the player list.', type: 'bool', def: 'false' },
            { key: 'enable-rcon', label: 'RCON', help: 'Remote console access with a password.', type: 'bool', def: 'false' },
            { key: 'rcon.password', label: 'RCON password', type: 'text', def: '', secret: true },
            { key: 'network-compression-threshold', label: 'Network compression threshold', help: 'Packets larger than this are compressed. -1 turns it off.', type: 'number', def: '256', min: -1, max: 65535 },
            { key: 'entity-broadcast-range-percentage', label: 'Entity broadcast range (%)', help: 'How far away players see entities.', type: 'range', def: '100', min: 10, max: 500 },
            { key: 'sync-chunk-writes', label: 'Sync chunk writes', help: 'Safer saving, a bit slower. Paper turns this off.', type: 'bool', def: 'true' },
        ],
    },
];

const KNOWN = new Set(['motd', 'online-mode', 'white-list', ...GROUPS.flatMap((g) => g.fields.map((f) => f.key))]);


/* ------------------------------------------------------------------ page */

function Control({ field, value, onChange, locked }: { field: Field; value: string; onChange: (v: string) => void; locked?: boolean }) {
    switch (field.type) {
        case 'bool': {
            const on = field.invert ? value !== 'true' : value === 'true';
            return (
                <button
                    type={'button'}
                    className={'nx-switch'}
                    role={'switch'}
                    aria-checked={on}
                    disabled={locked}
                    onClick={() => onChange(field.invert ? (on ? 'true' : 'false') : on ? 'false' : 'true')}
                >
                    <span />
                </button>
            );
        }
        case 'select':
            return (
                <select className={'prop-input'} value={value} disabled={locked} onChange={(e) => onChange(e.target.value)}>
                    {!field.options.some(([v]) => v === value) && <option value={value}>{value}</option>}
                    {field.options.map(([v, l]) => (
                        <option key={v} value={v}>
                            {l}
                        </option>
                    ))}
                </select>
            );
        case 'range':
            return (
                <span className={'prop-range'}>
                    <input type={'range'} min={field.min} max={field.max} value={Number(value) || field.min} disabled={locked} onChange={(e) => onChange(e.target.value)} />
                    <b>{value}</b>
                </span>
            );
        case 'number':
            return <input className={'prop-input is-number'} type={'number'} min={field.min} max={field.max} value={value} disabled={locked} onChange={(e) => onChange(e.target.value)} />;
        default:
            return (
                <input
                    className={'prop-input'}
                    type={field.secret ? 'password' : 'text'}
                    value={value}
                    disabled={locked}
                    onChange={(e) => onChange(e.target.value)}
                    autoComplete={'off'}
                    spellCheck={false}
                />
            );
    }
}

function PropCard({ field, value, onChange, locked, changed }: { field: Field; value: string; onChange: (v: string) => void; locked?: boolean; changed?: boolean }) {
    const inline = field.type === 'bool';
    return (
        <div className={'pp-card' + (inline ? ' is-inline' : '') + (changed ? ' is-changed' : '')} title={field.key}>
            <div className={'pp-card-text'}>
                <strong>{field.label}</strong>
                {inline && field.help && <small>{field.help}</small>}
            </div>
            <div className={'pp-card-control'}>
                <Control field={field} value={value} onChange={onChange} locked={locked} />
            </div>
            {!inline && field.help && <small className={'pp-card-help'}>{field.help}</small>}
        </div>
    );
}

export default function PropertiesPage({ id }: { id: string }) {
    useLang();
    const queryClient = useQueryClient();
    const { data: server } = useServerDetails(id);
    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: ['nexora', 'mc-properties', id],
        queryFn: () => getProperties(id),
        retry: 0,
        staleTime: 0,
    });
    const { data: motdInfo } = useQuery({ queryKey: ['nexora', 'mc-motd', id], queryFn: () => getMotd(id), retry: 0, staleTime: 60_000 });
    const [values, setValues] = useState<Record<string, string>>({});
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);
    const [filter, setFilter] = useState('');
    const [resetKey, setResetKey] = useState(0);
    const [icon, setIcon] = useState<string | null>(null);
    const [iconBusy, setIconBusy] = useState(false);
    const fileRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (data) {
            setValues({ ...data.values });
            setResetKey((k) => k + 1);
        }
    }, [data]);

    const original = data?.values ?? {};
    const get = (key: string, def = '') => values[key] ?? original[key] ?? def;
    const set = (key: string, v: string) => setValues((s) => ({ ...s, [key]: v }));
    const changed = useMemo(
        () => Object.keys(values).filter((k) => (values[k] ?? '') !== (original[k] ?? undefined) && !(original[k] === undefined && values[k] === '')),
        [values, original]
    );
    const locked = new Set(data?.locked ?? []);
    const canSave = Boolean(data?.can.save);
    const currentIcon = icon ?? motdInfo?.icon ?? '';

    const save = () => {
        const payload: Record<string, string> = {};
        changed.forEach((k) => (payload[k] = values[k]));
        setSaving(true);
        saveProperties(id, payload)
            .then(() => {
                toast.success('server.properties saved. Restart the server to apply.');
                setSaved(true);
                queryClient.invalidateQueries({ queryKey: ['nexora', 'mc-properties', id] });
            })
            .catch((e) => toast.error(errorText(e)))
            .finally(() => setSaving(false));
    };

    const restart = () => {
        sendPower(id, 'restart')
            .then(() => {
                toast.success('Restarting the server…');
                setSaved(false);
            })
            .catch((e) => toast.error(errorText(e)));
    };

    const upload = (file: File | undefined) => {
        if (!file) return;
        if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) {
            toast.error('Upload a PNG, JPG, WebP or GIF image.');
            return;
        }
        setIconBusy(true);
        uploadIcon(id, file)
            .then((r) => {
                setIcon(r.icon);
                setSaved(true);
                toast.success('Server icon uploaded (64×64).');
            })
            .catch((e) => toast.error(errorText(e)))
            .finally(() => {
                setIconBusy(false);
                if (fileRef.current) fileRef.current.value = '';
            });
    };
    const applyDefaultIcon = () => {
        setIconBusy(true);
        fetch('/nexora/minecraft/default-icon.png')
            .then((r) => (r.ok ? r.blob() : Promise.reject(new Error('The default icon could not be loaded.'))))
            .then((blob) => uploadIcon(id, new File([blob], 'server-icon.png', { type: 'image/png' })))
            .then((r) => {
                setIcon(r.icon);
                setSaved(true);
                toast.success('Default server icon applied.');
            })
            .catch((e) => toast.error(errorText(e)))
            .finally(() => setIconBusy(false));
    };
    const removeIcon = () => {
        setIconBusy(true);
        deleteIcon(id)
            .then(() => {
                setIcon('');
                setSaved(true);
                toast.success('Server icon removed.');
            })
            .catch((e) => toast.error(errorText(e)))
            .finally(() => setIconBusy(false));
    };

    const others = Object.keys(original)
        .filter((k) => !KNOWN.has(k))
        .filter((k) => !filter || k.includes(filter.toLowerCase()))
        .sort();

    if (isError) {
        return (
            <div className={'nx-page'}>
                <div className={'nx-empty'}>
                    <p>{errorText(error)}</p>
                    <button type={'button'} className={'nx-btn'} onClick={() => refetch()}>
                        Try again
                    </button>
                </div>
            </div>
        );
    }

    const cracked = get('online-mode', 'true') !== 'true';
    const whitelist = get('white-list', 'false') === 'true';
    const lockedAll = !canSave;

    return (
        <div className={'nx-page mc-page props-page pp'}>
            <input ref={fileRef} type={'file'} accept={'image/png,image/jpeg,image/webp,image/gif'} hidden onChange={(e) => upload(e.target.files?.[0])} />
            <div className={'props-bar'}>
                <div>
                    <strong>server.properties</strong>
                    <small>{changed.length ? `${changed.length} unsaved change${changed.length > 1 ? 's' : ''}` : 'Everything is saved'}</small>
                </div>
                <div className={'props-actions'}>
                    {changed.length > 0 && (
                        <button
                            type={'button'}
                            className={'nx-btn nx-btn-sm'}
                            onClick={() => {
                                setValues({ ...original });
                                setResetKey((k) => k + 1);
                            }}
                            disabled={saving}
                        >
                            <Fa icon={'rotate-left'} /> Undo
                        </button>
                    )}
                    <button type={'button'} className={'nx-btn nx-btn-primary nx-btn-sm'} onClick={save} disabled={!canSave || saving || changed.length === 0}>
                        {saving ? <Fa icon={'circle-notch'} className={'fa-spin'} /> : <Fa icon={'floppy-disk'} />} Save changes
                    </button>
                </div>
            </div>

            {saved && (
                <div className={'nx-plg-banner'}>
                    <Fa icon={'rotate-right'} />
                    <span>Saved. The server reads server.properties and the icon when it starts.</span>
                    {data?.can.restart && (
                        <button type={'button'} className={'nx-btn nx-btn-primary nx-btn-sm'} onClick={restart}>
                            <Fa icon={'power-off'} /> Restart now
                        </button>
                    )}
                    <button type={'button'} className={'nx-icon-btn'} onClick={() => setSaved(false)} aria-label={'Dismiss'}>
                        <Fa icon={'xmark'} />
                    </button>
                </div>
            )}

            {data && !data.exists && (
                <div className={'nx-plg-banner'}>
                    <Fa icon={'circle-info'} />
                    <span>There is no server.properties yet – start the server once, or save here to create it.</span>
                </div>
            )}

            {isLoading && <span className={'nx-skel'} />}

            {data && (
                <>
                    <div className={'pp-features'}>
                        {data.can.cracked && (
                            <div className={'pp-feature' + (changed.includes('online-mode') ? ' is-changed' : '')}>
                                <span className={'pp-feature-icon'} data-on={cracked || undefined}>
                                    <Fa icon={cracked ? 'lock-open' : 'lock'} />
                                </span>
                                <div>
                                    <strong>Allow cracked players</strong>
                                    <small>Accounts are not checked with Mojang. Anyone can join as any name, so use a whitelist or a login plugin.</small>
                                </div>
                                <button type={'button'} className={'nx-switch'} role={'switch'} aria-checked={cracked} disabled={lockedAll} onClick={() => set('online-mode', cracked ? 'true' : 'false')}>
                                    <span />
                                </button>
                            </div>
                        )}
                        <div className={'pp-feature' + (changed.includes('white-list') ? ' is-changed' : '')}>
                            <span className={'pp-feature-icon'} data-on={whitelist || undefined}>
                                <Fa icon={'list-check'} />
                            </span>
                            <div>
                                <strong>Whitelist</strong>
                                <small>Only players on the whitelist can join. Add them on the Players page or with /whitelist add.</small>
                            </div>
                            <button type={'button'} className={'nx-switch'} role={'switch'} aria-checked={whitelist} disabled={lockedAll} onClick={() => set('white-list', whitelist ? 'false' : 'true')}>
                                <span />
                            </button>
                        </div>
                    </div>

                    <section className={'pp-section'}>
                        <h3>Message of the day</h3>
                        <p>Two lines under the server name in the multiplayer list. Click a line and type; select text and press a colour to format it. Click or drop an image on the icon to change it, and pick a ready-made preset below.</p>
                        <MotdStudio
                            key={resetKey}
                            value={get('motd', 'A Minecraft Server')}
                            onChange={(v) => set('motd', v)}
                            serverName={server?.name ?? ''}
                            icon={currentIcon}
                            hex={getNexoraConfig().addons?.motdHex !== false}
                            players={{ online: motdInfo?.online?.online ?? 0, max: Number(get('max-players', '20')) || 20 }}
                            onIcon={motdInfo?.can.icon ? () => fileRef.current?.click() : undefined}
                            onIconFile={motdInfo?.can.icon ? upload : undefined}
                            onDefaultIcon={motdInfo?.can.icon ? applyDefaultIcon : undefined}
                            onRemoveIcon={motdInfo?.can.icon ? removeIcon : undefined}
                            iconBusy={iconBusy}
                        />
                    </section>

                    {GROUPS.map((g) => (
                        <section key={g.id} className={'pp-section'}>
                            <h3>{g.title}</h3>
                            <div className={'pp-grid'}>
                                {g.fields
                                    .filter((f) => !(f.key === 'spawn-animals' && original['spawn-animals'] === undefined))
                                    .map((f) => (
                                        <PropCard
                                            key={f.key}
                                            field={f}
                                            value={get(f.key, f.def)}
                                            onChange={(v) => set(f.key, v)}
                                            locked={lockedAll || locked.has(f.key)}
                                            changed={changed.includes(f.key)}
                                        />
                                    ))}
                            </div>
                        </section>
                    ))}

                    {data.can.raw && (
                        <section className={'pp-section'}>
                            <div className={'pp-section-head'}>
                                <div>
                                    <h3>All other properties</h3>
                                    <p>Every other key in server.properties. Ports are managed by the panel.</p>
                                </div>
                                <label className={'nx-search props-filter'}>
                                    <Fa icon={'magnifying-glass'} />
                                    <input type={'search'} placeholder={'Filter…'} value={filter} onChange={(e) => setFilter(e.target.value)} />
                                </label>
                            </div>
                            <div className={'pp-grid'}>
                                {others.length === 0 && <p className={'nx-plg-msg'}>Nothing else.</p>}
                                {others.map((k) => (
                                    <PropCard
                                        key={k}
                                        field={
                                            original[k] === 'true' || original[k] === 'false'
                                                ? { key: k, label: k, help: locked.has(k) ? 'Set by the panel.' : undefined, type: 'bool', def: original[k] }
                                                : { key: k, label: k, help: locked.has(k) ? 'Set by the panel (your allocation).' : undefined, type: 'text', def: '', secret: k.includes('password') || k.includes('secret') }
                                        }
                                        value={get(k)}
                                        onChange={(v) => set(k, v)}
                                        locked={lockedAll || locked.has(k)}
                                        changed={changed.includes(k)}
                                    />
                                ))}
                            </div>
                        </section>
                    )}
                </>
            )}
        </div>
    );
}
