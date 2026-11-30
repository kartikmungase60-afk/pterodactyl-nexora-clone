/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:9bd24f8414
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { request } from '@/nexora/dashboard/api';
import type { ServerDetails } from '@/nexora/dashboard/api';
import PageHeader from '@/nexora/PageHeader';
import ManagerTiles, { managerKey } from '@/nexora/fivem/ManagerTiles';

interface Channel {
    id: 'recommended' | 'latest' | 'optional' | 'critical';
    label: string;
    text: string;
    build: string;
    txadmin: string;
    current: boolean;
    supported_until: string;
}

interface Build {
    build: string;
    url: string;
    date: string;
    tags: Channel['id'][];
    current: boolean;
    eol: string;
}

interface ArtifactsData {
    error?: string;
    current: { build: string; status?: 'supported' | 'eol' | 'unsupported' | 'unknown'; supported_until?: string; eol?: string };
    channels: Channel[];
    builds?: Build[];
    listing_error?: string;
    can_update: boolean;
    missing_variable?: string;
    server_status?: string;
    clean?: boolean;
    clear_cache?: boolean;
}

type Filter = 'all' | 'recommended' | 'latest';

const PAGE = 30;

const TAG_LABEL: Record<Channel['id'], string> = { recommended: 'Recommended', latest: 'Latest', optional: 'Optional', critical: 'Critical' };

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

const STATUS: Record<string, { label: string; cls: string; icon: string }> = {
    supported: { label: 'Supported', cls: 'is-ok', icon: 'circle-check' },
    eol: { label: 'End of life', cls: 'is-warn', icon: 'clock' },
    unsupported: { label: 'Too old - will not start', cls: 'is-bad', icon: 'circle-xmark' },
    unknown: { label: 'Unknown build', cls: '', icon: 'circle-question' },
};

const pad = (n: number) => String(n).padStart(2, '0');

