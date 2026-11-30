/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:925897291d
 */
import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import PageHeader from '@/nexora/PageHeader';
import { askConfirm } from '@/nexora/dialog';
import { Btn, Field, Kebab, Modal, Toggle, errorText, relTime } from '@/nexora/server/ui';
import type { MenuItem } from '@/nexora/server/ui';
import { WipeTab } from '@/nexora/rust/RustPage';
import { deleteWipeSchedule, getWipes, saveWipeSchedule, skipWipeSchedule, toggleWipeSchedule } from '@/nexora/rust/api';
import type { SeedMode, WipeFrequency, WipeInfo, WipeSchedule, WipeScheduleInput, WipeType } from '@/nexora/rust/api';

/*
 * Rust Wipes addon: /server/<id>/rust-wipes
 *   Schedules   automatic wipes (daily, weekly, every 2 weeks, monthly / forced wipe day) with chat warnings,
 *               a new seed and a restart, run by the panel's cron
 *   Wipe now    map / blueprint / full wipe right away (the same tool the Rust Mods page had)
 */

type Tab = 'schedules' | 'now';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const TYPE_INFO: Record<WipeType, { label: string; icon: string; tone: string }> = {
    map: { label: 'Map wipe', icon: 'map', tone: 'map' },
    blueprints: { label: 'Blueprint wipe', icon: 'scroll', tone: 'bp' },
    full: { label: 'Full wipe', icon: 'broom', tone: 'full' },
};
const FREQ: Record<WipeFrequency, string> = { daily: 'Every day', weekly: 'Every week', biweekly: 'Every 2 weeks', monthly: 'Every month' };
const WARN_PRESETS = [60, 30, 15, 10, 5, 1];
const DEFAULT_MESSAGE = '<color=#f97316>[Wipe]</color> {type} in {minutes}. Get ready!';

const pad = (n: number) => String(n).padStart(2, '0');

function browserTz(): string {
    try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    } catch {
        return 'UTC';
    }
}

function allTimezones(current: string): string[] {
    let list: string[] = [];
    try {
        const fn = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf;
        list = fn ? fn('timeZone') : [];
    } catch {
        list = [];
    }
    if (list.length === 0) list = ['UTC', 'Europe/London', 'Europe/Berlin', 'Europe/Budapest', 'Europe/Belgrade', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'Australia/Sydney', 'Asia/Tokyo'];
    if (!list.includes('UTC')) list = ['UTC', ...list];
    if (current && !list.includes(current)) list = [current, ...list];
    return list;
}

/** "Every Thursday at 19:00", "First Thursday of the month at 14:00" */
function describe(s: Pick<WipeSchedule, 'frequency' | 'weekday' | 'hour' | 'minute'>): string {
    const time = `${pad(s.hour)}:${pad(s.minute)}`;
    const day = DAYS[s.weekday] ?? 'Thursday';
    if (s.frequency === 'daily') return `Every day at ${time}`;
    if (s.frequency === 'monthly') return `First ${day} of the month at ${time}`;
    if (s.frequency === 'biweekly') return `Every other ${day} at ${time}`;
    return `Every ${day} at ${time}`;
}

function dateText(iso: string | null | undefined, tz?: string): string {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    try {
        return d.toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: tz });
    } catch {
        return d.toLocaleString();
    }
}

function countdown(iso: string | null | undefined, now: number): string {
    if (!iso) return '';
    const ms = new Date(iso).getTime() - now;
    if (Number.isNaN(ms)) return '';
    if (ms <= 0) return 'any moment';
    const m = Math.floor(ms / 60_000);
    const d = Math.floor(m / 1440);
    const h = Math.floor((m % 1440) / 60);
    const mm = m % 60;
    if (d > 0) return `${d}d ${h}h`;
    if (h > 0) return `${h}h ${mm}m`;
    return `${Math.max(1, mm)}m`;
}

function useNow(every = 30_000) {
    const [now, setNow] = useState(Date.now());
    useEffect(() => {
        const t = setInterval(() => setNow(Date.now()), every);
        return () => clearInterval(t);
    }, [every]);
    return now;
}

