/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:ab43d5a79f
 */
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { can, request } from '@/nexora/dashboard/api';
import { useServerDetails } from '@/nexora/useServer';
import { askConfirm } from '@/nexora/dialog';
import Fa from '@/nexora/Fa';
import DriveCard, { driveRequest, useDrive, useDriveReturn } from '@/nexora/server/DriveCard';
import type { DriveFile } from '@/nexora/server/DriveCard';
import DriveLogo from '@/nexora/server/DriveLogo';
import { Btn, ErrorRow, Field, Kebab, Modal, Pager, Skeleton, Toggle, bytesText, clientApi, errorText, fullDate } from '@/nexora/server/ui';

interface Backup {
    attributes: {
        uuid: string;
        is_successful: boolean;
        is_locked: boolean;
        name: string;
        ignored_files: string[];
        checksum: string | null;
        bytes: number;
        created_at: string;
        completed_at: string | null;
    };
}

interface BackupList {
    data: Backup[];
    meta: { backup_count?: number; pagination: { total: number; total_pages: number; current_page: number } };
}

/** "less than a minute ago", "5 minutes ago", "about 1 hour ago", "3 days ago", "about 1 month ago" */
function ago(iso?: string | null): string {
    if (!iso) return '';
    const sec = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
    if (!Number.isFinite(sec)) return '';
    const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
    if (sec < 60) return 'less than a minute ago';
    if (sec < 3600) return `${plural(Math.round(sec / 60), 'minute')} ago`;
    if (sec < 86400) return `about ${plural(Math.round(sec / 3600), 'hour')} ago`;
    if (sec < 2592000) return `${plural(Math.round(sec / 86400), 'day')} ago`;
    if (sec < 31536000) return `about ${plural(Math.max(1, Math.round(sec / 2592000)), 'month')} ago`;
    return `about ${plural(Math.round(sec / 31536000), 'year')} ago`;
}

/** Small Google Drive status next to the name of a backup. */
function DriveTag({ file }: { file?: DriveFile }) {
    if (!file) return null;
    if (file.status === 'done') {
        return (
            <span className={'nx-bk-drivetag is-ok'} title={'Stored in Google Drive'}>
                <DriveLogo size={12} /> On Drive
            </span>
        );
    }
    if (file.status === 'failed') {
        return (
            <span className={'nx-bk-drivetag is-bad'} title={file.error ?? 'The upload failed'}>
                <DriveLogo size={12} /> Upload failed{file.error ? `: ${file.error}` : ''}
            </span>
        );
    }
    return (
        <span className={'nx-bk-drivetag'} title={'Being copied to Google Drive'}>
            <DriveLogo size={12} /> {file.status === 'uploading' ? `Uploading ${file.progress}%` : 'Waiting to upload'}
        </span>
    );
}

