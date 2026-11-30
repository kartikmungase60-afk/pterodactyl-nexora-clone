/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:2825384726
 */
import { useEffect, useMemo, useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import GameLogo from '@/nexora/GameLogo';
import PageHeader from '@/nexora/PageHeader';
import { askConfirm } from '@/nexora/dialog';
import { sendPower } from '@/nexora/dashboard/api';
import { Btn, Kebab, Search, Toggle, bytesText, errorText, relTime } from '@/nexora/server/ui';
import type { MenuItem } from '@/nexora/server/ui';
import { entryFor, getDayz, lookupWorkshop, parseWorkshopId, saveDayz, searchWorkshop, syncKeys } from '@/nexora/dayz/api';
import type { DayzData, DayzMod, ModKind, WorkshopItem, WorkshopSort } from '@/nexora/dayz/api';

/*
 * DayZ Mods addon: /server/<id>/dayz
 *   Load order        the mods in the egg's variables (-mod= and -serverMod=), drag to reorder, client / server,
 *                     turn off without losing them, copy the .bikey files into keys/
 *   Browse Workshop   search the DayZ Steam Workshop (needs a Steam Web API key) or paste a link
 * The egg downloads workshop mods on the next start.
 */

type Tab = 'order' | 'browse';
type Draft = { entry: string; kind: ModKind; enabled: boolean; id: string | null; details: WorkshopItem | null; folder: string | null };

const KEY = (id: string) => ['nexora', 'dayz', id];

const toDraft = (m: DayzMod): Draft => ({ entry: m.entry, kind: m.kind, enabled: m.enabled, id: m.id, details: m.details, folder: m.folder });
const sig = (list: Draft[]) => JSON.stringify(list.map((m) => [m.entry, m.kind, m.enabled]));

function compact(n: number): string {
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 1000) return `${(n / 1000).toFixed(n >= 10_000 ? 0 : 1)}K`;
    return String(n);
}

function Thumb({ src, size = 44 }: { src?: string | null; size?: number }) {
    const [broken, setBroken] = useState(false);
    if (src && !broken) return <img className={'dz-thumb'} src={src} alt={''} width={size} height={size} loading={'lazy'} onError={() => setBroken(true)} />;
    return (
        <span className={'dz-thumb is-blank'} style={{ width: size, height: size }}>
            <Fa icon={'cube'} />
        </span>
    );
}

