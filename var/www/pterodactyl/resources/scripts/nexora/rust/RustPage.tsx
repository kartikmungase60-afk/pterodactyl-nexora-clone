/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:b1a8e7ba9f
 */
import { useEffect, useMemo, useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import PageHeader from '@/nexora/PageHeader';
import { askConfirm } from '@/nexora/dialog';
import { Btn, Card, Kebab, Search, bytesText, errorText, relTime } from '@/nexora/server/ui';
import type { MenuItem } from '@/nexora/server/ui';
import { encodePath } from '@/nexora/files/api';
import {
    FRAMEWORKS,
    deletePlugin,
    getRust,
    getRustState,
    getRustUpdates,
    installPlugin,
    reloadPlugin,
    searchUmod,
    setFramework,
    stopForWipe,
    togglePlugin,
    wipeServer,
} from '@/nexora/rust/api';
import type { Framework, PluginVersion, RustOverview, RustPlugin, UmodItem, UmodSort, WipeType } from '@/nexora/rust/api';

/*
 * Rust Mods addon: /server/<id>/rust
 *   Plugins   what is installed in oxide/plugins (or carbon/plugins), versions, updates, enable / disable
 *   Browse    the uMod catalogue, one click to install
 * Wipes live on their own page now (/server/<id>/rust-wipes, RustWipesPage), which reuses WipeTab below.
 * The framework (Vanilla / Oxide / Carbon) is switched with the egg's FRAMEWORK variable.
 */

type Tab = 'plugins' | 'browse';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function frameworkOf(value: string | undefined): Framework | null {
    const v = String(value ?? '').toLowerCase().trim();
    if (!v) return null;
    if (v.startsWith('carbon')) return 'carbon';
    if (v.startsWith('oxide') || v.startsWith('umod') || ['1', 'true', 'yes', 'on'].includes(v)) return 'oxide';
    return 'vanilla';
}

function compact(n: number): string {
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 1000) return `${(n / 1000).toFixed(n >= 10_000 ? 0 : 1)}K`;
    return String(n);
}

function PluginIcon({ src, size = 38 }: { src?: string; size?: number }) {
    const [broken, setBroken] = useState(false);
    if (src && !broken) {
        return <img className={'nx-rust-icon'} src={src} alt={''} width={size} height={size} loading={'lazy'} onError={() => setBroken(true)} />;
    }
    return (
        <span className={'nx-rust-icon is-blank'} style={{ width: size, height: size }}>
            <Fa icon={'puzzle-piece'} />
        </span>
    );
}

export default function RustPage({ id }: { id: string }) {
    const queryClient = useQueryClient();
    const key = ['nexora', 'rust', id];
    const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
        queryKey: key,
        queryFn: () => getRust(id),
        staleTime: 20_000,
        retry: 0,
    });
    const versions = useQuery({
        queryKey: ['nexora', 'rust-versions', id],
        queryFn: () => getRustUpdates(id),
        enabled: Boolean(data?.can.read) && (data?.installed.length ?? 0) > 0,
        staleTime: 5 * 60_000,
        retry: 0,
    });
    const [tab, setTab] = useState<Tab>('plugins');
    const refresh = () => {
        void refetch();
        void queryClient.invalidateQueries({ queryKey: ['nexora', 'rust-versions', id] });
    };

    if (isError) {
        return (
            <div className={'nx-page'}>
                <div className={'nx-empty'}>
                    <Fa icon={'triangle-exclamation'} />
                    <p>{errorText(error)}</p>
                    <button type={'button'} className={'nx-btn'} onClick={() => refetch()}>
                        Try again
                    </button>
                </div>
            </div>
        );
    }

    const updates = Object.values(versions.data?.plugins ?? {}).filter((v) => v.update).length;

    return (
        <div className={'nx-page nx-rust'}>
            <PageHeader
                game={'rust'}
                icon={'puzzle-piece'}
                eyebrow={'Rust'}
                title={'Rust Mods'}
                description={'Oxide and Carbon plugins from uMod and the plugin framework – all in one place.'}
                actions={
                    <button type={'button'} className={'nx-btn nx-btn-sm'} onClick={refresh} disabled={isFetching}>
                        <Fa icon={'rotate'} className={isFetching ? 'fa-spin' : undefined} /> Refresh
                    </button>
                }
            />

            {isLoading || !data ? (
                <div className={'nx-rust-fw is-loading'}>
                    {[0, 1, 2].map((i) => (
                        <div key={i} className={'nx-rust-fw-opt'}>
                            <span className={'nx-skel'} style={{ width: '45%', height: 14 }} />
                            <span className={'nx-skel short'} />
                        </div>
                    ))}
                </div>
            ) : (
                <FrameworkCard id={id} data={data} onChanged={refresh} />
            )}

            <div className={'nx-rust-tabs'}>
                <div className={'nx-tabs'} role={'tablist'}>
                    <button type={'button'} role={'tab'} data-active={tab === 'plugins'} onClick={() => setTab('plugins')}>
                        <Fa icon={'puzzle-piece'} /> Plugins <span>{data?.installed.length ?? 0}</span>
                    </button>
                    <button type={'button'} role={'tab'} data-active={tab === 'browse'} onClick={() => setTab('browse')}>
                        <Fa icon={'store'} /> Browse uMod
                    </button>
                </div>
                {updates > 0 && tab !== 'plugins' && (
                    <button type={'button'} className={'nx-badge is-warn nx-rust-updates-chip'} onClick={() => setTab('plugins')}>
                        <Fa icon={'circle-up'} /> {updates} update{updates === 1 ? '' : 's'}
                    </button>
                )}
            </div>

            {data && tab === 'plugins' && (
                <InstalledTab id={id} data={data} versions={versions.data?.plugins} checking={versions.isFetching} onCheck={() => versions.refetch()} onChanged={refresh} onBrowse={() => setTab('browse')} />
            )}
            {data && tab === 'browse' && <BrowseTab id={id} data={data} versions={versions.data?.plugins} onChanged={refresh} />}
        </div>
    );
}

