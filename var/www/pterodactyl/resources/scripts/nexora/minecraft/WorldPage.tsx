/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:198a580c73
 */
import { useMemo, useRef, useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { request, sendPower } from '@/nexora/dashboard/api';
import { askConfirm } from '@/nexora/dialog';
import { Bar, Btn, Card, Empty, ErrorRow, Modal, Search, Skeleton, errorText } from '@/nexora/server/ui';

interface World {
    id: number;
    name: string;
    description: string;
    image: string;
}

interface CfMap {
    id: string;
    name: string;
    summary: string;
    author: string;
    downloads: number;
    image: string;
    url: string;
    updated: string;
}

interface CfFile {
    id: string;
    name: string;
    file: string;
    size: number;
    date: string;
    versions: string[];
    downloadable: boolean;
}

interface CfPage {
    items: CfMap[];
    total: number;
    page: number;
    pages: number;
}

interface WorldData {
    curseforge: boolean;
    worlds: World[];
    level: string;
    can: { install: boolean };
    allow_url: boolean;
    mode: 'backup' | 'delete';
    autostart: boolean;
}

interface Step {
    type: string;
    label: string;
    size: number;
    state?: 'wait' | 'run' | 'done' | 'error';
    message?: string;
    bytes?: number;
}

interface StepResult {
    state: string;
    message?: string;
    bytes?: number;
    size?: number;
}

const mb = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const count = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));
const day = (iso: string) => (iso ? new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '');