export default function DayzPage({ id }: { id: string }) {
    const queryClient = useQueryClient();
    const { data, isLoading, isError, error, refetch, isFetching } = useQuery({ queryKey: KEY(id), queryFn: () => getDayz(id), staleTime: 20_000, retry: 0 });
    const [tab, setTab] = useState<Tab>('order');
    const [draft, setDraft] = useState<Draft[]>([]);
    const [saved, setSaved] = useState('');
    const [busy, setBusy] = useState<string | null>(null);

    useEffect(() => {
        if (!data) return;
        const list = data.mods.map(toDraft);
        setDraft(list);
        setSaved(sig(list));
    }, [data]);

    const dirty = data !== undefined && sig(draft) !== saved;
    const inList = useMemo(() => new Set(draft.map((m) => m.id ?? m.entry.toLowerCase())), [draft]);

    const add = (items: WorkshopItem[], kind: ModKind = 'client') => {
        if (!data) return 0;
        let n = 0;
        setDraft((list) => {
            const next = [...list];
            for (const item of items) {
                if (next.some((m) => m.id === item.id)) continue;
                next.push({ entry: entryFor(data.format, item), kind, enabled: true, id: item.id, details: item, folder: null });
                n++;
            }
            return next;
        });
        return n;
    };

    const addWithRequired = async (item: WorkshopItem) => {
        setBusy(`add-${item.id}`);
        try {
            let required: WorkshopItem[] = [];
            if (data?.steam_key) {
                const r = await lookupWorkshop(id, item.id).catch(() => null);
                required = (r?.required ?? []).filter((x) => !inList.has(x.id));
            }
            if (required.length > 0) {
                const ok = await askConfirm({
                    title: `${item.title} needs ${required.length} more mod${required.length === 1 ? '' : 's'}`,
                    text: `Add ${required.map((r) => r.title).join(', ')} too? Required mods load first.`,
                    icon: 'link',
                    confirm: 'Add all',
                    cancel: 'Only this one',
                });
                if (ok) {
                    add(required);
                }
            }
            add([item]);
            toast.success(`${item.title} added.`, { description: 'Save to write it into the startup.' });
        } finally {
            setBusy(null);
        }
    };

    const save = async (restart: boolean) => {
        setBusy('save');
        try {
            const r = await saveDayz(
                id,
                draft.map((m) => ({ entry: m.entry, kind: m.kind, enabled: m.enabled })),
            );
            toast.success('Mods saved.', { description: `${r.client.length} client · ${r.server.length} server${r.disabled ? ` · ${r.disabled} off` : ''}` });
            if (restart && ['running', 'starting'].includes(r.state)) {
                await sendPower(id, 'restart');
                toast.success('The server is restarting and downloads the new mods.');
            }
            setSaved(sig(draft));
            void queryClient.invalidateQueries({ queryKey: KEY(id) });
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setBusy(null);
        }
    };

    const copyKeys = async () => {
        setBusy('keys');
        try {
            const r = await syncKeys(id);
            if (r.copied.length) toast.success(`${r.copied.length} key${r.copied.length === 1 ? '' : 's'} copied into keys/.`, { description: r.copied.slice(0, 6).join(', ') });
            else toast.success('All keys are already in keys/.');
            if (r.missing.length) toast.warning(`${r.missing.length} mod${r.missing.length === 1 ? ' is' : 's are'} not downloaded yet.`, { description: 'Start the server once, then copy the keys again.' });
            void refetch();
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setBusy(null);
        }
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

    const enabled = draft.filter((m) => m.enabled);
    const clientCount = enabled.filter((m) => m.kind === 'client').length;
    const serverCount = enabled.filter((m) => m.kind === 'server').length;
    const downloaded = enabled.filter((m) => m.folder).length;
    const running = data ? ['running', 'starting'].includes(data.state) : false;

    return (
        <div className={'nx-page dz-page'}>
            <PageHeader
                game={'dayz'}
                icon={'cubes'}
                eyebrow={'DayZ'}
                title={'DayZ Mods'}
                description={'Steam Workshop mods for your DayZ server: load order, client and server mods, keys – the server downloads them on the next start.'}
                actions={
                    <button type={'button'} className={'nx-btn nx-btn-sm'} onClick={() => refetch()} disabled={isFetching}>
                        <Fa icon={'rotate'} className={isFetching ? 'fa-spin' : undefined} /> Refresh
                    </button>
                }
            />

            <section className={'dz-tiles'}>
                <div className={'dz-tile'} data-tone={'client'}>
                    <span className={'dz-tile-icon'}>
                        <Fa icon={'layer-group'} />
                    </span>
                    <div>
                        <small>Client mods</small>
                        <b>{isLoading ? '–' : clientCount}</b>
                        <em>{data?.variables.client ? <code>-mod= · {data.variables.client.name}</code> : 'No mods variable'}</em>
                    </div>
                </div>
                <div className={'dz-tile'} data-tone={'server'}>
                    <span className={'dz-tile-icon'}>
                        <Fa icon={'server'} />
                    </span>
                    <div>
                        <small>Server mods</small>
                        <b>{isLoading ? '–' : serverCount}</b>
                        <em>{data?.variables.server ? <code>-serverMod= · {data.variables.server.name}</code> : 'No server mods variable'}</em>
                    </div>
                </div>
                <div className={'dz-tile'} data-tone={'dl'}>
                    <span className={'dz-tile-icon'}>
                        <Fa icon={'cloud-arrow-down'} />
                    </span>
                    <div>
                        <small>Downloaded</small>
                        <b>
                            {isLoading ? '–' : downloaded}
                            <span>/ {enabled.length}</span>
                        </b>
                        <em>{data && !data.can.files ? 'Needs the file permission' : 'Mod folders in the server'}</em>
                    </div>
                </div>
                <div className={'dz-tile'} data-tone={'keys'}>
                    <span className={'dz-tile-icon'}>
                        <Fa icon={'key'} />
                    </span>
                    <div>
                        <small>Keys</small>
                        <b>{isLoading ? '–' : data?.keys ?? 0}</b>
                        <em>.bikey files in keys/</em>
                    </div>
                    {data?.can.keys && (
                        <Btn icon={'copy'} busy={busy === 'keys'} onClick={() => void copyKeys()} disabled={enabled.length === 0}>
                            Copy keys
                        </Btn>
                    )}
                </div>
            </section>

            <div className={'nx-rust-tabs'}>
                <div className={'nx-tabs'} role={'tablist'}>
                    <button type={'button'} role={'tab'} data-active={tab === 'order'} onClick={() => setTab('order')}>
                        <Fa icon={'arrow-down-1-9'} /> Load order <span>{draft.length}</span>
                    </button>
                    <button type={'button'} role={'tab'} data-active={tab === 'browse'} onClick={() => setTab('browse')}>
                        <Fa icon={'steam'} brand /> Browse Workshop
                    </button>
                </div>
            </div>

            {isLoading || !data ? (
                <div className={'dz-list'}>
                    {[0, 1, 2].map((i) => (
                        <div key={i} className={'dz-row is-skeleton'}>
                            <span className={'nx-skel'} style={{ width: 44, height: 44, borderRadius: 10 }} />
                            <span className={'nx-skel'} style={{ width: '40%', height: 13 }} />
                        </div>
                    ))}
                </div>
            ) : tab === 'order' ? (
                <OrderTab id={id} data={data} draft={draft} setDraft={setDraft} onAdd={(item) => void addWithRequired(item)} onBrowse={() => setTab('browse')} />
            ) : (
                <BrowseTab id={id} data={data} inList={inList} busy={busy} onAdd={(item) => void addWithRequired(item)} />
            )}

            {dirty && (
                <div className={'dz-savebar'} role={'status'}>
                    <span>
                        <Fa icon={'circle-exclamation'} /> Unsaved changes to the mod list.
                    </span>
                    <Btn onClick={() => setDraft(data ? data.mods.map(toDraft) : [])} disabled={busy === 'save'}>
                        Discard
                    </Btn>
                    {running && data?.can.restart && (
                        <Btn icon={'rotate-right'} busy={busy === 'save'} onClick={() => void save(true)}>
                            Save & restart
                        </Btn>
                    )}
                    <Btn icon={'floppy-disk'} primary busy={busy === 'save'} onClick={() => void save(false)} disabled={!data?.can.edit}>
                        Save
                    </Btn>
                </div>
            )}
        </div>
    );
}

/* ---------------------------------------------------------------- load order */

function OrderTab({
    id,
    data,
    draft,
    setDraft,
    onAdd,
    onBrowse,
}: {
    id: string;
    data: DayzData;
    draft: Draft[];
    setDraft: (fn: (d: Draft[]) => Draft[]) => void;
    onAdd: (item: WorkshopItem) => void;
    onBrowse: () => void;
}) {
    const [link, setLink] = useState('');
    const [looking, setLooking] = useState(false);
    const [drag, setDrag] = useState<number | null>(null);
    const [over, setOver] = useState<number | null>(null);
    const can = data.can;

    const move = (from: number, to: number) =>
        setDraft((list) => {
            if (to < 0 || to >= list.length || from === to) return list;
            const next = [...list];
            const [m] = next.splice(from, 1);
            next.splice(to, 0, m);
            return next;
        });
    const patch = (i: number, p: Partial<Draft>) => setDraft((list) => list.map((m, j) => (j === i ? { ...m, ...p } : m)));
    const remove = (i: number) => setDraft((list) => list.filter((_, j) => j !== i));

    const addLink = async () => {
        const wid = parseWorkshopId(link);
        if (!wid) {
            // A local mod folder like @MyMod.
            const local = link.trim();
            if (/^@[A-Za-z0-9_\-. ]{1,63}$/.test(local)) {
                setDraft((list) => (list.some((m) => m.entry.toLowerCase() === local.toLowerCase()) ? list : [...list, { entry: local, kind: 'client', enabled: true, id: null, details: null, folder: null }]));
                setLink('');
                return;
            }
            toast.error('Paste a Steam Workshop link, a workshop ID or a folder name like @MyMod.');
            return;
        }
        setLooking(true);
        try {
            const r = await lookupWorkshop(id, wid);
            if (r.items[0]) onAdd(r.items[0]);
            setLink('');
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setLooking(false);
        }
    };

    return (
        <div className={'dz-order'}>
            {can.edit && (
                <div className={'dz-add'}>
                    <label className={'esp-search'}>
                        <Fa icon={'link'} />
                        <input
                            type={'text'}
                            value={link}
                            placeholder={'Paste a Workshop link, a workshop ID or @FolderName'}
                            onChange={(e) => setLink(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && void addLink()}
                        />
                    </label>
                    <Btn icon={'plus'} primary busy={looking} disabled={!link.trim()} onClick={() => void addLink()}>
                        Add mod
                    </Btn>
                </div>
            )}

            {draft.length === 0 ? (
                <div className={'rw-empty'}>
                    <GameLogo game={'dayz'} fallback={'cubes'} wrap={'dz-empty-art'} />
                    <strong>No mods yet</strong>
                    <p>Add Community Framework, admin tools, maps, vehicles… from the Steam Workshop. Paste a link above or browse the workshop.</p>
                    <Btn onClick={onBrowse}>
                        <Fa icon={'steam'} brand /> Browse Workshop
                    </Btn>
                </div>
            ) : (
                <div className={'dz-list'} role={'list'}>
                    {draft.map((m, i) => {
                        const items: MenuItem[] = [
                            { label: 'Move up', icon: 'arrow-up', onClick: () => move(i, i - 1), hidden: !can.edit || i === 0 },
                            { label: 'Move down', icon: 'arrow-down', onClick: () => move(i, i + 1), hidden: !can.edit || i === draft.length - 1 },
                            { label: 'Load first', icon: 'arrow-up-wide-short', onClick: () => move(i, 0), hidden: !can.edit || i === 0 },
                            { label: 'Open on Steam', icon: 'arrow-up-right-from-square', onClick: () => m.details?.url && window.open(m.details.url, '_blank', 'noopener'), hidden: !m.details?.url },
                            { label: 'Remove', icon: 'trash-can', danger: true, onClick: () => remove(i), hidden: !can.edit },
                        ];
                        return (
                            <div
                                key={m.entry}
                                role={'listitem'}
                                className={'dz-row'}
                                data-off={!m.enabled || undefined}
                                data-over={over === i && drag !== null && drag !== i ? (drag > i ? 'above' : 'below') : undefined}
                                draggable={can.edit}
                                onDragStart={(e) => {
                                    setDrag(i);
                                    e.dataTransfer.effectAllowed = 'move';
                                }}
                                onDragOver={(e) => {
                                    if (drag === null) return;
                                    e.preventDefault();
                                    setOver(i);
                                }}
                                onDragLeave={() => setOver((o) => (o === i ? null : o))}
                                onDrop={(e) => {
                                    e.preventDefault();
                                    if (drag !== null) move(drag, i);
                                    setDrag(null);
                                    setOver(null);
                                }}
                                onDragEnd={() => {
                                    setDrag(null);
                                    setOver(null);
                                }}
                            >
                                {can.edit && (
                                    <span className={'dz-grip'} aria-hidden>
                                        <Fa icon={'grip-vertical'} />
                                    </span>
                                )}
                                <span className={'dz-pos'}>{i + 1}</span>
                                <Thumb src={m.details?.preview} />
                                <div className={'dz-row-main'}>
                                    <strong title={m.details?.title || m.entry}>
                                        {m.details?.title || m.entry}
                                        {!m.enabled && <em className={'nx-badge'}>Off</em>}
                                    </strong>
                                    <small>
                                        <code>{m.entry}</code>
                                        {m.details?.size ? ` · ${bytesText(m.details.size)}` : ''}
                                        {m.details?.updated ? ` · updated ${relTime(m.details.updated)}` : ''}
                                        {!m.id && ' · local mod'}
                                    </small>
                                </div>
                                <span className={'dz-dl'} data-ok={m.folder ? true : undefined} title={m.folder ? `Folder ${m.folder}` : 'The server downloads it on the next start'}>
                                    <Fa icon={m.folder ? 'circle-check' : 'clock'} /> {m.folder ? 'Downloaded' : 'Next start'}
                                </span>
                                <div className={'dz-kind'} role={'radiogroup'} aria-label={'Mod type'}>
                                    {(['client', 'server'] as ModKind[]).map((k) => (
                                        <button
                                            key={k}
                                            type={'button'}
                                            role={'radio'}
                                            aria-checked={m.kind === k}
                                            data-active={m.kind === k}
                                            disabled={!can.edit || (k === 'server' && !can.server) || (k === 'client' && !can.client)}
                                            onClick={() => patch(i, { kind: k })}
                                            title={k === 'client' ? 'Players download it too (-mod=)' : 'Only the server loads it (-serverMod=)'}
                                        >
                                            {k === 'client' ? 'Client' : 'Server'}
                                        </button>
                                    ))}
                                </div>
                                {can.edit && <Toggle on={m.enabled} onChange={(v) => patch(i, { enabled: v })} label={m.enabled ? 'Turn off' : 'Turn on'} />}
                                <Kebab items={items} />
                            </div>
                        );
                    })}
                </div>
            )}
            <p className={'rw-foot'}>
                <Fa icon={'circle-info'} /> Mods load from top to bottom: frameworks like Community Framework (CF) and Dabs Framework go first. Turned off mods stay in the list for later. New
                mods are downloaded by the egg on the next start; then use “Copy keys” so players with the mods can join.
            </p>
        </div>
    );
}

/* ---------------------------------------------------------------- browse */

const SORTS: Record<WorkshopSort, string> = { popular: 'Most subscribed', trend: 'Trending', newest: 'Newest', updated: 'Recently updated' };

function BrowseTab({ id, data, inList, busy, onAdd }: { id: string; data: DayzData; inList: Set<string>; busy: string | null; onAdd: (item: WorkshopItem) => void }) {
    const [input, setInput] = useState('');
    const [q, setQ] = useState('');
    const [sort, setSort] = useState<WorkshopSort>('popular');
    const [page, setPage] = useState(1);
    useEffect(() => {
        const t = setTimeout(() => {
            setQ(input.trim());
            setPage(1);
        }, 400);
        return () => clearTimeout(t);
    }, [input]);
    const result = useQuery({
        queryKey: ['nexora', 'dayz-ws', id, q, sort, page],
        queryFn: () => searchWorkshop(id, q, sort, page),
        enabled: data.steam_key,
        placeholderData: keepPreviousData,
        staleTime: 10 * 60_000,
        retry: 0,
    });

    if (!data.steam_key) {
        return (
            <div className={'rw-empty'}>
                <span className={'dz-empty-art'}>
                    <Fa icon={'steam'} brand />
                </span>
                <strong>Workshop search is not set up</strong>
                <p>An administrator can add a free Steam Web API key in Theme Editor → Addons → DayZ Mods. Until then, paste a workshop link on the Load order tab – that always works.</p>
            </div>
        );
    }

    return (
        <div className={'nx-rust-browse'}>
            <div className={'nx-rust-browse-bar'}>
                <Search value={input} onChange={setInput} placeholder={'Search the DayZ Workshop: CF, trader, vehicles, map…'} />
                <div className={'nx-rust-sorts'} role={'radiogroup'} aria-label={'Sort'}>
                    {(Object.keys(SORTS) as WorkshopSort[]).map((s) => (
                        <button
                            key={s}
                            type={'button'}
                            role={'radio'}
                            aria-checked={sort === s}
                            data-active={sort === s}
                            onClick={() => {
                                setSort(s);
                                setPage(1);
                            }}
                        >
                            {SORTS[s]}
                        </button>
                    ))}
                </div>
            </div>
            {result.isError ? (
                <div className={'nx-empty'}>
                    <p>{errorText(result.error)}</p>
                    <button type={'button'} className={'nx-btn'} onClick={() => result.refetch()}>
                        Try again
                    </button>
                </div>
            ) : (
                <div className={'dz-grid' + (result.isFetching ? ' is-fetching' : '')}>
                    {!result.data
                        ? Array.from({ length: 8 }).map((_, i) => (
                              <div key={i} className={'dz-card is-skeleton'}>
                                  <span className={'nx-skel'} style={{ width: '100%', height: 120, borderRadius: 10 }} />
                                  <span className={'nx-skel'} style={{ width: '60%', height: 13 }} />
                              </div>
                          ))
                        : result.data.items.map((item) => {
                              const added = inList.has(item.id);
                              return (
                                  <article key={item.id} className={'dz-card'} data-added={added || undefined}>
                                      <div className={'dz-card-pic'}>
                                          {item.preview ? <img src={item.preview} alt={''} loading={'lazy'} /> : <Fa icon={'cube'} />}
                                          <span className={'dz-subs'} title={`${item.subscriptions.toLocaleString()} subscribers`}>
                                              <Fa icon={'users'} /> {compact(item.subscriptions)}
                                          </span>
                                      </div>
                                      <div className={'dz-card-body'}>
                                          <strong title={item.title}>{item.title}</strong>
                                          <p>{item.description || 'No description.'}</p>
                                          <div className={'nx-rust-item-meta'}>
                                              {item.size > 0 && (
                                                  <span>
                                                      <Fa icon={'hard-drive'} /> {bytesText(item.size)}
                                                  </span>
                                              )}
                                              {item.updated && (
                                                  <span>
                                                      <Fa icon={'clock'} /> {relTime(item.updated)}
                                                  </span>
                                              )}
                                          </div>
                                      </div>
                                      <footer>
                                          <a className={'nx-rust-link'} href={item.url} target={'_blank'} rel={'noopener noreferrer'}>
                                              Steam <Fa icon={'arrow-up-right-from-square'} />
                                          </a>
                                          {added ? (
                                              <span className={'nx-badge is-ok'}>
                                                  <Fa icon={'check'} /> In the list
                                              </span>
                                          ) : (
                                              <button type={'button'} className={'nx-btn nx-btn-sm nx-btn-primary'} disabled={!data.can.edit || busy !== null} onClick={() => onAdd(item)}>
                                                  <Fa icon={busy === `add-${item.id}` ? 'circle-notch' : 'plus'} className={busy === `add-${item.id}` ? 'fa-spin' : undefined} /> Add
                                              </button>
                                          )}
                                      </footer>
                                  </article>
                              );
                          })}
                    {result.data && result.data.items.length === 0 && <p className={'nx-rust-none'}>Nothing found for “{q}”.</p>}
                </div>
            )}
            {result.data && result.data.pages > 1 && (
                <div className={'nx-plg-pager'}>
                    <button type={'button'} className={'nx-btn nx-btn-sm'} disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                        <Fa icon={'chevron-left'} /> Previous
                    </button>
                    <span>
                        Page {result.data.page} of {result.data.pages} · {result.data.total.toLocaleString()} mods
                    </span>
                    <button type={'button'} className={'nx-btn nx-btn-sm'} disabled={page >= result.data.pages} onClick={() => setPage((p) => p + 1)}>
                        Next <Fa icon={'chevron-right'} />
                    </button>
                </div>
            )}
        </div>
    );
}