/* ---------------------------------------------------------------- framework */

function FrameworkCard({ id, data, onChanged }: { id: string; data: RustOverview; onChanged: () => void }) {
    const [busy, setBusy] = useState<Framework | null>(null);
    const fw = data.framework;
    const selected = frameworkOf(fw.variable?.value) ?? fw.installed;
    const running = ['running', 'starting'].includes(data.state);
    const options: Framework[] = ['vanilla', 'oxide', 'carbon'];

    const pick = async (f: Framework) => {
        if (!data.can.framework || f === selected || busy) return;
        const restart = running && data.can.restart;
        const ok = await askConfirm({
            title: `Switch to ${FRAMEWORKS[f].label}?`,
            text: restart
                ? `The server restarts now and the egg installs ${FRAMEWORKS[f].label} while it starts. Plugins and their settings stay in their folder.`
                : `The egg installs ${FRAMEWORKS[f].label} the next time the server starts. Plugins and their settings stay in their folder.`,
            icon: FRAMEWORKS[f].icon,
            confirm: restart ? 'Switch & restart' : 'Switch',
        });
        if (!ok) return;
        setBusy(f);
        try {
            const r = await setFramework(id, f, restart);
            toast.success(`${FRAMEWORKS[f].label} selected.`, { description: r.restarted ? 'The server is restarting.' : 'It is installed on the next start.' });
            onChanged();
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setBusy(null);
        }
    };

    return (
        <section className={'nx-rust-fw'} aria-label={'Plugin framework'}>
            {options.map((f) => {
                const info = FRAMEWORKS[f];
                const available = !fw.variable || fw.variable.options.includes(f);
                const isInstalled = fw.installed === f;
                const isSelected = selected === f;
                const clickable = data.can.framework && available && !isSelected;
                return (
                    <button
                        key={f}
                        type={'button'}
                        className={'nx-rust-fw-opt'}
                        data-fw={f}
                        data-active={isSelected || undefined}
                        disabled={!clickable && !isSelected}
                        aria-pressed={isSelected}
                        onClick={() => void pick(f)}
                        title={!available ? 'This egg does not offer it' : !data.can.framework ? 'You can not change the framework' : undefined}
                    >
                        <span className={'nx-rust-fw-icon'}>
                            <Fa icon={busy === f ? 'circle-notch' : info.icon} className={busy === f ? 'fa-spin' : undefined} />
                        </span>
                        <span className={'nx-rust-fw-text'}>
                            <strong>
                                {info.label}
                                {isInstalled && <em className={'nx-badge is-ok'}>Installed</em>}
                                {isSelected && !isInstalled && <em className={'nx-badge is-accent'}>On next start</em>}
                            </strong>
                            <small>{info.text}</small>
                        </span>
                        {isSelected && <Fa icon={'circle-check'} className={'nx-rust-fw-check'} />}
                    </button>
                );
            })}
            <p className={'nx-rust-fw-foot'}>
                <Fa icon={'folder-open'} /> Plugins: <code>{fw.plugins}</code>
                <span>·</span> Configs: <code>{fw.config}</code>
                {!fw.variable && (
                    <span className={'nx-rust-warn'}>
                        <Fa icon={'circle-info'} /> This egg has no FRAMEWORK variable, so the framework can not be switched here.
                    </span>
                )}
            </p>
        </section>
    );
}

