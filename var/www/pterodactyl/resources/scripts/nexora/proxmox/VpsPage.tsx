/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:9674bed492
 */
import { useState } from 'react';
import type { ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { useCopy } from '@/nexora/clipboard';
import { askConfirm } from '@/nexora/dialog';
import { t, useLang } from '@/nexora/i18n';
import { bytes } from '@/nexora/dashboard/format';
import Chart from '@/nexora/server/Chart';
import OsLogo from '@/nexora/proxmox/OsLogo';
import HistoryChart from '@/nexora/proxmox/HistoryChart';
import { useVpsLive } from '@/nexora/proxmox/useVpsLive';
import { getVps, getVpsRrd, vpsPower } from '@/nexora/proxmox/api';
import type { PowerAction, Timeframe, Vps, VpsStats } from '@/nexora/proxmox/api';
import { STATE_DOT, bandwidthText, diskText, memText, pct, rate, uptimeText } from '@/nexora/proxmox/format';
import { AccessTab, ActivityTab, NetworkTab, ReinstallTab, SettingsTab, SnapshotsTab } from '@/nexora/proxmox/VpsTabs';
import { queryParams } from '@/nexora/query';

/*
 * /?vps=<id>: the VPS dashboard of one Proxmox machine (Theme Editor → Addons → Proxmox).
 * Same building blocks as the game server Overview (title bar with power buttons, banner, stat cards,
 * charts), with tabs for access, network, snapshots, reinstall, settings and activity.
 */

type Tab = 'overview' | 'access' | 'network' | 'snapshots' | 'reinstall' | 'settings' | 'activity';

const COLORS = { cpu: 'var(--primary)', mem: 'var(--nx-chart-2, #a78bfa)', rx: 'var(--nx-chart-rx, var(--nx-ok))', tx: 'var(--nx-chart-tx, #38bdf8)', read: '#f59e0b', write: '#f472b6' };

export function vpsState(v: Vps | undefined, stats: VpsStats | null): string {
    if (!v) return 'loading';
    if (v.status !== 'active') return v.status;
    return stats?.state ?? 'loading';
}

function Stat({ icon, label, value, sub, fill }: { icon: string; label: string; value: ReactNode; sub?: string; fill?: number }) {
    return (
        <div className={'nx-stat'}>
            <span className={'nx-stat-icon'}>
                <Fa icon={icon} />
            </span>
            <span className={'nx-stat-body'}>
                <span className={'nx-stat-value'}>
                    {value}
                    {sub && <small> {sub}</small>}
                </span>
                <span className={'nx-stat-label'}>{label}</span>
            </span>
            {fill !== undefined && (
                <span className={'nx-stat-bar'}>
                    <span style={{ width: `${fill}%` }} data-level={fill >= 90 ? 'high' : fill >= 70 ? 'mid' : 'low'} />
                </span>
            )}
        </div>
    );
}

function Setup({ v }: { v: Vps }) {
    const steps: [string, string][] = [
        ['clone', 'Preparing the disk'],
        ['configure', 'Applying your plan'],
        ['start', 'First boot'],
        ['done', 'Ready'],
    ];
    const at = ['clone', 'cloning', 'stop', 'stopping', 'destroy', 'destroying'].includes(v.step) ? 0 : ['configure', 'resizing'].includes(v.step) ? 1 : 2;
    return (
        <section className={'nx-px-setup'}>
            <div className={'nx-px-setup-art'}>
                <OsLogo os={v.os} size={64} />
                <span className={'nx-px-setup-ring'} />
            </div>
            <h2>{t('vps.setup')}</h2>
            <p>{t('vps.setupText')}</p>
            <div className={'nx-px-progress'}>
                <span style={{ width: `${v.progress}%` }} />
            </div>
            <ol className={'nx-px-steps is-row'}>
                {steps.map(([key, label], i) => (
                    <li key={key} data-state={i < at ? 'done' : i === at ? 'now' : 'todo'}>
                        <Fa icon={i < at ? 'circle-check' : i === at ? 'circle-notch' : 'circle'} className={i === at ? 'fa-spin' : undefined} /> {label}
                    </li>
                ))}
            </ol>
        </section>
    );
}

function Overview({ v, live, frame, setFrame }: { v: Vps; live: ReturnType<typeof useVpsLive>; frame: Timeframe; setFrame: (f: Timeframe) => void }) {
    const s = live.stats;
    const running = s?.state === 'running';
    const node = v.virt === 'node';
    const rrd = useQuery({ queryKey: ['nexora', 'proxmox', 'rrd', v.id, frame], queryFn: () => getVpsRrd(v.id, frame), staleTime: 50_000, refetchInterval: 60_000, retry: 0 });
    const long = frame === 'week' || frame === 'month';
    const points = (rrd.data ?? []).map((p) => ({ t: p.t, cpu: p.cpu, mem: p.mem, netin: p.netin, netout: p.netout, read: p.read, write: p.write }));
    const memMax = s?.memoryMax || v.memory * 1048576;

    return (
        <>
            <div className={'nx-stats'}>
                <Stat icon={'microchip'} label={t('vps.cpu')} value={s ? `${(running ? s.cpu : 0).toFixed(1)}%` : '—'} sub={t('vps.cores', { n: s?.cores || v.cores })} fill={running ? s?.cpu : 0} />
                <Stat icon={'memory'} label={t('vps.memory')} value={s ? bytes(running ? s.memory : 0) : '—'} sub={`/ ${memText(v.memory)}`} fill={running && s ? pct(s.memory, memMax) : 0} />
                <Stat
                    icon={'hard-drive'}
                    label={t('vps.disk')}
                    value={node && s ? bytes(s.disk) : diskText(v.disk)}
                    sub={node && s ? `/ ${bytes(s.diskMax)}` : s && s.diskread !== null ? `${rate(live.readRate)} · ${rate(live.writeRate)}` : undefined}
                    fill={node && s ? pct(s.disk, s.diskMax) : undefined}
                />
                {node ? (
                    <Stat icon={'gauge-high'} label={'Load (1 / 5 / 15 min)'} value={s?.load.length ? s.load.map((l) => l.toFixed(2)).join(' · ') : '—'} />
                ) : (
                    <Stat icon={'network-wired'} label={t('vps.network')} value={s ? <span className={'nx-px-rates'}><Fa icon={'arrow-down'} /> {rate(live.rxRate)} <Fa icon={'arrow-up'} /> {rate(live.txRate)}</span> : '—'} />
                )}
            </div>

            <div className={'nx-px-charts'}>
                <div className={'nx-box nx-chart-box'}>
                    <div className={'nx-box-head'}>
                        <h3>
                            <Fa icon={'microchip'} className={'nx-accent'} /> {t('vps.cpu')} <i className={'nx-px-live'}>{t('vps.live')}</i>
                        </h3>
                        <span className={'nx-box-value'}>{s && running ? `${s.cpu.toFixed(1)}%` : '—'}</span>
                    </div>
                    <Chart samples={live.samples} series={[{ key: 'cpu', label: 'CPU', color: COLORS.cpu }]} limit={100} floor={10} format={(n) => `${n.toFixed(0)}%`} height={150} rangeOverride={180} />
                </div>
                <div className={'nx-box nx-chart-box'}>
                    <div className={'nx-box-head'}>
                        <h3>
                            <Fa icon={'memory'} className={'nx-accent'} /> {t('vps.memory')} <i className={'nx-px-live'}>{t('vps.live')}</i>
                        </h3>
                        <span className={'nx-box-value'}>{s && running ? `${bytes(s.memory)} / ${bytes(memMax)}` : '—'}</span>
                    </div>
                    <Chart samples={live.samples} series={[{ key: 'memory', label: t('vps.memory'), color: COLORS.mem }]} limit={memMax} floor={memMax / 4} format={(n) => bytes(n)} height={150} rangeOverride={180} />
                </div>
                {!node && (
                    <>
                        <div className={'nx-box nx-chart-box'}>
                            <div className={'nx-box-head'}>
                                <h3>
                                    <Fa icon={'network-wired'} className={'nx-accent'} /> {t('vps.network')} <i className={'nx-px-live'}>{t('vps.live')}</i>
                                </h3>
                                <span className={'nx-legend'}>
                                    <span style={{ color: COLORS.rx }}>
                                        <Fa icon={'arrow-down'} /> {rate(live.rxRate)}
                                    </span>
                                    <span style={{ color: COLORS.tx }}>
                                        <Fa icon={'arrow-up'} /> {rate(live.txRate)}
                                    </span>
                                </span>
                            </div>
                            <Chart
                                samples={live.samples}
                                series={[
                                    { key: 'rx', label: t('vps.in'), color: COLORS.rx },
                                    { key: 'tx', label: t('vps.out'), color: COLORS.tx },
                                ]}
                                floor={1024}
                                format={(n) => rate(n)}
                                height={150}
                                rangeOverride={180}
                            />
                        </div>
                        <div className={'nx-box nx-chart-box'}>
                            <div className={'nx-box-head'}>
                                <h3>
                                    <Fa icon={'hard-drive'} className={'nx-accent'} /> {t('vps.diskio')} <i className={'nx-px-live'}>{t('vps.live')}</i>
                                </h3>
                                <span className={'nx-legend'}>
                                    <span style={{ color: COLORS.read }}>
                                        <Fa icon={'book-open'} /> {rate(live.readRate)}
                                    </span>
                                    <span style={{ color: COLORS.write }}>
                                        <Fa icon={'pen'} /> {rate(live.writeRate)}
                                    </span>
                                </span>
                            </div>
                            <Chart
                                samples={live.io}
                                series={[
                                    { key: 'rx', label: t('vps.read'), color: COLORS.read },
                                    { key: 'tx', label: t('vps.write'), color: COLORS.write },
                                ]}
                                floor={1024}
                                format={(n) => rate(n)}
                                height={150}
                                rangeOverride={180}
                            />
                        </div>
                    </>
                )}
            </div>

            <section className={'nx-box nx-px-history'}>
                <div className={'nx-box-head'}>
                    <h3>
                        <Fa icon={'chart-area'} className={'nx-accent'} /> {t('vps.history')}
                    </h3>
                    <div className={'nx-segment'} role={'tablist'}>
                        {(['hour', 'day', 'week', 'month'] as Timeframe[]).map((f) => (
                            <button key={f} type={'button'} data-active={frame === f} onClick={() => setFrame(f)}>
                                {t(`vps.range.${f}` as 'vps.range.hour')}
                            </button>
                        ))}
                    </div>
                </div>
                {rrd.isError ? (
                    <p className={'nx-px-muted'}>{(rrd.error as Error).message}</p>
                ) : (
                    <div className={'nx-px-hist-grid'}>
                        <div>
                            <h4>{t('vps.cpu')}</h4>
                            <HistoryChart points={points} series={[{ key: 'cpu', label: 'CPU', color: COLORS.cpu }]} max={100} format={(n) => `${n.toFixed(0)}%`} long={long} />
                        </div>
                        <div>
                            <h4>{t('vps.memory')}</h4>
                            <HistoryChart points={points} series={[{ key: 'mem', label: t('vps.memory'), color: COLORS.mem }]} floor={memMax / 4} max={memMax || undefined} format={(n) => bytes(n)} long={long} />
                        </div>
                        <div>
                            <h4>{t('vps.network')}</h4>
                            <HistoryChart
                                points={points}
                                series={[
                                    { key: 'netin', label: t('vps.in'), color: COLORS.rx },
                                    { key: 'netout', label: t('vps.out'), color: COLORS.tx },
                                ]}
                                floor={1024}
                                format={(n) => rate(n)}
                                long={long}
                            />
                        </div>
                        {!node && (
                            <div>
                                <h4>{t('vps.diskio')}</h4>
                                <HistoryChart
                                    points={points}
                                    series={[
                                        { key: 'read', label: t('vps.read'), color: COLORS.read },
                                        { key: 'write', label: t('vps.write'), color: COLORS.write },
                                    ]}
                                    floor={1024}
                                    format={(n) => rate(n)}
                                    long={long}
                                />
                            </div>
                        )}
                    </div>
                )}
            </section>

            <InfoBox v={v} stats={s} />
        </>
    );
}

function InfoBox({ v, stats }: { v: Vps; stats: VpsStats | null }) {
    const { copied, copy } = useCopy();
    const rows: { icon: string; label: string; value: string; copy?: boolean }[] = [
        { icon: 'compact-disc', label: t('vps.os'), value: v.osLabel || v.os },
        { icon: 'globe', label: t('vps.ipv4'), value: v.ip && v.ip !== 'dhcp' ? v.ip : '', copy: true },
        { icon: 'signature', label: t('vps.hostname'), value: v.hostname, copy: true },
        { icon: 'server', label: t('vps.node'), value: v.node + (v.vmid ? ` · ${v.virt === 'lxc' ? 'CT' : 'VM'} ${v.vmid}` : '') },
        { icon: 'microchip', label: 'CPU', value: stats?.cpuModel || `${v.cores} vCPU` },
        { icon: 'gauge', label: t('vps.bandwidth'), value: v.bandwidth > 0 ? `${bandwidthText(v.bandwidth)} / month` : t('vps.unmetered') },
        { icon: 'calendar', label: t('vps.created'), value: v.createdAt ? new Date(v.createdAt).toLocaleDateString() : '' },
        { icon: 'fingerprint', label: t('vps.id'), value: v.uuid, copy: true },
    ];
    return (
        <div className={'nx-box'}>
            <div className={'nx-box-head'}>
                <h3>
                    <Fa icon={'circle-info'} className={'nx-accent'} /> {t('vps.info')}
                </h3>
            </div>
            <dl className={'nx-info nx-px-info'}>
                {rows
                    .filter((r) => r.value)
                    .map((r) => (
                        <div key={r.label} className={'nx-info-row'}>
                            <dt>
                                <Fa icon={r.icon} /> {r.label}
                            </dt>
                            <dd>
                                {r.copy ? (
                                    <button type={'button'} onClick={() => copy(r.label, r.value)} title={t('vps.copy')}>
                                        <code>{r.value}</code>
                                        <Fa icon={copied === r.label ? 'check' : 'copy'} />
                                    </button>
                                ) : (
                                    <code>{r.value}</code>
                                )}
                            </dd>
                        </div>
                    ))}
            </dl>
        </div>
    );
}

export default function VpsPage({ id }: { id: string }) {
    useLang();
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { copied, copy } = useCopy();
    const [tab, setTabState] = useState<Tab>(() => {
        const q = queryParams().get('tab');
        return (['overview', 'access', 'network', 'snapshots', 'reinstall', 'settings', 'activity'].includes(q ?? '') ? q : 'overview') as Tab;
    });
    const [frame, setFrame] = useState<Timeframe>('hour');
    const [pending, setPending] = useState<PowerAction | null>(null);

    const { data: v, isError, error } = useQuery({
        queryKey: ['nexora', 'proxmox', 'vps', id],
        queryFn: () => getVps(id),
        refetchInterval: (q) => (q.state.data?.status === 'provisioning' ? 4000 : 120_000),
        refetchOnWindowFocus: false,
        retry: 1,
    });
    const live = useVpsLive(id, v?.status === 'active', 5000);
    const state = vpsState(v, live.stats);

    const setTab = (next: Tab) => {
        setTabState(next);
        const url = new URL(window.location.href);
        if (next === 'overview') url.searchParams.delete('tab');
        else url.searchParams.set('tab', next);
        window.history.replaceState(window.history.state, '', url.toString());
    };

    if (isError) {
        return (
            <div className={'nx-page'}>
                <div className={'nx-px-alert'} data-tone={'bad'}>
                    <Fa icon={'triangle-exclamation'} />
                    <div>
                        <strong>{t('vps.state.unavailable')}</strong>
                        <p>{(error as Error).message}</p>
                    </div>
                    <button type={'button'} className={'esp-btn'} onClick={() => navigate({ to: '/' as never, search: { vps: 'list' } as never })}>
                        <Fa icon={'arrow-left'} />
                        <span>{t('vps.all')}</span>
                    </button>
                </div>
            </div>
        );
    }

    const f = v?.features;
    const ready = v?.status === 'active';
    const running = state === 'running';
    const stopped = state === 'stopped';
    const node = v?.virt === 'node';
    const power = async (action: PowerAction) => {
        if (!v) return;
        const hard = action === 'stop' || action === 'reset';
        if (hard && !(await askConfirm({ title: `${t(`vps.power.${action}` as 'vps.power.stop')}?`, text: 'This is like pulling the power cable: unsaved data in the server can be lost.', tone: 'danger', confirm: t(`vps.power.${action}` as 'vps.power.stop') }))) return;
        if (node && !(await askConfirm({ title: `${t(`vps.power.${action}` as 'vps.power.reboot')} ${v.node}?`, text: action === 'shutdown' ? 'The machine has to be powered on again with IPMI or by your provider.' : 'Every service on the machine restarts.', tone: 'warn' }))) return;
        setPending(action);
        try {
            await vpsPower(v.id, action);
            toast.success(`${t(`vps.power.${action}` as 'vps.power.start')}: ${v.name}`);
            window.setTimeout(live.refresh, 1500);
        } catch (e) {
            toast.error((e as Error).message);
        } finally {
            setPending(null);
        }
    };

    const buttons: { action: PowerAction; icon: string; tone?: string; show: boolean; disabled: boolean }[] = f
        ? [
              { action: 'start', icon: 'play', tone: 'ok', show: f.start, disabled: !stopped },
              { action: 'reboot', icon: 'rotate-right', show: true, disabled: !running },
              { action: 'shutdown', icon: 'power-off', show: true, disabled: !running },
              { action: 'stop', icon: 'stop', tone: 'bad', show: f.start, disabled: stopped },
              { action: 'reset', icon: 'bolt', show: f.reset, disabled: !running },
          ]
        : [];

    const tabs: { id: Tab; icon: string; show: boolean }[] = [
        { id: 'overview', icon: 'gauge-high', show: true },
        { id: 'access', icon: 'key', show: !node },
        { id: 'network', icon: 'network-wired', show: true },
        { id: 'snapshots', icon: 'camera-rotate', show: Boolean(f?.snapshots) },
        { id: 'reinstall', icon: 'compact-disc', show: Boolean(f?.reinstall) },
        { id: 'settings', icon: 'sliders', show: true },
        { id: 'activity', icon: 'clock-rotate-left', show: true },
    ];
    const current = tabs.find((x) => x.id === tab && x.show) ? tab : 'overview';

    return (
        <div className={'nx-page nx-px-page'}>
            <div className={'nx-titlebar'}>
                <div className={'nx-titlebar-main'}>
                    <button type={'button'} className={'nx-px-back'} onClick={() => navigate({ to: '/' as never, search: { vps: 'list' } as never })} title={t('vps.all')}>
                        <Fa icon={'arrow-left'} />
                    </button>
                    <h1>{v?.name ?? <span className={'nx-skel'} style={{ width: 160 }} />}</h1>
                    {v && <span className={'nx-px-kind'}>{v.kind === 'dedicated' ? t('vps.kind.dedicated') : t('vps.kind.vps')}</span>}
                    {v?.demo && (
                        <span className={'nx-px-kind nx-px-demo'} title={'Demo: a simulation, nothing here touches a real machine'}>
                            <Fa icon={'flask'} /> Demo
                        </span>
                    )}
                </div>
                {ready && f?.power && (
                    <div className={'nx-power'}>
                        {buttons
                            .filter((b) => b.show)
                            .map((b) => (
                                <button
                                    key={b.action}
                                    type={'button'}
                                    className={'nx-power-btn'}
                                    data-tone={b.tone}
                                    data-label={''}
                                    title={t(`vps.power.${b.action}` as 'vps.power.start')}
                                    aria-label={t(`vps.power.${b.action}` as 'vps.power.start')}
                                    disabled={pending !== null || !live.stats || b.disabled}
                                    onClick={() => power(b.action)}
                                >
                                    <Fa icon={pending === b.action ? 'circle-notch' : b.icon} className={pending === b.action ? 'fa-spin' : undefined} />
                                    <span>{t(`vps.power.${b.action}` as 'vps.power.start')}</span>
                                </button>
                            ))}
                    </div>
                )}
            </div>

            <section className={'nx-hero nx-px-hero'}>
                <div className={'nx-px-hero-logo'}>{v ? <OsLogo os={v.os} size={72} /> : <span className={'nx-skel'} style={{ width: 72, height: 72 }} />}</div>
                <div className={'nx-hero-inner'}>
                    <h2>{v?.hostname || v?.name || ''}</h2>
                    <div className={'nx-hero-meta'}>
                        <span className={'nx-state nx-hero-state'} data-state={STATE_DOT[state] ?? 'offline'}>
                            <span className={'nx-dot'} /> {t(`vps.state.${state}` as 'vps.state.running')}
                        </span>
                        {running && live.stats && live.stats.uptime > 0 && (
                            <span>
                                {t('vps.uptime')} <strong>{uptimeText(live.stats.uptime)}</strong>
                            </span>
                        )}
                        {v && (
                            <span>
                                <Fa icon={'compact-disc'} /> {v.osLabel || v.os}
                            </span>
                        )}
                        {v && v.ip && v.ip !== 'dhcp' && (
                            <button type={'button'} className={'nx-px-ipchip'} onClick={() => copy('ip', v.ip)} title={t('vps.copy')}>
                                <Fa icon={'globe'} /> {v.ip}
                                <Fa icon={copied === 'ip' ? 'check' : 'copy'} />
                            </button>
                        )}
                    </div>
                    {v?.description && <p className={'nx-hero-desc'}>{v.description}</p>}
                </div>
                {v && (
                    <div className={'nx-px-specs'}>
                        <span>
                            <Fa icon={'microchip'} />
                            <b>{v.cores}</b> vCPU
                        </span>
                        <span>
                            <Fa icon={'memory'} />
                            <b>{memText(v.memory)}</b> RAM
                        </span>
                        <span>
                            <Fa icon={'hard-drive'} />
                            <b>{diskText(v.disk)}</b> {t('vps.disk')}
                        </span>
                        <span>
                            <Fa icon={'gauge'} />
                            <b>{bandwidthText(v.bandwidth)}</b>
                        </span>
                    </div>
                )}
            </section>

            {v?.status === 'suspended' && (
                <div className={'nx-px-alert'} data-tone={'warn'}>
                    <Fa icon={'circle-pause'} />
                    <div>
                        <strong>{t('vps.state.suspended')}</strong>
                        <p>{t('vps.suspendedText')}</p>
                    </div>
                </div>
            )}
            {v?.status === 'failed' && (
                <div className={'nx-px-alert'} data-tone={'bad'}>
                    <Fa icon={'triangle-exclamation'} />
                    <div>
                        <strong>{t('vps.state.failed')}</strong>
                        <p>{t('vps.failedText')}</p>
                        {v.owner && v.error && <pre className={'nx-px-error'}>{v.error}</pre>}
                    </div>
                </div>
            )}
            {v?.status === 'provisioning' && <Setup v={v} />}

            {v && ready && (
                <>
                    <nav className={'nx-px-tabs'} role={'tablist'}>
                        {tabs
                            .filter((x) => x.show)
                            .map((x) => (
                                <button key={x.id} type={'button'} role={'tab'} aria-selected={current === x.id} className={current === x.id ? 'is-active' : ''} onClick={() => setTab(x.id)}>
                                    <Fa icon={x.icon} />
                                    <span>{t(`vps.tab.${x.id}` as 'vps.tab.overview')}</span>
                                </button>
                            ))}
                        {v.web && (
                            <a className={'nx-px-tabs-admin'} href={v.web} target={'_blank'} rel={'noreferrer'} title={'Open in Proxmox (administrators)'}>
                                <Fa icon={'arrow-up-right-from-square'} />
                                <span>Proxmox</span>
                            </a>
                        )}
                    </nav>
                    {live.error && current === 'overview' && (
                        <p className={'nx-px-warn'}>
                            <Fa icon={'plug-circle-exclamation'} /> {live.error}
                        </p>
                    )}
                    {current === 'overview' && <Overview v={v} live={live} frame={frame} setFrame={setFrame} />}
                    {current === 'access' && <AccessTab v={v} />}
                    {current === 'network' && <NetworkTab v={v} />}
                    {current === 'snapshots' && <SnapshotsTab v={v} />}
                    {current === 'reinstall' && <ReinstallTab v={v} onStarted={() => (queryClient.invalidateQueries({ queryKey: ['nexora', 'proxmox', 'vps', id] }), setTab('overview'))} />}
                    {current === 'settings' && <SettingsTab v={v} />}
                    {current === 'activity' && <ActivityTab v={v} />}
                </>
            )}
            {v && !ready && v.status !== 'provisioning' && <ActivityTab v={v} />}
        </div>
    );
}