/** "2026-10-21 16:12:14" in the viewer's time zone. */
function stamp(value?: string): string {
    if (!value) return '';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return value;
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function date(value?: string): string {
    if (!value) return '';
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

const isPast = (value?: string) => {
    if (!value) return false;
    const t = new Date(value).getTime();
    return !Number.isNaN(t) && t < Date.now();
};

/** FiveM Manager addon: /server/<id>/artifacts – game build, txAdmin, cache and every FXServer build, one click to install. */
export default function ArtifactsPage({ id }: { id: string }) {
    const queryClient = useQueryClient();
    const key = ['nexora', 'fivem', id];
    const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
        queryKey: key,
        queryFn: () => request<ArtifactsData>('GET', `/nexora/api/servers/${id}/fivem`),
        staleTime: 60_000,
        retry: 0,
    });
    const [confirm, setConfirm] = useState<Build | null>(null);
    const [busy, setBusy] = useState(false);
    const [installing, setInstalling] = useState<{ build: string; started: number } | null>(null);
    const [filter, setFilter] = useState<Filter>('all');
    const [search, setSearch] = useState('');
    const [limit, setLimit] = useState(PAGE);
    const sawInstalling = useRef(false);

    // While the reinstall runs, follow the server status until it is installed again.
    const { data: server } = useQuery({
        queryKey: ['nexora', 'server', id],
        queryFn: () => request<ServerDetails>('GET', `/nexora/api/servers/${id}`),
        refetchInterval: installing ? 3000 : false,
        staleTime: 5_000,
    });
    useEffect(() => {
        if (!installing || !server) return;
        if (server.status === 'installing') sawInstalling.current = true;
        const done = (sawInstalling.current || Date.now() - installing.started > 20_000) && server.status !== 'installing';
        if (!done) return;
        setInstalling(null);
        sawInstalling.current = false;
        queryClient.invalidateQueries({ queryKey: key });
        queryClient.invalidateQueries({ queryKey: managerKey(id) });
        if (server.status === 'install_failed' || server.status === 'reinstall_failed') {
            toast.error('The install script failed. Open the console to see why.');
        } else {
            toast.success(`FXServer build ${installing.build} is installed.`, { description: 'Start the server to use it.' });
        }
    }, [server, installing]);

    useEffect(() => setLimit(PAGE), [filter, search]);

    const builds: Build[] = useMemo(() => {
        if (data?.builds?.length) return data.builds;
        // Older backend: only the channels.
        return (data?.channels ?? []).map((c) => ({ build: c.build, url: '', date: '', tags: [c.id], current: c.current, eol: '' }));
    }, [data]);

    const recommended = Number(data?.channels.find((c) => c.id === 'recommended')?.build ?? 0);
    const shown = useMemo(() => {
        const q = search.replace(/\D/g, '');
        return builds.filter((b) => {
            if (q && !b.build.includes(q)) return false;
            if (filter === 'recommended') return b.tags.some((t) => t !== 'latest');
            if (filter === 'latest') return b.tags.includes('latest') || (recommended > 0 && Number(b.build) > recommended);
            return true;
        });
    }, [builds, filter, search, recommended]);

    const update = (b: Build) => {
        setBusy(true);
        request<{ build: string }>('POST', `/nexora/api/servers/${id}/fivem/update`, { build: b.build })
            .then((r) => {
                setConfirm(null);
                sawInstalling.current = false;
                setInstalling({ build: r.build, started: Date.now() });
                toast.success(`Installing build ${r.build}…`, { description: 'The server is reinstalling with the new artifacts.' });
                queryClient.invalidateQueries({ queryKey: ['nexora', 'server', id] });
            })
            .catch((e) => toast.error(errorText(e)))
            .finally(() => setBusy(false));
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

    const current = data?.current;
    const status = STATUS[current?.build ? current.status ?? 'unknown' : 'unknown'];
    const serverBusy = installing !== null || server?.status === 'installing';
    const canUpdate = !!data?.can_update && !serverBusy;

    return (
        <div className={'nx-page fxa-page fxm-page'}>
            <PageHeader
                game={'fivem'}
                icon={'sliders'}
                eyebrow={'FiveM'}
                title={'FiveM Manager'}
                description={'The installed FXServer build, the game build, txAdmin and the server cache – and every artifact, one click to install.'}
            />

            <ManagerTiles id={id} status={current?.build ? current.status ?? 'unknown' : 'unknown'} installing={serverBusy} />

            <header className={'fxa-head fxm-section'}>
                <div className={'fxa-head-text'}>
                    <h2>
                        <Fa icon={'boxes-stacked'} /> Artifacts
                    </h2>
                    <p>Every Linux build the FiveM runtime server publishes. The node downloads it, not your browser.</p>
                </div>
                <div className={'fxa-installed'}>
                    <span className={'fxa-installed-label'}>Installed</span>
                    {isLoading ? (
                        <span className={'nx-skel'} style={{ width: 70, height: 18 }} />
                    ) : current?.build ? (
                        <b>{current.build}</b>
                    ) : (
                        <b className={'is-muted'}>Egg default</b>
                    )}
                    {!isLoading && current?.build && (
                        <span className={'nx-badge ' + status.cls}>
                            <Fa icon={status.icon} /> {status.label}
                        </span>
                    )}
                    <button type={'button'} className={'fxa-icon-btn'} onClick={() => refetch()} disabled={isFetching} title={'Check for new builds'}>
                        <Fa icon={'rotate'} className={isFetching ? 'fa-spin' : undefined} />
                    </button>
                </div>
            </header>

            {serverBusy && (
                <div className={'fxa-progress'}>
                    <span className={'fxa-spinner'} />
                    <div>
                        <strong>Installing build {installing?.build ?? ''}</strong>
                        <small>The egg's install script is downloading and unpacking FXServer. This usually takes under a minute.</small>
                    </div>
                    <span className={'fxa-progress-bar'} />
                </div>
            )}

            {current?.build && current.status === 'eol' && (
                <div className={'fxa-alert is-warn'}>
                    <Fa icon={'clock'} /> Build {current.build} reached its end of life{current.eol ? ` on ${date(current.eol)}` : ''}. Update to the recommended build.
                </div>
            )}
            {current?.build && current.status === 'unsupported' && (
                <div className={'fxa-alert is-bad'}>
                    <Fa icon={'circle-xmark'} /> Build {current.build} is older than the critical build, so Cfx.re will not let it start. Update now.
                </div>
            )}
            {data?.error && (
                <div className={'fxa-alert is-bad'}>
                    <Fa icon={'plug-circle-xmark'} /> {data.error}
                </div>
            )}
            {data?.listing_error && (
                <div className={'fxa-alert is-warn'}>
                    <Fa icon={'circle-info'} /> {data.listing_error}
                </div>
            )}
            {data?.missing_variable && (
                <div className={'fxa-alert is-warn'}>
                    <Fa icon={'circle-info'} /> This egg has no <code>{data.missing_variable}</code> variable, so builds cannot be changed from here. An administrator can set the variable name in Theme Editor → Addons → FiveM Manager.
                </div>
            )}

            <div className={'fxa-tools'}>
                <div className={'fxa-seg'} role={'tablist'}>
                    {(['all', 'recommended', 'latest'] as Filter[]).map((f) => (
                        <button key={f} type={'button'} role={'tab'} aria-selected={filter === f} className={filter === f ? 'is-on' : ''} onClick={() => setFilter(f)}>
                            {f === 'all' ? 'All' : f === 'recommended' ? 'Recommended' : 'Latest'}
                        </button>
                    ))}
                </div>
                <label className={'fxa-search'}>
                    <Fa icon={'magnifying-glass'} />
                    <input type={'search'} inputMode={'numeric'} placeholder={'Search a build number'} value={search} onChange={(e) => setSearch(e.target.value)} />
                </label>
            </div>

            <div className={'fxa-rows'}>
                {isLoading &&
                    [0, 1, 2, 3, 4].map((i) => (
                        <div key={i} className={'fxa-r is-skeleton'}>
                            <span className={'nx-skel'} style={{ width: 70, height: 16 }} />
                            <span className={'nx-skel'} style={{ width: 130, height: 12 }} />
                        </div>
                    ))}
                {!isLoading && shown.length === 0 && (
                    <div className={'fxa-none'}>
                        <Fa icon={'box-open'} /> {search ? `No build matches "${search}".` : 'No builds here.'}
                    </div>
                )}
                {shown.slice(0, limit).map((b) => {
                    const eol = isPast(b.eol);
                    return (
                        <article key={b.build} className={'fxa-r' + (b.current ? ' is-current' : '')}>
                            <div className={'fxa-r-main'}>
                                <div className={'fxa-r-title'}>
                                    <strong>{b.build}</strong>
                                    {b.tags.map((t) => (
                                        <span key={t} className={'fxa-tag'} data-tag={t}>
                                            {TAG_LABEL[t]}
                                        </span>
                                    ))}
                                    {b.current && (
                                        <span className={'fxa-tag'} data-tag={'installed'}>
                                            Installed
                                        </span>
                                    )}
                                    {eol && (
                                        <span className={'fxa-tag'} data-tag={'eol'}>
                                            End of life
                                        </span>
                                    )}
                                </div>
                                <small>{b.date ? stamp(b.date) : 'No date published'}</small>
                            </div>
                            <div className={'fxa-r-actions'}>
                                {b.url && (
                                    <a className={'fxa-icon-btn'} href={b.url} target={'_blank'} rel={'noreferrer noopener'} title={'Open the download'}>
                                        <Fa icon={'arrow-up-right-from-square'} />
                                    </a>
                                )}
                                <button
                                    type={'button'}
                                    className={'fxa-install' + (b.current ? ' is-again' : '')}
                                    disabled={!canUpdate}
                                    onClick={() => setConfirm(b)}
                                    title={!data?.can_update ? 'You cannot update this server' : undefined}
                                >
                                    <Fa icon={b.current ? 'rotate-right' : 'download'} /> {b.current ? 'Reinstall' : 'Install'}
                                </button>
                            </div>
                        </article>
                    );
                })}
            </div>
            {shown.length > limit && (
                <button type={'button'} className={'fxa-more'} onClick={() => setLimit((l) => l + PAGE)}>
                    Show more <span>({shown.length - limit} left)</span>
                </button>
            )}

            <p className={'fxa-foot'}>
                <Fa icon={'circle-info'} /> Builds come from Cfx.re. Installing a build reinstalls the server with the egg's install script: the server stops,
                {data?.clean ? ' the old artifact folder (alpine) is replaced,' : ''}
                {data?.clear_cache ? ' the cache folder is cleared,' : ''} and your resources, server.cfg and txData stay.
            </p>

            {confirm && (
                <div className={'nx-modal-wrap'} onMouseDown={(e) => e.target === e.currentTarget && !busy && setConfirm(null)}>
                    <div className={'nx-modal fxa-modal'} role={'dialog'} aria-modal={'true'}>
                        <div className={'nx-modal-head'}>
                            <span className={'fxa-card-icon'}>
                                <Fa icon={'download'} />
                            </span>
                            <strong>Install build {confirm.build}?</strong>
                        </div>
                        <ul className={'fxa-steps'}>
                            <li>
                                <Fa icon={'power-off'} /> The server stops and reinstalls (usually under a minute).
                            </li>
                            {data?.clean && (
                                <li>
                                    <Fa icon={'trash-can'} /> The old artifact folder <code>alpine</code> is deleted.
                                </li>
                            )}
                            {data?.clear_cache && (
                                <li>
                                    <Fa icon={'broom'} /> The <code>cache</code> folder is cleared.
                                </li>
                            )}
                            <li>
                                <Fa icon={'shield-halved'} /> Resources, server.cfg and txData are not touched.
                            </li>
                        </ul>
                        <div className={'fxa-modal-actions'}>
                            <button type={'button'} className={'nx-btn'} onClick={() => setConfirm(null)} disabled={busy}>
                                Cancel
                            </button>
                            <button type={'button'} className={'nx-btn nx-btn-primary'} onClick={() => update(confirm)} disabled={busy}>
                                {busy ? <Fa icon={'spinner'} className={'fa-spin'} /> : <Fa icon={'download'} />} Install build {confirm.build}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
