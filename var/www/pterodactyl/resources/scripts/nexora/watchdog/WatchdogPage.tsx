/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:5db38556ca
 */
import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import PageHeader from '@/nexora/PageHeader';
import { askConfirm } from '@/nexora/dialog';
import { copyText } from '@/nexora/clipboard';
import { Bar, Btn, Card, Empty, ErrorRow, Field, Skeleton, Toggle } from '@/nexora/server/ui';
import {
    EVENT_LOOK,
    STATE_LOOK,
    clearEvents,
    duration,
    getWatchdog,
    percent,
    saveStatusPage,
    saveWatchdog,
    testDiscord,
    watchdogKey,
} from '@/nexora/watchdog/api';
import type { StatusBody, UptimeBar, WatchdogData, WatchSettingsBody } from '@/nexora/watchdog/api';

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

function ago(iso: string | null): string {
    if (!iso) return 'never';
    const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
    if (s < 45) return 'just now';
    if (s < 3600) return `${Math.round(s / 60)} min ago`;
    if (s < 86_400) return `${Math.round(s / 3600)} h ago`;
    return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

const BAR_TEXT: Record<string, string> = { up: 'No downtime', partial: 'Some downtime', down: 'Mostly down', idle: 'Stopped', none: 'No data' };

function Bars({ bars, kind }: { bars: UptimeBar[]; kind: 'hours' | 'days' }) {
    return (
        <>
            <div className={'wd-bars' + (kind === 'hours' ? ' is-hours' : '')} style={{ ['--n' as string]: bars.length }}>
                {bars.map((b) => {
                    const when =
                        kind === 'hours'
                            ? new Date(b.at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
                            : new Date(b.at).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
                    const extra = [b.down > 0 ? `${duration(b.down * 60)} down` : '', b.players > 0 ? `up to ${b.players} players` : ''].filter(Boolean).join(' · ');
                    return <b key={b.at} data-s={b.status} title={`${when} · ${BAR_TEXT[b.status] ?? ''}${extra ? ` · ${extra}` : ''}`} />;
                })}
            </div>
            <div className={'wd-axis'}>
                <span>{kind === 'hours' ? '24 hours ago' : '30 days ago'}</span>
                <span>{kind === 'hours' ? 'Now' : 'Today'}</span>
            </div>
        </>
    );
}

function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: string }) {
    return (
        <div className={'wd-stat'} data-tone={tone}>
            <span>{label}</span>
            <strong>{value}</strong>
            {sub && <small>{sub}</small>}
        </div>
    );
}

function Row({ title, text, children }: { title: ReactNode; text?: ReactNode; children: ReactNode }) {
    return (
        <div className={'wd-row'}>
            <div>
                <strong>{title}</strong>
                {text && <p>{text}</p>}
            </div>
            <div className={'wd-row-ctl'}>{children}</div>
        </div>
    );
}

function settingsOf(d: WatchdogData): WatchSettingsBody {
    return {
        auto_restart: d.settings.auto_restart,
        freeze_check: d.settings.freeze_check,
        freeze_minutes: d.settings.freeze_minutes,
        max_restarts: d.settings.max_restarts,
        notify_panel: d.settings.notify_panel,
        discord_events: d.settings.discord.events,
        discord_mention: d.settings.discord.mention,
    };
}

function statusOf(d: WatchdogData): StatusBody | null {
    if (!d.status) return null;
    return { enabled: d.status.enabled, slug: d.status.slug || d.status.suggest, address: d.status.address, players: d.status.players, text: d.status.text };
}

