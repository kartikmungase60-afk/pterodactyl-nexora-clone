/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:2b67443ac2
 */
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { request } from '@/nexora/dashboard/api';

type Ability = 'power' | 'console' | 'files' | 'schedules' | 'backups' | 'databases' | 'rename' | 'startup' | 'network';

interface DemoConfig {
    enabled: boolean;
    user_id: number | null;
    servers: number[];
    allow: Record<Ability, boolean>;
    interval: number;
    restart: boolean;
    /** 1.8.33: mask IP addresses for the demo account (default on). */
    hide_ips?: boolean;
    label: string;
    text: string;
    /** The demo account may open the Theme Editor (1.28). */
    editor?: boolean;
    editor_mode?: 'sandbox' | 'shared';
    /** A simulated Proxmox VPS for the demo account (1.59.0). */
    vps?: boolean;
    vps_name?: string;
    vps_kind?: 'vps' | 'dedicated';
}

interface DemoUser {
    id: number;
    username: string;
    email: string;
    name: string;
}

interface DemoServer {
    id: number;
    identifier: string;
    name: string;
    owner_id: number;
    owner: string;
}

interface Payload {
    config: DemoConfig;
    users: DemoUser[];
    servers: DemoServer[];
    permissions: string[];
    last_reset: number | null;
    next_reset: number | null;
    /** 1.8.22: visitors of the demo. */
    stats?: DemoStats;
}

interface DemoStats {
    today: number;
    week: number;
    month: number;
    total: number;
    uniques_month: number;
    days: { day: string; visits: number; uniques: number }[];
    last: string | null;
}

