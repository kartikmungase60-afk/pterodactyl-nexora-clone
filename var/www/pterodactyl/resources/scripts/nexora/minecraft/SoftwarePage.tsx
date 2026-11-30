/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:3182c3de6c
 */
import { useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { request, sendPower } from '@/nexora/dashboard/api';

interface SwType {
    id: string;
    name: string;
    icon: string;
    color: string;
    description: string;
    deprecated: boolean;
    experimental: boolean;
    builds: number;
    versions: number;
}
interface SwIndex {
    error?: string;
    groups: { id: string; label: string; types: SwType[] }[];
    current: { type: string; version: string; build: string; java?: number; installed_at?: string } | null;
    can: { install: boolean };
}
interface SwVersion {
    id: string;
    type: string;
    supported: boolean;
    java: number;
    builds: number;
    created: string;
    latest: string;
}
interface SwBuild {
    id: number;
    name: string;
    number: number;
    project: string;
    experimental: boolean;
    created: string;
    size: number;
    changes: string[];
}
interface Step {
    type: string;
    label: string;
    size: number;
    state?: 'wait' | 'run' | 'done' | 'error';
    message?: string;
    bytes?: number;
}

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');
const mb = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const date = (iso: string) => (iso ? new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '');
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function TypeIcon({ type, size = 40 }: { type?: Pick<SwType, 'icon' | 'name' | 'color'>; size?: number }) {
    const [broken, setBroken] = useState(false);
    if (!type) return <span className={'sw-icon'} style={{ width: size, height: size }} />;
    return (
        <span className={'sw-icon'} style={{ width: size, height: size, background: type.color ? `${type.color}33` : undefined }}>
            {type.icon && !broken ? <img src={type.icon} alt={''} loading={'lazy'} onError={() => setBroken(true)} /> : <Fa icon={'cube'} />}
        </span>
    );
}

/** Server Software addon: /server/<id>/software */
export default function SoftwarePage({ id }: { id: string }) {
    const queryClient = useQueryClient();
    const base = `/nexora/api/servers/${id}/software`;
    const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ['nexora', 'sw', id], queryFn: () => request<SwIndex>('GET', base), staleTime: 60_000, retry: 0 });
    const [type, setType] = useState<SwType | null>(null);
    const [version, setVersion] = useState<SwVersion | null>(null);
    const [q, setQ] = useState('');
    const [snapshots, setSnapshots] = useState(false);
    const [confirm, setConfirm] = useState<SwBuild | null>(null);
    const [steps, setSteps] = useState<Step[] | null>(null);
    const [result, setResult] = useState<'done' | 'error' | null>(null);
    const running = useRef(false);

    const versions = useQuery({
        queryKey: ['nexora', 'sw', id, type?.id],
        queryFn: () => request<{ versions: SwVersion[] }>('GET', `${base}/${type!.id}/versions`),
        enabled: Boolean(type),
        staleTime: 300_000,
        retry: 0,
    });
    const builds = useQuery({
        queryKey: ['nexora', 'sw', id, type?.id, version?.id],
        queryFn: () => request<{ builds: SwBuild[] }>('GET', `${base}/${type!.id}/versions/${encodeURIComponent(version!.id)}`),
        enabled: Boolean(type && version),
        staleTime: 300_000,
        retry: 0,
    });

    const allTypes = useMemo(() => (data?.groups ?? []).flatMap((g) => g.types), [data]);
    const currentType = allTypes.find((t) => t.id === data?.current?.type);
    const shownVersions = useMemo(() => {
        const needle = q.trim().toLowerCase();
        return (versions.data?.versions ?? []).filter((v) => (snapshots || v.type === 'release') && (!needle || v.id.toLowerCase().includes(needle)));
    }, [versions.data, q, snapshots]);
    const hasSnapshots = (versions.data?.versions ?? []).some((v) => v.type !== 'release');

    const patch = (i: number, s: Partial<Step>) => setSteps((all) => (all ? all.map((x, j) => (j === i ? { ...x, ...s } : x)) : all));

    const install = async (build: SwBuild) => {
        if (!type || !version || running.current) return;
        running.current = true;
        setConfirm(null);
        setResult(null);
        try {
            const plan = await request<{ plan: string; steps: Step[] }>('POST', `${base}/install`, { type: type.id, version: version.id, build: build.id });
            const list = plan.steps.map((s) => ({ ...s, state: 'wait' as const }));
            setSteps(list);
            for (let i = 0; i < list.length; i++) {
                patch(i, { state: 'run' });
                let r = await request<{ state: string; message?: string; bytes?: number; size?: number }>('POST', `${base}/step`, { plan: plan.plan, index: i });
                patch(i, { message: r.message, bytes: r.bytes });
                const started = Date.now();
                while (r.state === 'pending') {
                    await sleep(list[i].type === 'download' ? 1500 : 2000);
                    r = await request('POST', `${base}/check`, { plan: plan.plan, index: i });
                    patch(i, { message: r.message, bytes: r.bytes });
                    if (Date.now() - started > 16 * 60_000) throw new Error('This step took too long.');
                }
                patch(i, { state: 'done', message: r.message });
            }
            setResult('done');
            toast.success(`${type.name} ${version.id} is installed.`, { description: 'Start the server to use it.' });
            queryClient.invalidateQueries({ queryKey: ['nexora', 'sw', id] });
            queryClient.invalidateQueries({ queryKey: ['nexora', 'server', id] });
        } catch (e) {
            setResult('error');
            setSteps((all) => (all ? all.map((s) => (s.state === 'run' ? { ...s, state: 'error', message: errorText(e) } : s)) : all));
            toast.error(errorText(e));
        } finally {
            running.current = false;
        }
    };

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

    return (
        <div className={'nx-page sw'}>
            <section className={'sw-hero'}>
                <TypeIcon type={currentType} size={52} />
                <div className={'sw-hero-text'}>
                    <small>Installed software</small>
                    {data?.current ? (
                        <strong>
                            {currentType?.name ?? data.current.type} {data.current.version} <span>{data.current.build}</span>
                        </strong>
                    ) : (
                        <strong className={'is-muted'}>{isLoading ? '…' : 'Not installed with Nexora yet'}</strong>
                    )}
                    <p>Pick the software, then a version, then a build. The node fetches it straight from the project that publishes it, and the startup command, the jar and the Java image are set to match. The server is stopped first and left stopped when it finishes.</p>
                </div>
            </section>

            {data?.error && <div className={'fxa-alert is-bad'}>{data.error}</div>}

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
                                <span className={'fxa-spinner'} /> Installing {type?.name} {version?.id}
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
                                    {s.type === 'download' && s.state === 'run' && s.size > 0 && (
                                        <span className={'sw-bar'}>
                                            <span style={{ width: `${Math.min(100, ((s.bytes ?? 0) / s.size) * 100)}%` }} />
                                        </span>
                                    )}
                                    {(s.message || (s.type === 'download' && s.size > 0)) && (
                                        <small>
                                            {s.type === 'download' && s.size > 0 ? `${mb(s.bytes ?? 0)} / ${mb(s.size)}` : ''}
                                            {s.type === 'download' && s.size > 0 && s.message ? ' · ' : ''}
                                            {s.message}
                                        </small>
                                    )}
                                </div>
                            </li>
                        ))}
                    </ol>
                    {result && (
                        <div className={'sw-progress-actions'}>
                            {result === 'done' && (
                                <button type={'button'} className={'nx-btn nx-btn-primary'} onClick={() => sendPower(id, 'start').then(() => toast.success('Starting the server…')).catch((e) => toast.error(errorText(e)))}>
                                    <Fa icon={'play'} /> Start the server
                                </button>
                            )}
                            <button type={'button'} className={'nx-btn'} onClick={() => setSteps(null)}>
                                Close
                            </button>
                        </div>
                    )}
                </section>
            )}

            {!type && (
                <section className={'sw-card'}>
                    <h3>Server software</h3>
                    {isLoading && <span className={'nx-skel'} />}
                    {(data?.groups ?? []).map((g) => (
                        <div key={g.id} className={'sw-group'}>
                            <h4>{g.label}</h4>
                            <div className={'sw-types'}>
                                {g.types.map((t) => (
                                    <button
                                        key={t.id}
                                        type={'button'}
                                        className={'sw-type' + (data?.current?.type === t.id ? ' is-current' : '')}
                                        onClick={() => {
                                            setType(t);
                                            setVersion(null);
                                            setQ('');
                                        }}
                                        title={t.description}
                                    >
                                        <TypeIcon type={t} />
                                        <span className={'sw-type-text'}>
                                            <strong>
                                                {t.name}
                                                {t.deprecated && <em className={'sw-tag is-bad'}>EOL</em>}
                                                {t.experimental && <Fa icon={'triangle-exclamation'} className={'sw-warn'} title={'Experimental'} />}
                                                {data?.current?.type === t.id && <em className={'sw-tag is-ok'}>Installed</em>}
                                            </strong>
                                            <small>
                                                {t.versions.toLocaleString()} versions · {t.builds.toLocaleString()} builds
                                            </small>
                                        </span>
                                    </button>
                                ))}
                            </div>
                        </div>
                    ))}
                </section>
            )}

            {type && !version && (
                <section className={'sw-card'}>
                    <div className={'sw-head'}>
                        <button type={'button'} className={'nx-icon-btn'} onClick={() => setType(null)} aria-label={'Back'}>
                            <Fa icon={'arrow-left'} />
                        </button>
                        <TypeIcon type={type} size={34} />
                        <div>
                            <h3>{type.name}</h3>
                            <small>Pick a Minecraft version</small>
                        </div>
                        <label className={'nx-search sw-search'}>
                            <Fa icon={'magnifying-glass'} />
                            <input type={'search'} placeholder={'Search versions'} value={q} onChange={(e) => setQ(e.target.value)} />
                        </label>
                        {hasSnapshots && (
                            <button type={'button'} className={'nx-btn nx-btn-sm'} data-active={snapshots || undefined} onClick={() => setSnapshots((v) => !v)}>
                                <Fa icon={snapshots ? 'eye' : 'eye-slash'} /> Snapshots
                            </button>
                        )}
                    </div>
                    {versions.isLoading && <span className={'nx-skel'} />}
                    {versions.isError && <p className={'pm-note'}>{errorText(versions.error)}</p>}
                    <div className={'sw-versions'}>
                        {shownVersions.map((v) => (
                            <button key={v.id} type={'button'} className={'sw-version' + (data?.current?.type === type.id && data.current.version === v.id ? ' is-current' : '')} onClick={() => setVersion(v)}>
                                <strong>{v.id}</strong>
                                <small>
                                    {v.java ? `Java ${v.java} · ` : ''}
                                    {v.builds} build{v.builds === 1 ? '' : 's'}
                                </small>
                                {!v.supported && <em className={'sw-tag'}>old</em>}
                                {v.type !== 'release' && <em className={'sw-tag is-warn'}>{v.type}</em>}
                            </button>
                        ))}
                        {versions.data && shownVersions.length === 0 && <p className={'pm-note'}>No versions match.</p>}
                    </div>
                </section>
            )}

            {type && version && (
                <section className={'sw-card'}>
                    <div className={'sw-head'}>
                        <button type={'button'} className={'nx-icon-btn'} onClick={() => setVersion(null)} aria-label={'Back'}>
                            <Fa icon={'arrow-left'} />
                        </button>
                        <TypeIcon type={type} size={34} />
                        <div>
                            <h3>
                                {type.name} {version.id}
                            </h3>
                            <small>{version.java ? `Needs Java ${version.java} · ` : ''}pick a build – the newest is first</small>
                        </div>
                    </div>
                    {builds.isLoading && <span className={'nx-skel'} />}
                    {builds.isError && <p className={'pm-note'}>{errorText(builds.error)}</p>}
                    <div className={'sw-builds'}>
                        {(builds.data?.builds ?? []).map((b, i) => (
                            <div key={b.id} className={'sw-build' + (i === 0 ? ' is-latest' : '')}>
                                <div className={'sw-build-main'}>
                                    <strong>
                                        {b.name || `#${b.number}`}
                                        {i === 0 && <em className={'sw-tag is-ok'}>Latest</em>}
                                        {b.experimental && <em className={'sw-tag is-warn'}>Experimental</em>}
                                        {data?.current?.type === type.id && data.current.version === version.id && data.current.build === b.name && <em className={'sw-tag'}>Installed</em>}
                                    </strong>
                                    <small>{[date(b.created), b.size ? mb(b.size) : ''].filter(Boolean).join(' · ')}</small>
                                    {b.changes.length > 0 && (
                                        <ul>
                                            {b.changes.slice(0, 2).map((c, j) => (
                                                <li key={j}>{c}</li>
                                            ))}
                                        </ul>
                                    )}
                                </div>
                                <button type={'button'} className={'nx-btn nx-btn-sm ' + (i === 0 ? 'nx-btn-primary' : '')} disabled={!data?.can.install || Boolean(steps && !result)} onClick={() => setConfirm(b)} title={!data?.can.install ? 'You cannot change the server software' : undefined}>
                                    <Fa icon={'download'} /> Install
                                </button>
                            </div>
                        ))}
                    </div>
                </section>
            )}

            {confirm && type && version && (
                <div className={'nx-modal-wrap'} onMouseDown={(e) => e.target === e.currentTarget && setConfirm(null)}>
                    <div className={'nx-modal fxa-modal'} role={'dialog'} aria-modal={'true'}>
                        <div className={'nx-modal-head'}>
                            <TypeIcon type={type} size={34} />
                            <strong>
                                Install {type.name} {version.id} {confirm.name}?
                            </strong>
                        </div>
                        <ul className={'fxa-steps'}>
                            <li>
                                <Fa icon={'power-off'} /> The server is stopped and stays stopped until you start it.
                            </li>
                            <li>
                                <Fa icon={'file-arrow-down'} /> The server jar (and libraries) are replaced.
                            </li>
                            {version.java > 0 && (
                                <li>
                                    <Fa icon={'mug-hot'} /> Java {version.java} is selected when the egg has that image.
                                </li>
                            )}
                            <li>
                                <Fa icon={'shield-halved'} /> Worlds, plugins, mods and configs are kept. Going back to an older Minecraft version can break a world – make a backup first.
                            </li>
                        </ul>
                        <div className={'fxa-modal-actions'}>
                            <button type={'button'} className={'nx-btn'} onClick={() => setConfirm(null)}>
                                Cancel
                            </button>
                            <button type={'button'} className={'nx-btn nx-btn-primary'} onClick={() => void install(confirm)}>
                                <Fa icon={'download'} /> Install
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