/** Backups: /server/<id>/backups */
export default function BackupsPage({ id }: { id: string }) {
    const queryClient = useQueryClient();
    const { data: server } = useServerDetails(id);
    const p = server?.permissions;
    const [page, setPage] = useState(1);
    const key = ['nexora', 'backups', id, page];
    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: key,
        queryFn: () => request<BackupList>('GET', clientApi(id, `/backups?page=${page}`)),
        // Running backups finish on the node: check again until they are done.
        refetchInterval: (q) => ((q.state.data as BackupList | undefined)?.data.some((b) => !b.attributes.completed_at) ? 4000 : false),
    });
    const [creating, setCreating] = useState(false);
    const [restoring, setRestoring] = useState<Backup | null>(null);
    const drive = useDrive(id);
    const driveData = drive.data?.enabled ? drive.data : null;
    const driveFiles = new Map((driveData?.files ?? []).map((f) => [f.backup, f] as const));
    useDriveReturn(id, () => drive.refetch());

    const backups = data?.data ?? [];
    const limit = server?.feature_limits.backups ?? 0;
    const count = data?.meta.backup_count ?? backups.length;
    const canCreate = can(p, 'backup.create') && limit > count;
    const reload = () => {
        queryClient.invalidateQueries({ queryKey: ['nexora', 'backups', id] });
        queryClient.invalidateQueries({ queryKey: ['nexora', 'gdrive', id] });
    };

    const act = (fn: () => Promise<unknown>, done: string) =>
        fn()
            .then(() => {
                toast.success(done);
                reload();
            })
            .catch((e) => toast.error(errorText(e)));

    const download = (b: Backup) =>
        request<{ attributes: { url: string } }>('GET', clientApi(id, `/backups/${b.attributes.uuid}/download`))
            .then((r) => {
                window.location.href = r.attributes.url;
            })
            .catch((e) => toast.error(errorText(e)));

    const remove = async (b: Backup) => {
        const ok = await askConfirm({ title: `Delete the backup "${b.attributes.name}"?`, text: 'This cannot be undone.', tone: 'danger', confirm: 'Delete' });
        if (ok) act(() => request('DELETE', clientApi(id, `/backups/${b.attributes.uuid}`)), 'Backup deleted.');
    };

    const remoteOnly = (driveData?.files ?? []).filter((f) => !f.local && f.status === 'done');

    const removeFromDrive = async (uuid: string, name: string) => {
        const ok = await askConfirm({ title: `Delete “${name || 'this backup'}” from Google Drive?`, text: 'The file is removed from your Drive. This cannot be undone.', tone: 'danger', confirm: 'Delete from Drive' });
        if (ok) act(() => driveRequest(id, '/remove', { backup: uuid }).then(() => drive.refetch()), 'Removed from Google Drive.');
    };

    return (
        <div className={'nx-page nx-bk'}>
            {driveData && <DriveCard id={id} drive={driveData} />}

            <div className={'nx-bk-head'}>
                <div>
                    <h2>Backups</h2>
                    <p>{limit > 0 ? `${count} of ${limit} backup${limit === 1 ? '' : 's'} stored for this server.` : 'Backups are not available for this server (limit 0).'}</p>
                </div>
                {can(p, 'backup.create') && limit > 0 && (
                    <Btn icon={'plus'} primary disabled={!canCreate} title={canCreate ? undefined : 'Backup limit reached'} onClick={() => setCreating(true)}>
                        New backup
                    </Btn>
                )}
            </div>

            {isLoading && (
                <div className={'nx-bk-list'}>
                    <Skeleton rows={3} />
                </div>
            )}
            {isError && <ErrorRow error={error} retry={() => refetch()} />}
            {data && backups.length === 0 && (
                <div className={'nx-bk-empty'}>
                    <span>
                        <Fa icon={'box-archive'} />
                    </span>
                    <strong>No backups yet</strong>
                    {limit > 0 && <p>Create a backup to save a copy of the server files you can restore at any time.</p>}
                </div>
            )}

            <div className={'nx-bk-list'}>
                {backups.map((b) => {
                    const a = b.attributes;
                    const running = !a.completed_at;
                    const ok = !running && a.is_successful;
                    const file = driveFiles.get(a.uuid);
                    const sendable = !!driveData?.connected && driveData.can_upload && ok && (!file || file.status === 'failed');
                    return (
                        <div key={a.uuid} className={'nx-bk-row'}>
                            <span className={'nx-bk-ico'}>
                                <Fa icon={'box-archive'} />
                            </span>
                            <div className={'nx-bk-main'}>
                                <strong>
                                    <span className={'nx-bk-name'}>{a.name}</span>
                                    {a.is_locked && <span className={'esp-tag'}>Locked</span>}
                                    {running && <span className={'esp-tag is-primary'}>In progress</span>}
                                    {!running && !a.is_successful && <span className={'esp-tag is-bad'}>Failed</span>}
                                    {driveData?.connected && <DriveTag file={file} />}
                                </strong>
                                <small title={fullDate(a.created_at)}>
                                    {ok ? `${bytesText(a.bytes)} · ` : ''}
                                    {ago(a.created_at)}
                                </small>
                            </div>
                            <div className={'nx-bk-acts'}>
                                {!running && can(p, 'backup.delete') && (
                                    <button
                                        type={'button'}
                                        className={'nx-bk-act'}
                                        onClick={() => act(() => request('POST', clientApi(id, `/backups/${a.uuid}/lock`)), a.is_locked ? 'Backup unlocked.' : 'Backup locked.')}
                                    >
                                        <Fa icon={a.is_locked ? 'lock-open' : 'lock'} />
                                        <span>{a.is_locked ? 'Unlock' : 'Lock'}</span>
                                    </button>
                                )}
                                {ok && can(p, 'backup.download') && (
                                    <button type={'button'} className={'nx-bk-act'} onClick={() => download(b)}>
                                        <Fa icon={'download'} />
                                        <span>Download</span>
                                    </button>
                                )}
                                {ok && can(p, 'backup.restore') && (
                                    <button type={'button'} className={'nx-bk-act'} onClick={() => setRestoring(b)}>
                                        <Fa icon={'clock-rotate-left'} />
                                        <span>Restore</span>
                                    </button>
                                )}
                                {!running && !a.is_locked && can(p, 'backup.delete') && (
                                    <button type={'button'} className={'nx-bk-act is-danger'} onClick={() => remove(b)}>
                                        <Fa icon={'trash-can'} />
                                        <span>Delete</span>
                                    </button>
                                )}
                                {driveData?.connected && (
                                    <Kebab
                                        label={'Google Drive'}
                                        items={[
                                            {
                                                label: file?.status === 'failed' ? 'Try the Drive upload again' : 'Send to Google Drive',
                                                icon: 'cloud-arrow-up',
                                                hidden: !sendable,
                                                onClick: () => act(() => driveRequest(id, '/upload', { backup: a.uuid }).then(() => drive.refetch()), 'Upload to Google Drive started.'),
                                            },
                                            { label: 'Open in Google Drive', icon: 'arrow-up-right-from-square', hidden: file?.status !== 'done' || !file.url, onClick: () => window.open(file?.url ?? '', '_blank', 'noopener') },
                                            {
                                                label: 'Remove from Google Drive',
                                                icon: 'cloud-bolt',
                                                danger: true,
                                                hidden: file?.status !== 'done' || !driveData.can_remove,
                                                onClick: () => removeFromDrive(a.uuid, a.name),
                                            },
                                        ]}
                                    />
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
            {data && <Pager page={page} pages={data.meta.pagination.total_pages} onPage={setPage} />}

            {driveData?.connected && remoteOnly.length > 0 && (
                <>
                    <div className={'nx-bk-head is-sub'}>
                        <div>
                            <h2>On Google Drive</h2>
                            <p>Copies of backups that are no longer on the panel.</p>
                        </div>
                    </div>
                    <div className={'nx-bk-list'}>
                        {remoteOnly.map((f) => (
                            <div key={f.backup} className={'nx-bk-row'}>
                                <span className={'nx-bk-ico is-drive'}>
                                    <DriveLogo size={20} />
                                </span>
                                <div className={'nx-bk-main'}>
                                    <strong>
                                        <span className={'nx-bk-name'}>{f.name || 'Backup'}</span>
                                    </strong>
                                    <small title={fullDate(f.created_at)}>
                                        {bytesText(f.bytes)} · {ago(f.created_at)}
                                    </small>
                                </div>
                                <div className={'nx-bk-acts'}>
                                    {f.url && (
                                        <a className={'nx-bk-act'} href={f.url} target={'_blank'} rel={'noreferrer noopener'}>
                                            <Fa icon={'arrow-up-right-from-square'} />
                                            <span>Open in Drive</span>
                                        </a>
                                    )}
                                    {driveData.can_remove && (
                                        <button type={'button'} className={'nx-bk-act is-danger'} onClick={() => removeFromDrive(f.backup, f.name)}>
                                            <Fa icon={'trash-can'} />
                                            <span>Delete</span>
                                        </button>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                </>
            )}

            {creating && <CreateBackup id={id} onClose={() => setCreating(false)} onDone={reload} />}
            {restoring && <RestoreBackup id={id} backup={restoring} onClose={() => setRestoring(null)} />}
        </div>
    );
}

function CreateBackup({ id, onClose, onDone }: { id: string; onClose: () => void; onDone: () => void }) {
    const [name, setName] = useState('');
    const [ignored, setIgnored] = useState('');
    const [locked, setLocked] = useState(false);
    const [busy, setBusy] = useState(false);

    const submit = () => {
        setBusy(true);
        request('POST', clientApi(id, '/backups'), { name: name.trim() || undefined, ignored: ignored.trim() || undefined, is_locked: locked })
            .then(() => {
                toast.success('Backup started.');
                onDone();
                onClose();
            })
            .catch((e) => toast.error(errorText(e)))
            .finally(() => setBusy(false));
    };

    return (
        <Modal
            title={'Create backup'}
            text={'A copy of the server files is made on the node. Large servers can take a few minutes.'}
            onClose={onClose}
            busy={busy}
            footer={
                <>
                    <Btn onClick={onClose} disabled={busy}>
                        Cancel
                    </Btn>
                    <Btn primary busy={busy} onClick={submit}>
                        Start backup
                    </Btn>
                </>
            }
        >
            <Field label={'Name'} hint={'Leave empty to use the date and time.'}>
                <input className={'esp-input'} value={name} maxLength={191} onChange={(e) => setName(e.target.value)} autoFocus />
            </Field>
            <Field label={'Ignored files'} hint={'One path per line, like .gitignore. Leave empty to use .pteroignore.'}>
                <textarea value={ignored} onChange={(e) => setIgnored(e.target.value)} placeholder={'logs/\ncache/'} spellCheck={false} />
            </Field>
            <div className={'esp-check-row'}>
                <div>
                    <strong>Lock this backup</strong>
                    <small>A locked backup cannot be deleted until it is unlocked.</small>
                </div>
                <Toggle on={locked} onChange={setLocked} label={'Lock'} />
            </div>
        </Modal>
    );
}

function RestoreBackup({ id, backup, onClose }: { id: string; backup: Backup; onClose: () => void }) {
    const [truncate, setTruncate] = useState(false);
    const [busy, setBusy] = useState(false);
    const submit = () => {
        setBusy(true);
        request('POST', clientApi(id, `/backups/${backup.attributes.uuid}/restore`), { truncate })
            .then(() => {
                toast.success('Restore started. The server is stopped while the files are restored.');
                onClose();
            })
            .catch((e) => toast.error(errorText(e)))
            .finally(() => setBusy(false));
    };
    return (
        <Modal
            title={`Restore "${backup.attributes.name}"?`}
            text={'The server is stopped and the files from this backup are written back.'}
            onClose={onClose}
            busy={busy}
            footer={
                <>
                    <Btn onClick={onClose} disabled={busy}>
                        Cancel
                    </Btn>
                    <Btn primary busy={busy} onClick={submit}>
                        Restore
                    </Btn>
                </>
            }
        >
            <div className={'esp-check-row'}>
                <div>
                    <strong>Delete all files first</strong>
                    <small>Removes every current file before restoring, so only the backup is left.</small>
                </div>
                <Toggle on={truncate} onChange={setTruncate} label={'Delete all files first'} />
            </div>
        </Modal>
    );
}