const ago = (iso: string | null) => {
    if (!iso) return 'never';
    const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.round(s / 60)} min ago`;
    if (s < 86400) return `${Math.round(s / 3600)} h ago`;
    return `${Math.round(s / 86400)} days ago`;
};

/** 1.8.22: visitors per day (last 30 days), today, 7 and 30 days, all time. */
function Visitors({ stats, onClear, busy }: { stats: DemoStats; onClear: () => void; busy: boolean }) {
    const max = Math.max(1, ...stats.days.map((d) => d.visits));
    const [hover, setHover] = useState<number | null>(null);
    const shown = hover !== null ? stats.days[hover] : null;
    return (
        <div className={'nx-dv'}>
            <div className={'nx-dv-kpis'}>
                {[
                    ['Today', stats.today],
                    ['Last 7 days', stats.week],
                    ['Last 30 days', stats.month],
                    ['Unique visitors (30 days)', stats.uniques_month],
                    ['All time', stats.total],
                ].map(([label, value]) => (
                    <div key={label as string} className={'nx-dv-kpi'}>
                        <small>{label}</small>
                        <strong>{Number(value).toLocaleString()}</strong>
                    </div>
                ))}
            </div>
            <div className={'nx-dv-chart'} onMouseLeave={() => setHover(null)} role={'img'} aria-label={`Demo visits per day, last 30 days: ${stats.month} in total`}>
                {stats.days.map((d, i) => (
                    <span key={d.day} className={'nx-dv-bar'} data-today={i === stats.days.length - 1 || undefined} data-on={hover === i || undefined} onMouseEnter={() => setHover(i)}>
                        <i style={{ height: `${Math.max(d.visits ? 6 : 2, (d.visits / max) * 100)}%` }} />
                    </span>
                ))}
            </div>
            <div className={'nx-dv-foot'}>
                <span>
                    {shown
                        ? `${new Date(shown.day + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}: ${shown.visits} visit${shown.visits === 1 ? '' : 's'}, ${shown.uniques} different`
                        : `Last visit: ${ago(stats.last)}`}
                </span>
                <button type={'button'} className={'nx-dv-link'} onClick={onClear} disabled={busy || stats.total === 0}>
                    Start from zero
                </button>
            </div>
        </div>
    );
}

/** Order, text and whether the reset puts it back. */
const ABILITIES: { key: Ability; icon: string; label: string; text: string; reverted: boolean }[] = [
    { key: 'power', icon: 'power-off', label: 'Power', text: 'Start, stop and restart the server.', reverted: true },
    { key: 'console', icon: 'terminal', label: 'Console commands', text: 'Send commands in the console.', reverted: false },
    { key: 'schedules', icon: 'clock', label: 'Schedules', text: 'Create, edit and delete schedules.', reverted: true },
    { key: 'rename', icon: 'pen', label: 'Rename', text: 'Change the server name and description.', reverted: true },
    { key: 'startup', icon: 'rocket', label: 'Startup', text: 'Change startup variables.', reverted: true },
    { key: 'network', icon: 'network-wired', label: 'Network', text: 'Primary port and allocation notes.', reverted: true },
    { key: 'backups', icon: 'box-archive', label: 'Create backups', text: 'New backups are deleted at the reset.', reverted: true },
    { key: 'databases', icon: 'database', label: 'Create databases', text: 'New databases are deleted at the reset.', reverted: true },
    { key: 'files', icon: 'file-pen', label: 'Edit files', text: 'Create, edit, delete and archive files.', reverted: false },
];

const when = (unix: number | null) =>
    unix ? new Date(unix * 1000).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—';

/**
 * Admin → Users: Demo Account. Pick (or create) the account visitors get with "Try the demo",
 * the preview servers it can see, what it may do there and how often everything is reset.
 */
export default function DemoAdminCard() {
    const [data, setData] = useState<Payload | null>(null);
    const [form, setForm] = useState<DemoConfig | null>(null);
    const [open, setOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [busy, setBusy] = useState<'create' | 'reset' | 'toggle' | 'stats' | null>(null);
    const [filter, setFilter] = useState('');
    const [failed, setFailed] = useState(false);

    const load = (payload: Payload) => {
        setData(payload);
        // Only servers that still exist (a deleted preview server could not be unticked and blocked saving).
        const known = new Set(payload.servers.map((s) => s.id));
        setForm({ ...payload.config, servers: payload.config.servers.filter((id) => known.has(id)), label: payload.config.label ?? '', text: payload.config.text ?? '', editor: payload.config.editor ?? false, editor_mode: payload.config.editor_mode ?? 'sandbox', vps: payload.config.vps ?? false, vps_name: payload.config.vps_name ?? '', vps_kind: payload.config.vps_kind ?? 'vps', hide_ips: payload.config.hide_ips ?? true });
    };

    useEffect(() => {
        request<Payload>('GET', '/nexora/api/admin/demo')
            .then((payload) => {
                load(payload);
                setOpen(payload.config.enabled);
            })
            .catch(() => setFailed(true));
    }, []);

    const servers = useMemo(() => {
        const q = filter.trim().toLowerCase();
        const list = data?.servers ?? [];
        return q ? list.filter((s) => `${s.name} ${s.identifier} ${s.owner}`.toLowerCase().includes(q)) : list;
    }, [data, filter]);

    if (failed) return null;

    if (!data || !form) {
        return (
            <section className={'nx-demo-admin'} aria-busy>
                <div className={'nx-demo-head'}>
                    <span className={'nx-demo-icon'}>
                        <Fa icon={'circle-notch'} className={'fa-spin'} />
                    </span>
                    <div className={'nx-demo-heading'}>
                        <h2>Demo Account</h2>
                        <p>Loading…</p>
                    </div>
                </div>
            </section>
        );
    }

    const set = <K extends keyof DemoConfig>(key: K, value: DemoConfig[K]) => setForm((f) => (f ? { ...f, [key]: value } : f));
    const toggleServer = (id: number) =>
        set('servers', form.servers.includes(id) ? form.servers.filter((s) => s !== id) : [...form.servers, id]);

    const save = (next: DemoConfig = form) => {
        setSaving(true);
        return request<Payload>('POST', '/nexora/api/admin/demo', next)
            .then((payload) => {
                load(payload);
                toast.success(payload.config.enabled ? 'Demo account saved. A new snapshot was taken.' : 'Demo account saved (switched off).');
            })
            .catch((e: Error) => toast.error(e.message))
            .finally(() => setSaving(false));
    };

    const createAccount = () => {
        setBusy('create');
        request<DemoUser>('POST', '/nexora/api/admin/demo/account')
            .then((user) => {
                setData((d) => (d ? { ...d, users: [user, ...d.users] } : d));
                set('user_id', user.id);
                toast.success(`Account "${user.username}" created. Save to use it.`);
            })
            .catch((e: Error) => toast.error(e.message))
            .finally(() => setBusy(null));
    };

    /** 1.8.22: switch the demo on / off right from the header (uses the saved settings). */
    const quickToggle = () => {
        if (!data) return;
        setBusy('toggle');
        request<Payload>('POST', '/nexora/api/admin/demo/toggle', { enabled: !data.config.enabled })
            .then((payload) => {
                load(payload);
                toast.success(payload.config.enabled ? 'The demo is on: visitors see "Try the demo" again.' : 'The demo is off: nobody can sign in to it now.');
            })
            .catch((e: Error) => toast.error(e.message))
            .finally(() => setBusy(null));
    };
    const clearStats = () => {
        setBusy('stats');
        request<Payload>('POST', '/nexora/api/admin/demo/stats/clear')
            .then((payload) => {
                setData(payload);
                toast.success('Visitor statistics start from zero.');
            })
            .catch((e: Error) => toast.error(e.message))
            .finally(() => setBusy(null));
    };

    const resetNow = () => {
        setBusy('reset');
        request<Payload>('POST', '/nexora/api/admin/demo/reset')
            .then((payload) => {
                setData(payload);
                toast.success('The demo was reset.');
            })
            .catch((e: Error) => toast.error(e.message))
            .finally(() => setBusy(null));
    };

    const saved = data.config;
    const user = data.users.find((u) => u.id === form.user_id);
    const dirty =
        JSON.stringify(form) !==
        JSON.stringify({ ...saved, label: saved.label ?? '', text: saved.text ?? '', editor: saved.editor ?? false, editor_mode: saved.editor_mode ?? 'sandbox', vps: saved.vps ?? false, vps_name: saved.vps_name ?? '', vps_kind: saved.vps_kind ?? 'vps' });
    const state = saved.enabled ? 'on' : 'off';

    return (
        <section className={'nx-demo-admin'} data-state={state} aria-label={'Demo account'}>
            <div className={'nx-demo-head'}>
                <span className={'nx-demo-icon'}>
                    <Fa icon={'flask'} />
                </span>
                <div className={'nx-demo-heading'}>
                    <h2>
                        Demo Account
                        <span className={'nx-demo-state'} data-state={state}>
                            <i /> {saved.enabled ? `On · resets every ${saved.interval} min` : 'Off'}
                        </span>
                    </h2>
                    <p>
                        Adds <b>Try the demo</b> to the sign in page: visitors are signed in to this account with one click, can look
                        around the preview server and the theme, can never change the account, and everything is reset every few
                        minutes.
                    </p>
                </div>
                <div className={'nx-demo-head-actions'}>
                    {(saved.enabled || (saved.user_id !== null && saved.servers.length > 0)) && (
                        <button
                            type={'button'}
                            className={'nx-switch'}
                            role={'switch'}
                            aria-checked={saved.enabled}
                            aria-label={saved.enabled ? 'Switch the demo off' : 'Switch the demo on'}
                            title={saved.enabled ? 'Switch the demo off' : 'Switch the demo on'}
                            disabled={busy !== null || dirty}
                            onClick={quickToggle}
                        >
                            <span />
                        </button>
                    )}
                    {saved.enabled && (
                        <button type={'button'} className={'nx-btn nx-btn-sm'} onClick={resetNow} disabled={busy !== null}>
                            <Fa icon={'rotate'} className={busy === 'reset' ? 'fa-spin' : undefined} /> Reset now
                        </button>
                    )}
                    <button type={'button'} className={'nx-btn nx-btn-sm'} onClick={() => setOpen((o) => !o)} aria-expanded={open}>
                        <Fa icon={open ? 'chevron-up' : 'sliders'} /> {open ? 'Close' : 'Set up'}
                    </button>
                </div>
            </div>

            {data.stats && <Visitors stats={data.stats} onClear={clearStats} busy={busy !== null} />}

            {open && (
                <div className={'nx-demo-body'}>
                    <div className={'nx-demo-row nx-demo-enable'}>
                        <div>
                            <strong>Enable the demo</strong>
                            <small>Shows “{form.label || 'Try the demo'}” on the sign in page.</small>
                        </div>
                        <button
                            type={'button'}
                            className={'nx-switch'}
                            role={'switch'}
                            aria-checked={form.enabled}
                            aria-label={'Enable the demo'}
                            onClick={() => set('enabled', !form.enabled)}
                        >
                            <span />
                        </button>
                    </div>

                    <div className={'nx-demo-grid'}>
                        <div className={'nx-demo-block'}>
                            <h3>
                                <span>1</span> Demo account
                            </h3>
                            <p>A normal (not admin) account used only for the demo. Its password is never needed.</p>
                            <div className={'nx-demo-account'}>
                                <label className={'nx-select nx-demo-select'}>
                                    <select
                                        value={form.user_id ?? ''}
                                        onChange={(e) => set('user_id', e.target.value ? Number(e.target.value) : null)}
                                        aria-label={'Demo account'}
                                    >
                                        <option value={''}>Choose an account…</option>
                                        {data.users.map((u) => (
                                            <option key={u.id} value={u.id}>
                                                {u.username} · {u.email}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                                <button type={'button'} className={'nx-btn nx-btn-sm'} onClick={createAccount} disabled={busy !== null}>
                                    <Fa icon={busy === 'create' ? 'circle-notch' : 'user-plus'} className={busy === 'create' ? 'fa-spin' : undefined} />{' '}
                                    Create demo account
                                </button>
                            </div>
                            {user && !user.email.endsWith('@demo.invalid') && (
                                <p className={'nx-demo-warn'}>
                                    <Fa icon={'triangle-exclamation'} /> This looks like a real account. Its name, email and folders are
                                    reset too, so use a dedicated demo account.
                                </p>
                            )}

                            <h3>
                                <span>2</span> Preview servers
                            </h3>
                            <p>The demo account gets subuser access to these servers (owned by another account).</p>
                            <input
                                className={'nx-demo-input'}
                                placeholder={'Search servers…'}
                                value={filter}
                                onChange={(e) => setFilter(e.target.value)}
                            />
                            <div className={'nx-demo-servers'}>
                                {servers.length === 0 && <div className={'nx-demo-empty'}>No servers found.</div>}
                                {servers.map((s) => {
                                    const owned = form.user_id !== null && s.owner_id === form.user_id;
                                    return (
                                        <label key={s.id} className={'nx-demo-server'} data-on={form.servers.includes(s.id) ? '' : undefined}>
                                            <input
                                                type={'checkbox'}
                                                checked={form.servers.includes(s.id)}
                                                disabled={owned}
                                                onChange={() => toggleServer(s.id)}
                                            />
                                            <span>
                                                <strong>{s.name}</strong>
                                                <small>
                                                    {s.identifier} · {owned ? 'owned by the demo account' : `owner ${s.owner || '—'}`}
                                                </small>
                                            </span>
                                        </label>
                                    );
                                })}
                            </div>
                        </div>

                        <div className={'nx-demo-block'}>
                            <h3>
                                <span>3</span> What visitors can do
                            </h3>
                            <p>
                                Always: view the console, live stats, files, backups, schedules, databases, network, startup, users and
                                activity. Account settings, subusers, SFTP, reinstall and backup restore are always blocked.
                            </p>
                            <div className={'nx-demo-abilities'}>
                                {ABILITIES.map((a) => (
                                    <button
                                        key={a.key}
                                        type={'button'}
                                        className={'nx-demo-ability'}
                                        aria-pressed={form.allow[a.key]}
                                        onClick={() => set('allow', { ...form.allow, [a.key]: !form.allow[a.key] })}
                                    >
                                        <Fa icon={a.icon} />
                                        <span>
                                            <strong>{a.label}</strong>
                                            <small>{a.text}</small>
                                            {!a.reverted && <em>Not undone by the reset</em>}
                                        </span>
                                        <Fa icon={form.allow[a.key] ? 'circle-check' : 'circle'} className={'nx-demo-tick'} />
                                    </button>
                                ))}
                            </div>

                            <h3>
                                <span>4</span> Reset
                            </h3>
                            <div className={'nx-demo-reset'}>
                                <label className={'nx-demo-num'}>
                                    Every
                                    <input
                                        type={'number'}
                                        min={1}
                                        max={1440}
                                        value={form.interval}
                                        onChange={(e) => set('interval', Math.max(1, Math.min(1440, Number(e.target.value) || 5)))}
                                    />
                                    minutes
                                </label>
                                <label className={'nx-check nx-check-inline'}>
                                    <input type={'checkbox'} checked={form.restart} onChange={(e) => set('restart', e.target.checked)} />
                                    <span>Start the server again if it is offline</span>
                                </label>
                            </div>
                            <p className={'nx-demo-note'}>
                                Puts back the account (name, email, 2FA, API &amp; SSH keys, folders), the server name, startup
                                variables, network, schedules, and removes new backups and databases. Saving takes a new snapshot of the
                                current state, so set the preview server up the way you want it first.
                            </p>
                            <label className={'nx-check nx-check-inline nx-demo-hideips'}>
                                <input type={'checkbox'} checked={form.hide_ips !== false} onChange={(e) => set('hide_ips', e.target.checked)} />
                                <span>Hide IP addresses (server addresses, player IPs, activity, logs and the console show "hidden" instead)</span>
                            </label>

                            <h3>
                                <span>5</span> Sign in button
                            </h3>
                            <div className={'nx-demo-texts'}>
                                <input
                                    className={'nx-demo-input'}
                                    maxLength={60}
                                    placeholder={'Try the demo'}
                                    value={form.label}
                                    onChange={(e) => set('label', e.target.value)}
                                    aria-label={'Button text'}
                                />
                                <input
                                    className={'nx-demo-input'}
                                    maxLength={160}
                                    placeholder={'No account needed: look around a live panel.'}
                                    value={form.text}
                                    onChange={(e) => set('text', e.target.value)}
                                    aria-label={'Text under the button'}
                                />
                            </div>

                            <h3>
                                <span>6</span> Theme Editor <em className={'nx-badge is-accent'}>New</em>
                            </h3>
                            <div className={'nx-demo-row'}>
                                <div>
                                    <strong>Visitors can use the Theme Editor</strong>
                                    <small>A “Theme Editor” button appears for the demo account. Everything they change is reset with the demo.</small>
                                </div>
                                <button
                                    type={'button'}
                                    className={'nx-switch'}
                                    role={'switch'}
                                    aria-checked={Boolean(form.editor)}
                                    aria-label={'Visitors can use the Theme Editor'}
                                    onClick={() => set('editor', !form.editor)}
                                >
                                    <span />
                                </button>
                            </div>
                            {form.editor && (
                                <div className={'nx-demo-abilities nx-demo-modes'}>
                                    {(
                                        [
                                            ['sandbox', 'user-shield', 'Private sandbox (recommended)', 'Each visitor sees only their own changes, saved in their session. Your real theme never changes. Texts, colours, layout, preloader and more can be tried.'],
                                            ['shared', 'users', 'Shared – changes the real theme', 'Visitors change the live theme for everyone (only colours, layout and styles – no texts or links). It goes back to your theme at every reset.'],
                                        ] as const
                                    ).map(([mode, icon, title, text]) => (
                                        <button
                                            key={mode}
                                            type={'button'}
                                            className={'nx-demo-ability'}
                                            aria-pressed={(form.editor_mode ?? 'sandbox') === mode}
                                            onClick={() => set('editor_mode', mode)}
                                        >
                                            <Fa icon={icon} />
                                            <span>
                                                <strong>{title}</strong>
                                                <small>{text}</small>
                                            </span>
                                            <Fa icon={(form.editor_mode ?? 'sandbox') === mode ? 'circle-check' : 'circle'} className={'nx-demo-tick'} />
                                        </button>
                                    ))}
                                </div>
                            )}
                            {form.editor && (
                                <p className={'nx-demo-note'}>
                                    Never open to the demo: secret keys, addon settings, uploads, SEO, Custom CSS and the sign up switch. The reset uses the
                                    interval above ({form.interval} min).
                                </p>
                            )}

                            <h3>
                                <span>7</span> Demo VPS <em className={'nx-badge is-accent'}>New</em>
                            </h3>
                            <div className={'nx-demo-row'}>
                                <div>
                                    <strong>Show a simulated VPS</strong>
                                    <small>
                                        The demo account gets a Proxmox VPS with live graphs, history charts, start / stop / reboot, snapshots, reinstall,
                                        password and activity. It is only a simulation: nothing reaches Proxmox, and every visitor has their own copy.
                                        Works even when the Proxmox addon is off.
                                    </small>
                                </div>
                                <button
                                    type={'button'}
                                    className={'nx-switch'}
                                    role={'switch'}
                                    aria-checked={Boolean(form.vps)}
                                    aria-label={'Show a simulated VPS'}
                                    onClick={() => set('vps', !form.vps)}
                                >
                                    <span />
                                </button>
                            </div>
                            {form.vps && (
                                <>
                                    <div className={'nx-demo-texts'}>
                                        <input
                                            className={'nx-demo-input'}
                                            maxLength={60}
                                            placeholder={'Demo VPS'}
                                            value={form.vps_name ?? ''}
                                            onChange={(e) => set('vps_name', e.target.value)}
                                            aria-label={'Name of the demo VPS'}
                                        />
                                    </div>
                                    <div className={'nx-demo-abilities nx-demo-modes'}>
                                        {(
                                            [
                                                ['vps', 'cloud', 'Virtual server (VPS)', '4 cores, 8 GB memory, 80 GB disk, Ubuntu 24.04.'],
                                                ['dedicated', 'server', 'Dedicated server', 'Shown with the "Dedicated" label, same simulated machine.'],
                                            ] as const
                                        ).map(([kind, icon, title, text]) => (
                                            <button
                                                key={kind}
                                                type={'button'}
                                                className={'nx-demo-ability'}
                                                aria-pressed={(form.vps_kind ?? 'vps') === kind}
                                                onClick={() => set('vps_kind', kind)}
                                            >
                                                <Fa icon={icon} />
                                                <span>
                                                    <strong>{title}</strong>
                                                    <small>{text}</small>
                                                </span>
                                                <Fa icon={(form.vps_kind ?? 'vps') === kind ? 'circle-check' : 'circle'} className={'nx-demo-tick'} />
                                            </button>
                                        ))}
                                    </div>
                                    <p className={'nx-demo-note'}>
                                        After saving you can look at it yourself:{' '}
                                        <a href={'/?vps=demovps0'}>
                                            open the Demo VPS <Fa icon={'arrow-right'} />
                                        </a>
                                    </p>
                                </>
                            )}
                        </div>
                    </div>

                    <div className={'nx-demo-foot'}>
                        <span className={'nx-demo-times'}>
                            {saved.enabled ? (
                                <>
                                    <Fa icon={'clock-rotate-left'} /> Last reset {when(data.last_reset)} · next {when(data.next_reset)}
                                </>
                            ) : (
                                <>
                                    <Fa icon={'circle-info'} /> Switched off: the demo account has no access and its sessions end.
                                </>
                            )}
                        </span>
                        <button type={'button'} className={'nx-btn nx-btn-sm nx-btn-primary'} onClick={() => save()} disabled={saving}>
                            <Fa icon={saving ? 'circle-notch' : 'floppy-disk'} className={saving ? 'fa-spin' : undefined} />{' '}
                            {dirty ? 'Save changes' : 'Save & take snapshot'}
                        </button>
                    </div>
                </div>
            )}
        </section>
    );
}
