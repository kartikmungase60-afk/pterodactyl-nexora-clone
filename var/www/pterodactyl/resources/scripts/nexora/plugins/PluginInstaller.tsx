/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:205c7f0fec
 */
import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { sendPower } from '@/nexora/dashboard/api';
import { bytes } from '@/nexora/dashboard/format';
import { useServerDetails } from '@/nexora/useServer';
import GameLogo from '@/nexora/GameLogo';
import type { HytaleType, InstalledPlugin, InstallerKind, ModLoader, PluginItem, PluginSource } from '@/nexora/plugins/api';
import {
    HYTALE_TYPE_LABEL,
    LOADER_LABEL,
    SOURCE_LABEL,
    deletePlugin,
    getPluginInfo,
    getPluginVersions,
    installPlugin,
    pluginInfoKey,
    searchPlugins,
    togglePlugin,
} from '@/nexora/plugins/api';

const COMMON_VERSIONS = ['1.21.4', '1.21.3', '1.21.1', '1.20.6', '1.20.4', '1.20.1', '1.19.4', '1.18.2', '1.17.1', '1.16.5', '1.12.2', '1.8.8'];

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });

function ago(date: string): string {
    const t = Date.parse(date);
    if (!t) return '';
    const days = Math.floor((Date.now() - t) / 86_400_000);
    if (days < 1) return 'today';
    if (days < 30) return `${days}d ago`;
    if (days < 365) return `${Math.floor(days / 30)}mo ago`;
    return `${Math.floor(days / 365)}y ago`;
}

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

/** Readable name of a mod loader or a Hytale content type. */
const loaderName = (l: string) => (LOADER_LABEL as Record<string, string>)[l] ?? (HYTALE_TYPE_LABEL as Record<string, string>)[l] ?? l;

/** Icon of the installer page. */
const kindIcon = (kind: InstallerKind) => (kind === 'mods' ? 'cubes' : 'puzzle-piece');

function PluginIcon({ src, name }: { src: string; name: string }) {
    const [broken, setBroken] = useState(false);
    if (!src || broken) {
        return (
            <span className={'nx-plg-icon is-empty'} aria-hidden>
                {name.slice(0, 1).toUpperCase() || <Fa icon={'puzzle-piece'} />}
            </span>
        );
    }
    return (
        <span className={'nx-plg-icon'} aria-hidden>
            <img src={src} alt={''} loading={'lazy'} referrerPolicy={'no-referrer'} onError={() => setBroken(true)} />
        </span>
    );
}

/* ------------------------------------------------------------------ version picker */

type Fit = 'works' | 'likely' | 'other' | 'unknown';

const num = (v: string) => v.split('.').map((x) => parseInt(x, 10) || 0);
function cmp(a: string, b: string): number {
    const x = num(a), y = num(b);
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
        const d = (x[i] ?? 0) - (y[i] ?? 0);
        if (d) return d;
    }
    return 0;
}
const line = (v: string) => num(v).slice(0, 2).join('.');

/** How well a version fits the server's Minecraft version. */
function fitOf(gameVersions: string[], server: string): Fit {
    if (!server) return 'unknown';
    const list = gameVersions.map((g) => g.trim().toLowerCase()).filter(Boolean);
    if (list.length === 0) return 'unknown';
    let near = false;
    for (const g of list) {
        const range = g.match(/^(\d+\.\d+(?:\.\d+)?)\s*[-–]\s*(\d+\.\d+(?:\.\d+)?|\d+\.\d+\.x)$/);
        if (range) {
            const hi = range[2].replace(/\.x$/, '.99');
            if (cmp(server, range[1]) >= 0 && cmp(server, hi) <= 0) return 'works';
            continue;
        }
        const plain = g.replace(/\.x$/, '');
        if (plain === server) return 'works';
        if (g.endsWith('.x') && line(server) === plain) return 'works';
        if (/^\d+\.\d+$/.test(plain) && line(server) === plain) near = true;
        // Built for an older patch of the same line usually runs; a newer patch usually needs that newer server.
        if (/^\d+\.\d+\.\d+$/.test(plain) && line(plain) === line(server) && cmp(plain, server) < 0) near = true;
    }
    return near ? 'likely' : 'other';
}

const FIT: Record<Fit, { icon: string; cls: string; text: (server: string, v: string[]) => string }> = {
    works: { icon: 'circle-check', cls: 'is-ok', text: (s) => `Works on your server (${s})` },
    likely: { icon: 'circle-half-stroke', cls: 'is-near', text: (s) => `Made for ${line(s)}.x – should work on ${s}` },
    other: { icon: 'triangle-exclamation', cls: 'is-warn', text: (_s, v) => `Made for ${short(v)}` },
    unknown: { icon: 'circle-question', cls: '', text: () => 'Minecraft version not listed' },
};

function short(list: string[]): string {
    if (list.length <= 3) return list.join(', ');
    const sorted = [...list].sort(cmp);
    return `${sorted[0]} – ${sorted[sorted.length - 1]}`;
}

