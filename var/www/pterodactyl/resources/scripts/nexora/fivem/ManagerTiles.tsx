/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:8418f2577f
 */
import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { request, sendPower } from '@/nexora/dashboard/api';
import { askConfirm } from '@/nexora/dialog';
import { Toggle, errorText } from '@/nexora/server/ui';

/*
 * FiveM Manager: the four tiles on top of /server/<id>/artifacts.
 *   Installed build   what this panel last installed (the egg's Download URL variable)
 *   Game build        sv_enforceGameBuild in server.cfg (or the egg variable the startup uses)
 *   txAdmin           the egg's TXADMIN_ENABLE variable, its port and whether the server holds it
 *   Server cache      clears txData/<profile>/cache (and cache/) while the server is stopped
 */

export interface ManagerData {
    state: string;
    installed: { build: string; url: string };
    game: 'fivem' | 'redm';
    game_build: {
        value: string;
        source: 'cfg' | 'variable' | 'startup';
        file: string;
        variable: string;
        options: { build: string; label: string }[];
        can: boolean;
        enabled: boolean;
    };
    txadmin: {
        exists: boolean;
        variable: string;
        enabled: boolean;
        editable: boolean;
        port: number;
        port_source: string;
        allocated: boolean;
        url: string;
        can: boolean;
        shown: boolean;
    };
    cache: { paths: string[]; items: number; can: boolean; shown: boolean };
    can_update: boolean;
    can_restart: boolean;
}

const STATUS: Record<string, { label: string; cls: string; icon: string }> = {
    supported: { label: 'Supported', cls: 'is-ok', icon: 'circle-check' },
    eol: { label: 'End of life', cls: 'is-warn', icon: 'clock' },
    unsupported: { label: 'Too old', cls: 'is-bad', icon: 'circle-xmark' },
    unknown: { label: 'Unknown', cls: '', icon: 'circle-question' },
};

export const managerKey = (id: string) => ['nexora', 'fivem-manager', id];

export default function ManagerTiles({ id, status, installing }: { id: string; status?: string; installing?: boolean }) {
    const queryClient = useQueryClient();
    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: managerKey(id),
        queryFn: () => request<ManagerData>('GET', `/nexora/api/servers/${id}/fivem/manager`),
        staleTime: 10_000,
        refetchInterval: 15_000,
        retry: 0,
    });
    const refresh = () => void queryClient.invalidateQueries({ queryKey: managerKey(id) });

    if (isError) {
        return (
            <div className={'fxa-alert is-bad'}>
                <Fa icon={'triangle-exclamation'} /> {errorText(error)}
                <button type={'button'} className={'fxm-link'} onClick={() => refetch()}>
                    Try again
                </button>
            </div>
        );
    }

    return (
        <section className={'fxm-tiles'} aria-label={'FiveM Manager'}>
            <InstalledTile data={data} loading={isLoading} status={status} installing={installing} />
            {(!data || data.game_build.enabled) && <GameBuildTile id={id} data={data} loading={isLoading} onSaved={refresh} />}
            {(!data || data.txadmin.shown) && <TxAdminTile id={id} data={data} loading={isLoading} onSaved={refresh} />}
            {(!data || data.cache.shown) && <CacheTile id={id} data={data} loading={isLoading} onDone={refresh} />}
        </section>
    );
}

function Tile({ icon, tone, title, children }: { icon: string; tone: string; title: string; children: ReactNode }) {
    return (
        <article className={'fxm-tile'} data-tone={tone}>
            <header className={'fxm-tile-head'}>
                <span className={'fxm-tile-icon'}>
                    <Fa icon={icon} />
                </span>
                <strong>{title}</strong>
            </header>
            {children}
        </article>
    );
}

function TileSkeleton() {
    return (
        <div className={'fxm-tile-skel'}>
            <span className={'nx-skel'} style={{ width: '45%', height: 22 }} />
            <span className={'nx-skel'} style={{ width: '85%', height: 11 }} />
            <span className={'nx-skel'} style={{ width: '60%', height: 11 }} />
        </div>
    );
}

/* ---------------------------------------------------------------- installed build */

function InstalledTile({ data, loading, status, installing }: { data?: ManagerData; loading: boolean; status?: string; installing?: boolean }) {
    const s = STATUS[status ?? 'unknown'] ?? STATUS.unknown;
    return (
        <Tile icon={'box-open'} tone={'orange'} title={'Installed build'}>
            {loading || !data ? (
                <TileSkeleton />
            ) : (
                <>
                    <div className={'fxm-big'}>
                        {installing ? (
                            <span className={'fxm-big-muted'}>
                                <Fa icon={'circle-notch'} className={'fa-spin'} /> Installing…
                            </span>
                        ) : data.installed.build ? (
                            <b>{data.installed.build}</b>
                        ) : (
                            <span className={'fxm-big-muted'}>Egg default</span>
                        )}
                        {data.installed.build && !installing && (
                            <span className={'nx-badge ' + s.cls}>
                                <Fa icon={s.icon} /> {s.label}
                            </span>
                        )}
                    </div>
                    <p className={'fxm-text'}>What this panel last installed onto the server.</p>
                    <p className={'fxm-foot'}>
                        <Fa icon={'arrow-down'} /> Pick another build in the list below.
                    </p>
                </>
            )}
        </Tile>
    );
}

