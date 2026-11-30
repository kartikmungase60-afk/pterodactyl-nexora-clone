/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:1218a75b3b
 */
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { request } from '@/nexora/dashboard/api';
import { getNexoraConfig } from '@/nexora/config';
import { askConfirm } from '@/nexora/dialog';
import Fa from '@/nexora/Fa';
import DriveLogo from '@/nexora/server/DriveLogo';
import { Btn, Field, Modal, Toggle, clientApi, errorText, fullDate } from '@/nexora/server/ui';
import { queryParams } from '@/nexora/query';

/*
 * Google Drive backups (Theme Editor → Addons → Google Drive Backups).
 * The card on top of the Backups page: connect a Google account, see where the copies go,
 * choose automatic backups and how many copies to keep.
 */

export interface DriveFile {
    backup: string;
    name: string;
    bytes: number;
    status: 'waiting' | 'queued' | 'uploading' | 'done' | 'failed';
    progress: number;
    error: string | null;
    local: boolean;
    url: string | null;
    created_at: string;
}

export interface DriveStatus {
    enabled: boolean;
    connected: boolean;
    can_manage: boolean;
    can_upload: boolean;
    can_remove: boolean;
    limits: { max_keep: number; min_interval: number; intervals: number[]; timezone: string; auto: boolean };
    account?: { email: string; name: string; picture: string };
    folder?: { name: string; url: string | null };
    settings?: { copy_new: boolean; auto_enabled: boolean; interval: number; hour: number; keep: number; delete_local: boolean };
    next_auto_at?: string | null;
    last_auto_at?: string | null;
    last_error?: string | null;
    files: DriveFile[];
}

const base = (id: string, path = '') => `/nexora/api/servers/${encodeURIComponent(id)}/gdrive${path}`;

export const INTERVAL_LABEL: Record<number, string> = {
    60: 'Every hour',
    180: 'Every 3 hours',
    360: 'Every 6 hours',
    720: 'Every 12 hours',
    1440: 'Every day',
    2880: 'Every 2 days',
    10080: 'Every week',
};

const hourText = (h: number) => `${String(h).padStart(2, '0')}:00`;

/** Drive state of a server. Does nothing (and shows nothing) when the addon is off. */
export function useDrive(id: string) {
    const enabled = !!getNexoraConfig().gdrive;
    const query = useQuery({
        queryKey: ['nexora', 'gdrive', id],
        queryFn: () => request<DriveStatus>('GET', base(id)),
        enabled,
        retry: false,
        // Uploads run on the node / queue worker: look again until they are done.
        refetchInterval: (q) => ((q.state.data as DriveStatus | undefined)?.files.some((f) => ['waiting', 'queued', 'uploading'].includes(f.status)) ? 4000 : false),
    });
    return { enabled, ...query };
}

/** "?drive=connected" / "?drive=error&msg=..." after coming back from Google. */
export function useDriveReturn(id: string, onDone: () => void) {
    useEffect(() => {
        const p = queryParams();
        const result = p.get('drive');
        if (!result) return;
        if (result === 'connected') toast.success('Google Drive connected.');
        else toast.error(p.get('msg') || 'Google Drive could not be connected.');
        p.delete('drive');
        p.delete('msg');
        const rest = p.toString();
        window.history.replaceState(window.history.state, '', window.location.pathname + (rest ? `?${rest}` : '') + window.location.hash);
        onDone();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id]);
}

export function driveRequest(id: string, path: string, body?: unknown) {
    return request('POST', base(id, path), body ?? {});
}

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Makes a backup and sends it to Drive. The panel makes it on the server side; if this panel
 * version has no backup service the theme can call, the panel's own "Create backup" request is
 * used instead (the same one the normal button sends) and the new backup is handed to Drive.
 */
