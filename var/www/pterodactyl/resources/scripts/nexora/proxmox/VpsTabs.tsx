/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:623895a4c7
 */
import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { useCopy } from '@/nexora/clipboard';
import { askConfirm } from '@/nexora/dialog';
import { t } from '@/nexora/i18n';
import { relTime } from '@/nexora/server/ui';
import OsLogo from '@/nexora/proxmox/OsLogo';
import HistoryChart from '@/nexora/proxmox/HistoryChart';
import {
    createSnapshot,
    getSnapshots,
    getTemplates,
    getVpsActivity,
    getVpsCredentials,
    getVpsRrd,
    reinstallVps,
    renameVps,
    setVpsPassword,
    snapshotAction,
} from '@/nexora/proxmox/api';
import type { Credentials, Vps } from '@/nexora/proxmox/api';
import { bandwidthText, eventText, pct, randomPassword, rate } from '@/nexora/proxmox/format';
import { bytes } from '@/nexora/dashboard/format';

/* The tabs of the VPS page next to Overview. */

function Row({ label, value, copyKey, mono = true, secret }: { label: string; value: string; copyKey?: string; mono?: boolean; secret?: boolean }) {
    const { copied, copy } = useCopy();
    const [shown, setShown] = useState(!secret);
    return (
        <div className={'nx-px-kv'}>
            <span>{label}</span>
            <div>
                {mono ? <code>{shown ? value || '—' : '•'.repeat(Math.min(16, Math.max(8, value.length)))}</code> : <b>{value || '—'}</b>}
                {secret && (
                    <button type={'button'} title={shown ? t('vps.hide') : t('vps.show')} onClick={() => setShown((v) => !v)}>
                        <Fa icon={shown ? 'eye-slash' : 'eye'} />
                    </button>
                )}
                {copyKey && value && (
                    <button type={'button'} title={t('vps.copy')} onClick={() => copy(copyKey, value)}>
                        <Fa icon={copied === copyKey ? 'check' : 'copy'} />
                    </button>
                )}
            </div>
        </div>
    );
}