/** World Installer addon (Theme Editor → Addons): /server/<id>/world */
export default function WorldPage({ id }: { id: string }) {
    const queryClient = useQueryClient();
    const base = `/nexora/api/servers/${id}/world`;
    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: ['nexora', 'world', id],
        queryFn: () => request<WorldData>('GET', base),
        retry: 0,
    });
    const [q, setQ] = useState('');
    const [term, setTerm] = useState('');
    const [sort, setSort] = useState('popular');
    const [page, setPage] = useState(1);
    const [pick, setPick] = useState<CfMap | null>(null);
    const [url, setUrl] = useState('');
    const [name, setName] = useState('');
    const [steps, setSteps] = useState<Step[] | null>(null);
    const [title, setTitle] = useState('');
    const [result, setResult] = useState<'done' | 'error' | null>(null);
    const running = useRef(false);

    const cf = useQuery({
        queryKey: ['nexora', 'world', id, 'cf', term, sort, page],
        queryFn: () => request<CfPage>('GET', `${base}/search?q=${encodeURIComponent(term)}&sort=${sort}&page=${page}`),
        enabled: Boolean(data?.curseforge),
        retry: 0,
        placeholderData: keepPreviousData,
    });
    const files = useQuery({
        queryKey: ['nexora', 'world', id, 'files', pick?.id],
        queryFn: () => request<{ files: CfFile[] }>('GET', `${base}/files/${pick?.id}`),
        enabled: pick !== null,
        retry: 0,
    });

    const worlds = useMemo(() => {
        const needle = term.trim().toLowerCase();
        return (data?.worlds ?? []).filter((w) => !needle || `${w.name} ${w.description}`.toLowerCase().includes(needle));
    }, [data, term]);

    const patch = (i: number, p: Partial<Step>) => setSteps((all) => (all ? all.map((s, n) => (n === i ? { ...s, ...p } : s)) : all));

    const install = async (label: string, body: Record<string, unknown>) => {
        if (!data || running.current) return;
        const ok = await askConfirm({
            title: `Install ${label}?`,
            text:
                data.mode === 'backup'
                    ? `The server is stopped and the world is replaced. Your current world "${data.level}" is kept in a backup folder.`
                    : `The server is stopped and the world is replaced. Your current world "${data.level}" is deleted. Back up anything important first.`,
            tone: 'warn',
            icon: 'earth-europe',
            confirm: 'Install',
        });
        if (!ok) return;

        running.current = true;
        setTitle(label);
        setResult(null);
        try {
            const plan = await request<{ plan: string; steps: Step[] }>('POST', `${base}/install`, body);
            const list = plan.steps.map((s) => ({ ...s, state: 'wait' as const }));
            setSteps(list);
            for (let i = 0; i < list.length; i++) {
                patch(i, { state: 'run' });
                let r = await request<StepResult>('POST', `${base}/step`, { plan: plan.plan, index: i });
                patch(i, { message: r.message, bytes: r.bytes });
                const started = Date.now();
                while (r.state === 'pending') {
                    await sleep(list[i].type === 'download' ? 1500 : 2000);
                    r = await request<StepResult>('POST', `${base}/check`, { plan: plan.plan, index: i });
                    patch(i, { message: r.message, bytes: r.bytes });
                    if (Date.now() - started > 16 * 60_000) throw new Error('This step took too long.');
                }
                patch(i, { state: 'done', message: r.message });
            }
            setResult('done');
            toast.success(`${label} is installed.`, { description: data.autostart ? undefined : 'Start the server to play on it.' });
            void queryClient.invalidateQueries({ queryKey: ['nexora', 'world', id] });
        } catch (e) {
            setResult('error');
            setSteps((all) => (all ? all.map((s) => (s.state === 'run' ? { ...s, state: 'error', message: errorText(e) } : s)) : all));
            toast.error(errorText(e));
        } finally {
            running.current = false;
        }
    };

    const busy = steps !== null && result === null;
    const canInstall = Boolean(data?.can.install) && !busy;

    return (
        <div className={'nx-page'}>
            <Card>
                <Bar title={'World Manager'} sub={'Maps from CurseForge, installed straight onto the server.'} />
                <div className={'esp-body'}>
                    {isLoading ? (
                        <Skeleton rows={3} />
                    ) : isError ? (
                        <ErrorRow error={error} retry={() => void refetch()} />
                    ) : (
                        <>
                            <div className={'nx-egs-current'}>
                                <span className={'nx-egs-logo'}>
                                    <Fa icon={'earth-europe'} />
                                </span>
                                <div>
                                    <small>Current world folder</small>
                                    <strong>{data?.level}</strong>
                                    <em>{data?.mode === 'backup' ? 'Kept as a backup folder when you install a new world' : 'Deleted when you install a new world'}</em>
                                </div>
                            </div>
                            {data && !data.can.install && (
                                <p className={'nx-egs-note'}>
                                    <Fa icon={'lock'} /> You are not allowed to install worlds on this server.
                                </p>
                            )}
                            <form
                                className={'nx-wld-search'}
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    setPage(1);
                                    setTerm(q.trim());
                                }}
                            >
                                <Search value={q} onChange={setQ} placeholder={'Search maps...'} />
                                {data?.curseforge && (
                                    <select
                                        className={'prop-input'}
                                        value={sort}
                                        onChange={(e) => {
                                            setSort(e.target.value);
                                            setPage(1);
                                        }}
                                    >
                                        <option value={'popular'}>Most popular</option>
                                        <option value={'downloads'}>Most downloads</option>
                                        <option value={'updated'}>Recently updated</option>
                                        <option value={'featured'}>Featured</option>
                                        <option value={'name'}>Name</option>
                                    </select>
                                )}
                                <Btn primary type={'submit'} icon={'magnifying-glass'}>
                                    Search
                                </Btn>
                            </form>
                        </>
                    )}
                </div>
            </Card>

            {steps && (
                <section className={'sw-card sw-progress'}>
                    <h3>
                        {result === 'done' ? (
                            <>
                                <Fa icon={'circle-check'} /> Installed
                            </>
                        ) : result === 'error' ? (
                            <>
                                <Fa icon={'circle-xmark'} /> Install stopped
                            </>
                        ) : (
                            <>
                                <span className={'fxa-spinner'} /> Installing {title}
                            </>
                        )}
                    </h3>
                    <ol className={'sw-steps'}>
                        {steps.map((s, i) => (
                            <li key={i} data-state={s.state}>
                                <span className={'sw-step-dot'}>
                                    {s.state === 'done' ? <Fa icon={'check'} /> : s.state === 'error' ? <Fa icon={'xmark'} /> : s.state === 'run' ? <span className={'fxa-spinner'} /> : i + 1}
                                </span>
                                <div>
                                    <strong>{s.label}</strong>
                                    {(s.message || (s.type === 'download' && (s.bytes ?? 0) > 0)) && (
                                        <small>
                                            {s.type === 'download' && (s.bytes ?? 0) > 0 ? mb(s.bytes ?? 0) : ''}
                                            {s.type === 'download' && (s.bytes ?? 0) > 0 && s.message ? ' · ' : ''}
                                            {s.message}
                                        </small>
                                    )}
                                </div>
                            </li>
                        ))}
                    </ol>
                    {result && (
                        <div className={'sw-progress-actions'}>
                            {result === 'done' && !data?.autostart && (
                                <Btn primary icon={'play'} onClick={() => sendPower(id, 'start').then(() => toast.success('Starting the server…')).catch((e) => toast.error(errorText(e)))}>
                                    Start the server
                                </Btn>
                            )}
                            <Btn onClick={() => setSteps(null)}>Close</Btn>
                        </div>
                    )}
                </section>
            )}

            {data && !data.curseforge && (
                <p className={'nx-egs-note'}>
                    <Fa icon={'circle-info'} /> CurseForge maps are not set up yet. The admin has to add a CurseForge API key in the Theme Editor (Addons → Worlds).
                </p>
            )}

            {data?.curseforge && (
                <section className={'nx-egs-group'}>
                    <h3>
                        CurseForge maps{cf.data ? ` · ${count(cf.data.total)}` : ''}
                    </h3>
                    {cf.isLoading ? (
                        <Skeleton rows={3} />
                    ) : cf.isError ? (
                        <ErrorRow error={cf.error} retry={() => void cf.refetch()} />
                    ) : cf.data && cf.data.items.length === 0 ? (
                        <Empty icon={'earth-europe'} title={'No maps found'} text={'Try another search.'} />
                    ) : (
                        <>
                            <div className={'nx-egs-grid'}>
                                {cf.data?.items.map((m) => (
                                    <article key={m.id} className={'nx-egs-card'}>
                                        <span className={'nx-egs-logo'}>
                                            {m.image ? <img src={m.image} alt={''} className={'nx-wld-img'} loading={'lazy'} /> : <Fa icon={'earth-europe'} />}
                                        </span>
                                        <div className={'nx-egs-main'}>
                                            <strong>{m.name}</strong>
                                            <small className={'nx-wld-meta'}>
                                                {m.author && `by ${m.author} · `}
                                                <Fa icon={'download'} /> {count(m.downloads)}
                                            </small>
                                            {m.summary && <p>{m.summary}</p>}
                                        </div>
                                        <Btn primary icon={'download'} disabled={!canInstall} onClick={() => setPick(m)}>
                                            Install
                                        </Btn>
                                    </article>
                                ))}
                            </div>
                            {cf.data && cf.data.pages > 1 && (
                                <div className={'nx-wld-pager'}>
                                    <Btn icon={'chevron-left'} disabled={page <= 1 || cf.isFetching} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                                        Previous
                                    </Btn>
                                    <span>
                                        Page {cf.data.page} of {cf.data.pages}
                                    </span>
                                    <Btn icon={'chevron-right'} disabled={page >= cf.data.pages || cf.isFetching} onClick={() => setPage((p) => p + 1)}>
                                        Next
                                    </Btn>
                                </div>
                            )}
                        </>
                    )}
                </section>
            )}

            {pick && (
                <Modal title={pick.name} text={'Pick the version to install.'} onClose={() => setPick(null)} wide>
                    {files.isLoading ? (
                        <Skeleton rows={3} />
                    ) : files.isError ? (
                        <ErrorRow error={files.error} retry={() => void files.refetch()} />
                    ) : (
                        <div className={'nx-wld-files'}>
                            {(files.data?.files ?? []).length === 0 && <p>No files were found for this map.</p>}
                            {(files.data?.files ?? []).map((f) => (
                                <div key={f.id} className={'nx-wld-file'}>
                                    <div>
                                        <strong>{f.name}</strong>
                                        <small>
                                            {[f.versions.join(', '), f.size > 0 ? mb(f.size) : '', day(f.date)].filter(Boolean).join(' · ')}
                                        </small>
                                    </div>
                                    {f.downloadable ? (
                                        <Btn
                                            primary
                                            icon={'download'}
                                            disabled={!canInstall}
                                            onClick={() => {
                                                const map = pick;
                                                setPick(null);
                                                void install(map.name, { project: map.id, file: f.id, name: map.name });
                                            }}
                                        >
                                            Install
                                        </Btn>
                                    ) : (
                                        <a className={'esp-btn'} href={pick.url} target={'_blank'} rel={'noopener noreferrer'}>
                                            <Fa icon={'arrow-up-right-from-square'} /> <span>On CurseForge</span>
                                        </a>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </Modal>
            )}

            {data && data.allow_url && (
                <Card>
                    <Bar title={'Custom world'} sub={'Paste a direct link to a .zip file that contains a Minecraft world.'} />
                    <div className={'esp-body nx-wld-custom'}>
                        <input
                            className={'esp-input'}
                            type={'url'}
                            value={url}
                            maxLength={500}
                            placeholder={'https://example.com/my-world.zip'}
                            onChange={(e) => setUrl(e.target.value)}
                        />
                        <input className={'esp-input'} type={'text'} value={name} maxLength={80} placeholder={'Name (optional)'} onChange={(e) => setName(e.target.value)} />
                        <Btn
                            primary
                            icon={'download'}
                            disabled={!canInstall || url.trim() === ''}
                            onClick={() => void install(name.trim() || 'Custom world', { url: url.trim(), name: name.trim() })}
                        >
                            Install
                        </Btn>
                    </div>
                </Card>
            )}

            {data && !data.curseforge && data.worlds.length === 0 && !data.allow_url && (
                <Empty icon={'earth-europe'} title={'No worlds yet'} text={'The admin has not set up any world source yet.'} />
            )}

            {worlds.length > 0 && (
                <section className={'nx-egs-group'}>
                    <h3>Library</h3>
                    <div className={'nx-egs-grid'}>
                        {worlds.map((w) => (
                            <article key={w.id} className={'nx-egs-card'}>
                                <span className={'nx-egs-logo'}>
                                    {w.image ? <img src={w.image} alt={''} className={'nx-wld-img'} loading={'lazy'} /> : <Fa icon={'earth-europe'} />}
                                </span>
                                <div className={'nx-egs-main'}>
                                    <strong>{w.name}</strong>
                                    {w.description && <p>{w.description}</p>}
                                </div>
                                <Btn primary icon={'download'} disabled={!canInstall} onClick={() => void install(w.name, { world: w.id })}>
                                    Install
                                </Btn>
                            </article>
                        ))}
                    </div>
                </section>
            )}
        </div>
    );
}