export async function backupToDrive(id: string) {
    try {
        await driveRequest(id, '/backup');
    } catch (e) {
        if (!/no backup service/i.test(errorText(e))) throw e;
        const d = new Date();
        const name = `Drive ${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
        const made = await request<{ attributes: { uuid: string } }>('POST', clientApi(id, '/backups'), { name });
        await driveRequest(id, '/backup', { backup: made.attributes.uuid });
    }
}

/** How the connection is described under the title. */
function summary(d: DriveStatus): string {
    const s = d.settings;
    if (!s) return '';
    const parts: string[] = [];
    if (s.auto_enabled) {
        const when = INTERVAL_LABEL[s.interval]?.toLowerCase() ?? `every ${s.interval} minutes`;
        parts.push(`Automatic backup ${when}${s.interval >= 1440 ? ` at ${hourText(s.hour)}` : ''}`);
    } else {
        parts.push('Automatic backups are off');
    }
    parts.push(s.copy_new ? 'every new backup is copied' : 'only chosen backups are copied');
    parts.push(`newest ${s.keep} kept`);
    return parts.join(' · ');
}

export default function DriveCard({ id, drive }: { id: string; drive: DriveStatus }) {
    const queryClient = useQueryClient();
    const [busy, setBusy] = useState<string | null>(null);
    const [settings, setSettings] = useState(false);
    const reload = () => queryClient.invalidateQueries({ queryKey: ['nexora', 'gdrive', id] });
    const reloadBackups = () => queryClient.invalidateQueries({ queryKey: ['nexora', 'backups', id] });

    const run = (name: string, fn: () => Promise<unknown>, done?: string) => {
        setBusy(name);
        return fn()
            .then(() => {
                if (done) toast.success(done);
                reload();
                reloadBackups();
            })
            .catch((e) => toast.error(errorText(e)))
            .finally(() => setBusy(null));
    };

    const connect = () => {
        setBusy('connect');
        window.location.href = `/nexora/gdrive/connect/${encodeURIComponent(id)}`;
    };

    const disconnect = async () => {
        const ok = await askConfirm({
            title: 'Disconnect Google Drive?',
            text: 'The panel stops copying backups. The files already in your Drive are not deleted.',
            tone: 'danger',
            confirm: 'Disconnect',
        });
        if (ok) run('disconnect', () => driveRequest(id, '/disconnect'), 'Google Drive disconnected.');
    };

    // ------------------------------------------------------------ not connected
    if (!drive.connected) {
        return (
            <section className={'nx-bk-drive'}>
                <span className={'nx-bk-drive-logo'}>
                    <DriveLogo size={28} />
                </span>
                <div className={'nx-bk-drive-text'}>
                    <strong>Google Drive</strong>
                    <p>
                        {drive.can_manage
                            ? 'Connect an account and the panel will copy this server’s backups into it, keeping only the newest few.'
                            : 'Backups of this server can be copied to Google Drive. Ask the server owner to connect an account.'}
                    </p>
                </div>
                {drive.can_manage && (
                    <button type={'button'} className={'nx-bk-drive-btn'} disabled={busy === 'connect'} onClick={connect}>
                        {busy === 'connect' && <Fa icon={'circle-notch'} className={'fa-spin'} />}
                        Connect Drive
                    </button>
                )}
            </section>
        );
    }

    // ------------------------------------------------------------ connected
    const s = drive.settings!;
    const active = drive.files.filter((f) => ['waiting', 'queued', 'uploading'].includes(f.status));
    const next = drive.next_auto_at ? fullDate(drive.next_auto_at) : '';

    return (
        <section className={'nx-bk-drive is-connected'}>
            <span className={'nx-bk-drive-logo'}>
                <DriveLogo size={28} />
            </span>
            <div className={'nx-bk-drive-text'}>
                <strong>
                    Google Drive
                    <span className={'esp-tag is-ok'}>
                        <Fa icon={'circle-check'} /> Connected
                    </span>
                </strong>
                <p>
                    {drive.account?.email || 'Google account'}
                    {drive.folder?.url ? (
                        <>
                            {' · '}
                            <a href={drive.folder.url} target={'_blank'} rel={'noreferrer noopener'}>
                                {drive.folder.name} <Fa icon={'arrow-up-right-from-square'} />
                            </a>
                        </>
                    ) : null}
                </p>
                <p className={'nx-bk-drive-sum'}>
                    {summary(drive)}
                    {s.auto_enabled && next ? ` · next backup ${next}` : ''}
                </p>
                {active.length > 0 && (
                    <div className={'nx-bk-drive-progress'}>
                        {active.slice(0, 2).map((f) => (
                            <div key={f.backup}>
                                <span>
                                    {f.status === 'uploading' ? `Uploading ${f.name || 'backup'}… ${f.progress}%` : f.status === 'waiting' ? `Waiting for “${f.name || 'backup'}” to finish…` : `Queued: ${f.name || 'backup'}`}
                                </span>
                                <i>
                                    <b style={{ width: `${f.status === 'uploading' ? Math.max(3, f.progress) : 3}%` }} />
                                </i>
                            </div>
                        ))}
                    </div>
                )}
                {drive.last_error && (
                    <p className={'nx-bk-drive-err'}>
                        <Fa icon={'triangle-exclamation'} /> {drive.last_error}
                    </p>
                )}
            </div>
            <div className={'nx-bk-drive-actions'}>
                {drive.can_upload && (
                    <Btn icon={'cloud-arrow-up'} busy={busy === 'backup'} disabled={busy !== null} onClick={() => run('backup', () => backupToDrive(id), 'Backup started. It is sent to Google Drive when it is finished.')}>
                        Back up now
                    </Btn>
                )}
                {drive.can_manage && (
                    <>
                        <Btn icon={'sliders'} onClick={() => setSettings(true)}>
                            Settings
                        </Btn>
                        <Btn icon={'link-slash'} danger busy={busy === 'disconnect'} disabled={busy !== null} onClick={disconnect}>
                            Disconnect
                        </Btn>
                    </>
                )}
            </div>
            {settings && <DriveSettings id={id} drive={drive} onClose={() => setSettings(false)} onSaved={reload} />}
        </section>
    );
}

function DriveSettings({ id, drive, onClose, onSaved }: { id: string; drive: DriveStatus; onClose: () => void; onSaved: () => void }) {
    const cur = drive.settings!;
    const limits = drive.limits;
    const [copyNew, setCopyNew] = useState(cur.copy_new);
    const [auto, setAuto] = useState(cur.auto_enabled && limits.auto);
    const [interval, setInterval_] = useState(limits.intervals.includes(cur.interval) ? cur.interval : (limits.intervals[0] ?? 1440));
    const [hour, setHour] = useState(cur.hour);
    const [keep, setKeep] = useState(Math.min(cur.keep, limits.max_keep));
    const [deleteLocal, setDeleteLocal] = useState(cur.delete_local);
    const [folder, setFolder] = useState(drive.folder?.name ?? '');
    const [busy, setBusy] = useState(false);

    const save = () => {
        setBusy(true);
        driveRequest(id, '/settings', { copy_new: copyNew, auto_enabled: auto, interval, hour, keep, delete_local: deleteLocal, folder_name: folder.trim() || 'Pterodactyl Backups' })
            .then(() => {
                toast.success('Google Drive settings saved.');
                onSaved();
                onClose();
            })
            .catch((e) => toast.error(errorText(e)))
            .finally(() => setBusy(false));
    };

    return (
        <Modal
            title={'Google Drive settings'}
            text={drive.account?.email}
            onClose={onClose}
            busy={busy}
            footer={
                <>
                    <Btn onClick={onClose} disabled={busy}>
                        Cancel
                    </Btn>
                    <Btn primary busy={busy} onClick={save}>
                        Save
                    </Btn>
                </>
            }
        >
            <Field label={'Folder in Google Drive'} hint={'The backups of this server are stored in this folder.'}>
                <input className={'esp-input'} value={folder} maxLength={120} onChange={(e) => setFolder(e.target.value)} />
            </Field>

            <div className={'esp-check-row'}>
                <div>
                    <strong>Copy every new backup</strong>
                    <small>Each backup you or the schedules make is also sent to Drive.</small>
                </div>
                <Toggle on={copyNew} onChange={setCopyNew} label={'Copy every new backup'} />
            </div>

            {limits.auto && (
                <>
                    <div className={'esp-check-row'}>
                        <div>
                            <strong>Automatic backups</strong>
                            <small>The panel makes a backup by itself and sends it to Drive.</small>
                        </div>
                        <Toggle on={auto} onChange={setAuto} label={'Automatic backups'} />
                    </div>
                    {auto && (
                        <div className={'nx-bk-grid'}>
                            <Field label={'How often'}>
                                <select value={interval} onChange={(e) => setInterval_(Number(e.target.value))}>
                                    {limits.intervals.map((m) => (
                                        <option key={m} value={m}>
                                            {INTERVAL_LABEL[m] ?? `Every ${m} minutes`}
                                        </option>
                                    ))}
                                </select>
                            </Field>
                            {interval >= 1440 && (
                                <Field label={'At'} hint={`Time zone: ${limits.timezone}`}>
                                    <select value={hour} onChange={(e) => setHour(Number(e.target.value))}>
                                        {Array.from({ length: 24 }, (_, h) => (
                                            <option key={h} value={h}>
                                                {hourText(h)}
                                            </option>
                                        ))}
                                    </select>
                                </Field>
                            )}
                        </div>
                    )}
                </>
            )}

            <Field label={'Copies to keep in Drive'} aside={`1 – ${limits.max_keep}`} hint={'When there are more, the oldest copy in Drive is deleted.'}>
                <input
                    className={'esp-input'}
                    type={'number'}
                    min={1}
                    max={limits.max_keep}
                    value={keep}
                    onChange={(e) => setKeep(Math.max(1, Math.min(limits.max_keep, Number(e.target.value) || 1)))}
                />
            </Field>

            <div className={'esp-check-row'}>
                <div>
                    <strong>Remove the backup from the panel after upload</strong>
                    <small>Frees a backup slot. The copy stays in Google Drive. Locked backups are never removed.</small>
                </div>
                <Toggle on={deleteLocal} onChange={setDeleteLocal} label={'Remove after upload'} />
            </div>
        </Modal>
    );
}