export default function RustWipesPage({ id }: { id: string }) {
    const queryClient = useQueryClient();
    const key = ['nexora', 'rust-wipes', id];
    const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
        queryKey: key,
        queryFn: () => getWipes(id),
        staleTime: 15_000,
        refetchInterval: (q) => ((q.state.data as WipeInfo | undefined)?.schedules.some((s) => s.phase !== 'idle') ? 5000 : 60_000),
        retry: 0,
    });
    const [tab, setTab] = useState<Tab>('schedules');
    const [editing, setEditing] = useState<WipeSchedule | 'new' | null>(null);
    const refresh = () => void queryClient.invalidateQueries({ queryKey: key });

    useEffect(() => {
        if (data && !data.schedules_enabled) setTab('now');
    }, [data?.schedules_enabled]);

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

    return (
        <div className={'nx-page nx-rust rw-page'}>
            <PageHeader
                game={'rust'}
                icon={'broom'}
                eyebrow={'Rust'}
                title={'Rust Wipes'}
                description={'Wipe the map, blueprints or everything – now or on a schedule. Players are warned in chat, the server saves, wipes and starts with a fresh seed.'}
                actions={
                    <button type={'button'} className={'nx-btn nx-btn-sm'} onClick={() => refetch()} disabled={isFetching}>
                        <Fa icon={'rotate'} className={isFetching ? 'fa-spin' : undefined} /> Refresh
                    </button>
                }
            />

            <div className={'nx-rust-tabs'}>
                <div className={'nx-tabs'} role={'tablist'}>
                    {(data?.schedules_enabled ?? true) && (
                        <button type={'button'} role={'tab'} data-active={tab === 'schedules'} onClick={() => setTab('schedules')}>
                            <Fa icon={'calendar-days'} /> Wipe schedules <span>{data?.schedules.length ?? 0}</span>
                        </button>
                    )}
                    <button type={'button'} role={'tab'} data-active={tab === 'now'} onClick={() => setTab('now')}>
                        <Fa icon={'bolt'} /> Wipe now
                    </button>
                </div>
                {tab === 'schedules' && data?.can.schedule && (
                    <Btn icon={'calendar-plus'} primary onClick={() => setEditing('new')} disabled={data.schedules.length >= data.max}>
                        New schedule
                    </Btn>
                )}
            </div>

            {isLoading || !data ? (
                <div className={'rw-list'}>
                    {[0, 1].map((i) => (
                        <div key={i} className={'rw-card is-skeleton'}>
                            <span className={'nx-skel'} style={{ width: '35%', height: 16 }} />
                            <span className={'nx-skel'} style={{ width: '60%', height: 12 }} />
                        </div>
                    ))}
                </div>
            ) : tab === 'schedules' ? (
                <SchedulesTab id={id} data={data} onEdit={setEditing} onChanged={refresh} />
            ) : (
                <WipeTab id={id} data={data} onChanged={refresh} />
            )}

            {editing && data && (
                <ScheduleEditor
                    id={id}
                    schedule={editing === 'new' ? null : editing}
                    hasSeed={data.wipe.seed !== null}
                    onClose={() => setEditing(null)}
                    onSaved={() => {
                        setEditing(null);
                        refresh();
                    }}
                />
            )}
        </div>
    );
}

/* ---------------------------------------------------------------- schedules */

