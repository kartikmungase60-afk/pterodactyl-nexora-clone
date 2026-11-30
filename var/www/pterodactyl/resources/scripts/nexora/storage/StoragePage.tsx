/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. See LICENSE.txt.
 */
/**
 * 1.8.40 Storage Hosting (Theme Editor → Addons → Storage Hosting).
 *
 * Storage boxes have no console: this page takes its place. It shows how full the box is, the SFTP login with
 * one-click buttons for FileZilla / WinSCP, a drop zone with an upload queue, the files of the box (open, download,
 * share link, delete) and short guides for the common SFTP programs.
 */
import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { can, getStats, request } from '@/nexora/dashboard/api';
import { useServerDetails } from '@/nexora/useServer';
import { useCopy } from '@/nexora/clipboard';
import { askConfirm, askText } from '@/nexora/dialog';
import { Btn, errorText, getClientServer } from '@/nexora/server/ui';
import { createFolder, deleteFiles, downloadUrl, encodePath, join, listFiles, lookOf, size } from '@/nexora/files/api';
import type { FileItem } from '@/nexora/files/api';
import { DropZone, UploadDock, useUploader } from '@/nexora/files/Uploader';

const wrapIp = (v: string) => (/([a-f0-9:]+:+)+[a-f0-9]+/.test(v) ? `[${v}]` : v);

type GuideId = 'filezilla' | 'winscp' | 'cyberduck' | 'rclone' | 'terminal';

const GUIDES: { id: GuideId; name: string; icon: string; img?: string }[] = [
    { id: 'filezilla', name: 'FileZilla', icon: 'folder-tree', img: '/nexora/sftp/filezilla.png' },
    { id: 'winscp', name: 'WinSCP', icon: 'window-maximize', img: '/nexora/sftp/winscp.png' },
    { id: 'cyberduck', name: 'Cyberduck', icon: 'apple', },
    { id: 'rclone', name: 'rclone', icon: 'arrows-rotate' },
    { id: 'terminal', name: 'Terminal', icon: 'terminal' },
];

function guideSteps(id: GuideId, host: string, port: number, user: string): { text: string; code?: string }[] {
    switch (id) {
        case 'filezilla':
            return [
                { text: 'Open FileZilla and press Ctrl+S (File → Site Manager), then New site.' },
                { text: 'Protocol: SFTP - SSH File Transfer Protocol. Host and port:', code: `${host}  ·  port ${port}` },
                { text: 'Logon type: Normal. User:', code: user },
                { text: 'Password: your panel password. Press Connect and drag files into the right window.' },
            ];
        case 'winscp':
            return [
                { text: 'Open WinSCP. In the Login window choose New Site.' },
                { text: 'File protocol: SFTP. Host name and port number:', code: `${host}  ·  ${port}` },
                { text: 'User name:', code: user },
                { text: 'Password: your panel password. Save, then Login.' },
            ];
        case 'cyberduck':
            return [
                { text: 'Open Cyberduck and press Open Connection.' },
                { text: 'Choose SFTP (SSH File Transfer Protocol) in the list at the top.' },
                { text: 'Server and port:', code: `${host}  ·  ${port}` },
                { text: 'Username and your panel password:', code: user },
            ];
        case 'rclone':
            return [
                { text: 'Add the box as an rclone remote (the password is your panel password):', code: `rclone config create mybox sftp host ${host} port ${port} user ${user} pass "$(rclone obscure 'PASSWORD')"` },
                { text: 'Copy a folder up (only new and changed files are sent):', code: `rclone copy ./backups mybox:/backups --progress` },
                { text: 'Keep a folder in sync every night (cron / Task Scheduler):', code: `rclone sync ./data mybox:/data` },
            ];
        case 'terminal':
            return [
                { text: 'Connect from macOS, Linux or Windows (PowerShell):', code: `sftp -P ${port} ${user}@${host}` },
                { text: 'Upload and download:', code: 'put -r ./folder\nget file.zip' },
                { text: 'One file without a session:', code: `scp -P ${port} file.zip ${user}@${host}:/` },
            ];
    }
}

function Ring({ used, limit }: { used: number; limit: number }) {
    const pct = limit > 0 ? Math.min(100, (used / limit) * 100) : 0;
    const r = 52;
    const c = 2 * Math.PI * r;
    return (
        <div className={'nx-st-ring'} data-level={pct >= 90 ? 'high' : pct >= 75 ? 'mid' : 'low'}>
            <svg viewBox={'0 0 120 120'} aria-hidden>
                <circle cx={60} cy={60} r={r} className={'nx-st-ring-track'} />
                <circle cx={60} cy={60} r={r} className={'nx-st-ring-fill'} strokeDasharray={`${(pct / 100) * c} ${c}`} />
            </svg>
            <div className={'nx-st-ring-text'}>
                <b>{limit > 0 ? `${pct < 10 ? pct.toFixed(1) : Math.round(pct)}%` : '∞'}</b>
                <small>used</small>
            </div>
        </div>
    );
}