export function AccessTab({ v }: { v: Vps }) {
    const queryClient = useQueryClient();
    const [creds, setCreds] = useState<Credentials | null>(null);
    const [loading, setLoading] = useState(false);
    const [pw, setPw] = useState('');
    const [show, setShow] = useState(false);
    const [busy, setBusy] = useState(false);

    const reveal = async () => {
        setLoading(true);
        try {
            setCreds(await getVpsCredentials(v.id));
        } catch (e) {
            toast.error((e as Error).message);
        } finally {
            setLoading(false);
        }
    };

    const save = async () => {
        if (pw.length < 8 || busy) return;
        if (!(await askConfirm({ title: t('vps.changePassword'), text: 'If the QEMU guest agent does not run in the server, it is rebooted to apply the new password.', tone: 'warn', confirm: t('vps.save') }))) return;
        setBusy(true);
        try {
            const res = await setVpsPassword(v.id, pw);
            toast.success(res.how === 'agent' ? 'Password changed.' : res.how === 'reboot' ? 'Password saved, the server reboots to apply it.' : 'Password saved, it applies on the next start.');
            setCreds((c) => (c ? { ...c, password: pw } : c));
            setPw('');
            queryClient.invalidateQueries({ queryKey: ['nexora', 'proxmox', 'vps', v.id] });
        } catch (e) {
            toast.error((e as Error).message);
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className={'nx-px-cols'}>
            <section className={'nx-box'}>
                <div className={'nx-box-head'}>
                    <h3>
                        <Fa icon={'key'} className={'nx-accent'} /> {t('vps.login')}
                    </h3>
                    {!creds && (
                        <button type={'button'} className={'esp-btn'} onClick={reveal} disabled={loading}>
                            <Fa icon={loading ? 'circle-notch' : 'eye'} className={loading ? 'fa-spin' : undefined} />
                            <span>{t('vps.show')}</span>
                        </button>
                    )}
                </div>
                {creds ? (
                    <div className={'nx-px-kvs'}>
                        <Row label={t('vps.ipv4')} value={creds.ip} copyKey={'ip'} />
                        <Row label={t('vps.user')} value={creds.username} copyKey={'user'} />
                        <Row label={t('vps.password')} value={creds.password} copyKey={'pw'} secret />
                        {creds.windows ? (
                            <Row label={t('vps.rdp')} value={creds.ip ? `mstsc /v:${creds.ip}` : ''} copyKey={'rdp'} />
                        ) : (
                            <Row label={t('vps.sshCommand')} value={creds.ssh} copyKey={'ssh'} />
                        )}
                        {!creds.password && <p className={'nx-px-muted'}>No password is stored for this server. Set a new one on the right, or log in with your SSH key.</p>}
                    </div>
                ) : (
                    <div className={'nx-px-locked'}>
                        <Fa icon={'lock'} />
                        <p>Login details are hidden. Showing them is written to the activity log.</p>
                    </div>
                )}
            </section>
            {v.features.password && (
                <section className={'nx-box'}>
                    <div className={'nx-box-head'}>
                        <h3>
                            <Fa icon={'unlock-keyhole'} className={'nx-accent'} /> {t('vps.changePassword')}
                        </h3>
                    </div>
                    <div className={'nx-px-field is-wide'}>
                        <span>
                            {t('vps.newPassword')} ({v.username})
                        </span>
                        <span className={'nx-px-pw'}>
                            <input className={'esp-input'} type={show ? 'text' : 'password'} value={pw} autoComplete={'new-password'} onChange={(e) => setPw(e.target.value)} />
                            <button type={'button'} title={show ? t('vps.hide') : t('vps.show')} onClick={() => setShow((s) => !s)}>
                                <Fa icon={show ? 'eye-slash' : 'eye'} />
                            </button>
                            <button type={'button'} title={t('vps.generate')} onClick={() => (setPw(randomPassword()), setShow(true))}>
                                <Fa icon={'dice'} />
                            </button>
                        </span>
                        <small>At least 8 characters with letters and numbers.</small>
                    </div>
                    <div className={'nx-px-actions'}>
                        <button type={'button'} className={'esp-btn is-primary'} disabled={pw.length < 8 || busy} onClick={save}>
                            <Fa icon={busy ? 'circle-notch' : 'floppy-disk'} className={busy ? 'fa-spin' : undefined} />
                            <span>{t('vps.save')}</span>
                        </button>
                    </div>
                </section>
            )}
        </div>
    );
}

export function NetworkTab({ v }: { v: Vps }) {
    const month = useQuery({ queryKey: ['nexora', 'proxmox', 'rrd', v.id, 'month'], queryFn: () => getVpsRrd(v.id, 'month'), staleTime: 300_000, retry: 0 });
    // RRD "month" points are 30 minute averages in bytes per second: sum × 1800 s ≈ traffic of the last 30 days.
    const used = useMemo(() => {
        const pts = month.data ?? [];
        if (pts.length < 2) return null;
        const step = (pts[pts.length - 1].t - pts[0].t) / (pts.length - 1) || 1800;
        let rx = 0;
        let tx = 0;
        pts.forEach((p) => {
            rx += (p.netin ?? 0) * step;
            tx += (p.netout ?? 0) * step;
        });
        return { rx, tx, total: rx + tx };
    }, [month.data]);
    const limit = v.bandwidth * 1e9;

    return (
        <div className={'nx-px-cols'}>
            <section className={'nx-box'}>
                <div className={'nx-box-head'}>
                    <h3>
                        <Fa icon={'network-wired'} className={'nx-accent'} /> {t('vps.network')}
                    </h3>
                </div>
                <div className={'nx-px-kvs'}>
                    <Row label={t('vps.ipv4')} value={v.ip && v.ip !== 'dhcp' ? `${v.ip}${v.cidr ? `/${v.cidr}` : ''}` : v.ip === 'dhcp' ? 'DHCP' : ''} copyKey={'ip'} />
                    {v.gateway && <Row label={t('vps.gateway')} value={v.gateway} copyKey={'gw'} />}
                    {v.ip6 && <Row label={t('vps.ipv6')} value={v.ip6.replace(/\s+via\s+.*/, '')} copyKey={'ip6'} />}
                    <Row label={t('vps.hostname')} value={v.hostname} copyKey={'host'} />
                    <Row label={t('vps.bandwidth')} value={v.bandwidth > 0 ? `${bandwidthText(v.bandwidth)} / month` : t('vps.unmetered')} mono={false} />
                </div>
            </section>
            <section className={'nx-box'}>
                <div className={'nx-box-head'}>
                    <h3>
                        <Fa icon={'chart-column'} className={'nx-accent'} /> {t('vps.traffic')}
                    </h3>
                    <span className={'nx-box-value'}>{used ? bytes(used.total) : '—'}</span>
                </div>
                {used && (
                    <div className={'nx-px-traffic'}>
                        <div>
                            <span style={{ color: 'var(--nx-chart-rx, var(--nx-ok))' }}>
                                <Fa icon={'arrow-down'} /> {t('vps.in')}
                            </span>
                            <b>{bytes(used.rx)}</b>
                        </div>
                        <div>
                            <span style={{ color: 'var(--nx-chart-tx, #38bdf8)' }}>
                                <Fa icon={'arrow-up'} /> {t('vps.out')}
                            </span>
                            <b>{bytes(used.tx)}</b>
                        </div>
                        {limit > 0 && (
                            <div className={'nx-px-traffic-bar'}>
                                <span className={'nx-px-bar'}>
                                    <span style={{ width: `${pct(used.total, limit)}%` }} data-level={pct(used.total, limit) >= 90 ? 'high' : pct(used.total, limit) >= 70 ? 'mid' : 'low'} />
                                </span>
                                <small>
                                    {pct(used.total, limit).toFixed(1)}% {t('vps.of', { max: bandwidthText(v.bandwidth) })}
                                </small>
                            </div>
                        )}
                    </div>
                )}
                <HistoryChart
                    points={(month.data ?? []).map((p) => ({ t: p.t, netin: p.netin, netout: p.netout }))}
                    series={[
                        { key: 'netin', label: t('vps.in'), color: 'var(--nx-chart-rx, var(--nx-ok))' },
                        { key: 'netout', label: t('vps.out'), color: 'var(--nx-chart-tx, #38bdf8)' },
                    ]}
                    floor={1024}
                    format={(n) => rate(n)}
                    height={150}
                    long
                />
            </section>
        </div>
    );
}

export function SnapshotsTab({ v }: { v: Vps }) {
    const queryClient = useQueryClient();
    const key = ['nexora', 'proxmox', 'snapshots', v.id];
    const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: key, queryFn: () => getSnapshots(v.id), retry: 0 });
    const [name, setName] = useState('');
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState<string | null>(null);
    const list = data?.snapshots ?? [];
    const limit = data?.limit ?? v.features.snapshotLimit;
    const valid = /^[A-Za-z][A-Za-z0-9_-]{1,39}$/.test(name);

    const after = (done: boolean, text: string) => {
        toast.success(done ? text : `${text} (still running in Proxmox)`);
        queryClient.invalidateQueries({ queryKey: key });
        if (!done) window.setTimeout(() => refetch(), 6000);
    };

    const create = async () => {
        if (!valid || busy) return;
        setBusy('__new');
        try {
            const r = await createSnapshot(v.id, name, note);
            after(r.done, `Snapshot ${name} created`);
            setName('');
            setNote('');
        } catch (e) {
            toast.error((e as Error).message);
        } finally {
            setBusy(null);
        }
    };
    const act = async (snap: string, action: 'rollback' | 'delete') => {
        const ok = await askConfirm(
            action === 'rollback'
                ? { title: `Restore ${snap}?`, text: 'The server goes back to this snapshot. Everything written after it is lost.', tone: 'danger', confirm: t('vps.snapshotRestore') }
                : { title: `Delete ${snap}?`, text: 'The snapshot is deleted for good.', tone: 'danger', confirm: t('vps.snapshotDelete') },
        );
        if (!ok) return;
        setBusy(snap);
        try {
            const r = await snapshotAction(v.id, snap, action);
            after(r.done, action === 'rollback' ? `Restored ${snap}` : `Deleted ${snap}`);
        } catch (e) {
            toast.error((e as Error).message);
        } finally {
            setBusy(null);
        }
    };

    return (
        <section className={'nx-box'}>
            <div className={'nx-box-head'}>
                <h3>
                    <Fa icon={'camera-rotate'} className={'nx-accent'} /> {t('vps.tab.snapshots')}
                </h3>
                <span className={'nx-box-value'}>{t('vps.snapshotLimit', { n: list.length, max: limit })}</span>
            </div>
            <p className={'nx-px-muted'}>{t('vps.snapshotsText')}</p>
            <div className={'nx-px-snap-new'}>
                <input className={'esp-input'} value={name} maxLength={40} placeholder={`${t('vps.snapshotName')} (e.g. before-update)`} onChange={(e) => setName(e.target.value.replace(/\s+/g, '-'))} />
                <input className={'esp-input'} value={note} maxLength={200} placeholder={`${t('vps.snapshotNote')} (optional)`} onChange={(e) => setNote(e.target.value)} />
                <button type={'button'} className={'esp-btn is-primary'} disabled={!valid || busy !== null || list.length >= limit} onClick={create}>
                    <Fa icon={busy === '__new' ? 'circle-notch' : 'camera'} className={busy === '__new' ? 'fa-spin' : undefined} />
                    <span>{t('vps.snapshotCreate')}</span>
                </button>
            </div>
            {isError && <p className={'nx-px-warn'}>{(error as Error).message}</p>}
            <div className={'nx-px-snaps'}>
                {isLoading && <div className={'nx-px-snap is-skeleton'}><span className={'nx-skel'} /></div>}
                {data && list.length === 0 && <p className={'nx-px-empty'}><Fa icon={'camera'} /> {t('vps.snapshotNone')}</p>}
                {list.map((s) => (
                    <div key={s.name} className={'nx-px-snap'}>
                        <span className={'nx-px-snap-icon'}>
                            <Fa icon={'clock-rotate-left'} />
                        </span>
                        <div>
                            <strong>{s.name}</strong>
                            <small>
                                {s.time ? `${new Date(s.time).toLocaleString()} · ${relTime(s.time)}` : ''}
                                {s.ram ? ' · with RAM' : ''}
                                {s.description ? ` · ${s.description}` : ''}
                            </small>
                        </div>
                        <button type={'button'} className={'esp-btn'} disabled={busy !== null} onClick={() => act(s.name, 'rollback')}>
                            <Fa icon={busy === s.name ? 'circle-notch' : 'rotate-left'} className={busy === s.name ? 'fa-spin' : undefined} />
                            <span>{t('vps.snapshotRestore')}</span>
                        </button>
                        <button type={'button'} className={'esp-btn is-danger'} disabled={busy !== null} onClick={() => act(s.name, 'delete')} title={t('vps.snapshotDelete')}>
                            <Fa icon={'trash-can'} />
                        </button>
                    </div>
                ))}
            </div>
        </section>
    );
}

