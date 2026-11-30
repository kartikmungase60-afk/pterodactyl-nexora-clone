/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:58e80accab
 */
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { can, request } from '@/nexora/dashboard/api';
import { useServerDetails } from '@/nexora/useServer';
import { askConfirm } from '@/nexora/dialog';
import { Bar, Btn, Card, Empty, ErrorRow, Field, Kebab, Modal, Skeleton, Toggle, clientApi, errorText, fullDate, relTime } from '@/nexora/server/ui';

interface Task {
    attributes: { id: number; sequence_id: number; action: 'power' | 'command' | 'backup'; payload: string; time_offset: number; is_queued: boolean; continue_on_failure: boolean };
}

interface Schedule {
    attributes: {
        id: number;
        name: string;
        cron: { day_of_week: string; day_of_month: string; month: string; hour: string; minute: string };
        is_active: boolean;
        is_processing: boolean;
        only_when_online: boolean;
        last_run_at: string | null;
        next_run_at: string | null;
        relationships?: { tasks?: { data: Task[] } };
    };
}

const cronText = (c: Schedule['attributes']['cron']) => `${c.minute} ${c.hour} ${c.day_of_month} ${c.month} ${c.day_of_week}`;
const tasksOf = (s: Schedule) => s.attributes.relationships?.tasks?.data ?? [];

/** A few words for common cron patterns. */
function cronHuman(c: Schedule['attributes']['cron']): string {
    const all = (v: string) => v === '*';
    const n = (v: string) => /^\d+$/.test(v);
    if (/^\*\/\d+$/.test(c.minute) && all(c.hour) && all(c.day_of_month) && all(c.month) && all(c.day_of_week)) return `Every ${c.minute.slice(2)} minutes`;
    if (n(c.minute) && all(c.hour) && all(c.day_of_month) && all(c.month) && all(c.day_of_week)) return `Every hour at :${c.minute.padStart(2, '0')}`;
    if (n(c.minute) && /^\*\/\d+$/.test(c.hour) && all(c.day_of_month) && all(c.month) && all(c.day_of_week)) return `Every ${c.hour.slice(2)} hours`;
    if (n(c.minute) && n(c.hour) && all(c.day_of_month) && all(c.month)) {
        const time = `${c.hour.padStart(2, '0')}:${c.minute.padStart(2, '0')}`;
        if (all(c.day_of_week)) return `Every day at ${time}`;
        const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        if (n(c.day_of_week)) return `Every ${days[Number(c.day_of_week) % 7]} at ${time}`;
    }
    return 'Custom';
}

const ACTION: Record<Task['attributes']['action'], string> = { command: 'Send command', power: 'Power action', backup: 'Create backup' };

/** Schedules: /server/<id>/schedules and /server/<id>/schedules/<schedule> */
export default function SchedulesPage({ id, scheduleId }: { id: string; scheduleId?: number }) {
    const { data: server } = useServerDetails(id);
    const p = server?.permissions;
    if (scheduleId) return <ScheduleDetail id={id} scheduleId={scheduleId} p={p} backups={server?.feature_limits.backups ?? 0} />;
    return <ScheduleList id={id} p={p} />;
}