function SchedulesTab({ id, data, onEdit, onChanged }: { id: string; data: WipeInfo; onEdit: (s: WipeSchedule | 'new') => void; onChanged: () => void }) {
    const now = useNow();
    const [busy, setBusy] = useState<number | null>(null);
    const next = useMemo(
        () =>
            data.schedules
                .filter((s) => s.enabled && s.next_run_at)
                .sort((a, b) => new Date(a.next_run_at as string).getTime() - new Date(b.next_run_at as string).getTime())[0],
        [data.schedules],
    );

    const run = async (s: WipeSchedule, fn: () => Promise<unknown>, done: string) => {
        setBusy(s.id);
        try {
            await fn();
            toast.success(done);
            onChanged();
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setBusy(null);
        }
    };

    if (data.schedules.length === 0) {
        return (
            <div className={'rw-empty'}>
                <span className={'nx-rust-empty-art'}>
                    <Fa icon={'calendar-days'} />
                </span>
                <strong>No wipe schedules yet</strong>
                <p>Wipe every week, every other week or on the monthly forced wipe day. The panel warns the players in chat, stops the server, wipes it and starts it again.</p>
                {data.can.schedule ? (
                    <Btn icon={'calendar-plus'} primary onClick={() => onEdit('new')}>
                        Create a schedule
                    </Btn>
                ) : (
                    <p className={'nx-rust-hint'}>You are not allowed to schedule wipes on this server.</p>
                )}
            </div>
        );
    }

    return (
        <>
            {next && (
                <section className={'rw-next'} data-type={next.type}>
                    <span className={'rw-next-icon'}>
                        <Fa icon={TYPE_INFO[next.type].icon} />
                    </span>
                    <div className={'rw-next-text'}>
                        <small>Next wipe</small>
                        <strong>
                            {TYPE_INFO[next.type].label}
                            {next.name && <em> · {next.name}</em>}
                        </strong>
                        <span>{dateText(next.next_run_at, next.timezone)} ({next.timezone})</span>
                    </div>
                    <div className={'rw-next-count'}>
                        <b>{next.phase !== 'idle' ? 'Wiping…' : countdown(next.next_run_at, now)}</b>
                        <small>{next.phase !== 'idle' ? next.phase : 'to go'}</small>
                    </div>
                </section>
            )}

            <div className={'rw-list'}>
                {data.schedules.map((s) => {
                    const t = TYPE_INFO[s.type];
                    const warn = s.warn.split(',').filter(Boolean);
                    const items: MenuItem[] = [
                        { label: 'Edit', icon: 'pen-to-square', onClick: () => onEdit(s), hidden: !data.can.schedule, disabled: s.phase !== 'idle' },
                        {
                            label: 'Skip the next wipe',
                            icon: 'forward',
                            onClick: () => void run(s, () => skipWipeSchedule(id, s.id), 'The next wipe is skipped.'),
                            hidden: !data.can.schedule || !s.enabled,
                            disabled: s.phase !== 'idle',
                        },
                        {
                            label: 'Delete',
                            icon: 'trash-can',
                            danger: true,
                            hidden: !data.can.schedule,
                            disabled: s.phase !== 'idle',
                            onClick: async () => {
                                const ok = await askConfirm({ title: 'Delete this schedule?', text: 'Planned wipes of this schedule will not run.', tone: 'danger', icon: 'trash-can', confirm: 'Delete' });
                                if (ok) await run(s, () => deleteWipeSchedule(id, s.id), 'Schedule deleted.');
                            },
                        },
                    ];
                    return (
                        <article key={s.id} className={'rw-card'} data-type={t.tone} data-off={!s.enabled || undefined}>
                            <div className={'rw-card-top'}>
                                <span className={'rw-type-icon'}>
                                    <Fa icon={t.icon} />
                                </span>
                                <div className={'rw-card-title'}>
                                    <strong>
                                        {s.name || t.label}
                                        {s.name && <span className={'rw-chip'}>{t.label}</span>}
                                        {s.phase !== 'idle' && (
                                            <span className={'nx-badge is-warn'}>
                                                <Fa icon={'circle-notch'} className={'fa-spin'} /> {s.phase === 'wiping' ? 'Wiping' : 'Stopping'}
                                            </span>
                                        )}
                                        {!s.enabled && <span className={'nx-badge'}>Paused</span>}
                                    </strong>
                                    <small>
                                        {describe(s)} <span className={'rw-tz'}>{s.timezone}</span>
                                    </small>
                                </div>
                                <div className={'rw-card-actions'}>
                                    {data.can.schedule && (
                                        <Toggle
                                            on={s.enabled}
                                            disabled={busy === s.id || s.phase !== 'idle'}
                                            label={s.enabled ? 'Pause' : 'Resume'}
                                            onChange={(v) => void run(s, () => toggleWipeSchedule(id, s.id, v), v ? 'Schedule resumed.' : 'Schedule paused.')}
                                        />
                                    )}
                                    <Kebab items={items} />
                                </div>
                            </div>

                            <div className={'rw-facts'}>
                                <div>
                                    <span>Next wipe</span>
                                    <b>{s.enabled && s.next_run_at ? dateText(s.next_run_at, s.timezone) : '—'}</b>
                                    {s.enabled && s.next_run_at && <em>in {countdown(s.next_run_at, now)}</em>}
                                </div>
                                <div>
                                    <span>Seed</span>
                                    <b>{s.type === 'blueprints' ? 'Map stays' : s.seed_mode === 'random' ? 'New random seed' : s.seed_mode === 'custom' ? `Seed ${s.seed_value}` : 'Keep the seed'}</b>
                                </div>
                                <div>
                                    <span>Chat warnings</span>
                                    <b>{warn.length ? warn.map((w) => (Number(w) >= 60 && Number(w) % 60 === 0 ? `${Number(w) / 60}h` : `${w}m`)).join(' · ') : 'None'}</b>
                                </div>
                                <div>
                                    <span>After the wipe</span>
                                    <b>{s.start_after ? 'Server starts' : 'Server stays off'}</b>
                                </div>
                            </div>

                            {s.enabled && s.upcoming.length > 1 && (
                                <div className={'rw-upcoming'}>
                                    <span>Then</span>
                                    {s.upcoming.slice(1).map((u) => (
                                        <em key={u}>{dateText(u, s.timezone)}</em>
                                    ))}
                                </div>
                            )}

                            {s.last_run_at && (
                                <p className={'rw-last'} data-status={s.last_status ?? undefined}>
                                    <Fa icon={s.last_status === 'ok' ? 'circle-check' : s.last_status === 'skipped' ? 'forward' : 'circle-xmark'} />
                                    <span>
                                        Last run {relTime(s.last_run_at)}: {s.last_message || s.last_status}
                                    </span>
                                </p>
                            )}
                        </article>
                    );
                })}
            </div>
            <p className={'rw-foot'}>
                <Fa icon={'circle-info'} /> Schedules run from the panel's cron, so a wipe starts within a minute of its time. The server saves, stops (killed after 5 minutes if it hangs), wipes and starts again – the egg updates Rust on start.
            </p>
        </>
    );
}