/* ---------------------------------------------------------------- installed */

function InstalledTab({
    id,
    data,
    versions,
    checking,
    onCheck,
    onChanged,
    onBrowse,
}: {
    id: string;
    data: RustOverview;
    versions?: Record<string, PluginVersion>;
    checking: boolean;
    onCheck: () => void;
    onChanged: () => void;
    onBrowse: () => void;
}) {
    const navigate = useNavigate();
    const [q, setQ] = useState('');
    const [busy, setBusy] = useState<string | null>(null);
    const list = useMemo(() => {
        const s = q.trim().toLowerCase();
        return data.installed.filter((p) => !s || `${p.name} ${versions?.[p.name]?.title ?? ''} ${versions?.[p.name]?.author ?? ''}`.toLowerCase().includes(s));
    }, [data.installed, versions, q]);
    const outdated = data.installed.filter((p) => versions?.[p.name]?.update);
    const vanilla = data.framework.installed === 'vanilla';

    const run = async (label: string, fn: () => Promise<unknown>, done?: string) => {
        setBusy(label);
        try {
            await fn();
            if (done) toast.success(done);
            onChanged();
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setBusy(null);
        }
    };

    const updateAll = async () => {
        setBusy('all');
        let ok = 0;
        for (const p of outdated) {
            try {
                await installPlugin(id, p.name);
                ok++;
            } catch (e) {
                toast.error(`${p.name}: ${errorText(e)}`);
            }
        }
        setBusy(null);
        if (ok) toast.success(`${ok} plugin${ok === 1 ? '' : 's'} updated.`, { description: 'Oxide / Carbon reload them by themselves.' });
        onChanged();
    };

    if (!data.can.read) {
        return (
            <div className={'nx-empty'}>
                <Fa icon={'lock'} />
                <p>You need the permission to read files to see the plugins of this server.</p>
            </div>
        );
    }

    return (
        <Card className={'nx-rust-card'}>
            <div className={'esp-bar'}>
                <Search value={q} onChange={setQ} placeholder={'Search installed plugins'} />
                <div className={'esp-bar-actions'}>
                    <Btn icon={'arrows-rotate'} busy={checking} onClick={onCheck} disabled={data.installed.length === 0}>
                        Check for updates
                    </Btn>
                    {outdated.length > 0 && data.can.install && (
                        <Btn icon={'circle-up'} primary busy={busy === 'all'} onClick={() => void updateAll()}>
                            Update all ({outdated.length})
                        </Btn>
                    )}
                </div>
            </div>
            {data.error && (
                <p className={'nx-rust-error'}>
                    <Fa icon={'triangle-exclamation'} /> {data.error}
                </p>
            )}
            {data.installed.length === 0 ? (
                <div className={'nx-rust-empty'}>
                    <span className={'nx-rust-empty-art'}>
                        <Fa icon={vanilla ? 'leaf' : 'puzzle-piece'} />
                    </span>
                    <strong>{vanilla ? 'No plugin framework yet' : 'No plugins installed'}</strong>
                    <p>
                        {vanilla
                            ? 'Pick Oxide or Carbon above and start the server once. Then install plugins from uMod with one click.'
                            : 'Browse more than 2,000 free uMod plugins: kits, teleports, clans, economy, admin tools...'}
                    </p>
                    {!vanilla && (
                        <button type={'button'} className={'nx-btn nx-btn-primary nx-btn-sm'} onClick={onBrowse}>
                            <Fa icon={'store'} /> Browse uMod
                        </button>
                    )}
                </div>
            ) : (
                <div className={'nx-rust-list'} role={'list'}>
                    {list.map((p) => (
                        <InstalledRow
                            key={p.file}
                            p={p}
                            v={versions?.[p.name]}
                            checking={checking && !versions}
                            data={data}
                            busy={busy}
                            onUpdate={() => run(p.name, () => installPlugin(id, p.name), `${p.name} updated.`)}
                            onToggle={() => run(p.name, () => togglePlugin(id, p.file, !p.enabled), p.enabled ? `${p.name} disabled.` : `${p.name} enabled.`)}
                            onReload={() => run(p.name, () => reloadPlugin(id, p.name), `Reload of ${p.name} sent to the console.`)}
                            onConfig={() =>
                                navigate({ to: `/server/${id}/files/edit` as never, hash: encodePath(`${data.framework.config}/${p.name}.json`) } as never)
                            }
                            onDelete={async () => {
                                const ok = await askConfirm({
                                    title: `Remove ${p.name}?`,
                                    text: 'The plugin file is deleted. Its config file is deleted too; its data folder stays.',
                                    tone: 'danger',
                                    icon: 'trash-can',
                                    confirm: 'Remove',
                                });
                                if (ok) await run(p.name, () => deletePlugin(id, p.file, true), `${p.name} removed.`);
                            }}
                        />
                    ))}
                    {list.length === 0 && <p className={'nx-rust-none'}>No plugin matches “{q}”.</p>}
                </div>
            )}
        </Card>
    );
}