function ScheduleList({ id, p }: { id: string; p?: string[] }) {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const key = ['nexora', 'schedules', id];
    const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: key, queryFn: () => request<{ data: Schedule[] }>('GET', clientApi(id, '/schedules?include=tasks')) });
    const [editing, setEditing] = useState<Schedule | 'new' | null>(null);
    const list = data?.data ?? [];
    const reload = () => queryClient.invalidateQueries({ queryKey: ['nexora', 'schedules', id] });
    const open = (s: Schedule) => navigate({ to: `/server/${id}/schedules/${s.attributes.id}` as never } as never);

    return (
        <div className={'nx-page'}>
            <Card>
                <Bar title={'Schedules'} sub={'Run commands, restarts and backups automatically.'}>
                    {can(p, 'schedule.create') && (
                        <Btn icon={'plus'} primary onClick={() => setEditing('new')}>
                            Create schedule
                        </Btn>
                    )}
                </Bar>
                <div className={'esp-th esp-sch'}>
                    <span className={'is-main'}>Name</span>
                    <span>When</span>
                    <span className={'esp-right'}>Next run</span>
                    <span className={'esp-right'}>Status</span>
                    <span />
                </div>
                {isLoading && <Skeleton rows={3} />}
                {isError && <ErrorRow error={error} retry={() => refetch()} />}
                {data && list.length === 0 && <Empty icon={'clock'} title={'No schedules yet'} text={'Create one to restart the server every night, make daily backups or send messages to players.'} />}
                {list.map((s) => {
                    const a = s.attributes;
                    return (
                        <div key={a.id} className={'esp-tr esp-sch is-link'} role={'button'} tabIndex={0} onClick={() => open(s)} onKeyDown={(e) => e.key === 'Enter' && open(s)}>
                            <div className={'esp-cell-main'}>
                                <strong>{a.name}</strong>
                                <small>
                                    {tasksOf(s).length} {tasksOf(s).length === 1 ? 'task' : 'tasks'}
                                    {a.last_run_at ? ` · last run ${relTime(a.last_run_at)}` : ''}
                                </small>
                            </div>
                            <div className={'esp-cell-main'}>
                                <span>{cronHuman(a.cron)}</span>
                                <small className={'esp-mono'}>{cronText(a.cron)}</small>
                            </div>
                            <span className={'esp-right esp-muted'} title={fullDate(a.next_run_at)}>
                                {a.is_active && a.next_run_at ? relTime(a.next_run_at) : '—'}
                            </span>
                            <span className={'esp-right'}>
                                <StatusTag s={s} />
                            </span>
                            <Kebab
                                items={[
                                    { label: 'Open', icon: 'arrow-right', onClick: () => open(s) },
                                    { label: 'Edit', icon: 'pen', hidden: !can(p, 'schedule.update'), onClick: () => setEditing(s) },
                                    { label: 'Run now', icon: 'play', hidden: !can(p, 'schedule.update') || tasksOf(s).length === 0, onClick: () => runNow(id, s, reload) },
                                    { label: 'Delete', icon: 'trash-can', danger: true, hidden: !can(p, 'schedule.delete'), onClick: () => deleteSchedule(id, s, reload) },
                                ]}
                            />
                        </div>
                    );
                })}
            </Card>
            {editing && (
                <ScheduleModal
                    id={id}
                    schedule={editing === 'new' ? null : editing}
                    onClose={() => setEditing(null)}
                    onSaved={(s) => {
                        reload();
                        if (editing === 'new' && s) open(s);
                    }}
                />
            )}
        </div>
    );
}

function StatusTag({ s }: { s: Schedule }) {
    if (s.attributes.is_processing) return <span className={'esp-tag is-primary'}>Running</span>;
    return s.attributes.is_active ? <span className={'esp-tag is-ok'}>Active</span> : <span className={'esp-tag'}>Inactive</span>;
}

function runNow(id: string, s: Schedule, done: () => void) {
    request('POST', clientApi(id, `/schedules/${s.attributes.id}/execute`))
        .then(() => {
            toast.success(`${s.attributes.name} started.`);
            done();
        })
        .catch((e) => toast.error(errorText(e)));
}

async function deleteSchedule(id: string, s: Schedule, done: () => void) {
    const ok = await askConfirm({ title: `Delete the schedule "${s.attributes.name}"?`, text: 'Its tasks are deleted too.', tone: 'danger', confirm: 'Delete' });
    if (!ok) return false;
    try {
        await request('DELETE', clientApi(id, `/schedules/${s.attributes.id}`));
        toast.success('Schedule deleted.');
        done();
        return true;
    } catch (e) {
        toast.error(errorText(e));
        return false;
    }
}

