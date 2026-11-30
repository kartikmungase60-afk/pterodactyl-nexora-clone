/* nxw:NXW-DF8D8908298B */
/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:664dd9dc20
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { CSSProperties, FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import PageHeader from '@/nexora/PageHeader';
import { EggArt, EggLogo, hasArt } from '@/nexora/eggs';
import LocationBadge, { FlagImage, useCountry } from '@/nexora/dashboard/Location';
import { askConfirm } from '@/nexora/dialog';
import { Btn, Card, Empty, Skeleton, errorText } from '@/nexora/server/ui';
import { FreeChip } from '@/nexora/free/FreeTimer';
import type { FreeEgg, FreeLocation, FreeOverview, FreeServerRow, Res } from '@/nexora/free/api';
import { cpuText, createFree, deleteFree, getFree, hoursText, memText } from '@/nexora/free/api';
import { goQuery, queryParams } from '@/nexora/query';

/*
 * Free Servers addon (Theme Editor → Addons → Free Servers). One page, two views, chosen by the URL:
 *   /?free=1     the user's free servers (timers, Renew, Delete) and their limits
 *   /?free=new   the Create Server wizard: 1. game  2. location (flag)  3. name (and resources)
 */

type Go = (p: Record<string, string>) => void;

function useFree() {
    return useQuery({ queryKey: ['nexora', 'free'], queryFn: getFree, staleTime: 10_000, refetchInterval: 60_000 });
}

/** The keep-alive rule in one sentence (1.64.0: only the renew timer is left). */
function policyText(d: FreeOverview): string {
    return `Free servers must be renewed every ${hoursText(d.renew_minutes)}, otherwise they are switched off` +
        (d.delete_days ? ` and deleted ${d.delete_days} day${d.delete_days === 1 ? '' : 's'} later` : '') +
        `. Renew can be pressed once every ${hoursText(d.renew_cooldown_minutes)}.`;
}

function left(d: FreeOverview): Res {
    const pool = d.pool ?? { memory: 0, cpu: 0, disk: 0 };
    return { memory: pool.memory - d.usage.memory, cpu: pool.cpu - d.usage.cpu, disk: pool.disk - d.usage.disk };
}

function canCreate(d: FreeOverview): { ok: boolean; why: string } {
    if (d.demo) return { ok: false, why: 'The demo account can not create servers.' };
    if (!d.eggs.length) return { ok: false, why: 'No games are available right now.' };
    if (d.usage.servers >= d.max) return { ok: false, why: `You reached the limit of ${d.max} free server${d.max === 1 ? '' : 's'}. Delete one to create another.` };
    if (d.resources === 'pool' && d.minimum) {
        const l = left(d);
        if (l.memory < d.minimum.memory || l.cpu < d.minimum.cpu || l.disk < d.minimum.disk) {
            return { ok: false, why: 'Your free resources are used up. Delete a free server to make room.' };
        }
    }
    return { ok: true, why: '' };
}

/* ------------------------------------------------------------------ list */

function Meter({ icon, label, used, total, format }: { icon: string; label: string; used: number; total: number; format: (n: number) => string }) {
    const pct = total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 0;
    return (
        <div className={'nx-free-stat'}>
            <span className={'nx-free-stat-ico'}><Fa icon={icon} /></span>
            <div className={'nx-free-stat-main'}>
                <span>{label}</span>
                <b>{format(used)} <small>/ {format(total)}</small></b>
                <span className={'nx-free-bar'}><span style={{ width: `${pct}%` }} data-level={pct >= 90 ? 'high' : pct >= 70 ? 'mid' : 'low'} /></span>
            </div>
        </div>
    );
}

function ListView({ go }: { go: Go }) {
    const { data, error, refetch, isLoading } = useFree();
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const [deleting, setDeleting] = useState<string | null>(null);

    const remove = async (s: FreeServerRow) => {
        const ok = await askConfirm({
            title: `Delete ${s.name}?`,
            text: 'The server and all of its files are deleted for good. This can not be undone.',
            tone: 'danger',
            icon: 'trash',
            confirm: 'Delete server',
        });
        if (!ok) return;
        setDeleting(s.id);
        try {
            await deleteFree(s.id);
            toast.success(`${s.name} was deleted.`);
            queryClient.invalidateQueries({ queryKey: ['nexora', 'dashboard'] });
            await refetch();
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setDeleting(null);
        }
    };

    const gate = data ? canCreate(data) : { ok: false, why: '' };

    return (
        <>
            <PageHeader
                icon={'gift'}
                title={data?.title || 'Free Servers'}
                description={data?.intro || 'Create your own free game server in three quick steps.'}
                actions={
                    <Btn primary icon={'plus'} disabled={!data || !gate.ok} title={gate.why || undefined} onClick={() => go({ free: 'new' })}>
                        Create Server
                    </Btn>
                }
            />

            {error ? (
                <Card>
                    <Empty icon={'triangle-exclamation'} title={'Could not load your free servers'} text={errorText(error)}>
                        <Btn onClick={() => void refetch()}>Retry</Btn>
                    </Empty>
                </Card>
            ) : isLoading || !data ? (
                <Card><Skeleton rows={3} /></Card>
            ) : (
                <>
                    <div className={'nx-free-stats'}>
                        <Meter icon={'server'} label={'Free servers'} used={data.usage.servers} total={data.max} format={(n) => String(n)} />
                        {data.resources === 'pool' && data.pool ? (
                            <>
                                <Meter icon={'memory'} label={'Memory'} used={data.usage.memory} total={data.pool.memory} format={memText} />
                                <Meter icon={'microchip'} label={'CPU'} used={data.usage.cpu} total={data.pool.cpu} format={(n) => `${n}%`} />
                                <Meter icon={'hard-drive'} label={'Disk'} used={data.usage.disk} total={data.pool.disk} format={memText} />
                            </>
                        ) : data.fixed ? (
                            <div className={'nx-free-stat is-wide'}>
                                <span className={'nx-free-stat-ico'}><Fa icon={'cube'} /></span>
                                <div className={'nx-free-stat-main'}>
                                    <span>Every free server gets</span>
                                    <b className={'nx-free-specs'}>
                                        <span><Fa icon={'memory'} /> {memText(data.fixed.memory)}</span>
                                        <span><Fa icon={'microchip'} /> {cpuText(data.fixed.cpu)}</span>
                                        <span><Fa icon={'hard-drive'} /> {memText(data.fixed.disk)}</span>
                                    </b>
                                </div>
                            </div>
                        ) : null}
                    </div>

                    <div className={'nx-free-policy'} data-mode={data.mode}>
                        <Fa icon={'hourglass-half'} />
                        <span>{policyText(data)}</span>
                    </div>

                    {!gate.ok && gate.why && data.servers.length > 0 && <p className={'nx-free-why'}><Fa icon={'circle-info'} /> {gate.why}</p>}

                    <Card>
                        {data.servers.length === 0 ? (
                            <Empty icon={'gift'} title={'No free servers yet'} text={gate.ok ? 'Pick a game and a location, give it a name, and it is ready in a minute.' : gate.why}>
                                {gate.ok && <Btn primary icon={'plus'} onClick={() => go({ free: 'new' })}>Create Server</Btn>}
                            </Empty>
                        ) : (
                            <ul className={'nx-free-list'}>
                                {data.servers.map((s) => (
                                    <li key={s.id} className={'nx-free-row'} data-suspended={s.free.suspended || s.free.stopped || undefined}>
                                        <span className={'nx-free-row-logo'}><EggLogo server={{ image: s.image, logo: s.logo, kind: s.kind ?? undefined }} /></span>
                                        <div className={'nx-free-row-main'}>
                                            <strong>{s.name}</strong>
                                            <span className={'nx-free-row-meta'}>
                                                <span>{s.egg}</span>
                                                <LocationBadge location={s.location} />
                                                <span><Fa icon={'memory'} /> {memText(s.free.resources.memory)}</span>
                                                <span><Fa icon={'microchip'} /> {s.free.resources.cpu}%</span>
                                                <span><Fa icon={'hard-drive'} /> {memText(s.free.resources.disk)}</span>
                                            </span>
                                        </div>
                                        <FreeChip id={s.id} free={s.free} />
                                        <div className={'nx-free-row-actions'}>
                                            <Btn icon={'arrow-up-right-from-square'} disabled={s.free.suspended || s.status === 'suspended'} onClick={() => navigate({ to: `/server/${s.id}` as never })}>
                                                Open
                                            </Btn>
                                            <Btn danger icon={'trash'} busy={deleting === s.id} onClick={() => void remove(s)} title={'Delete server'} />
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Card>
                </>
            )}
        </>
    );
}

/* ------------------------------------------------------------------ wizard */

const STEPS = [
    { icon: 'gamepad', title: 'Game', text: 'What do you want to play?' },
    { icon: 'earth-europe', title: 'Location', text: 'Where should it run?' },
    { icon: 'pen', title: 'Server', text: 'Name and create it' },
];

function Stepper({ step, done, onStep }: { step: number; done: boolean[]; onStep: (i: number) => void }) {
    return (
        <ol className={'nx-free-steps'}>
            {STEPS.map((s, i) => {
                const reachable = i === 0 || done[i - 1];
                return (
                    <li key={s.title} data-state={i === step ? 'current' : done[i] ? 'done' : 'todo'}>
                        <button type={'button'} disabled={!reachable} onClick={() => onStep(i)}>
                            <span className={'nx-free-step-n'}>{done[i] && i !== step ? <Fa icon={'check'} /> : i + 1}</span>
                            <span className={'nx-free-step-t'}>
                                <b>{s.title}</b>
                                <small>{s.text}</small>
                            </span>
                        </button>
                    </li>
                );
            })}
        </ol>
    );
}

function EggTile({ egg, selected, onPick }: { egg: FreeEgg; selected: boolean; onPick: () => void }) {
    const look = { image: egg.image, logo: egg.logo, kind: egg.kind };
    const art = hasArt(look);
    return (
        <button type={'button'} className={'nx-free-tile nx-free-egg' + (selected ? ' is-on' : '')} onClick={onPick} aria-pressed={selected}>
            <span className={'nx-free-egg-cover'} style={egg.image ? ({ backgroundImage: `url("${egg.image}")` } as CSSProperties) : undefined}>
                {!egg.image && art && <EggArt kind={egg.kind} />}
            </span>
            <span className={'nx-free-egg-logo'}><EggLogo server={look} fallback={'gamepad'} /></span>
            <span className={'nx-free-tile-body'}>
                <strong>{egg.name}</strong>
                {egg.group && <small>{egg.group}</small>}
                {egg.description && <p>{egg.description}</p>}
            </span>
            {selected && <span className={'nx-free-tick'}><Fa icon={'check'} /></span>}
        </button>
    );
}

function LocationTile({ loc, selected, onPick }: { loc: FreeLocation; selected: boolean; onPick: () => void }) {
    const { code, name, place } = useCountry(loc);
    return (
        <button
            type={'button'}
            className={'nx-free-tile nx-free-loc' + (selected ? ' is-on' : '') + (loc.available ? '' : ' is-full')}
            onClick={onPick}
            disabled={!loc.available}
            aria-pressed={selected}
        >
            <span className={'nx-free-flag'}><FlagImage code={code} label={name} /></span>
            <span className={'nx-free-tile-body'}>
                <strong>{name}</strong>
                <small>{place && place !== name ? place : loc.short.toUpperCase()}</small>
            </span>
            <span className={'nx-free-avail'} data-ok={loc.available || undefined}>
                <Fa icon={loc.available ? 'circle-check' : 'circle-xmark'} /> {loc.available ? 'Available' : 'Full'}
            </span>
            {selected && <span className={'nx-free-tick'}><Fa icon={'check'} /></span>}
        </button>
    );
}

function Slider({ icon, label, value, min, max, step, onChange, format }: {
    icon: string; label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; format: (v: number) => string;
}) {
    const pct = max > min ? ((value - min) / (max - min)) * 100 : 100;
    return (
        <label className={'nx-free-slider'}>
            <span className={'nx-free-slider-head'}>
                <span><Fa icon={icon} /> {label}</span>
                <b>{format(value)}</b>
            </span>
            <input
                type={'range'}
                min={min}
                max={max}
                step={step}
                value={value}
                disabled={max <= min}
                onChange={(e) => onChange(Number(e.target.value))}
                style={{ '--p': `${pct}%` } as CSSProperties}
            />
            <span className={'nx-free-slider-foot'}><span>{format(min)}</span><span>{format(max)} left</span></span>
        </label>
    );
}

function Wizard({ go }: { go: Go }) {
    const { data, error, refetch } = useFree();
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const [step, setStep] = useState(0);
    const [egg, setEgg] = useState<FreeEgg | null>(null);
    const [loc, setLoc] = useState<FreeLocation | null>(null);
    const [name, setName] = useState('');
    const [touched, setTouched] = useState(false);
    const [filter, setFilter] = useState('');
    const [res, setRes] = useState<Res | null>(null);
    const [busy, setBusy] = useState(false);

    // Pool mode: start with an even share of what is left (at least the minimum).
    useEffect(() => {
        if (!data || data.resources !== 'pool' || !data.minimum || res) return;
        const l = left(data);
        const slots = Math.max(1, data.max - data.usage.servers);
        const share = (k: keyof Res, stepSize: number) => Math.max(data.minimum![k], Math.min(l[k], Math.floor(l[k] / slots / stepSize) * stepSize));
        setRes({ memory: share('memory', 128), cpu: share('cpu', 5), disk: share('disk', 256) });
    }, [data, res]);

    useEffect(() => {
        if (egg && !touched) setName(`My ${egg.name} Server`.slice(0, 40));
    }, [egg, touched]);

    const eggs = useMemo(() => {
        const q = filter.trim().toLowerCase();
        return (data?.eggs ?? []).filter((e) => !q || `${e.name} ${e.group}`.toLowerCase().includes(q));
    }, [data, filter]);

    const nameOk = /^[\p{L}\p{N}][\p{L}\p{N} _.'()&!-]*$/u.test(name.trim()) && name.trim().length >= 2 && name.trim().length <= 40;
    const done = [Boolean(egg), Boolean(loc), false];

    const submit = useCallback(async (e: FormEvent) => {
        e.preventDefault();
        if (!egg || !loc || !nameOk || busy) return;
        setBusy(true);
        try {
            const r = await createFree({ egg: egg.id, location: loc.id, name: name.trim(), ...(data?.resources === 'pool' && res ? res : {}) });
            toast.success(`${r.name} is being installed. It starts on its own when it is ready.`);
            queryClient.invalidateQueries({ queryKey: ['nexora', 'dashboard'] });
            queryClient.invalidateQueries({ queryKey: ['nexora', 'free'] });
            navigate({ to: `/server/${r.id}` as never });
        } catch (err) {
            toast.error(errorText(err));
            setBusy(false);
            void refetch();
        }
    }, [egg, loc, name, nameOk, busy, data, res, navigate, queryClient, refetch]);

    if (error) {
        return (
            <Card>
                <Empty icon={'triangle-exclamation'} title={'Could not load the options'} text={errorText(error)}>
                    <Btn onClick={() => void refetch()}>Retry</Btn>
                </Empty>
            </Card>
        );
    }
    if (!data) return <Card><Skeleton rows={4} /></Card>;

    const gate = canCreate(data);
    const header = (
        <PageHeader
            icon={'wand-magic-sparkles'}
            eyebrow={data.title || 'Free Servers'}
            title={'Create a Server'}
            description={data.intro || 'Create your own free game server in three quick steps.'}
            actions={<Btn icon={'arrow-left'} onClick={() => go({ free: '1' })}>My free servers</Btn>}
        />
    );
    if (!gate.ok) {
        return (
            <>
                {header}
                <Card>
                    <Empty icon={'hand'} title={'You can not create a server right now'} text={gate.why}>
                        <Btn onClick={() => go({ free: '1' })}>Back to my free servers</Btn>
                    </Empty>
                </Card>
            </>
        );
    }

    const l = left(data);
    const specs = data.resources === 'pool' ? res : data.fixed;

    return (
        <>
            {header}
            <Stepper step={step} done={done} onStep={setStep} />

            {step === 0 && (
                <section className={'nx-free-panel'}>
                    <div className={'nx-free-panel-head'}>
                        <div>
                            <h2>Choose a game</h2>
                            <p>Pick the server software you want to run.</p>
                        </div>
                        {data.eggs.length > 6 && (
                            <label className={'nx-tk-search nx-free-search'}>
                                <Fa icon={'magnifying-glass'} />
                                <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={'Search games…'} />
                            </label>
                        )}
                    </div>
                    {eggs.length === 0 ? (
                        <Empty icon={'gamepad'} title={'No games match'} text={'Try another search.'} />
                    ) : (
                        <div className={'nx-free-grid is-eggs'}>
                            {eggs.map((e) => (
                                <EggTile key={e.id} egg={e} selected={egg?.id === e.id} onPick={() => { setEgg(e); setStep(1); }} />
                            ))}
                        </div>
                    )}
                </section>
            )}

            {step === 1 && (
                <section className={'nx-free-panel'}>
                    <div className={'nx-free-panel-head'}>
                        <div>
                            <h2>Choose a location</h2>
                            <p>Pick the location closest to you and your players for the lowest ping.</p>
                        </div>
                    </div>
                    {data.locations.length === 0 ? (
                        <Empty icon={'earth-europe'} title={'No locations available'} text={'Please try again later.'} />
                    ) : (
                        <div className={'nx-free-grid is-locs'}>
                            {data.locations.map((x) => (
                                <LocationTile key={x.id} loc={x} selected={loc?.id === x.id} onPick={() => { setLoc(x); setStep(2); }} />
                            ))}
                        </div>
                    )}
                    <div className={'nx-free-nav'}>
                        <Btn icon={'arrow-left'} onClick={() => setStep(0)}>Back</Btn>
                    </div>
                </section>
            )}

            {step === 2 && egg && loc && (
                <form className={'nx-free-panel nx-free-final'} onSubmit={submit}>
                    <div className={'nx-free-form'}>
                        <div className={'nx-free-panel-head'}>
                            <div>
                                <h2>Name your server</h2>
                                <p>You can change the name later in the server settings.</p>
                            </div>
                        </div>
                        <label className={'nx-tk-f'}>
                            <span>Server name</span>
                            <input
                                value={name}
                                maxLength={40}
                                autoFocus
                                onChange={(e) => { setTouched(true); setName(e.target.value); }}
                                placeholder={'My Server'}
                                aria-invalid={!nameOk}
                            />
                            {!nameOk && name.length > 0 && <small className={'nx-free-err'}>2-40 characters: letters, numbers, spaces and - _ . only.</small>}
                        </label>

                        {data.resources === 'pool' && data.minimum && res && (
                            <div className={'nx-free-sliders'}>
                                <Slider icon={'memory'} label={'Memory'} value={res.memory} min={data.minimum.memory} max={l.memory} step={128} format={memText}
                                    onChange={(v) => setRes({ ...res, memory: v })} />
                                <Slider icon={'microchip'} label={'CPU'} value={res.cpu} min={data.minimum.cpu} max={l.cpu} step={5} format={(v) => `${v}%`}
                                    onChange={(v) => setRes({ ...res, cpu: v })} />
                                <Slider icon={'hard-drive'} label={'Disk'} value={res.disk} min={data.minimum.disk} max={l.disk} step={256} format={memText}
                                    onChange={(v) => setRes({ ...res, disk: v })} />
                                <p className={'nx-free-hint'}><Fa icon={'circle-info'} /> What you do not use stays free for your next server.</p>
                            </div>
                        )}
                    </div>

                    <aside className={'nx-free-summary'}>
                        <h3>Summary</h3>
                        <button type={'button'} className={'nx-free-sum-row'} onClick={() => setStep(0)}>
                            <span className={'nx-free-sum-ico'}><EggLogo server={{ image: egg.image, logo: egg.logo, kind: egg.kind }} fallback={'gamepad'} /></span>
                            <span><small>Game</small><b>{egg.name}</b></span>
                            <Fa icon={'pen'} />
                        </button>
                        <button type={'button'} className={'nx-free-sum-row'} onClick={() => setStep(1)}>
                            <span className={'nx-free-sum-ico'}><LocationFlag loc={loc} /></span>
                            <span><small>Location</small><b><LocationName loc={loc} /></b></span>
                            <Fa icon={'pen'} />
                        </button>
                        {specs && (
                            <div className={'nx-free-sum-specs'}>
                                <span><Fa icon={'memory'} /> {memText(specs.memory)}</span>
                                <span><Fa icon={'microchip'} /> {specs.cpu}% CPU</span>
                                <span><Fa icon={'hard-drive'} /> {memText(specs.disk)}</span>
                            </div>
                        )}
                        <p className={'nx-free-sum-policy'}>
                            <Fa icon={'hourglass-half'} /> {policyText(data)}
                        </p>
                        <Btn primary type={'submit'} icon={'rocket'} busy={busy} disabled={!nameOk} className={'nx-free-create'}>
                            {busy ? 'Creating…' : 'Create Server'}
                        </Btn>
                        <Btn icon={'arrow-left'} onClick={() => setStep(1)} disabled={busy}>Back</Btn>
                    </aside>
                </form>
            )}
        </>
    );
}

function LocationFlag({ loc }: { loc: FreeLocation }) {
    const { code, name } = useCountry(loc);
    return <FlagImage code={code} label={name} />;
}

function LocationName({ loc }: { loc: FreeLocation }) {
    return <>{useCountry(loc).name}</>;
}

export default function FreeServersPage() {
    const navigate = useNavigate();
    const view = queryParams().get('free') ?? '1';
    const go = useCallback<Go>((p) => goQuery(navigate as never, p as never), [navigate]);

    useEffect(() => {
        document.title = view === 'new' ? 'Create a Server' : 'Free Servers';
    }, [view]);

    return <div className={'nx-page nx-free'}>{view === 'new' ? <Wizard go={go} /> : <ListView go={go} />}</div>;
}