export default function StoragePage({ id }: { id: string }) {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { data: details } = useServerDetails(id);
    const opts = details?.storage_page;
    const p = details?.permissions;
    const [dir, setDir] = useState('/');
    const [guide, setGuide] = useState<GuideId>('filezilla');
    const [sharing, setSharing] = useState<string | null>(null);
    const { copied, copy } = useCopy();

    const { data: client } = useQuery({ queryKey: ['nexora', 'client-server', id], queryFn: () => getClientServer(id), staleTime: 60_000 });
    const { data: account } = useQuery({
        queryKey: ['nexora', 'client-account'],
        queryFn: () => request<{ attributes: { username: string } }>('GET', '/api/client/account'),
        staleTime: 300_000,
    });
    const { data: stats } = useQuery({ queryKey: ['nexora', 'stats', id], queryFn: () => getStats(id), refetchInterval: 30_000, staleTime: 15_000, retry: 1 });
    const canList = can(p, 'file.read');
    const filesKey = ['nexora', 'files', id, dir];
    const { data: files, isLoading, isError, error, refetch } = useQuery({
        queryKey: filesKey,
        queryFn: () => listFiles(id, dir),
        enabled: Boolean(details) && canList,
        staleTime: 10_000,
    });
    const refresh = () => void queryClient.invalidateQueries({ queryKey: ['nexora', 'files', id] });
    const up = useUploader(id, () => {
        refresh();
        window.setTimeout(() => void queryClient.invalidateQueries({ queryKey: ['nexora', 'stats', id] }), 1200);
    });

    const a = client?.attributes;
    const host = wrapIp((details?.sftp_alias || a?.sftp_details.ip || '').trim());
    const port = a?.sftp_details.port ?? 2022;
    const user = a && account ? `${account.attributes.username}.${a.identifier}` : '';
    const sftpUrl = user && host ? `sftp://${encodeURIComponent(user)}@${host}:${port}` : '';

    const limitBytes = (details?.limits.disk ?? 0) * 1024 * 1024;
    const used = stats?.disk ?? 0;
    const free = limitBytes > 0 ? Math.max(0, limitBytes - used) : 0;
    const items = useMemo(
        () => [...(files ?? [])].sort((x, y) => (x.is_file === y.is_file ? x.name.localeCompare(y.name) : x.is_file ? 1 : -1)),
        [files],
    );
    const crumbs = dir.split('/').filter(Boolean);
    const canSftp = can(p, 'file.sftp');
    const canUpload = (opts?.upload ?? true) && can(p, 'file.create');

    const download = async (f: FileItem) => {
        try {
            window.location.href = await downloadUrl(id, join(dir, f.name));
        } catch (e) {
            toast.error(errorText(e));
        }
    };
    const share = async (f: FileItem) => {
        setSharing(f.name);
        try {
            const url = await downloadUrl(id, join(dir, f.name));
            copy('share:' + f.name, url);
            toast.success('Download link copied. It works once and runs out in a few minutes.');
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setSharing(null);
        }
    };
    const remove = async (f: FileItem) => {
        const ok = await askConfirm({ title: `Delete ${f.name}?`, text: f.is_file ? 'This cannot be undone.' : 'The folder and everything in it is deleted. This cannot be undone.', confirm: 'Delete', tone: 'danger' });
        if (!ok) return;
        try {
            await deleteFiles(id, dir, [f.name]);
            toast.success(`${f.name} deleted.`);
            refresh();
        } catch (e) {
            toast.error(errorText(e));
        }
    };
    const newFolder = async () => {
        const name = await askText({ title: 'New folder', label: 'Name', placeholder: 'backups', maxLength: 120, confirm: 'Create' });
        if (!name || !name.trim()) return;
        if (/[\\/]|^\.\.?$/.test(name.trim())) { toast.error('Use a plain folder name without slashes.'); return; }
        try {
            await createFolder(id, dir, name.trim());
            refresh();
        } catch (e) {
            toast.error(errorText(e));
        }
    };

    if (!details) {
        return (
            <div className={'nx-page nx-st'}>
                <div className={'nx-st-hero is-skeleton'}>
                    <span className={'nx-skel'} style={{ width: '40%' }} />
                </div>
            </div>
        );
    }

    return (
        <div className={'nx-page nx-st'}>
            <section className={'nx-st-hero'}>
                <Ring used={used} limit={limitBytes} />
                <div className={'nx-st-hero-main'}>
                    <span className={'nx-st-kicker'}>
                        <Fa icon={'box-archive'} /> {opts?.title || 'Storage'}
                    </span>
                    <h1>{details.name}</h1>
                    <div className={'nx-st-figures'}>
                        <span>
                            <small>Used</small>
                            <b>{stats ? size(used) : '—'}</b>
                        </span>
                        <span>
                            <small>Free</small>
                            <b>{limitBytes > 0 ? (stats ? size(free) : '—') : 'Unlimited'}</b>
                        </span>
                        <span>
                            <small>Size</small>
                            <b>{limitBytes > 0 ? size(limitBytes) : 'Unlimited'}</b>
                        </span>
                        <span>
                            <small>Location</small>
                            <b>{details.location?.long || details.node}</b>
                        </span>
                    </div>
                    {limitBytes > 0 && stats && used / limitBytes >= 0.9 && (
                        <p className={'nx-st-warn'}>
                            <Fa icon={'triangle-exclamation'} /> Almost full: uploads stop when the box is full. Delete old files or ask for a bigger plan.
                        </p>
                    )}
                </div>
                <div className={'nx-st-hero-actions'}>
                    {canSftp && sftpUrl && (
                        <a className={'esp-btn is-primary'} href={sftpUrl}>
                            <Fa icon={'plug'} /> <span>Connect over SFTP</span>
                        </a>
                    )}
                    {can(p, 'file.*') && (
                        <Btn icon={'folder-open'} onClick={() => navigate({ to: `/server/${id}/files` as never, hash: encodePath(dir) } as never)}>
                            Open the file manager
                        </Btn>
                    )}
                </div>
            </section>

            {opts?.note && (
                <p className={'nx-st-note'}>
                    <Fa icon={'circle-info'} /> {opts.note}
                </p>
            )}

            <div className={'nx-st-grid'}>
                {canSftp && (
                    <section className={'esp nx-st-card'}>
                        <header className={'nx-st-card-head'}>
                            <h2>SFTP login</h2>
                            <p>Any SFTP program works. The password is your panel password.</p>
                        </header>
                        <dl className={'nx-st-login'}>
                            {[
                                { k: 'host', label: 'Host', value: host },
                                { k: 'port', label: 'Port', value: String(port) },
                                { k: 'user', label: 'Username', value: user },
                            ].map((r) => (
                                <div key={r.k}>
                                    <dt>{r.label}</dt>
                                    <dd>
                                        <code className={r.k === 'host' ? 'nx-ip' : undefined}>{r.value || '…'}</code>
                                        <button type={'button'} onClick={() => copy(r.k, r.value)} disabled={!r.value} title={`Copy ${r.label.toLowerCase()}`}>
                                            <Fa icon={copied === r.k ? 'check' : 'copy'} />
                                        </button>
                                    </dd>
                                </div>
                            ))}
                            <div>
                                <dt>Password</dt>
                                <dd>
                                    <span className={'nx-st-muted'}>Your panel password</span>
                                </dd>
                            </div>
                        </dl>
                        {sftpUrl && (
                            <div className={'nx-st-clients'}>
                                {['filezilla', 'winscp'].map((c) => (
                                    <a key={c} className={'nx-st-client'} href={sftpUrl} title={`Open in ${c === 'filezilla' ? 'FileZilla' : 'WinSCP'}`}>
                                        <img src={`/nexora/sftp/${c}.png`} alt={''} width={22} height={22} />
                                        <span>{c === 'filezilla' ? 'FileZilla' : 'WinSCP'}</span>
                                    </a>
                                ))}
                                <button type={'button'} className={'nx-st-client'} onClick={() => copy('url', sftpUrl)}>
                                    <Fa icon={copied === 'url' ? 'check' : 'link'} />
                                    <span>Copy sftp:// link</span>
                                </button>
                            </div>
                        )}
                    </section>
                )}

                {canUpload && (
                    <section className={'esp nx-st-card'}>
                        <header className={'nx-st-card-head'}>
                            <h2>Upload in the browser</h2>
                            <p>Three files at a time, folders keep their structure. Best for files up to a few GB.</p>
                        </header>
                        <DropZone dir={dir} onFiles={(list) => up.add(list, dir)} />
                    </section>
                )}
            </div>

            {canList && (
                <section className={'esp nx-st-card nx-st-files'}>
                    <header className={'nx-st-files-head'}>
                        <nav className={'nx-st-crumbs'} aria-label={'Folder'}>
                            <button type={'button'} onClick={() => setDir('/')} className={crumbs.length ? '' : 'is-current'}>
                                <Fa icon={'box-archive'} /> {opts?.title || 'Storage'}
                            </button>
                            {crumbs.map((c, i) => (
                                <span key={i}>
                                    <Fa icon={'chevron-right'} />
                                    <button type={'button'} className={i === crumbs.length - 1 ? 'is-current' : ''} onClick={() => setDir('/' + crumbs.slice(0, i + 1).join('/'))}>
                                        {c}
                                    </button>
                                </span>
                            ))}
                        </nav>
                        <div className={'nx-st-files-actions'}>
                            {can(p, 'file.create') && (
                                <Btn icon={'folder-plus'} onClick={newFolder}>
                                    New folder
                                </Btn>
                            )}
                            <Btn icon={'rotate-right'} onClick={() => refetch()}>
                                Refresh
                            </Btn>
                        </div>
                    </header>
                    <div className={'nx-st-list'}>
                        {dir !== '/' && (
                            <button type={'button'} className={'nx-st-row is-up'} onClick={() => setDir('/' + crumbs.slice(0, -1).join('/'))}>
                                <Fa icon={'arrow-turn-up'} className={'nx-st-ico'} />
                                <span className={'nx-st-name'}>..</span>
                            </button>
                        )}
                        {isLoading && [0, 1, 2].map((i) => <div key={i} className={'nx-st-row is-skeleton'}><span className={'nx-skel'} style={{ width: `${30 + i * 12}%` }} /></div>)}
                        {isError && (
                            <div className={'nx-st-empty'}>
                                <strong>{errorText(error)}</strong>
                                <Btn icon={'rotate'} onClick={() => refetch()}>
                                    Try again
                                </Btn>
                            </div>
                        )}
                        {!isLoading && !isError && items.length === 0 && (
                            <div className={'nx-st-empty'}>
                                <Fa icon={'inbox'} />
                                <strong>Nothing here yet</strong>
                                <small>{canUpload ? 'Drop files above or connect over SFTP.' : 'Connect over SFTP to add files.'}</small>
                            </div>
                        )}
                        {items.map((f) => {
                            const look = lookOf(f);
                            return (
                                <div key={(f.is_file ? 'f' : 'd') + f.name} className={'nx-st-row'}>
                                    <button type={'button'} className={'nx-st-open'} onClick={() => (f.is_file ? void download(f) : setDir(join(dir, f.name)))} title={f.is_file ? 'Download' : 'Open'}>
                                        <Fa icon={look.icon} brand={look.brand} className={'nx-st-ico' + (f.is_file ? '' : ' is-folder')} style={{ color: look.color }} />
                                        <span className={'nx-st-name'}>{f.name}</span>
                                    </button>
                                    <span className={'nx-st-size'}>{f.is_file ? size(f.size) : 'Folder'}</span>
                                    <span className={'nx-st-date'}>{new Date(f.modified_at).toLocaleDateString()}</span>
                                    <span className={'nx-st-acts'}>
                                        {f.is_file && can(p, 'file.read-content') && (
                                            <>
                                                <button type={'button'} onClick={() => void download(f)} title={'Download'}>
                                                    <Fa icon={'download'} />
                                                </button>
                                                {(opts?.share ?? true) && (
                                                    <button type={'button'} onClick={() => void share(f)} disabled={sharing === f.name} title={'Copy a download link'}>
                                                        <Fa icon={sharing === f.name ? 'circle-notch' : copied === 'share:' + f.name ? 'check' : 'share-nodes'} className={sharing === f.name ? 'fa-spin' : undefined} />
                                                    </button>
                                                )}
                                            </>
                                        )}
                                        {can(p, 'file.delete') && (
                                            <button type={'button'} className={'is-danger'} onClick={() => void remove(f)} title={'Delete'}>
                                                <Fa icon={'trash-can'} />
                                            </button>
                                        )}
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                </section>
            )}

            {(opts?.guides ?? true) && canSftp && user && (
                <section className={'esp nx-st-card nx-st-guides'}>
                    <header className={'nx-st-card-head'}>
                        <h2>Connect step by step</h2>
                        <p>Your login is already filled in.</p>
                    </header>
                    <div className={'nx-st-tabs'} role={'tablist'}>
                        {GUIDES.map((g) => (
                            <button key={g.id} type={'button'} role={'tab'} aria-selected={guide === g.id} className={guide === g.id ? 'is-on' : ''} onClick={() => setGuide(g.id)}>
                                {g.img ? <img src={g.img} alt={''} width={16} height={16} /> : <Fa icon={g.icon} brand={g.icon === 'apple'} />}
                                {g.name}
                            </button>
                        ))}
                    </div>
                    <ol className={'nx-st-steps'}>
                        {guideSteps(guide, host, port, user).map((s, i) => (
                            <li key={i}>
                                <span>{s.text}</span>
                                {s.code && (
                                    <span className={'nx-st-code'}>
                                        <code>{s.code}</code>
                                        <button type={'button'} onClick={() => copy(`g${i}`, s.code ?? '')} title={'Copy'}>
                                            <Fa icon={copied === `g${i}` ? 'check' : 'copy'} />
                                        </button>
                                    </span>
                                )}
                            </li>
                        ))}
                    </ol>
                </section>
            )}

            <UploadDock up={up} />
        </div>
    );
}