function InstalledRow({
    p,
    v,
    checking,
    data,
    busy,
    onUpdate,
    onToggle,
    onReload,
    onConfig,
    onDelete,
}: {
    p: RustPlugin;
    v?: PluginVersion;
    checking: boolean;
    data: RustOverview;
    busy: string | null;
    onUpdate: () => void;
    onToggle: () => void;
    onReload: () => void;
    onConfig: () => void;
    onDelete: () => void;
}) {
    const items: MenuItem[] = [
        { label: 'Edit config', icon: 'pen-to-square', onClick: onConfig, hidden: !data.can.update },
        { label: 'Reload in console', icon: 'rotate', onClick: onReload, hidden: !data.can.console || !p.enabled || data.state !== 'running' },
        { label: p.enabled ? 'Disable' : 'Enable', icon: p.enabled ? 'toggle-off' : 'toggle-on', onClick: onToggle, hidden: !data.can.update },
        { label: 'Open on uMod', icon: 'arrow-up-right-from-square', onClick: () => v?.url && window.open(v.url, '_blank', 'noopener'), hidden: !v?.url },
        { label: 'Remove', icon: 'trash-can', danger: true, onClick: onDelete, hidden: !data.can.delete },
    ];
    return (
        <div className={'nx-rust-row'} role={'listitem'} data-disabled={!p.enabled || undefined}>
            <PluginIcon src={v?.icon} />
            <div className={'nx-rust-row-main'}>
                <strong>
                    {v?.title || p.name}
                    {!p.enabled && <em className={'nx-badge'}>Disabled</em>}
                </strong>
                <small>
                    {v?.author ? `by ${v.author} · ` : ''}
                    {p.file} · {bytesText(p.size)}
                    {p.modified ? ` · ${relTime(p.modified)}` : ''}
                </small>
            </div>
            <div className={'nx-rust-row-ver'}>
                {checking ? (
                    <span className={'nx-skel'} style={{ width: 54 }} />
                ) : v?.version ? (
                    <code>v{v.version}</code>
                ) : (
                    <code className={'is-muted'}>—</code>
                )}
                {v?.update && (
                    <span className={'nx-badge is-warn'}>
                        <Fa icon={'arrow-up'} /> v{v.latest}
                    </span>
                )}
                {v && !v.umod && <span className={'nx-badge'}>Not on uMod</span>}
                {v && v.umod && !v.update && v.version && <span className={'nx-badge is-ok'}>Up to date</span>}
            </div>
            <div className={'nx-rust-row-actions'}>
                {v?.update && data.can.install && (
                    <Btn icon={'circle-up'} primary busy={busy === p.name} onClick={onUpdate}>
                        Update
                    </Btn>
                )}
                {data.can.update && (
                    <button
                        type={'button'}
                        role={'switch'}
                        className={'nx-switch'}
                        aria-checked={p.enabled}
                        aria-label={p.enabled ? `Disable ${p.name}` : `Enable ${p.name}`}
                        title={p.enabled ? 'Disable' : 'Enable'}
                        disabled={busy === p.name}
                        onClick={onToggle}
                    >
                        <span />
                    </button>
                )}
                <Kebab items={items} />
            </div>
        </div>
    );
}

/* ---------------------------------------------------------------- browse */