function VersionsModal({
    server,
    kind,
    loader,
    plugin,
    serverVersion,
    installedVersion,
    canInstall,
    installing,
    onInstall,
    onClose,
}: {
    server: string;
    kind: InstallerKind;
    loader: ModLoader;
    plugin: PluginItem;
    serverVersion: string;
    installedVersion: string | null;
    canInstall: boolean;
    installing: string | null;
    onInstall: (plugin: PluginItem, versionId?: string, gameVersion?: string) => void;
    onClose: () => void;
}) {
    // Every version is loaded; compatibility with the server is worked out here.
    const { data, isLoading, isError, error } = useQuery({
        queryKey: ['nexora', 'plugin-versions', kind, server, plugin.source, plugin.id, '', loader],
        queryFn: () => getPluginVersions(server, kind, plugin.source, plugin.id, '', loader),
        staleTime: 60_000,
        retry: 0,
    });

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    const rows = useMemo(
        () => (data?.versions ?? []).map((v) => ({ v, fit: fitOf(v.game_versions, serverVersion), stable: !v.channel || v.channel === 'release' })),
        [data, serverVersion],
    );
    const compatible = rows.filter((r) => r.fit === 'works' || r.fit === 'likely');
    const best = useMemo(() => {
        const pick =
            rows.find((r) => r.fit === 'works' && r.stable && r.v.url) ??
            rows.find((r) => r.fit === 'likely' && r.stable && r.v.url) ??
            rows.find((r) => (r.fit === 'works' || r.fit === 'likely') && r.v.url) ??
            (serverVersion ? rows.find((r) => r.fit === 'unknown' && r.stable && r.v.url) : undefined) ??
            rows.find((r) => r.stable && r.v.url) ??
            rows.find((r) => r.v.url);
        return pick?.v.id ?? '';
    }, [rows, serverVersion]);

    const [only, setOnly] = useState(true);
    const [picked, setPicked] = useState('');
    const selected = picked || best;
    const showOnly = only && compatible.length > 0;
    const list = showOnly ? compatible : rows;
    const current = rows.find((r) => r.v.id === selected);
    const busyKey = current ? `${plugin.source}:${plugin.id}:${current.v.id}` : '';
    const isInstalled = (name: string) => !!installedVersion && (name === installedVersion || name.endsWith(` ${installedVersion}`) || name === `v${installedVersion}`);

    return (
        <div className={'nx-modal-wrap'} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
            <div className={'nx-modal nx-vp'} role={'dialog'} aria-modal={'true'} aria-label={`Install ${plugin.name}`}>
                <div className={'nx-modal-head'}>
                    <PluginIcon src={plugin.icon} name={plugin.name} />
                    <div className={'nx-plg-title'}>
                        <strong>{plugin.name}</strong>
                        <small>
                            {plugin.author ? `by ${plugin.author} · ` : ''}
                            {SOURCE_LABEL[plugin.source]}
                        </small>
                    </div>
                    <button type={'button'} className={'nx-icon-btn'} onClick={onClose} aria-label={'Close'}>
                        <Fa icon={'xmark'} />
                    </button>
                </div>

                <div className={'nx-vp-server'}>
                    <span className={'nx-vp-server-ico'}>
                        <Fa icon={'server'} />
                    </span>
                    <div>
                        <small>Your server</small>
                        <strong>
                            {kind === 'hytale' ? 'Hytale server' : serverVersion ? `Minecraft ${serverVersion}` : 'Minecraft version unknown'}
                            {loader && kind === 'mods' ? ` · ${loaderName(loader)}` : ''}
                        </strong>
                    </div>
                    {data && serverVersion && (
                        <span className={'nx-vp-count ' + (compatible.length ? 'is-ok' : 'is-warn')}>
                            <Fa icon={compatible.length ? 'circle-check' : 'triangle-exclamation'} />
                            {compatible.length ? `${compatible.length} compatible` : 'No version lists ' + serverVersion}
                        </span>
                    )}
                </div>

                <div className={'nx-vp-bar'}>
                    {compatible.length > 0 ? (
                        <div className={'nx-vp-seg'}>
                            <button type={'button'} className={showOnly ? 'is-on' : ''} onClick={() => setOnly(true)}>
                                Compatible <span>{compatible.length}</span>
                            </button>
                            <button type={'button'} className={!showOnly ? 'is-on' : ''} onClick={() => setOnly(false)}>
                                All versions <span>{rows.length}</span>
                            </button>
                        </div>
                    ) : (
                        <span className={'nx-vp-label'}>All versions{rows.length ? ` (${rows.length})` : ''}</span>
                    )}
                    <a className={'nx-link-btn'} href={plugin.url} target={'_blank'} rel={'noopener noreferrer'}>
                        Open page <Fa icon={'arrow-up-right-from-square'} />
                    </a>
                </div>

                <div className={'nx-modal-body nx-vp-list'} role={'radiogroup'} aria-label={'Version'}>
                    {isLoading &&
                        [0, 1, 2, 3].map((i) => (
                            <div key={i} className={'nx-vp-row is-skeleton'}>
                                <span className={'nx-skel'} style={{ width: '35%' }} />
                                <span className={'nx-skel'} style={{ width: '55%', marginTop: 8 }} />
                            </div>
                        ))}
                    {isError && <p className={'nx-plg-msg is-error'}>{errorText(error)}</p>}
                    {data && rows.length === 0 && <p className={'nx-plg-msg'}>No versions found{loader && kind === 'mods' ? ` for ${loaderName(loader)}` : ''}.</p>}
                    {list.map(({ v, fit, stable }, i) => {
                        const on = v.id === selected;
                        const f = FIT[fit];
                        return (
                            <button
                                type={'button'}
                                role={'radio'}
                                aria-checked={on}
                                key={v.id + i}
                                className={'nx-vp-row' + (on ? ' is-on' : '') + (v.url ? '' : ' is-external')}
                                onClick={() => setPicked(v.id)}
                            >
                                <span className={'nx-vp-radio'} />
                                <span className={'nx-vp-main'}>
                                    <span className={'nx-vp-name'}>
                                        <strong>{v.name || v.file}</strong>
                                        {v.id === best && <span className={'nx-vp-tag is-best'}>Recommended</span>}
                                        {v.id === rows[0]?.v.id && <span className={'nx-vp-tag'}>Latest</span>}
                                        {!stable && <span className={'nx-vp-tag is-warn'}>{v.channel}</span>}
                                        {isInstalled(v.name) && <span className={'nx-vp-tag is-ok'}>Installed</span>}
                                    </span>
                                    {kind === 'hytale' ? (
                                        <span className={'nx-vp-fit'}>
                                            <Fa icon={'code-branch'} /> {v.game_versions.length ? `Hytale ${short(v.game_versions)}` : 'Any Hytale build'}
                                            {v.file ? ` · ${v.file}` : ''}
                                        </span>
                                    ) : (
                                        <span className={'nx-vp-fit ' + f.cls}>
                                            <Fa icon={f.icon} /> {f.text(serverVersion, v.game_versions)}
                                        </span>
                                    )}
                                </span>
                                <span className={'nx-vp-meta'}>
                                    {v.size ? <span>{bytes(v.size)}</span> : null}
                                    {ago(v.date) && <span>{ago(v.date)}</span>}
                                    {!v.url && <span>Website only</span>}
                                </span>
                            </button>
                        );
                    })}
                </div>

                <div className={'nx-vp-foot'}>
                    <div className={'nx-vp-pick'}>
                        {current ? (
                            current.fit === 'other' ? (
                                <span className={'is-warn'}>
                                    <Fa icon={'triangle-exclamation'} /> Made for {short(current.v.game_versions)} – it may not work on {serverVersion}.
                                </span>
                            ) : current.fit === 'unknown' && serverVersion ? (
                                <span>
                                    <Fa icon={'circle-question'} /> This version does not say which Minecraft versions it supports.
                                </span>
                            ) : (
                                <span className={'is-ok'}>
                                    <Fa icon={'circle-check'} /> {current.v.name || current.v.file}
                                    {serverVersion && current.fit !== 'unknown' ? ` fits Minecraft ${serverVersion}` : ''}
                                </span>
                            )
                        ) : (
                            <span>Pick a version.</span>
                        )}
                    </div>
                    <button type={'button'} className={'nx-btn'} onClick={onClose}>
                        Cancel
                    </button>
                    {current && !current.v.url ? (
                        <a className={'nx-btn nx-btn-primary'} href={current.v.external || plugin.url} target={'_blank'} rel={'noopener noreferrer'}>
                            Download on website <Fa icon={'arrow-up-right-from-square'} />
                        </a>
                    ) : (
                        <button
                            type={'button'}
                            className={'nx-btn nx-btn-primary'}
                            disabled={!current || !canInstall || installing !== null}
                            title={canInstall ? undefined : 'You are not allowed to add files to this server.'}
                            onClick={() => current && onInstall(plugin, current.v.id)}
                        >
                            {installing === busyKey ? <Fa icon={'circle-notch'} className={'fa-spin'} /> : <Fa icon={'download'} />}
                            {current && isInstalled(current.v.name) ? 'Reinstall' : installedVersion ? 'Install this version' : 'Install'}
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}

/* ------------------------------------------------------------------ uninstall dialog */

function UninstallModal({
    item,
    noun,
    busy,
    onConfirm,
    onClose,
}: {
    item: InstalledPlugin;
    noun: string;
    busy: boolean;
    onConfirm: (withConfig: boolean) => void;
    onClose: () => void;
}) {
    const [withConfig, setWithConfig] = useState(false);
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose();
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose, busy]);

    return (
        <div className={'nx-modal-wrap'} onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
            <div className={'nx-modal nx-modal-sm'} role={'alertdialog'} aria-modal={'true'} aria-label={`Uninstall ${item.name}`}>
                <div className={'nx-modal-head'}>
                    <span className={'nx-plg-icon is-danger'} aria-hidden>
                        <Fa icon={'trash-can'} />
                    </span>
                    <div className={'nx-plg-title'}>
                        <strong>Uninstall {item.name}?</strong>
                        <small>{item.file}</small>
                    </div>
                </div>
                <div className={'nx-modal-pad'}>
                    <p className={'nx-modal-desc'}>
                        The {noun} file is deleted from the server. It stays loaded until the next restart.
                    </p>
                    {item.config && (
                        <label className={'nx-check'}>
                            <input type={'checkbox'} checked={withConfig} onChange={(e) => setWithConfig(e.target.checked)} />
                            <span>
                                Also delete the config folder <code>{item.config}/</code>
                                <small>Settings and data of this {noun} are lost. Leave unchecked to keep them for a reinstall.</small>
                            </span>
                        </label>
                    )}
                </div>
                <div className={'nx-modal-foot'}>
                    <button type={'button'} className={'nx-btn nx-btn-sm'} onClick={onClose} disabled={busy}>
                        Cancel
                    </button>
                    <button type={'button'} className={'nx-btn nx-btn-sm nx-btn-danger'} onClick={() => onConfirm(withConfig)} disabled={busy}>
                        {busy ? <Fa icon={'circle-notch'} className={'fa-spin'} /> : <Fa icon={'trash-can'} />} Uninstall
                    </button>
                </div>
            </div>
        </div>
    );
}

/* ------------------------------------------------------------------ installed panel */

function InstalledPanel({
    kind,
    noun,
    items,
    loading,
    canRead,
    canUpdate,
    canDelete,
    directory,
    busyFile,
    onToggle,
    onUninstall,
    onBrowse,
}: {
    kind: InstallerKind;
    noun: string;
    items: InstalledPlugin[];
    loading: boolean;
    canRead: boolean;
    canUpdate: boolean;
    canDelete: boolean;
    directory: string;
    busyFile: string | null;
    onToggle: (p: InstalledPlugin) => void;
    onUninstall: (p: InstalledPlugin) => void;
    onBrowse: () => void;
}) {
    const [filter, setFilter] = useState('');
    const [expanded, setExpanded] = useState(false);
    const [collapsed, setCollapsed] = useState(() => readPref(`nx-${kind}-installed-collapsed`) === '1');
    const enabled = items.filter((p) => p.enabled).length;
    const shown = items.filter((p) => !filter || `${p.name} ${p.file}`.toLowerCase().includes(filter.toLowerCase()));
    const LIMIT = 8;
    const visible = expanded || filter ? shown : shown.slice(0, LIMIT);

    const toggleCollapsed = () => {
        setCollapsed((c) => {
            writePref(`nx-${kind}-installed-collapsed`, c ? '0' : '1');
            return !c;
        });
    };

    return (
        <section className={'nx-plg-inst' + (collapsed ? ' is-collapsed' : '')}>
            <header className={'nx-plg-inst-head'}>
                <button type={'button'} className={'nx-plg-inst-title'} onClick={toggleCollapsed} aria-expanded={!collapsed}>
                    <Fa icon={kind === 'mods' ? 'cubes' : kind === 'hytale' ? 'box-archive' : 'plug'} className={'nx-accent'} />
                    <strong>Installed {noun}s</strong>
                    <span className={'nx-plg-count'}>{items.length}</span>
                    {items.length > 0 && (
                        <small>
                            {enabled} enabled{items.length - enabled ? ` · ${items.length - enabled} disabled` : ''}
                        </small>
                    )}
                    <Fa icon={'chevron-down'} className={'nx-plg-chev'} />
                </button>
                {!collapsed && items.length > 4 && (
                    <label className={'nx-search nx-search-sm'}>
                        <Fa icon={'filter'} />
                        <input type={'search'} placeholder={`Filter ${noun}s…`} value={filter} onChange={(e) => setFilter(e.target.value)} />
                    </label>
                )}
                <code className={'nx-plg-dir'} title={'Folder'}>
                    /{directory.replace(/^\/+/, '')}
                </code>
            </header>

            {!collapsed && (
                <div className={'nx-plg-inst-body'}>
                    {loading && (
                        <div className={'nx-plg-inst-list'}>
                            {[0, 1, 2].map((i) => (
                                <div key={i} className={'nx-plg-irow is-skeleton'}>
                                    <span className={'nx-plg-icon is-empty'} />
                                    <span className={'nx-skel'} style={{ width: '40%' }} />
                                </div>
                            ))}
                        </div>
                    )}
                    {!loading && !canRead && <p className={'nx-plg-msg'}>You are not allowed to view the files of this server.</p>}
                    {!loading && canRead && items.length === 0 && (
                        <div className={'nx-plg-inst-empty'}>
                            <Fa icon={kindIcon(kind)} />
                            <span>No {noun}s installed yet.</span>
                            <button type={'button'} className={'nx-link-btn'} onClick={onBrowse}>
                                Browse {noun}s below
                            </button>
                        </div>
                    )}
                    {visible.length > 0 && (
                        <div className={'nx-plg-inst-list'}>
                            {visible.map((p) => (
                                <div key={p.file} className={'nx-plg-irow' + (p.enabled ? '' : ' is-off')}>
                                    <PluginIcon src={p.icon} name={p.name} />
                                    <div className={'nx-plg-title'}>
                                        <strong title={p.file}>
                                            {p.name}
                                            {!p.enabled && <span className={'nx-badge'}>Disabled</span>}
                                        </strong>
                                        <small>
                                            {[p.version && `v${p.version}`, p.source && SOURCE_LABEL[p.source], bytes(p.size), ago(p.modified)]
                                                .filter(Boolean)
                                                .join(' · ')}
                                        </small>
                                    </div>
                                    <div className={'nx-plg-row-actions'}>
                                        {canUpdate && (
                                            <button
                                                type={'button'}
                                                className={'nx-switch'}
                                                role={'switch'}
                                                aria-checked={p.enabled}
                                                aria-label={p.enabled ? `Disable ${p.name}` : `Enable ${p.name}`}
                                                title={p.enabled ? 'Disable' : 'Enable'}
                                                disabled={busyFile !== null}
                                                onClick={() => onToggle(p)}
                                            >
                                                <span />
                                            </button>
                                        )}
                                        {canDelete && (
                                            <button
                                                type={'button'}
                                                className={'nx-btn nx-btn-sm nx-btn-ghost-danger'}
                                                aria-label={`Uninstall ${p.name}`}
                                                disabled={busyFile !== null}
                                                onClick={() => onUninstall(p)}
                                            >
                                                {busyFile === p.file ? <Fa icon={'circle-notch'} className={'fa-spin'} /> : <Fa icon={'trash-can'} />}
                                                <span className={'nx-hide-sm'}>Uninstall</span>
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                    {!filter && shown.length > LIMIT && (
                        <button type={'button'} className={'nx-plg-more'} onClick={() => setExpanded((v) => !v)}>
                            {expanded ? 'Show less' : `Show all ${shown.length}`} <Fa icon={expanded ? 'chevron-up' : 'chevron-down'} />
                        </button>
                    )}
                    {filter && shown.length === 0 && <p className={'nx-plg-msg'}>Nothing matches “{filter}”.</p>}
                </div>
            )}
        </section>
    );
}

function readPref(key: string): string | null {
    try {
        return window.localStorage.getItem(key);
    } catch {
        return null;
    }
}

function writePref(key: string, value: string) {
    try {
        window.localStorage.setItem(key, value);
    } catch {
        // storage unavailable (private mode): the choice is simply not remembered
    }
}

/* ------------------------------------------------------------------ page */

export default function PluginInstaller({ id, kind = 'plugins' }: { id: string; kind?: InstallerKind }) {
    const queryClient = useQueryClient();
    const { data: server } = useServerDetails(id);
    const info = useQuery({ queryKey: pluginInfoKey(id, kind), queryFn: () => getPluginInfo(id, kind), staleTime: 15_000, retry: 0 });
    const noun = kind === 'mods' ? 'mod' : 'plugin';
    const hytale = kind === 'hytale';

    const [source, setSource] = useState<PluginSource | null>(null);
    const [input, setInput] = useState('');
    const [q, setQ] = useState('');
    const [version, setVersion] = useState<string | null>(null);
    const [loaderPick, setLoaderPick] = useState<ModLoader | null>(null);
    const [sort, setSort] = useState('relevance');
    const [page, setPage] = useState(1);
    const [view, setView] = useState<'grid' | 'list'>(() => (readPref('nx-plg-view') === 'list' ? 'list' : 'grid'));
    const [open, setOpen] = useState<PluginItem | null>(null);
    const [installing, setInstalling] = useState<string | null>(null);
    const [busyFile, setBusyFile] = useState<string | null>(null);
    const [removing, setRemoving] = useState<InstalledPlugin | null>(null);
    const [restart, setRestart] = useState(false);
    const [restarting, setRestarting] = useState(false);

    const sources = info.data?.sources ?? [];
    const activeSource = source && sources.includes(source) ? source : sources[0] ?? null;
    const gameVersion = version ?? info.data?.version ?? '';
    const types = info.data?.types ?? [];
    const loader: ModLoader = kind === 'mods' ? loaderPick ?? info.data?.loader ?? '' : hytale ? loaderPick ?? 'plugin' : '';
    // CurseForge has no pack types: the type switch only applies to Modtale.
    const showTypes = hytale && types.length > 1 && activeSource === 'modtale';
    const can = info.data?.can;

    const changeView = (v: 'grid' | 'list') => {
        setView(v);
        writePref('nx-plg-view', v);
    };

    // Debounced search.
    useEffect(() => {
        const t = setTimeout(() => {
            setQ(input.trim());
            setPage(1);
        }, 350);
        return () => clearTimeout(t);
    }, [input]);

    const results = useQuery({
        queryKey: ['nexora', 'plugin-search', kind, id, activeSource, q, gameVersion, sort, page, loader],
        queryFn: () => searchPlugins(id, kind, { source: activeSource as PluginSource, q, version: gameVersion, sort, page, loader }),
        enabled: Boolean(activeSource),
        placeholderData: keepPreviousData,
        staleTime: 5 * 60_000,
        retry: 0,
    });

    const installed = info.data?.installed ?? [];
    const installedBy = useMemo(() => {
        const map = new Map<string, InstalledPlugin>();
        installed.forEach((p) => p.source && map.set(`${p.source}:${p.project}`, p));
        return map;
    }, [installed]);

    const versionOptions = useMemo(() => {
        const list = [...COMMON_VERSIONS];
        [info.data?.version, gameVersion].forEach((v) => v && !list.includes(v) && list.unshift(v));
        return list;
    }, [info.data?.version, gameVersion]);

    const reload = () => queryClient.invalidateQueries({ queryKey: pluginInfoKey(id, kind) });

    const install = (plugin: PluginItem, versionId?: string, gv?: string) => {
        const key = `${plugin.source}:${plugin.id}:${versionId ?? ''}`;
        setInstalling(key);
        installPlugin(id, kind, {
            source: plugin.source,
            project: plugin.id,
            version_id: versionId,
            game_version: versionId ? gv : gameVersion || undefined,
            name: plugin.name,
            icon: plugin.icon,
            loader: loader || undefined,
        })
            .then((r) => {
                toast.success(`${plugin.name} ${r.version} ${r.updated ? 'updated' : 'installed'}. Restart the server to load it.`);
                setRestart(true);
                setOpen(null);
                reload();
            })
            .catch((e) => toast.error(errorText(e)))
            .finally(() => setInstalling(null));
    };

    const toggle = (p: InstalledPlugin) => {
        setBusyFile(p.file);
        togglePlugin(id, kind, p.file)
            .then((r) => {
                toast.success(`${p.name} ${r.enabled ? 'enabled' : 'disabled'}. Restart the server to apply.`);
                setRestart(true);
                reload();
            })
            .catch((e) => toast.error(errorText(e)))
            .finally(() => setBusyFile(null));
    };

    const uninstall = (p: InstalledPlugin, withConfig: boolean) => {
        setBusyFile(p.file);
        deletePlugin(id, kind, p.file, withConfig ? p.config : null)
            .then(() => {
                toast.success(`${p.name} uninstalled${withConfig ? ' with its config' : ''}. Restart the server to unload it.`);
                setRestart(true);
                setRemoving(null);
                reload();
            })
            .catch((e) => toast.error(errorText(e)))
            .finally(() => setBusyFile(null));
    };

    const doRestart = () => {
        setRestarting(true);
        sendPower(id, 'restart')
            .then(() => {
                toast.success('Restarting the server…');
                setRestart(false);
            })
            .catch((e) => toast.error(errorText(e)))
            .finally(() => setRestarting(false));
    };

    const submit = (e: FormEvent) => {
        e.preventDefault();
        setQ(input.trim());
        setPage(1);
    };

    const focusSearch = () => document.getElementById('nx-plg-search')?.focus();

    if (info.isError) {
        return (
            <div className={'nx-page'}>
                <div className={'nx-empty'}>
                    <Fa icon={kindIcon(kind)} />
                    <p>{errorText(info.error)}</p>
                    <button type={'button'} className={'nx-btn'} onClick={() => info.refetch()}>
                        Try again
                    </button>
                </div>
            </div>
        );
    }

    const items = results.data?.items ?? [];
    const pages = results.data?.pages ?? 1;
    const total = results.data?.total ?? 0;

    return (
        <div className={'nx-page nx-plg'}>
            <div className={'nx-plg-hero'}>
                {/* 1.77.0: the real game logo (Minecraft / Hytale), the plain icon when there is none. */}
                <GameLogo game={hytale ? 'hytale' : 'minecraft'} fallback={kindIcon(kind)} wrap={'nx-plg-hero-icon'} />
                <div className={'nx-plg-hero-text'}>
                    <h1>{kind === 'mods' ? 'Mods Manager' : hytale ? 'Hytale Plugins' : 'Plugin Manager'}</h1>
                    <p>
                        {kind === 'mods'
                            ? 'Install server-side mods from Modrinth.'
                            : hytale
                              ? `Install Hytale plugins${types.length > 1 ? ' and packs' : ''} from ${sources.map((s) => SOURCE_LABEL[s]).join(' and ') || 'Modtale and CurseForge'}.`
                              : `Install plugins from ${sources.map((s) => SOURCE_LABEL[s]).join(', ') || 'Modrinth, Hangar and SpigotMC'}.`}
                        {server?.name ? ` · ${server.name}` : ''}
                    </p>
                </div>
                <div className={'nx-plg-chips'}>
                    {info.data?.version && (
                        <span className={'nx-chip'} title={'Minecraft version of the server'}>
                            <Fa icon={'cube'} /> {info.data.version}
                        </span>
                    )}
                    {kind === 'mods' && loader && (
                        <span className={'nx-chip'} title={'Mod loader'}>
                            <Fa icon={'layer-group'} /> {loaderName(loader)}
                        </span>
                    )}
                    {hytale && (
                        <span className={'nx-chip nx-chip-hytale'} title={'Hytale server'}>
                            <Fa icon={'shield-halved'} /> Hytale
                        </span>
                    )}
                    <span className={'nx-chip'}>
                        <Fa icon={'box-archive'} /> {installed.length} installed
                    </span>
                </div>
            </div>

            {restart && (
                <div className={'nx-plg-banner'}>
                    <Fa icon={'rotate-right'} />
                    <span>Changes are applied after a server restart.</span>
                    {can?.restart && (
                        <button type={'button'} className={'nx-btn nx-btn-primary nx-btn-sm'} onClick={doRestart} disabled={restarting}>
                            {restarting ? <Fa icon={'circle-notch'} className={'fa-spin'} /> : <Fa icon={'power-off'} />} Restart now
                        </button>
                    )}
                    <button type={'button'} className={'nx-icon-btn'} onClick={() => setRestart(false)} aria-label={'Dismiss'}>
                        <Fa icon={'xmark'} />
                    </button>
                </div>
            )}

            {info.data?.error && <p className={'nx-plg-msg is-error'}>{info.data.error}</p>}

            <InstalledPanel
                kind={kind}
                noun={noun}
                items={installed}
                loading={info.isLoading}
                canRead={Boolean(can?.read)}
                canUpdate={Boolean(can?.update)}
                canDelete={Boolean(can?.delete)}
                directory={info.data?.directory ?? kind}
                busyFile={busyFile}
                onToggle={toggle}
                onUninstall={setRemoving}
                onBrowse={focusSearch}
            />

            <section className={'nx-plg-browse'}>
                <div className={'nx-plg-browse-head'}>
                    <h2>
                        <Fa icon={'store'} className={'nx-accent'} /> Browse {noun}s
                        {results.data && total > 0 && <small>{compact.format(total)} results</small>}
                    </h2>
                    <div className={'nx-segment nx-view-toggle'} role={'group'} aria-label={'View'}>
                        <button type={'button'} data-active={view === 'grid'} onClick={() => changeView('grid')} title={'Cards'} aria-label={'Cards'}>
                            <Fa icon={'grip'} />
                        </button>
                        <button type={'button'} data-active={view === 'list'} onClick={() => changeView('list')} title={'List'} aria-label={'List'}>
                            <Fa icon={'list'} />
                        </button>
                    </div>
                </div>

                <form className={'nx-plg-toolbar'} onSubmit={submit}>
                    <label className={'nx-search'}>
                        <Fa icon={'magnifying-glass'} />
                        <input
                            id={'nx-plg-search'}
                            type={'search'}
                            placeholder={`Search ${kind === 'mods' ? 'mods' : activeSource ? SOURCE_LABEL[activeSource] : 'plugins'}…`}
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                        />
                        {input && (
                            <button type={'button'} className={'nx-icon-btn'} onClick={() => setInput('')} aria-label={'Clear'}>
                                <Fa icon={'xmark'} />
                            </button>
                        )}
                    </label>
                    {kind !== 'mods' && sources.length > 1 && (
                        <div className={'nx-segment'} role={'tablist'}>
                            {sources.map((s) => (
                                <button
                                    key={s}
                                    type={'button'}
                                    data-active={s === activeSource}
                                    onClick={() => {
                                        setSource(s);
                                        setPage(1);
                                    }}
                                >
                                    {SOURCE_LABEL[s]}
                                </button>
                            ))}
                        </div>
                    )}
                    {kind === 'mods' && (
                        <label className={'nx-select'} title={'Mod loader'}>
                            <Fa icon={'layer-group'} />
                            <select
                                value={loader}
                                onChange={(e) => {
                                    setLoaderPick(e.target.value as ModLoader);
                                    setPage(1);
                                }}
                            >
                                <option value={''}>All loaders</option>
                                {(Object.keys(LOADER_LABEL) as (keyof typeof LOADER_LABEL)[]).map((l) => (
                                    <option key={l} value={l}>
                                        {LOADER_LABEL[l]}
                                        {l === info.data?.loader ? ' (server)' : ''}
                                    </option>
                                ))}
                            </select>
                        </label>
                    )}
                    {showTypes && (
                        <div className={'nx-segment'} role={'tablist'} aria-label={'Type'}>
                            {types.map((ty: HytaleType) => (
                                <button
                                    key={ty}
                                    type={'button'}
                                    data-active={ty === loader}
                                    onClick={() => {
                                        setLoaderPick(ty);
                                        setPage(1);
                                    }}
                                >
                                    {HYTALE_TYPE_LABEL[ty]}
                                </button>
                            ))}
                        </div>
                    )}
                    {!hytale && (
                        <label className={'nx-select'} title={'Minecraft version'}>
                            <Fa icon={'cube'} />
                            <select
                                value={gameVersion}
                                onChange={(e) => {
                                    setVersion(e.target.value);
                                    setPage(1);
                                }}
                            >
                                <option value={''}>All versions</option>
                                {versionOptions.map((v) => (
                                    <option key={v} value={v}>
                                        {v}
                                        {v === info.data?.version ? ' (server)' : ''}
                                    </option>
                                ))}
                            </select>
                        </label>
                    )}
                    <label className={'nx-select'} title={'Sort'}>
                        <Fa icon={'arrow-down-wide-short'} />
                        <select
                            value={sort}
                            onChange={(e) => {
                                setSort(e.target.value);
                                setPage(1);
                            }}
                        >
                            <option value={'relevance'}>Relevance</option>
                            <option value={'downloads'}>Downloads</option>
                            <option value={'updated'}>Updated</option>
                        </select>
                    </label>
                </form>

                {!info.isLoading && sources.length === 0 && (
                    <div className={'nx-empty'}>
                        <p>
                            {hytale
                                ? 'No Hytale source is ready. Turn on Modtale, or CurseForge with an API key, in Theme Editor → Addons → Hytale Plugins.'
                                : 'All plugin sources are turned off in the Theme Editor.'}
                        </p>
                    </div>
                )}

                {results.isError && (
                    <div className={'nx-empty'}>
                        <p>{errorText(results.error)}</p>
                        <button type={'button'} className={'nx-btn'} onClick={() => results.refetch()}>
                            Try again
                        </button>
                    </div>
                )}

                <div className={`nx-plg-results is-${view}` + (results.isFetching && results.data ? ' is-fetching' : '')}>
                    {(info.isLoading || (results.isLoading && !results.data)) &&
                        Array.from({ length: 6 }, (_, i) => (
                            <div key={i} className={'nx-plg-card is-skeleton'}>
                                <span className={'nx-plg-icon is-empty'} />
                                <div className={'nx-plg-body'}>
                                    <span className={'nx-skel'} style={{ width: '50%' }} />
                                    <span className={'nx-skel'} style={{ width: '90%', marginTop: 10 }} />
                                    <span className={'nx-skel short'} />
                                </div>
                            </div>
                        ))}
                    {items.map((p) => {
                        const have = installedBy.get(`${p.source}:${p.id}`);
                        const busy = !!installing && installing.startsWith(`${p.source}:${p.id}:`);
                        return (
                            <article key={p.source + p.id} className={'nx-plg-card' + (have ? ' is-installed' : '')}>
                                <button type={'button'} className={'nx-plg-hit'} onClick={() => setOpen(p)} aria-label={`${p.name} versions`} />
                                <PluginIcon src={p.icon} name={p.name} />
                                <div className={'nx-plg-body'}>
                                    <div className={'nx-plg-title'}>
                                        <strong title={p.name}>{p.name}</strong>
                                        {p.author && <small>by {p.author}</small>}
                                    </div>
                                    <p className={'nx-plg-desc'}>{p.description || 'No description.'}</p>
                                    <div className={'nx-plg-meta'}>
                                        <span title={'Downloads'}>
                                            <Fa icon={'download'} /> {compact.format(p.downloads)}
                                        </span>
                                        {p.versions[0] && (
                                            <span title={hytale ? 'Newest Hytale build' : 'Newest supported Minecraft version'}>
                                                <Fa icon={hytale ? 'code-branch' : 'cube'} /> {p.versions[0]}
                                            </span>
                                        )}
                                        {kind !== 'plugins' && p.loaders && p.loaders.length > 0 && (
                                            <span title={hytale ? 'Type' : 'Loaders'}>
                                                <Fa icon={hytale ? 'tag' : 'layer-group'} /> {p.loaders.map(loaderName).join(', ')}
                                            </span>
                                        )}
                                        {p.updated && (
                                            <span title={'Last update'}>
                                                <Fa icon={'clock'} /> {ago(p.updated)}
                                            </span>
                                        )}
                                    </div>
                                </div>
                                <div className={'nx-plg-side'}>
                                    {have && (
                                        <span className={'nx-badge is-ok'} title={have.version ? `Installed ${have.version}` : 'Installed'}>
                                            <Fa icon={'check'} /> Installed
                                        </span>
                                    )}
                                    {p.installable ? (
                                        <button
                                            type={'button'}
                                            className={'nx-btn nx-btn-sm' + (have ? '' : ' nx-btn-primary')}
                                            disabled={!can?.install || installing !== null}
                                            title={can?.install ? undefined : 'You are not allowed to add files to this server.'}
                                            onClick={() => setOpen(p)}
                                        >
                                            {busy ? <Fa icon={'circle-notch'} className={'fa-spin'} /> : <Fa icon={have ? 'rotate-right' : 'download'} />}
                                            {have ? 'Update' : 'Install'}
                                        </button>
                                    ) : (
                                        <a className={'nx-btn nx-btn-sm'} href={p.url} target={'_blank'} rel={'noopener noreferrer'} title={p.reason}>
                                            {p.reason || 'Website'} <Fa icon={'arrow-up-right-from-square'} />
                                        </a>
                                    )}
                                </div>
                            </article>
                        );
                    })}
                </div>

                {results.data && items.length === 0 && (
                    <div className={'nx-empty'}>
                        <Fa icon={kindIcon(kind)} />
                        <p>
                            No {noun}s found{gameVersion ? ` for Minecraft ${gameVersion}` : ''}.{' '}
                            {gameVersion && (
                                <button type={'button'} className={'nx-link-btn'} onClick={() => setVersion('')}>
                                    Search all versions
                                </button>
                            )}
                        </p>
                    </div>
                )}

                {results.data && pages > 1 && (
                    <div className={'nx-plg-pager'}>
                        <button type={'button'} className={'nx-btn nx-btn-sm'} disabled={page <= 1} onClick={() => setPage((n) => n - 1)}>
                            <Fa icon={'chevron-left'} /> Previous
                        </button>
                        <span>
                            Page {page} of {pages}
                        </span>
                        <button type={'button'} className={'nx-btn nx-btn-sm'} disabled={page >= pages} onClick={() => setPage((n) => n + 1)}>
                            Next <Fa icon={'chevron-right'} />
                        </button>
                    </div>
                )}
            </section>

            {open && (
                <VersionsModal
                    server={id}
                    kind={kind}
                    loader={loader}
                    plugin={open}
                    serverVersion={info.data?.version || gameVersion}
                    installedVersion={installedBy.get(`${open.source}:${open.id}`)?.version ?? null}
                    canInstall={Boolean(can?.install)}
                    installing={installing}
                    onInstall={install}
                    onClose={() => setOpen(null)}
                />
            )}

            {removing && (
                <UninstallModal
                    item={removing}
                    noun={noun}
                    busy={busyFile === removing.file}
                    onConfirm={(withConfig) => uninstall(removing, withConfig)}
                    onClose={() => setRemoving(null)}
                />
            )}
        </div>
    );
}