export function ReinstallTab({ v, onStarted }: { v: Vps; onStarted: () => void }) {
    const { data, isLoading, isError, error } = useQuery({ queryKey: ['nexora', 'proxmox', 'templates', v.id], queryFn: () => getTemplates(v.id), retry: 0 });
    const [pick, setPick] = useState<number | null>(null);
    const [pw, setPw] = useState(() => randomPassword());
    const [show, setShow] = useState(false);
    const [keys, setKeys] = useState('');
    const [confirm, setConfirm] = useState('');
    const [busy, setBusy] = useState(false);
    const target = v.hostname || v.name;
    const chosen = pick ?? data?.current ?? null;
    const ok = chosen !== null && pw.length >= 8 && confirm.trim().toLowerCase() === target.toLowerCase();

    const run = async () => {
        if (!ok || chosen === null) return;
        if (!(await askConfirm({ title: `${t('vps.reinstallStart')}?`, text: 'All data on the disk is deleted. This can not be undone.', tone: 'danger', confirm: t('vps.reinstallStart') }))) return;
        setBusy(true);
        try {
            await reinstallVps(v.id, { template: chosen, password: pw, sshkeys: keys, confirm });
            toast.success('Reinstall started.');
            onStarted();
        } catch (e) {
            toast.error((e as Error).message);
        } finally {
            setBusy(false);
        }
    };

    return (
        <section className={'nx-box'}>
            <div className={'nx-box-head'}>
                <h3>
                    <Fa icon={'compact-disc'} className={'nx-accent'} /> {t('vps.tab.reinstall')}
                </h3>
            </div>
            <div className={'nx-px-alert is-inline'} data-tone={'warn'}>
                <Fa icon={'triangle-exclamation'} />
                <p>{t('vps.reinstallText')}</p>
            </div>
            {isLoading && <p className={'nx-px-muted'}><Fa icon={'circle-notch'} className={'fa-spin'} /> Loading…</p>}
            {isError && <p className={'nx-px-warn'}>{(error as Error).message}</p>}
            <div className={'nx-px-os-grid'}>
                {(data?.templates ?? []).map((tp) => (
                    <button key={tp.vmid} type={'button'} className={'nx-px-os' + (chosen === tp.vmid ? ' is-active' : '')} onClick={() => setPick(tp.vmid)}>
                        <OsLogo os={tp.os} size={36} />
                        <span>
                            <strong>{tp.label}</strong>
                            <small>{tp.vmid === data?.current ? 'Installed now' : `Template ${tp.vmid}`}</small>
                        </span>
                        {chosen === tp.vmid && <Fa icon={'circle-check'} className={'nx-px-os-check'} />}
                    </button>
                ))}
            </div>
            <div className={'nx-px-grid'}>
                <div className={'nx-px-field'}>
                    <span>
                        {t('vps.newPassword')} ({v.username})
                    </span>
                    <span className={'nx-px-pw'}>
                        <input className={'esp-input'} type={show ? 'text' : 'password'} value={pw} onChange={(e) => setPw(e.target.value)} />
                        <button type={'button'} onClick={() => setShow((s) => !s)}>
                            <Fa icon={show ? 'eye-slash' : 'eye'} />
                        </button>
                        <button type={'button'} onClick={() => (setPw(randomPassword()), setShow(true))}>
                            <Fa icon={'dice'} />
                        </button>
                    </span>
                </div>
                <label className={'nx-px-field'}>
                    <span>{t('vps.reinstallConfirm', { name: target })}</span>
                    <input className={'esp-input'} value={confirm} placeholder={target} onChange={(e) => setConfirm(e.target.value)} />
                </label>
                <label className={'nx-px-field is-wide'}>
                    <span>SSH public keys (optional)</span>
                    <textarea className={'esp-input'} rows={2} value={keys} placeholder={'ssh-ed25519 AAAA… you@laptop'} onChange={(e) => setKeys(e.target.value)} />
                </label>
            </div>
            <div className={'nx-px-actions'}>
                <button type={'button'} className={'esp-btn is-danger'} disabled={!ok || busy} onClick={run}>
                    <Fa icon={busy ? 'circle-notch' : 'compact-disc'} className={busy ? 'fa-spin' : undefined} />
                    <span>{t('vps.reinstallStart')}</span>
                </button>
            </div>
        </section>
    );
}