const SORTS: Record<UmodSort, string> = { downloads: 'Most popular', updated: 'Recently updated', newest: 'Newest', watchers: 'Most watched', title: 'A – Z' };

function BrowseTab({ id, data, versions, onChanged }: { id: string; data: RustOverview; versions?: Record<string, PluginVersion>; onChanged: () => void }) {
    const [input, setInput] = useState('');
    const [q, setQ] = useState('');
    const [sort, setSort] = useState<UmodSort>('downloads');
    const [page, setPage] = useState(1);
    const [busy, setBusy] = useState<string | null>(null);
    useEffect(() => {
        const t = setTimeout(() => {
            setQ(input.trim());
            setPage(1);
        }, 350);
        return () => clearTimeout(t);
    }, [input]);
    const result = useQuery({
        queryKey: ['nexora', 'umod', id, q, sort, page],
        queryFn: () => searchUmod(id, q, sort, page),
        placeholderData: keepPreviousData,
        staleTime: 5 * 60_000,
        retry: 0,
    });
    const installed = useMemo(() => new Map(data.installed.map((p) => [p.name.toLowerCase(), p])), [data.installed]);
    const vanilla = data.framework.installed === 'vanilla';

    const install = async (item: UmodItem) => {
        setBusy(item.name);
        try {
            const r = await installPlugin(id, item.name);
            toast.success(`${r.title || item.title} v${r.version || item.version} installed.`, {
                description: data.state === 'running' ? `${data.framework.installed === 'carbon' ? 'Carbon' : 'Oxide'} loads it right away.` : 'It loads when the server starts.',
            });
            onChanged();
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setBusy(null);
        }
    };

    return (
        <div className={'nx-rust-browse'}>
            <div className={'nx-rust-browse-bar'}>
                <Search value={input} onChange={setInput} placeholder={'Search uMod: kits, teleport, clans, economy...'} />
                <div className={'nx-rust-sorts'} role={'radiogroup'} aria-label={'Sort'}>
                    {(Object.keys(SORTS) as UmodSort[]).map((s) => (
                        <button key={s} type={'button'} role={'radio'} aria-checked={sort === s} data-active={sort === s} onClick={() => {
                                setSort(s);
                                setPage(1);
                            }}>
                            {SORTS[s]}
                        </button>
                    ))}
                </div>
            </div>
            {vanilla && (
                <p className={'nx-rust-hint'}>
                    <Fa icon={'circle-info'} /> Install Oxide or Carbon first (above), then start the server once.
                </p>
            )}
            {result.isError ? (
                <div className={'nx-empty'}>
                    <p>{errorText(result.error)}</p>
                    <button type={'button'} className={'nx-btn'} onClick={() => result.refetch()}>
                        Try again
                    </button>
                </div>
            ) : (
                <div className={'nx-rust-grid' + (result.isFetching ? ' is-fetching' : '')}>
                    {!result.data
                        ? Array.from({ length: 6 }).map((_, i) => (
                              <div key={i} className={'nx-rust-item is-skeleton'}>
                                  <span className={'nx-skel'} style={{ width: '55%', height: 14 }} />
                                  <span className={'nx-skel'} />
                                  <span className={'nx-skel short'} />
                              </div>
                          ))
                        : result.data.items.map((item) => {
                              const mine = installed.get(item.name.toLowerCase());
                              const v = versions?.[item.name];
                              return (
                                  <article key={item.name} className={'nx-rust-item'} data-installed={mine ? true : undefined}>
                                      <header>
                                          <PluginIcon src={item.icon} size={44} />
                                          <div>
                                              <strong title={item.title}>{item.title}</strong>
                                              <small>by {item.author || 'unknown'}</small>
                                          </div>
                                      </header>
                                      <p>{item.description || 'No description.'}</p>
                                      <div className={'nx-rust-item-meta'}>
                                          <span title={`${item.downloads.toLocaleString()} downloads`}>
                                              <Fa icon={'download'} /> {item.downloads_short || compact(item.downloads)}
                                          </span>
                                          {item.version && (
                                              <span>
                                                  <Fa icon={'code-branch'} /> v{item.version}
                                              </span>
                                          )}
                                          {item.updated && (
                                              <span title={new Date(item.updated).toLocaleString()}>
                                                  <Fa icon={'clock'} /> {relTime(item.updated)}
                                              </span>
                                          )}
                                      </div>
                                      {item.tags.length > 0 && (
                                          <div className={'nx-rust-tags'}>
                                              {item.tags.map((t) => (
                                                  <span key={t}>{t}</span>
                                              ))}
                                          </div>
                                      )}
                                      <footer>
                                          {item.url && (
                                              <a className={'nx-rust-link'} href={item.url} target={'_blank'} rel={'noopener noreferrer'}>
                                                  uMod <Fa icon={'arrow-up-right-from-square'} />
                                              </a>
                                          )}
                                          {!item.installable ? (
                                              <span className={'nx-badge'}>External download</span>
                                          ) : mine && !v?.update ? (
                                              <span className={'nx-badge is-ok'}>
                                                  <Fa icon={'check'} /> Installed
                                              </span>
                                          ) : (
                                              <button
                                                  type={'button'}
                                                  className={'nx-btn nx-btn-sm nx-btn-primary'}
                                                  disabled={!data.can.install || vanilla || busy !== null}
                                                  onClick={() => void install(item)}
                                              >
                                                  <Fa icon={busy === item.name ? 'circle-notch' : mine ? 'circle-up' : 'plus'} className={busy === item.name ? 'fa-spin' : undefined} />
                                                  {mine ? 'Update' : 'Install'}
                                              </button>
                                          )}
                                      </footer>
                                  </article>
                              );
                          })}
                    {result.data && result.data.items.length === 0 && <p className={'nx-rust-none'}>No plugins found for “{q}”.</p>}
                </div>
            )}
            {result.data && result.data.pages > 1 && (
                <div className={'nx-plg-pager'}>
                    <button type={'button'} className={'nx-btn nx-btn-sm'} disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                        <Fa icon={'chevron-left'} /> Previous
                    </button>
                    <span>
                        Page {result.data.page} of {result.data.pages} · {result.data.total.toLocaleString()} plugins
                    </span>
                    <button type={'button'} className={'nx-btn nx-btn-sm'} disabled={page >= result.data.pages} onClick={() => setPage((p) => p + 1)}>
                        Next <Fa icon={'chevron-right'} />
                    </button>
                </div>
            )}
        </div>
    );
}