/* ---------------------------------------------------------------- editor */

const PRESETS: { id: string; label: string; icon: string; apply: Partial<WipeScheduleInput> }[] = [
    { id: 'weekly', label: 'Weekly', icon: 'calendar-week', apply: { frequency: 'weekly', weekday: 4, hour: 19, minute: 0 } },
    { id: 'biweekly', label: 'Every 2 weeks', icon: 'calendar-days', apply: { frequency: 'biweekly', weekday: 4, hour: 19, minute: 0 } },
    { id: 'forced', label: 'Forced wipe day', icon: 'calendar-check', apply: { frequency: 'monthly', weekday: 4, hour: 14, minute: 0, timezone: 'America/New_York', type: 'full' } },
];

function ScheduleEditor({ id, schedule, hasSeed, onClose, onSaved }: { id: string; schedule: WipeSchedule | null; hasSeed: boolean; onClose: () => void; onSaved: () => void }) {
    const [v, setV] = useState<WipeScheduleInput>(() =>
        schedule
            ? { ...schedule }
            : {
                  name: '',
                  type: 'map',
                  frequency: 'weekly',
                  weekday: 4,
                  hour: 19,
                  minute: 0,
                  timezone: browserTz(),
                  seed_mode: 'random',
                  seed_value: '',
                  warn: '60,30,10,5,1',
                  message: '',
                  start_after: true,
                  enabled: true,
              },
    );
    const [busy, setBusy] = useState(false);
    const zones = useMemo(() => allTimezones(v.timezone), [v.timezone]);
    const set = <K extends keyof WipeScheduleInput>(k: K, value: WipeScheduleInput[K]) => setV((o) => ({ ...o, [k]: value }));
    const warn = v.warn.split(',').map(Number).filter((n) => n > 0);
    const toggleWarn = (n: number) => set('warn', (warn.includes(n) ? warn.filter((w) => w !== n) : [...warn, n]).sort((a, b) => b - a).join(','));

    const save = async () => {
        if (v.seed_mode === 'custom' && v.type !== 'blueprints' && !/^\d{1,10}$/.test(v.seed_value)) {
            toast.error('Type a seed: numbers only.');
            return;
        }
        setBusy(true);
        try {
            const r = await saveWipeSchedule(id, { ...v, seed_mode: v.type === 'blueprints' ? 'keep' : v.seed_mode });
            toast.success(schedule ? 'Schedule saved.' : 'Schedule created.', { description: r.next_run_at ? `Next wipe: ${dateText(r.next_run_at, r.timezone)}` : undefined });
            onSaved();
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setBusy(false);
        }
    };

    const preview = (v.message.trim() || DEFAULT_MESSAGE)
        .replace('{type}', TYPE_INFO[v.type].label)
        .replace('{minutes}', 'in 10 minutes')
        .replace('{name}', v.name)
        .replace(/in in /g, 'in ')
        .replace(/<\/?color[^>]*>/g, '');

    return (
        <Modal
            title={schedule ? 'Edit wipe schedule' : 'New wipe schedule'}
            text={'The panel warns the players, stops the server, wipes and starts it again.'}
            onClose={onClose}
            busy={busy}
            wide
            footer={
                <>
                    <Btn onClick={onClose} disabled={busy}>
                        Cancel
                    </Btn>
                    <Btn icon={'floppy-disk'} primary busy={busy} onClick={() => void save()}>
                        {schedule ? 'Save schedule' : 'Create schedule'}
                    </Btn>
                </>
            }
        >
            <div className={'rw-editor'}>
                <div className={'rw-presets'}>
                    {PRESETS.map((p) => (
                        <button key={p.id} type={'button'} onClick={() => setV((o) => ({ ...o, ...p.apply }))}>
                            <Fa icon={p.icon} /> {p.label}
                        </button>
                    ))}
                </div>

                <div className={'rw-types'} role={'radiogroup'} aria-label={'Wipe type'}>
                    {(Object.keys(TYPE_INFO) as WipeType[]).map((t) => (
                        <button key={t} type={'button'} role={'radio'} aria-checked={v.type === t} data-active={v.type === t} data-type={TYPE_INFO[t].tone} onClick={() => set('type', t)}>
                            <Fa icon={TYPE_INFO[t].icon} />
                            <span>{TYPE_INFO[t].label}</span>
                        </button>
                    ))}
                </div>

                <div className={'rw-grid'}>
                    <Field label={'Name'} aside={'optional'}>
                        <input className={'fxm-input'} maxLength={60} placeholder={'e.g. Weekly map wipe'} value={v.name} onChange={(e) => set('name', e.target.value)} />
                    </Field>
                    <Field label={'Repeat'}>
                        <select className={'fxm-input'} value={v.frequency} onChange={(e) => set('frequency', e.target.value as WipeFrequency)}>
                            {(Object.keys(FREQ) as WipeFrequency[]).map((f) => (
                                <option key={f} value={f}>
                                    {f === 'monthly' ? 'Every month (first weekday)' : FREQ[f]}
                                </option>
                            ))}
                        </select>
                    </Field>
                    {v.frequency !== 'daily' && (
                        <Field label={v.frequency === 'monthly' ? 'First … of the month' : 'Day'}>
                            <select className={'fxm-input'} value={v.weekday} onChange={(e) => set('weekday', Number(e.target.value))}>
                                {DAYS.map((d, i) => (
                                    <option key={d} value={i}>
                                        {d}
                                    </option>
                                ))}
                            </select>
                        </Field>
                    )}
                    <Field label={'Time'}>
                        <input
                            className={'fxm-input'}
                            type={'time'}
                            value={`${pad(v.hour)}:${pad(v.minute)}`}
                            onChange={(e) => {
                                const [h, m] = e.target.value.split(':').map(Number);
                                if (!Number.isNaN(h) && !Number.isNaN(m)) setV((o) => ({ ...o, hour: h, minute: m }));
                            }}
                        />
                    </Field>
                    <Field label={'Time zone'}>
                        <select className={'fxm-input'} value={v.timezone} onChange={(e) => set('timezone', e.target.value)}>
                            {zones.map((z) => (
                                <option key={z} value={z}>
                                    {z.replace(/_/g, ' ')}
                                </option>
                            ))}
                        </select>
                    </Field>
                </div>
                <p className={'rw-summary'}>
                    <Fa icon={'calendar-check'} /> {describe(v)} · {v.timezone.replace(/_/g, ' ')}
                    {v.frequency === 'monthly' && v.weekday === 4 && v.hour === 14 && v.timezone === 'America/New_York' && <em> · Facepunch's forced wipe time</em>}
                </p>

                {v.type !== 'blueprints' && (
                    <div className={'rw-block'}>
                        <span className={'rw-block-title'}>New map seed</span>
                        {hasSeed ? (
                            <div className={'rw-inline'}>
                                <div className={'nx-tabs'}>
                                    {(['random', 'keep', 'custom'] as SeedMode[]).map((m) => (
                                        <button key={m} type={'button'} data-active={v.seed_mode === m} onClick={() => set('seed_mode', m)}>
                                            {m === 'random' ? 'Random' : m === 'keep' ? 'Keep' : 'Custom'}
                                        </button>
                                    ))}
                                </div>
                                {v.seed_mode === 'custom' && (
                                    <input className={'fxm-input rw-seed'} inputMode={'numeric'} maxLength={10} placeholder={'e.g. 1337'} value={v.seed_value} onChange={(e) => set('seed_value', e.target.value.replace(/\D/g, ''))} />
                                )}
                            </div>
                        ) : (
                            <p className={'nx-rust-hint'}>This egg has no WORLD_SEED variable, the seed stays as it is.</p>
                        )}
                    </div>
                )}

                <div className={'rw-block'}>
                    <span className={'rw-block-title'}>Warn the players in chat</span>
                    <div className={'rw-warns'}>
                        {WARN_PRESETS.map((n) => (
                            <button key={n} type={'button'} data-active={warn.includes(n)} onClick={() => toggleWarn(n)}>
                                {n >= 60 ? `${n / 60} h` : `${n} min`}
                            </button>
                        ))}
                    </div>
                    <Field label={'Message'} hint={'{type} = Map wipe…, {minutes} = "in 10 minutes", {name} = schedule name. Rust <color> tags work.'}>
                        <input className={'fxm-input'} maxLength={200} placeholder={DEFAULT_MESSAGE} value={v.message} onChange={(e) => set('message', e.target.value)} />
                    </Field>
                    <p className={'rw-chat'}>
                        <Fa icon={'comment'} /> <b>SERVER</b> {preview}
                    </p>
                </div>

                <div className={'rw-switches'}>
                    <label>
                        <Toggle on={v.start_after} onChange={(on) => set('start_after', on)} label={'Start after the wipe'} />
                        <span>
                            <strong>Start the server after the wipe</strong>
                            <small>The egg updates Rust and Oxide / Carbon on start.</small>
                        </span>
                    </label>
                    <label>
                        <Toggle on={v.enabled} onChange={(on) => set('enabled', on)} label={'Enabled'} />
                        <span>
                            <strong>Schedule is on</strong>
                            <small>Pause it any time without deleting it.</small>
                        </span>
                    </label>
                </div>
            </div>
        </Modal>
    );
}