/* ---------------------------------------------------------------- game build */

function GameBuildTile({ id, data, loading, onSaved }: { id: string; data?: ManagerData; loading: boolean; onSaved: () => void }) {
    const gb = data?.game_build;
    const [value, setValue] = useState('');
    const [custom, setCustom] = useState(false);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (!gb) return;
        setValue(gb.value);
        setCustom(gb.value !== '' && !gb.options.some((o) => o.build === gb.value));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [gb?.value]);

    const where = !gb
        ? ''
        : gb.source === 'variable'
          ? `the ${gb.variable} variable of the startup`
          : gb.source === 'startup'
            ? 'the startup command of the egg'
            : gb.file || 'server.cfg';
    const dirty = !!gb && value !== gb.value && /^\d{3,5}$/.test(value);

    const save = async () => {
        if (!dirty) return;
        setBusy(true);
        try {
            await request('POST', `/nexora/api/servers/${id}/fivem/game-build`, { build: value });
            toast.success(`Game build ${value} saved.`, { description: data?.state === 'offline' ? 'It is used on the next start.' : 'Restart the server to use it.' });
            onSaved();
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setBusy(false);
        }
    };

    return (
        <Tile icon={'gamepad'} tone={'violet'} title={'Game build'}>
            {loading || !gb ? (
                <TileSkeleton />
            ) : (
                <>
                    <p className={'fxm-text'}>
                        <code>sv_enforceGameBuild</code> in {gb.source === 'cfg' ? <code>{where}</code> : where}.
                    </p>
                    <div className={'fxm-build-row'}>
                        {custom ? (
                            <input
                                className={'fxm-input'}
                                inputMode={'numeric'}
                                maxLength={5}
                                placeholder={'e.g. 3258'}
                                value={value}
                                disabled={!gb.can || busy}
                                onChange={(e) => setValue(e.target.value.replace(/\D/g, ''))}
                                onKeyDown={(e) => e.key === 'Enter' && void save()}
                            />
                        ) : (
                            <select className={'fxm-input'} value={value} disabled={!gb.can || busy} onChange={(e) => (e.target.value === '__custom' ? setCustom(true) : setValue(e.target.value))}>
                                {gb.value === '' && <option value={''}>Not set (oldest build)</option>}
                                {gb.options
                                    .slice()
                                    .reverse()
                                    .map((o) => (
                                        <option key={o.build} value={o.build}>
                                            {o.build} · {o.label}
                                        </option>
                                    ))}
                                <option value={'__custom'}>Other build…</option>
                            </select>
                        )}
                        <button type={'button'} className={'fxm-btn is-primary'} disabled={!gb.can || !dirty || busy} onClick={() => void save()}>
                            <Fa icon={busy ? 'circle-notch' : 'floppy-disk'} className={busy ? 'fa-spin' : undefined} /> Save
                        </button>
                    </div>
                    {custom && (
                        <button type={'button'} className={'fxm-link'} onClick={() => {
                                setCustom(false);
                                setValue(gb.value && gb.options.some((o) => o.build === gb.value) ? gb.value : gb.options[gb.options.length - 1]?.build ?? '');
                            }}
                        >
                            <Fa icon={'list'} /> Pick from the list
                        </button>
                    )}
                    <p className={'fxm-foot'}>
                        <Fa icon={'rotate-right'} />
                        {gb.source === 'startup'
                            ? 'Set in the egg, ask an administrator to change it.'
                            : !gb.can
                              ? 'You are not allowed to change it.'
                              : 'The server has to restart before a change here takes effect.'}
                    </p>
                </>
            )}
        </Tile>
    );
}

/* ---------------------------------------------------------------- txAdmin */