/* ---------------------------------------------------------------- wipe */

const WIPES: Record<WipeType, { title: string; text: string; icon: string }> = {
    map: { title: 'Map wipe', text: 'New map: buildings, items on the map and player positions are removed. Blueprints stay.', icon: 'map' },
    blueprints: { title: 'Blueprint wipe', text: 'Everyone has to learn their blueprints again. The map stays.', icon: 'scroll' },
    full: { title: 'Full wipe', text: 'A completely fresh start: map, blueprints, deaths, identities and team data.', icon: 'broom' },
};

export type WipeData = Pick<RustOverview, 'wipe' | 'state'> & { can: { wipe: boolean } };

export function WipeTab({ id, data, onChanged }: { id: string; data: WipeData; onChanged: () => void }) {
    const [type, setType] = useState<WipeType>('map');
    const [seedMode, setSeedMode] = useState<'keep' | 'random' | 'custom'>('random');
    const [seed, setSeed] = useState('');
    const [start, setStart] = useState(true);
    const [step, setStep] = useState<string | null>(null);
    const saves = Array.isArray(data.wipe.saves) ? null : data.wipe.saves;
    const running = !['offline', 'unknown'].includes(data.state);
    const seedApplies = type !== 'blueprints' && data.wipe.seed !== null;

    const go = async () => {
        if (!data.can.wipe) return;
        if (seedMode === 'custom' && seedApplies && !/^\d{1,10}$/.test(seed)) {
            toast.error('Type a seed: numbers only.');
            return;
        }
        const ok = await askConfirm({
            title: `${WIPES[type].title}?`,
            text: `${WIPES[type].text}${running ? ' The server is stopped first.' : ''} This can not be undone – make a backup first if you are unsure.`,
            tone: 'danger',
            icon: 'broom',
            confirm: running ? 'Stop & wipe' : 'Wipe now',
        });
        if (!ok) return;
        try {
            if (running) {
                setStep('Stopping the server (Rust saves first)…');
                await stopForWipe(id);
                const until = Date.now() + 240_000;
                for (;;) {
                    await sleep(2500);
                    const s = await getRustState(id).catch(() => ({ state: 'unknown' }));
                    if (s.state === 'offline') break;
                    if (Date.now() > until) throw new Error('The server did not stop in 4 minutes. Stop or kill it, then wipe again.');
                }
            }
            setStep('Wiping…');
            const r = await wipeServer(id, { type, seed: seedApplies ? seedMode : 'keep', seed_value: seedMode === 'custom' ? seed : undefined, start });
            if (r.running) throw new Error('The server is still running. Stop it and try again.');
            toast.success(`${WIPES[type].title} done.`, {
                description: `${r.removed?.length ?? 0} files removed${r.seed ? ` · new seed ${r.seed}` : ''}${r.started ? ' · server starting' : ''}.`,
            });
            onChanged();
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setStep(null);
        }
    };

    return (
        <div className={'nx-rust-wipe'}>
            <div className={'nx-rust-wipe-opts'} role={'radiogroup'} aria-label={'Wipe type'}>
                {(Object.keys(WIPES) as WipeType[]).map((w) => (
                    <button key={w} type={'button'} role={'radio'} aria-checked={type === w} data-active={type === w} data-type={w} onClick={() => setType(w)}>
                        <span className={'nx-rust-wipe-icon'}>
                            <Fa icon={WIPES[w].icon} />
                        </span>
                        <strong>{WIPES[w].title}</strong>
                        <small>{WIPES[w].text}</small>
                        {saves?.counts && (
                            <em>
                                {saves.counts[w]} file{saves.counts[w] === 1 ? '' : 's'} · {bytesText(saves.bytes?.[w] ?? 0)}
                            </em>
                        )}
                    </button>
                ))}
            </div>

            <Card className={'nx-rust-wipe-card'}>
                <div className={'nx-rust-wipe-grid'}>
                    <div>
                        <h3>World</h3>
                        <dl>
                            <dt>Save folder</dt>
                            <dd>
                                <code>server/{data.wipe.identity}</code>
                            </dd>
                            <dt>Map file</dt>
                            <dd>{saves?.map ? <code>{saves.map}</code> : <span className={'is-muted'}>none yet</span>}</dd>
                            {saves?.map_modified && (
                                <>
                                    <dt>Last save</dt>
                                    <dd>{relTime(saves.map_modified)}</dd>
                                </>
                            )}
                            {data.wipe.size !== null && (
                                <>
                                    <dt>World size</dt>
                                    <dd>{data.wipe.size}</dd>
                                </>
                            )}
                            {data.wipe.seed !== null && (
                                <>
                                    <dt>Seed</dt>
                                    <dd>{data.wipe.seed || <span className={'is-muted'}>random</span>}</dd>
                                </>
                            )}
                        </dl>
                    </div>
                    <div>
                        <h3>Options</h3>
                        {seedApplies ? (
                            <div className={'nx-rust-seed'}>
                                <span>New map seed</span>
                                <div className={'nx-tabs'}>
                                    {(['random', 'keep', 'custom'] as const).map((m) => (
                                        <button key={m} type={'button'} data-active={seedMode === m} onClick={() => setSeedMode(m)}>
                                            {m === 'random' ? 'Random' : m === 'keep' ? 'Keep' : 'Custom'}
                                        </button>
                                    ))}
                                </div>
                                {seedMode === 'custom' && (
                                    <input className={'nx-rust-input'} inputMode={'numeric'} maxLength={10} placeholder={'e.g. 1337'} value={seed} onChange={(e) => setSeed(e.target.value.replace(/\D/g, ''))} />
                                )}
                            </div>
                        ) : (
                            <p className={'nx-rust-hint'}>{type === 'blueprints' ? 'A blueprint wipe keeps the map and its seed.' : 'This egg has no WORLD_SEED variable.'}</p>
                        )}
                        <label className={'nx-rust-check'}>
                            <input type={'checkbox'} checked={start} onChange={(e) => setStart(e.target.checked)} />
                            <span>Start the server when the wipe is done</span>
                        </label>
                        <button type={'button'} className={'nx-btn nx-btn-danger nx-rust-wipe-btn'} disabled={!data.can.wipe || step !== null} onClick={() => void go()}>
                            <Fa icon={step ? 'circle-notch' : 'broom'} className={step ? 'fa-spin' : undefined} />
                            {step ?? (running ? `Stop & ${WIPES[type].title.toLowerCase()}` : WIPES[type].title)}
                        </button>
                        {!data.can.wipe && <p className={'nx-rust-hint'}>You are not allowed to wipe this server.</p>}
                    </div>
                </div>
            </Card>
        </div>
    );
}
