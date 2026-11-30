/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:01c4b3ee83
 */
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { request } from '@/nexora/dashboard/api';
import { askConfirm } from '@/nexora/dialog';
import { Bar, Btn, Card, Empty, ErrorRow, Field, Modal, Skeleton, bytesText, errorText, relTime } from '@/nexora/server/ui';

interface TransferRow {
    id: number;
    status: 'queued' | 'running' | 'done' | 'partial' | 'failed' | 'cancelled';
    host: string;
    port: number;
    username: string;
    remote_path: string;
    dest_path: string;
    files_done: number;
    files_total: number;
    files_failed: number;
    bytes_done: number;
    bytes_total: number;
    current: string | null;
    error: string | null;
    created_at: string | null;
    finished_at: string | null;
}

interface TransferData {
    can: { transfer: boolean };
    ready: boolean;
    limits: { max_gb: number; max_files: number; ports: number[] };
    transfers: TransferRow[];
}

interface Listing {
    path: string;
    fingerprint: string;
    entries: { name: string; dir: boolean; size: number }[];
}

const STATUS: Record<TransferRow['status'], { label: string; icon: string; tone: string }> = {
    queued: { label: 'Waiting to start', icon: 'clock', tone: 'warn' },
    running: { label: 'Transferring', icon: 'circle-notch', tone: 'run' },
    done: { label: 'Finished', icon: 'circle-check', tone: 'ok' },
    partial: { label: 'Finished with errors', icon: 'triangle-exclamation', tone: 'warn' },
    failed: { label: 'Failed', icon: 'circle-xmark', tone: 'bad' },
    cancelled: { label: 'Cancelled', icon: 'ban', tone: 'off' },
};

const active = (t: TransferRow) => t.status === 'queued' || t.status === 'running';
const percent = (t: TransferRow) => (t.bytes_total > 0 ? Math.min(100, Math.round((t.bytes_done / t.bytes_total) * 100)) : t.status === 'done' ? 100 : 0);
const joinPath = (dir: string, name: string) => (dir === '/' ? `/${name}` : `${dir.replace(/\/+$/, '')}/${name}`);
const parentPath = (dir: string) => {
    const cut = dir.replace(/\/+$/, '').split('/').slice(0, -1).join('/');
    return cut === '' ? '/' : cut;
};