function ScheduleDetail({ id, scheduleId, p, backups }: { id: string; scheduleId: number; p?: string[]; backups: number }) {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const key = ['nexora', 'schedules', id, scheduleId];
    const { data: s, isLoading, isError, error, refetch } = useQuery({
        queryKey: key,
        queryFn: () => request<Schedule>('GET', clientApi(id, `/schedules/${scheduleId}?include=tasks`)),
        refetchInterval: (q) => ((q.state.data as Schedule | undefined)?.attributes.is_processing ? 3000 : false),
    });
    const [editing, setEditing] = useState(false);
    const [task, setTask] = useState<Task | 'new' | null>(null);
    const reload = () => queryClient.invalidateQueries({ queryKey: ['nexora', 'schedules', id] });
    const back = () => navigate({ to: `/server/${id}/schedules` as never } as never);

    if (isError) {
        return (
            <div className={'nx-page'}>
                <Card>
                    <ErrorRow error={error} retry={() => refetch()} />
                </Card>
            </div>
        );
    }

    const a = s?.attributes;
    const tasks = s ? [...tasksOf(s)].sort((x, y) => x.attributes.sequence_id - y.attributes.sequence_id) : [];

    const removeTask = async (t: Task) => {
        const ok = await askConfirm({ title: 'Delete this task?', tone: 'danger', confirm: 'Delete' });
        if (!ok) return;
        request('DELETE', clientApi(id, `/schedules/${scheduleId}/tasks/${t.attributes.id}`))
            .then(() => {
                toast.success('Task deleted.');
                reload();
            })
            .catch((e) => toast.error(errorText(e)));
    };

    return (
        <div className={'nx-page'}>
            <button type={'button'} className={'esp-back'} onClick={back}>
                <Fa icon={'arrow-left'} /> Schedules
            </button>
            <Card>
                <Bar title={a?.name ?? 'Schedule'} sub={a ? `${cronHuman(a.cron)} · ${cronText(a.cron)}` : undefined}>
                    {s && can(p, 'schedule.update') && (
                        <>
                            <Btn icon={'play'} disabled={tasks.length === 0 || a?.is_processing} onClick={() => runNow(id, s, reload)}>
                                Run now
                            </Btn>
                            <Btn icon={'pen'} onClick={() => setEditing(true)}>
                                Edit
                            </Btn>
                        </>
                    )}
                    {s && can(p, 'schedule.delete') && <Btn icon={'trash-can'} danger onClick={() => deleteSchedule(id, s, back)} aria-label={'Delete schedule'} />}
                </Bar>
                {isLoading || !a ? (
                    <Skeleton rows={1} />
                ) : (
                    <div className={'esp-stats'}>
                        <div>
                            <span>Status</span>
                            <StatusTag s={s!} />
                        </div>
                        <div>
                            <span>Next run</span>
                            <strong title={fullDate(a.next_run_at)}>{a.is_active && a.next_run_at ? fullDate(a.next_run_at) : '—'}</strong>
                        </div>
                        <div>
                            <span>Last run</span>
                            <strong title={fullDate(a.last_run_at)}>{a.last_run_at ? fullDate(a.last_run_at) : 'Never'}</strong>
                        </div>
                        <div>
                            <span>Only when online</span>
                            <strong>{a.only_when_online ? 'Yes' : 'No'}</strong>
                        </div>
                    </div>
                )}
            </Card>

            <Card>
                <Bar title={'Tasks'} sub={'Run one after another. The delay is counted from the previous task.'}>
                    {s && can(p, 'schedule.update') && (
                        <Btn icon={'plus'} primary disabled={tasks.length >= 10} onClick={() => setTask('new')}>
                            New task
                        </Btn>
                    )}
                </Bar>
                <div className={'esp-th esp-task'}>
                    <span>#</span>
                    <span className={'is-main'}>Action</span>
                    <span className={'esp-right'}>Delay</span>
                    <span />
                </div>
                {isLoading && <Skeleton rows={2} />}
                {s && tasks.length === 0 && <Empty icon={'list-check'} title={'No tasks yet'} text={'Add what this schedule should do, e.g. send "say Restarting in 1 minute", then restart.'} />}
                {tasks.map((t, i) => {
                    const ta = t.attributes;
                    return (
                        <div key={ta.id} className={'esp-tr esp-task'}>
                            <span className={'esp-task-n'}>{i + 1}</span>
                            <div className={'esp-cell-main'}>
                                <strong>
                                    {ACTION[ta.action]}
                                    {ta.is_queued && <span className={'esp-tag is-primary'}>Queued</span>}
                                    {ta.continue_on_failure && <span className={'esp-tag'}>Continues on failure</span>}
                                </strong>
                                {ta.action === 'command' && <small className={'esp-mono'}>{ta.payload}</small>}
                                {ta.action === 'power' && <small>{ta.payload.charAt(0).toUpperCase() + ta.payload.slice(1)} the server</small>}
                                {ta.action === 'backup' && <small>{ta.payload ? `Ignoring: ${ta.payload.split('\n').join(', ')}` : 'All files'}</small>}
                            </div>
                            <span className={'esp-right esp-muted'}>{i === 0 ? '—' : ta.time_offset ? `${ta.time_offset}s` : 'none'}</span>
                            <Kebab
                                items={[
                                    { label: 'Edit', icon: 'pen', hidden: !can(p, 'schedule.update'), onClick: () => setTask(t) },
                                    { label: 'Delete', icon: 'trash-can', danger: true, hidden: !can(p, 'schedule.update'), onClick: () => removeTask(t) },
                                ]}
                            />
                        </div>
                    );
                })}
            </Card>

            {editing && s && <ScheduleModal id={id} schedule={s} onClose={() => setEditing(false)} onSaved={reload} />}
            {task && s && <TaskModal id={id} scheduleId={scheduleId} task={task === 'new' ? null : task} backups={backups} onClose={() => setTask(null)} onSaved={reload} />}
        </div>
    );
}