/** /server/<id>/watchdog: Server Watchdog and the Public Status Page. */
export default function WatchdogPage({ id }: { id: string }) {
    const queryClient = useQueryClient();
    const key = watchdogKey(id);
    const { data, isLoading, isError, error, refetch, isFetching } = useQuery({ queryKey: key, queryFn: () => getWatchdog(id), refetchInterval: 30_000, retry: 0 });
    const [range, setRange] = useState<'hours' | 'days'>('hours');
    const [form, setForm] = useState<WatchSettingsBody | null>(null);
    const [webhook, setWebhook] = useState<string | undefined>(undefined);
    const [status, setStatus] = useState<StatusBody | null>(null);
    const [busy, setBusy] = useState<'' | 'save' | 'status' | 'test' | 'clear'>('');

    // The forms start from the saved values and are only reset when nothing was changed yet.
    const saved = useMemo(() => (data ? JSON.stringify(settingsOf(data)) : ''), [data]);
    const savedStatus = useMemo(() => (data ? JSON.stringify(statusOf(data)) : ''), [data]);
    useEffect(() => {
        if (data && form === null) setForm(settingsOf(data));
        if (data && status === null) setStatus(statusOf(data));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [data]);
    const dirty = form !== null && (JSON.stringify(form) !== saved || webhook !== undefined);
    const statusDirty = status !== null && JSON.stringify(status) !== savedStatus;

    const apply = (next: WatchdogData) => {
        queryClient.setQueryData(key, next);
        setForm(settingsOf(next));
        setStatus(statusOf(next));
    };

    const run = async (what: typeof busy, fn: () => Promise<void>) => {
        setBusy(what);
        try {
            await fn();
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setBusy('');
        }
    };

    if (isLoading || !data || !form) {
        return (
            <div className={'nx-page wd-page'}>
                <PageHeader icon={'heart-pulse'} title={'Watchdog'} description={'Crash and freeze protection, uptime and alerts.'} />
                {isError ? (
                    <Card>
                        <ErrorRow error={error} retry={() => void refetch()} />
                    </Card>
                ) : (
                    <Card>
                        <Skeleton rows={6} />
                    </Card>
                )}
            </div>
        );
    }

    const st = STATE_LOOK[data.state.state] ?? STATE_LOOK.unknown;
    const can = data.can.edit;
    const set = (patch: Partial<WatchSettingsBody>) => setForm((f) => (f ? { ...f, ...patch } : f));
    const setS = (patch: Partial<StatusBody>) => setStatus((f) => (f ? { ...f, ...patch } : f));
    const downFor = data.state.down_since ? duration((Date.now() - Date.parse(data.state.down_since)) / 1000) : null;
    const bars = range === 'hours' ? data.history.hours : data.history.days;
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const statusUrl = status?.slug ? `${origin}/status/${status.slug}` : '';

    const save = () =>
        run('save', async () => {
            apply(await saveWatchdog(id, { ...form, ...(webhook ? { discord_webhook: webhook.trim() } : webhook === '' ? { discord_clear: true } : {}) }));
            setWebhook(undefined);
            toast.success('Watchdog settings saved.');
        });
    const saveStatus = () =>
        status &&
        run('status', async () => {
            apply(await saveStatusPage(id, status));
            toast.success(status.enabled ? 'The status page is live.' : 'Status page settings saved.');
        });
    const test = () =>
        run('test', async () => {
            await testDiscord(id, webhook ?? '', form.discord_mention);
            toast.success('Test message sent. Check your Discord channel.');
        });
    const clear = async () => {
        const ok = await askConfirm({ title: 'Clear the timeline?', text: 'All crash, restart and recovery entries of this server are removed. The uptime history stays.', tone: 'danger', confirm: 'Clear' });
        if (ok) void run('clear', async () => apply(await clearEvents(id)));
    };
    const toggleEvent = (type: string) =>
        set({ discord_events: form.discord_events.includes(type) ? form.discord_events.filter((t) => t !== type) : [...form.discord_events, type] });

    return (
        <div className={'nx-page wd-page'}>
            <PageHeader
                icon={'heart-pulse'}
                title={'Watchdog'}
                description={'Restarts the server when it crashes or freezes, keeps its uptime and tells you what happened.'}
                actions={
                    <>
                        <span className={'wd-pill'} data-tone={st.tone}>
                            <i /> {st.label}
                            {data.state.state === 'online' && data.state.players !== null && <small>{data.state.players} online</small>}
                        </span>
                        <Btn icon={'rotate-right'} onClick={() => void refetch()} disabled={isFetching} className={isFetching ? 'is-spin' : ''} aria-label={'Refresh'} />
                    </>
                }
            />

            <div className={'wd-stats'}>
                <Stat
                    label={'Right now'}
                    value={st.label}
                    tone={st.tone}
                    sub={
                        downFor
                            ? `${data.state.down_reason === 'freeze' ? 'Frozen' : 'Down'} for ${downFor}${data.state.restart_attempts > 0 ? ` · start attempt ${Math.min(3, data.state.restart_attempts)} of 3` : ''}`
                            : `Checked ${ago(data.state.checked_at)}`
                    }
                />
                <Stat label={'Uptime · 24 h'} value={percent(data.history.uptime24h)} />
                <Stat label={'Uptime · 7 days'} value={percent(data.history.uptime7d)} />
                <Stat label={'Uptime · 30 days'} value={percent(data.history.uptime30d)} />
                <Stat
                    label={'Restarts · last hour'}
                    value={`${data.state.restarts_hour} / ${form.max_restarts}`}
                    tone={data.state.restarts_hour >= form.max_restarts ? 'warn' : undefined}
                    sub={form.auto_restart ? 'Automatic restarts on' : 'Automatic restarts off'}
                />
            </div>

            <Card className={'wd-uptime'}>
                <Bar title={'Uptime'} sub={'Stopped by you does not count as downtime: only crashes and freezes do.'}>
                    <div className={'wd-seg'} role={'tablist'}>
                        <button type={'button'} role={'tab'} aria-selected={range === 'hours'} onClick={() => setRange('hours')}>
                            24 hours
                        </button>
                        <button type={'button'} role={'tab'} aria-selected={range === 'days'} onClick={() => setRange('days')}>
                            30 days
                        </button>
                    </div>
                </Bar>
                <div className={'wd-uptime-body'}>
                    <Bars bars={bars} kind={range} />
                    <div className={'wd-legend'}>
                        <span data-s={'up'}>Online</span>
                        <span data-s={'partial'}>Some downtime</span>
                        <span data-s={'down'}>Down</span>
                        <span data-s={'idle'}>Stopped / no data</span>
                    </div>
                </div>
            </Card>

            <div className={'wd-grid'}>
                <div className={'wd-col'}>
                    <Card>
                        <Bar title={'Automatic restarts'} sub={'What the watchdog does when the server goes down by itself.'} />
                        <div className={'wd-rows'}>
                            <Row title={'Restart after a crash'} text={'The server is started again when it stops without you, a schedule or an addon stopping it.'}>
                                <Toggle on={form.auto_restart} disabled={!can} onChange={(v) => set({ auto_restart: v })} label={'Restart after a crash'} />
                            </Row>
                            {data.limits.freeze && (
                                <Row
                                    title={'Restart when the game freezes'}
                                    text={
                                        data.state.query_known
                                            ? 'The server keeps running but the game stops answering (lag spike, deadlock): it is killed and started again.'
                                            : 'Becomes active once the game answered the server query at least once (Minecraft, Steam games, FiveM).'
                                    }
                                >
                                    <Toggle on={form.freeze_check} disabled={!can} onChange={(v) => set({ freeze_check: v })} label={'Restart when the game freezes'} />
                                </Row>
                            )}
                            {data.limits.freeze && form.freeze_check && (
                                <Row title={'Frozen after'} text={'Minutes without an answer before the server counts as frozen.'}>
                                    <select className={'wd-select'} value={form.freeze_minutes} disabled={!can} onChange={(e) => set({ freeze_minutes: Number(e.target.value) })}>
                                        {[2, 3, 5, 10, 15].map((m) => (
                                            <option key={m} value={m}>
                                                {m} minutes
                                            </option>
                                        ))}
                                    </select>
                                </Row>
                            )}
                            <Row title={'Most restarts per hour'} text={'A server that keeps crashing is left off after this, so it does not loop forever.'}>
                                <select className={'wd-select'} value={form.max_restarts} disabled={!can} onChange={(e) => set({ max_restarts: Number(e.target.value) })}>
                                    {Array.from({ length: data.limits.max_restarts }, (_, i) => i + 1).map((n) => (
                                        <option key={n} value={n}>
                                            {n} {n === 1 ? 'restart' : 'restarts'}
                                        </option>
                                    ))}
                                </select>
                            </Row>
                            <Row title={'Panel notifications'} text={'Crashes, freezes and recoveries also arrive in the bell at the top.'}>
                                <Toggle on={form.notify_panel} disabled={!can} onChange={(v) => set({ notify_panel: v })} label={'Panel notifications'} />
                            </Row>
                        </div>
                    </Card>

                    {data.limits.discord && (
                        <Card>
                            <Bar
                                title={
                                    <span className={'wd-title-icon'}>
                                        <Fa icon={'discord'} brand /> Discord alerts
                                    </span>
                                }
                                sub={'Posts to a channel of your Discord server. Channel settings → Integrations → Webhooks → New Webhook → Copy Webhook URL.'}
                            />
                            <div className={'wd-form'}>
                                <Field label={'Webhook URL'} aside={data.settings.discord.set ? 'Saved' : undefined}>
                                    <div className={'wd-input-row'}>
                                        <input
                                            className={'wd-input'}
                                            type={'url'}
                                            placeholder={data.settings.discord.set ? data.settings.discord.hint : 'https://discord.com/api/webhooks/…'}
                                            value={webhook ?? ''}
                                            disabled={!can}
                                            onChange={(e) => setWebhook(e.target.value)}
                                            autoComplete={'off'}
                                        />
                                        {data.settings.discord.set && webhook === undefined && can && (
                                            <Btn icon={'trash-can'} danger onClick={() => setWebhook('')} aria-label={'Remove the webhook'} title={'Remove the webhook'} />
                                        )}
                                    </div>
                                </Field>
                                {webhook === '' && data.settings.discord.set && <p className={'wd-hint is-warn'}>The saved webhook is removed when you save.</p>}
                                <Field label={'Mention'} hint={'Optional: @here, @everyone or a role (<@&123456789012345678>). Not used for "Back online".'}>
                                    <input className={'wd-input'} value={form.discord_mention} disabled={!can} placeholder={'@here'} onChange={(e) => set({ discord_mention: e.target.value })} />
                                </Field>
                                <div className={'esp-field'}>
                                    <span className={'esp-field-label'}>Send these events</span>
                                    <div className={'wd-chips'}>
                                        {Object.entries(data.event_types).map(([type, label]) => (
                                            <button
                                                key={type}
                                                type={'button'}
                                                className={'wd-chip'}
                                                aria-pressed={form.discord_events.includes(type)}
                                                disabled={!can}
                                                onClick={() => toggleEvent(type)}
                                                data-tone={EVENT_LOOK[type]?.tone}
                                            >
                                                <Fa icon={form.discord_events.includes(type) ? 'check' : EVENT_LOOK[type]?.icon ?? 'bell'} />
                                                {label}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                                <div className={'wd-actions'}>
                                    <Btn icon={'paper-plane'} busy={busy === 'test'} disabled={!can || (!data.settings.discord.set && !webhook)} onClick={() => void test()}>
                                        Send a test
                                    </Btn>
                                </div>
                            </div>
                        </Card>
                    )}

                    {can && (
                        <div className={'wd-savebar' + (dirty ? ' is-on' : '')}>
                            <span>{dirty ? 'You have unsaved changes.' : 'All changes saved.'}</span>
                            <Btn
                                onClick={() => {
                                    setForm(settingsOf(data));
                                    setWebhook(undefined);
                                }}
                                disabled={!dirty || busy === 'save'}
                            >
                                Discard
                            </Btn>
                            <Btn icon={'floppy-disk'} primary busy={busy === 'save'} disabled={!dirty} onClick={() => void save()}>
                                Save
                            </Btn>
                        </div>
                    )}

                    {data.status && status && (
                        <Card className={'wd-status'}>
                            <Bar title={'Public status page'} sub={'A page anyone can open, with the live status, players, address and uptime. Share it in your Discord or on your website.'}>
                                <Toggle on={status.enabled} disabled={!data.can.status} onChange={(v) => setS({ enabled: v })} label={'Public status page'} />
                            </Bar>
                            <div className={'wd-form'}>
                                <Field label={'Address of the page'} hint={'Small letters, numbers and dashes.'}>
                                    <div className={'wd-prefix'}>
                                        <span>{origin.replace(/^https?:\/\//, '')}/status/</span>
                                        <input
                                            value={status.slug}
                                            disabled={!data.can.status}
                                            maxLength={40}
                                            onChange={(e) => setS({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-{2,}/g, '-') })}
                                        />
                                    </div>
                                </Field>
                                <Field label={'Description'} hint={'Optional, shown under the name (max. 300 characters).'}>
                                    <textarea className={'wd-input'} rows={2} maxLength={300} value={status.text} disabled={!data.can.status} onChange={(e) => setS({ text: e.target.value })} />
                                </Field>
                                <div className={'wd-rows is-flat'}>
                                    <Row title={'Show the server address'} text={'So players can copy it and join.'}>
                                        <Toggle on={status.address} disabled={!data.can.status} onChange={(v) => setS({ address: v })} label={'Show the server address'} />
                                    </Row>
                                    <Row title={'Show players online'}>
                                        <Toggle on={status.players} disabled={!data.can.status} onChange={(v) => setS({ players: v })} label={'Show players online'} />
                                    </Row>
                                </div>
                                {data.status.enabled && data.status.url && (
                                    <div className={'wd-embed'}>
                                        <img src={`${data.status.url}/banner.svg?t=${Math.floor(Date.now() / 60_000)}`} alt={'Status banner'} width={560} height={96} />
                                        <div className={'wd-actions'}>
                                            <a className={'esp-btn'} href={data.status.url} target={'_blank'} rel={'noopener noreferrer'}>
                                                <Fa icon={'arrow-up-right-from-square'} />
                                                <span>Open page</span>
                                            </a>
                                            <Btn icon={'link'} onClick={() => void copyText(data.status!.url).then(() => toast.success('Link copied.'))}>
                                                Copy link
                                            </Btn>
                                            <Btn
                                                icon={'code'}
                                                onClick={() =>
                                                    void copyText(`<a href="${data.status!.url}"><img src="${data.status!.url}/banner.svg" alt="Server status" width="560" height="96"></a>`).then(() =>
                                                        toast.success('Banner code copied.'),
                                                    )
                                                }
                                            >
                                                Copy banner code
                                            </Btn>
                                        </div>
                                    </div>
                                )}
                                {data.can.status && (
                                    <div className={'wd-actions is-end'}>
                                        {statusUrl && status.enabled && !data.status.enabled && <span className={'wd-hint'}>Goes live at {statusUrl}</span>}
                                        <Btn icon={'floppy-disk'} primary busy={busy === 'status'} disabled={!statusDirty} onClick={() => void saveStatus()}>
                                            Save status page
                                        </Btn>
                                    </div>
                                )}
                            </div>
                        </Card>
                    )}
                </div>

                <Card className={'wd-timeline'}>
                    <Bar title={'Timeline'} sub={`Crashes, freezes, restarts and recoveries (kept ${data.days} days).`}>
                        {can && data.events.length > 0 && (
                            <Btn icon={'broom'} busy={busy === 'clear'} onClick={() => void clear()}>
                                Clear
                            </Btn>
                        )}
                    </Bar>
                    {data.events.length === 0 ? (
                        <Empty icon={'shield-heart'} title={'Nothing happened yet'} text={'When the server crashes or freezes, you see here what happened and what the watchdog did.'} />
                    ) : (
                        <ol className={'wd-events'}>
                            {data.events.map((e) => {
                                const look = EVENT_LOOK[e.type] ?? { label: e.type, icon: 'circle-dot', tone: 'info' };
                                return (
                                    <li key={e.id} data-tone={look.tone}>
                                        <span className={'wd-ev-icon'}>
                                            <Fa icon={look.icon} />
                                        </span>
                                        <div>
                                            <strong>
                                                {look.label}
                                                {e.duration !== null && <em> · {duration(e.duration)} down</em>}
                                            </strong>
                                            {e.message && <p>{e.message}</p>}
                                            <time dateTime={e.at} title={new Date(e.at).toLocaleString()}>
                                                {ago(e.at)}
                                            </time>
                                        </div>
                                    </li>
                                );
                            })}
                        </ol>
                    )}
                </Card>
            </div>
        </div>
    );
}