function TxAdminTile({ id, data, loading, onSaved }: { id: string; data?: ManagerData; loading: boolean; onSaved: () => void }) {
    const tx = data?.txadmin;
    const [busy, setBusy] = useState(false);
    const running = data ? ['running', 'starting'].includes(data.state) : false;

    const toggle = async (on: boolean) => {
        if (!tx?.can || busy) return;
        setBusy(true);
        try {
            await request('POST', `/nexora/api/servers/${id}/fivem/txadmin`, { enabled: on });
            onSaved();
            if (running && data?.can_restart) {
                const ok = await askConfirm({
                    title: on ? 'txAdmin turned on' : 'txAdmin turned off',
                    text: 'The server has to restart to use the change. Restart it now?',
                    icon: 'rotate-right',
                    confirm: 'Restart now',
                    cancel: 'Later',
                });
                if (ok) {
                    await sendPower(id, 'restart');
                    toast.success('The server is restarting.');
                }
            } else {
                toast.success(on ? 'txAdmin is on.' : 'txAdmin is off.', { description: 'Used on the next start.' });
            }
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setBusy(false);
        }
    };

    const portFrom = !tx ? '' : tx.port_source === 'default' ? 'txAdmin uses its default port' : tx.port_source === 'startup' ? 'The startup command puts txAdmin on' : `${tx.port_source} puts txAdmin on`;

    return (
        <Tile icon={'shield-halved'} tone={'cyan'} title={'txAdmin'}>
            {loading || !tx ? (
                <TileSkeleton />
            ) : !tx.exists ? (
                <>
                    <p className={'fxm-text'}>
                        This egg has no <code>{tx.variable}</code> variable, so txAdmin can not be switched here.
                    </p>
                    <p className={'fxm-foot'}>
                        <Fa icon={'circle-info'} /> An administrator can set the variable in Theme Editor → Addons → FiveM Manager.
                    </p>
                </>
            ) : (
                <>
                    <div className={'fxm-switch-row'}>
                        <span>
                            <strong>Run txAdmin</strong>
                            <code>{tx.variable}</code>
                        </span>
                        <Toggle on={tx.enabled} onChange={(v) => void toggle(v)} disabled={!tx.can || busy} label={'Run txAdmin'} />
                    </div>
                    {tx.allocated ? (
                        <span className={'fxm-pill is-ok'}>
                            <Fa icon={'plug-circle-check'} /> Port {tx.port}
                        </span>
                    ) : (
                        <span className={'fxm-pill is-warn'}>
                            <Fa icon={'plug-circle-xmark'} /> No allocation
                        </span>
                    )}
                    <p className={'fxm-text'}>
                        {tx.allocated ? (
                            <>
                                {portFrom} port {tx.port}, an allocation of this server.
                            </>
                        ) : (
                            <>
                                {portFrom} port {tx.port}, which this server holds no allocation on.
                            </>
                        )}
                    </p>
                    <div className={'fxm-actions'}>
                        {tx.url && tx.enabled ? (
                            <a className={'fxm-btn'} href={tx.url} target={'_blank'} rel={'noreferrer noopener'}>
                                <Fa icon={'arrow-up-right-from-square'} /> Open txAdmin
                            </a>
                        ) : (
                            <button type={'button'} className={'fxm-btn'} disabled title={!tx.enabled ? 'txAdmin is off' : 'The port is not an allocation of this server'}>
                                <Fa icon={'arrow-up-right-from-square'} /> Open txAdmin
                            </button>
                        )}
                    </div>
                </>
            )}
        </Tile>
    );
}

/* ---------------------------------------------------------------- cache */

function CacheTile({ id, data, loading, onDone }: { id: string; data?: ManagerData; loading: boolean; onDone: () => void }) {
    const cache = data?.cache;
    const [busy, setBusy] = useState(false);
    const stopped = data?.state === 'offline';
    const label = useMemo(() => (cache?.paths.length ? cache.paths.map((p) => `/${p}`).join(', ') : ''), [cache]);

    const clear = async () => {
        if (!cache?.can || !stopped || busy) return;
        const ok = await askConfirm({
            title: 'Clear the server cache?',
            text: `Everything in ${label} is deleted. FXServer rebuilds it on the next start, which takes a little longer than usual.`,
            tone: 'danger',
            icon: 'broom',
            confirm: 'Clear cache',
        });
        if (!ok) return;
        setBusy(true);
        try {
            await request('POST', `/nexora/api/servers/${id}/fivem/cache`);
            toast.success('The cache is cleared.', { description: 'FXServer rebuilds it on the next start.' });
            onDone();
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setBusy(false);
        }
    };

    return (
        <Tile icon={'broom'} tone={'amber'} title={'Server cache'}>
            {loading || !cache ? (
                <TileSkeleton />
            ) : (
                <>
                    <p className={'fxm-text'}>
                        {cache.paths.length ? (
                            <>
                                Cached files in <code>{label}</code>
                                {cache.items > 0 && <span className={'fxm-count'}> · {cache.items.toLocaleString()} items</span>}
                            </>
                        ) : (
                            'No cache folder yet: it is made the first time the server starts.'
                        )}
                    </p>
                    <p className={'fxm-text is-soft'}>Clearing it fixes resources that stay stale or broken after an update. FXServer rebuilds it on the next start, which takes a little longer than usual.</p>
                    <div className={'fxm-actions'}>
                        <button type={'button'} className={'fxm-btn is-danger'} disabled={!cache.can || !stopped || busy} onClick={() => void clear()}>
                            <Fa icon={busy ? 'circle-notch' : 'trash-can'} className={busy ? 'fa-spin' : undefined} /> Clear cache
                        </button>
                    </div>
                    {!stopped && cache.paths.length > 0 && (
                        <p className={'fxm-foot is-warn'}>
                            <Fa icon={'power-off'} /> Stop the server first.
                        </p>
                    )}
                </>
            )}
        </Tile>
    );
}