const PRESETS: { label: string; cron: [string, string, string, string, string] }[] = [
    { label: 'Every 15 minutes', cron: ['*/15', '*', '*', '*', '*'] },
    { label: 'Every hour', cron: ['0', '*', '*', '*', '*'] },
    { label: 'Every 6 hours', cron: ['0', '*/6', '*', '*', '*'] },
    { label: 'Every day at 04:00', cron: ['0', '4', '*', '*', '*'] },
    { label: 'Every Monday at 04:00', cron: ['0', '4', '*', '*', '1'] },
];

function ScheduleModal({ id, schedule, onClose, onSaved }: { id: string; schedule: Schedule | null; onClose: () => void; onSaved: (s?: Schedule) => void }) {
    const a = schedule?.attributes;
    const [name, setName] = useState(a?.name ?? '');
    const [cron, setCron] = useState<[string, string, string, string, string]>(
        a ? [a.cron.minute, a.cron.hour, a.cron.day_of_month, a.cron.month, a.cron.day_of_week] : ['0', '4', '*', '*', '*'],
    );
    const [active, setActive] = useState(a?.is_active ?? true);
    const [online, setOnline] = useState(a?.only_when_online ?? false);
    const [busy, setBusy] = useState(false);
    const set = (i: number, v: string) => setCron((c) => c.map((x, j) => (j === i ? v.replace(/\s/g, '') : x)) as typeof c);

    const submit = () => {
        if (!name.trim()) return;
        setBusy(true);
        const body = { name: name.trim(), is_active: active, only_when_online: online, minute: cron[0], hour: cron[1], day_of_month: cron[2], month: cron[3], day_of_week: cron[4] };
        request<Schedule>('POST', clientApi(id, schedule ? `/schedules/${schedule.attributes.id}` : '/schedules'), body)
            .then((s) => {
                toast.success(schedule ? 'Schedule saved.' : 'Schedule created. Now add its tasks.');
                onSaved(s);
                onClose();
            })
            .catch((e) => toast.error(errorText(e)))
            .finally(() => setBusy(false));
    };

    const labels = ['Minute', 'Hour', 'Day of month', 'Month', 'Day of week'];
    return (
        <Modal
            title={schedule ? 'Edit schedule' : 'Create schedule'}
            onClose={onClose}
            busy={busy}
            footer={
                <>
                    <Btn onClick={onClose} disabled={busy}>
                        Cancel
                    </Btn>
                    <Btn primary busy={busy} disabled={!name.trim()} onClick={submit}>
                        {schedule ? 'Save' : 'Create'}
                    </Btn>
                </>
            }
        >
            <Field label={'Name'}>
                <input className={'esp-input'} value={name} autoFocus maxLength={191} placeholder={'Daily restart'} onChange={(e) => setName(e.target.value)} />
            </Field>
            <div className={'esp-field'}>
                <span className={'esp-field-label'}>When</span>
                <div className={'esp-presets'}>
                    {PRESETS.map((pr) => (
                        <button key={pr.label} type={'button'} className={pr.cron.join(' ') === cron.join(' ') ? 'is-on' : ''} onClick={() => setCron(pr.cron)}>
                            {pr.label}
                        </button>
                    ))}
                </div>
                <div className={'esp-cron'}>
                    {cron.map((v, i) => (
                        <label key={i}>
                            <input className={'esp-input esp-mono'} value={v} onChange={(e) => set(i, e.target.value)} />
                            <small>{labels[i]}</small>
                        </label>
                    ))}
                </div>
                <small className={'esp-field-hint'}>
                    Cron format, server time. {cronHuman({ minute: cron[0], hour: cron[1], day_of_month: cron[2], month: cron[3], day_of_week: cron[4] })}.
                </small>
            </div>
            <div className={'esp-check-row'}>
                <div>
                    <strong>Active</strong>
                    <small>Off: the schedule only runs with "Run now".</small>
                </div>
                <Toggle on={active} onChange={setActive} label={'Active'} />
            </div>
            <div className={'esp-check-row'}>
                <div>
                    <strong>Only when the server is online</strong>
                    <small>Skip the run while the server is offline.</small>
                </div>
                <Toggle on={online} onChange={setOnline} label={'Only when online'} />
            </div>
        </Modal>
    );
}