export function SettingsTab({ v }: { v: Vps }) {
    const queryClient = useQueryClient();
    const [name, setName] = useState(v.name);
    const [desc, setDesc] = useState(v.description);
    const [busy, setBusy] = useState(false);
    const save = async () => {
        setBusy(true);
        try {
            await renameVps(v.id, name.trim(), desc.trim());
            toast.success('Saved.');
            queryClient.invalidateQueries({ queryKey: ['nexora', 'proxmox'] });
        } catch (e) {
            toast.error((e as Error).message);
        } finally {
            setBusy(false);
        }
    };
    return (
        <div className={'nx-px-cols'}>
            <section className={'nx-box'}>
                <div className={'nx-box-head'}>
                    <h3>
                        <Fa icon={'pen'} className={'nx-accent'} /> {t('vps.rename')}
                    </h3>
                </div>
                <label className={'nx-px-field is-wide'}>
                    <span>{t('vps.snapshotName')}</span>
                    <input className={'esp-input'} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
                </label>
                <label className={'nx-px-field is-wide'}>
                    <span>{t('vps.description')}</span>
                    <input className={'esp-input'} value={desc} maxLength={255} onChange={(e) => setDesc(e.target.value)} />
                </label>
                <div className={'nx-px-actions'}>
                    <button type={'button'} className={'esp-btn is-primary'} disabled={!name.trim() || busy || (name === v.name && desc === v.description)} onClick={save}>
                        <Fa icon={busy ? 'circle-notch' : 'floppy-disk'} className={busy ? 'fa-spin' : undefined} />
                        <span>{t('vps.save')}</span>
                    </button>
                </div>
            </section>
            <section className={'nx-box'}>
                <div className={'nx-box-head'}>
                    <h3>
                        <Fa icon={'circle-info'} className={'nx-accent'} /> {t('vps.plan')}
                    </h3>
                </div>
                <div className={'nx-px-kvs'}>
                    <Row label={t('vps.id')} value={v.id} copyKey={'id'} />
                    <Row label={'UUID'} value={v.uuid} copyKey={'uuid'} />
                    <Row label={t('vps.node')} value={v.node} mono={false} />
                    {v.vmid !== null && <Row label={'VMID'} value={String(v.vmid)} />}
                    <Row label={t('vps.os')} value={v.osLabel || v.os} mono={false} />
                </div>
                <p className={'nx-px-muted'}>To upgrade the plan or cancel the server, please contact support.</p>
            </section>
        </div>
    );
}