/** Server Transfer addon (Theme Editor → Addons): /server/<id>/transfer */
export default function TransferPage({ id }: { id: string }) {
    const queryClient = useQueryClient();
    const base = `/nexora/api/servers/${id}/transfer`;
    const key = ['nexora', 'transfer', id];

    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: key,
        queryFn: () => request<TransferData>('GET', base),
        retry: 0,
        // A running transfer is followed live.
        refetchInterval: (q) => (q.state.data?.transfers.some(active) ? 2000 : false),
    });

    const [host, setHost] = useState('');
    const [port, setPort] = useState('22');
    const [username, setUsername] = useState('');
    const [auth, setAuth] = useState<'password' | 'key'>('password');
    const [password, setPassword] = useState('');
    const [privateKey, setPrivateKey] = useState('');
    const [passphrase, setPassphrase] = useState('');
    const [remote, setRemote] = useState('/');
    const [dest, setDest] = useState('/');
    const [busy, setBusy] = useState<'browse' | 'start' | null>(null);
    const [browse, setBrowse] = useState<Listing | null>(null);
    const [browseBusy, setBrowseBusy] = useState(false);
    const [formError, setFormError] = useState('');

    const running = (data?.transfers ?? []).some(active);
    const can = data?.can.transfer ?? false;
    const ready = data?.ready ?? true;

    // When a transfer ends, the Files page shows the new files.
    const [wasRunning, setWasRunning] = useState(false);
    useEffect(() => {
        if (wasRunning && !running) void queryClient.invalidateQueries({ queryKey: ['nexora', 'files', id] });
        setWasRunning(running);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [running]);

    const credentials = () => ({
        host: host.trim(),
        port: Number(port) || 22,
        username: username.trim(),
        auth,
        password: auth === 'password' ? password : '',
        key: auth === 'key' ? privateKey : '',
        passphrase: auth === 'key' ? passphrase : '',
    });

    const valid = () => {
        if (!host.trim()) return 'Enter the host name or IP address of the other hosting.';
        if (!username.trim()) return 'Enter the SFTP username.';
        if (auth === 'password' && !password) return 'Enter the SFTP password.';
        if (auth === 'key' && !privateKey.trim()) return 'Paste the private key.';
        return '';
    };

    const list = async (path: string) => {
        setBrowseBusy(true);
        try {
            const r = await request<Listing>('POST', `${base}/browse`, { ...credentials(), path });
            setBrowse(r);
            setFormError('');
        } catch (e) {
            const text = errorText(e);
            if (browse) toast.error(text);
            else setFormError(text);
        } finally {
            setBrowseBusy(false);
        }
    };

    const openBrowser = async () => {
        const problem = valid();
        if (problem) return setFormError(problem);
        setBusy('browse');
        await list(remote.trim() || '/');
        setBusy(null);
    };

    const start = async () => {
        const problem = valid();
        if (problem) return setFormError(problem);
        const ok = await askConfirm({
            title: 'Start the transfer?',
            text: `Files from ${remote.trim() || '/'} on ${host.trim()} are copied into ${dest.trim() || '/'} on this server. Files with the same name here are overwritten. Nothing is changed or deleted on the other host.`,
            tone: 'warn',
            icon: 'cloud-arrow-down',
            confirm: 'Start transfer',
        });
        if (!ok) return;
        setBusy('start');
        setFormError('');
        try {
            await request('POST', `${base}/start`, { ...credentials(), remote_path: remote.trim() || '/', dest_path: dest.trim() || '/' });
            toast.success('Transfer started. You can leave this page, it keeps running.');
            // The login details are not kept anywhere: clear them from the form.
            setPassword('');
            setPrivateKey('');
            setPassphrase('');
            await queryClient.invalidateQueries({ queryKey: key });
        } catch (e) {
            setFormError(errorText(e));
        } finally {
            setBusy(null);
        }
    };

    const cancel = async (t: TransferRow) => {
        const ok = await askConfirm({
            title: 'Cancel this transfer?',
            text: 'Files that were already copied stay on this server.',
            tone: 'danger',
            icon: 'ban',
            confirm: 'Cancel transfer',
        });
        if (!ok) return;
        try {
            await request('POST', `${base}/${t.id}/cancel`);
            await queryClient.invalidateQueries({ queryKey: key });
        } catch (e) {
            toast.error(errorText(e));
        }
    };

    return (
        <div className={'nx-page'}>
            <Card>
                <Bar title={'Server Transfer'} sub={'Move your files from another hosting to this server over SFTP.'} />
                <div className={'esp-body'}>
                    {isLoading ? (
                        <Skeleton rows={4} />
                    ) : isError ? (
                        <ErrorRow error={error} retry={() => void refetch()} />
                    ) : (
                        <>
                            {!ready && (
                                <p className={'nx-tr-note is-bad'}>
                                    <Fa icon={'triangle-exclamation'} /> Server Transfer is not fully installed on this panel yet. Ask the host owner to run the theme update again (it needs the SFTP library and the transfers table).
                                </p>
                            )}
                            {!can && (
                                <p className={'nx-tr-note'}>
                                    <Fa icon={'lock'} /> You are not allowed to transfer files to this server.
                                </p>
                            )}

                            <p className={'nx-tr-intro'}>
                                Enter the SFTP details of your old hosting (you find them in its panel). Your login is only used for this transfer and is never saved.
                                {data && data.limits.max_gb > 0 ? ` Up to ${data.limits.max_gb} GB per transfer.` : ''}
                            </p>

                            <div className={'nx-tr-grid'}>
                                <Field label={'Host'} hint={'Name or IP address, for example sftp.oldhost.com'}>
                                    <input className={'esp-input'} value={host} onChange={(e) => setHost(e.target.value)} placeholder={'sftp.oldhost.com'} autoComplete={'off'} spellCheck={false} disabled={!can || running} />
                                </Field>
                                <Field label={'Port'} hint={data && data.limits.ports.length > 0 ? `Allowed: ${data.limits.ports.join(', ')}` : 'Usually 22 (some hosts use 2022)'}>
                                    <input className={'esp-input'} value={port} onChange={(e) => setPort(e.target.value.replace(/\D/g, '').slice(0, 5))} inputMode={'numeric'} autoComplete={'off'} disabled={!can || running} />
                                </Field>
                                <Field label={'Username'}>
                                    <input className={'esp-input'} value={username} onChange={(e) => setUsername(e.target.value)} autoComplete={'off'} spellCheck={false} disabled={!can || running} />
                                </Field>
                                <Field label={'Login with'}>
                                    <select className={'esp-input'} value={auth} onChange={(e) => setAuth(e.target.value as 'password' | 'key')} disabled={!can || running}>
                                        <option value={'password'}>Password</option>
                                        <option value={'key'}>Private key</option>
                                    </select>
                                </Field>
                                {auth === 'password' ? (
                                    <Field label={'Password'}>
                                        <input className={'esp-input'} type={'password'} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={'new-password'} disabled={!can || running} />
                                    </Field>
                                ) : (
                                    <>
                                        <div className={'nx-tr-wide'}>
                                            <Field label={'Private key'} hint={'Paste the whole key, including the BEGIN and END lines.'}>
                                                <textarea className={'esp-input nx-tr-key'} value={privateKey} onChange={(e) => setPrivateKey(e.target.value)} rows={5} spellCheck={false} disabled={!can || running} />
                                            </Field>
                                        </div>
                                        <Field label={'Key passphrase'} aside={'optional'}>
                                            <input className={'esp-input'} type={'password'} value={passphrase} onChange={(e) => setPassphrase(e.target.value)} autoComplete={'new-password'} disabled={!can || running} />
                                        </Field>
                                    </>
                                )}
                                <Field label={'Folder on the other host'} hint={'What to copy. Use / for everything, or browse to pick a folder.'}>
                                    <input className={'esp-input'} value={remote} onChange={(e) => setRemote(e.target.value)} spellCheck={false} disabled={!can || running} />
                                </Field>
                                <Field label={'Copy into (this server)'} hint={'The folder here that receives the files. / is the main folder of the server.'}>
                                    <input className={'esp-input'} value={dest} onChange={(e) => setDest(e.target.value)} spellCheck={false} disabled={!can || running} />
                                </Field>
                            </div>

                            {formError && (
                                <p className={'nx-tr-note is-bad'}>
                                    <Fa icon={'circle-exclamation'} /> {formError}
                                </p>
                            )}

                            <div className={'esp-actions nx-tr-actions'}>
                                <Btn icon={'folder-tree'} busy={busy === 'browse'} disabled={!can || !ready || running || busy !== null} onClick={() => void openBrowser()}>
                                    Test &amp; browse
                                </Btn>
                                <Btn icon={'cloud-arrow-down'} primary busy={busy === 'start'} disabled={!can || !ready || running || busy !== null} onClick={() => void start()}>
                                    {running ? 'A transfer is running' : 'Start transfer'}
                                </Btn>
                            </div>
                        </>
                    )}
                </div>
            </Card>

            {data && data.transfers.length === 0 && <Empty icon={'cloud-arrow-down'} title={'No transfers yet'} text={'Your transfers and their progress show up here.'} />}

            {data?.transfers.map((t) => {
                const st = STATUS[t.status];
                const pct = percent(t);
                return (
                    <Card key={t.id}>
                        <div className={'nx-tr-job'} data-tone={st.tone}>
                            <div className={'nx-tr-job-head'}>
                                <span className={'nx-tr-job-state'}>
                                    <Fa icon={st.icon} className={t.status === 'running' ? 'fa-spin' : undefined} /> {st.label}
                                </span>
                                <strong>
                                    {t.host}
                                    {t.port !== 22 ? `:${t.port}` : ''}
                                </strong>
                                <span className={'esp-muted'}>{t.created_at ? relTime(t.created_at) : ''}</span>
                                {active(t) && (
                                    <Btn icon={'ban'} danger onClick={() => void cancel(t)}>
                                        Cancel
                                    </Btn>
                                )}
                            </div>
                            <p className={'nx-tr-job-path'}>
                                <code>{t.remote_path}</code> <Fa icon={'arrow-right'} /> <code>{t.dest_path}</code>
                            </p>
                            <div className={'nx-tr-bar'} role={'progressbar'} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                                <span style={{ width: `${pct}%` }} />
                            </div>
                            <div className={'nx-tr-job-meta'}>
                                <span>{pct}%</span>
                                <span>
                                    {t.files_done.toLocaleString()} / {t.files_total.toLocaleString()} files
                                </span>
                                <span>
                                    {bytesText(t.bytes_done)} / {bytesText(t.bytes_total)}
                                </span>
                                {t.files_failed > 0 && <span className={'is-bad'}>{t.files_failed} failed</span>}
                            </div>
                            {active(t) && t.current && (
                                <p className={'nx-tr-job-current'} title={t.current}>
                                    <Fa icon={'file'} /> {t.current}
                                </p>
                            )}
                            {t.error && <p className={'nx-tr-note' + (t.status === 'failed' ? ' is-bad' : '')}>{t.error}</p>}
                        </div>
                    </Card>
                );
            })}

            {browse && (
                <Modal
                    title={'Pick the folder to copy'}
                    text={browse.fingerprint ? `Connected. Host key ${browse.fingerprint}` : 'Connected.'}
                    wide
                    busy={browseBusy}
                    onClose={() => setBrowse(null)}
                    footer={
                        <>
                            <Btn onClick={() => setBrowse(null)}>Close</Btn>
                            <Btn
                                primary
                                icon={'check'}
                                onClick={() => {
                                    setRemote(browse.path);
                                    setBrowse(null);
                                }}
                            >
                                Copy this folder
                            </Btn>
                        </>
                    }
                >
                    <div className={'nx-tr-browser'}>
                        <div className={'nx-tr-crumb'}>
                            <button type={'button'} disabled={browseBusy || browse.path === '/'} onClick={() => void list(parentPath(browse.path))} title={'Up'}>
                                <Fa icon={'arrow-up'} />
                            </button>
                            <code>{browse.path}</code>
                            {browseBusy && <Fa icon={'circle-notch'} className={'fa-spin'} />}
                        </div>
                        <ul className={'nx-tr-list'}>
                            {browse.entries.length === 0 && <li className={'nx-tr-empty'}>This folder is empty.</li>}
                            {browse.entries.map((entry) => (
                                <li key={entry.name}>
                                    {entry.dir ? (
                                        <button type={'button'} disabled={browseBusy} onClick={() => void list(joinPath(browse.path, entry.name))}>
                                            <Fa icon={'folder'} className={'nx-accent'} /> <span>{entry.name}</span>
                                            <Fa icon={'chevron-right'} className={'nx-tr-go'} />
                                        </button>
                                    ) : (
                                        <button
                                            type={'button'}
                                            disabled={browseBusy}
                                            title={'Copy only this file'}
                                            onClick={() => {
                                                setRemote(joinPath(browse.path, entry.name));
                                                setBrowse(null);
                                            }}
                                        >
                                            <Fa icon={'file'} /> <span>{entry.name}</span>
                                            <small>{bytesText(entry.size)}</small>
                                        </button>
                                    )}
                                </li>
                            ))}
                        </ul>
                    </div>
                </Modal>
            )}
        </div>
    );
}