function TaskModal({ id, scheduleId, task, backups, onClose, onSaved }: { id: string; scheduleId: number; task: Task | null; backups: number; onClose: () => void; onSaved: () => void }) {
    const t = task?.attributes;
    const [action, setAction] = useState<Task['attributes']['action']>(t?.action ?? 'command');
    const [payload, setPayload] = useState(t?.payload ?? '');
    const [offset, setOffset] = useState(String(t?.time_offset ?? 0));
    const [cont, setCont] = useState(t?.continue_on_failure ?? false);
    const [busy, setBusy] = useState(false);
    const [tried, setTried] = useState(false);

    const off = Number(offset);
    const offBad = !Number.isFinite(off) || off < 0 || off > 900;
    const payloadBad = action === 'command' && !payload.trim();
    const backupBad = action === 'backup' && backups === 0;

    const changeAction = (next: Task['attributes']['action']) => {
        setAction(next);
        setPayload(next === t?.action ? t.payload : next === 'power' ? 'restart' : '');
    };

    const submit = () => {
        setTried(true);
        if (offBad || payloadBad || backupBad) return;
        setBusy(true);
        const body = { action, payload: payload.trim(), time_offset: off, continue_on_failure: cont };
        request('POST', clientApi(id, task ? `/schedules/${scheduleId}/tasks/${task.attributes.id}` : `/schedules/${scheduleId}/tasks`), body)
            .then(() => {
                toast.success(task ? 'Task saved.' : 'Task added.');
                onSaved();
                onClose();
            })
            .catch((e) => toast.error(errorText(e)))
            .finally(() => setBusy(false));
    };

    return (
        <Modal
            title={task ? 'Edit task' : 'New task'}
            onClose={onClose}
            busy={busy}
            footer={
                <>
                    <Btn onClick={onClose} disabled={busy}>
                        Cancel
                    </Btn>
                    <Btn primary busy={busy} disabled={offBad || backupBad || (tried && payloadBad)} onClick={submit}>
                        {task ? 'Save' : 'Add task'}
                    </Btn>
                </>
            }
        >
            <div className={'esp-seg'} role={'radiogroup'}>
                {(['command', 'power', 'backup'] as const).map((x) => (
                    <button key={x} type={'button'} role={'radio'} aria-checked={action === x} className={action === x ? 'is-on' : ''} onClick={() => changeAction(x)}>
                        {ACTION[x]}
                    </button>
                ))}
            </div>
            {action === 'command' && (
                <Field label={'Command'} hint={'Sent to the console, without the leading slash.'} error={payloadBad && tried ? 'Enter a command.' : undefined}>
                    <input className={'esp-input esp-mono'} value={payload} autoFocus placeholder={'say Restarting in 1 minute!'} onChange={(e) => setPayload(e.target.value)} />
                </Field>
            )}
            {action === 'power' && (
                <Field label={'Power action'}>
                    <select value={payload} onChange={(e) => setPayload(e.target.value)}>
                        <option value={'start'}>Start the server</option>
                        <option value={'restart'}>Restart the server</option>
                        <option value={'stop'}>Stop the server</option>
                        <option value={'kill'}>Kill the server</option>
                    </select>
                </Field>
            )}
            {action === 'backup' && (
                <Field label={'Ignored files'} hint={'Optional, one path per line.'} error={backupBad ? 'This server cannot make backups (limit 0).' : undefined}>
                    <textarea value={payload} onChange={(e) => setPayload(e.target.value)} placeholder={'logs/\ncache/'} spellCheck={false} />
                </Field>
            )}
            <Field label={'Delay after the previous task'} hint={'In seconds, 0 to 900. Not used for the first task.'} error={offBad ? 'Use a number from 0 to 900.' : undefined}>
                <input className={'esp-input'} type={'number'} min={0} max={900} value={offset} onChange={(e) => setOffset(e.target.value)} />
            </Field>
            <div className={'esp-check-row'}>
                <div>
                    <strong>Continue on failure</strong>
                    <small>Run the next tasks even if this one fails.</small>
                </div>
                <Toggle on={cont} onChange={setCont} label={'Continue on failure'} />
            </div>
        </Modal>
    );
}