export function ActivityTab({ v }: { v: Vps }) {
    const { data, isLoading } = useQuery({ queryKey: ['nexora', 'proxmox', 'activity', v.id], queryFn: () => getVpsActivity(v.id), refetchInterval: 30_000 });
    return (
        <section className={'nx-box'}>
            <div className={'nx-box-head'}>
                <h3>
                    <Fa icon={'clock-rotate-left'} className={'nx-accent'} /> {t('vps.tab.activity')}
                </h3>
            </div>
            <ol className={'nx-px-log'}>
                {isLoading && <li className={'is-skeleton'}><span className={'nx-skel'} /></li>}
                {data && data.length === 0 && <li className={'nx-px-empty'}>{t('vps.activityNone')}</li>}
                {(data ?? []).map((a) => (
                    <li key={a.id} data-event={a.event.split('.')[0]}>
                        <span className={'nx-px-log-dot'} />
                        <div>
                            <strong>{eventText(a.event)}</strong>
                            {a.detail && <span>{a.detail}</span>}
                        </div>
                        <small title={a.at ? new Date(a.at).toLocaleString() : ''}>
                            {a.user}
                            {a.ip ? ` · ${a.ip}` : ''} · {relTime(a.at)}
                        </small>
                    </li>
                ))}
            </ol>
        </section>
    );
}
