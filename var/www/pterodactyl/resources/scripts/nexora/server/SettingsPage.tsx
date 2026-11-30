/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:1ce4f021a2
 */
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { can, request } from '@/nexora/dashboard/api';
import { useServerDetails } from '@/nexora/useServer';
import { useCopy } from '@/nexora/clipboard';
import { askConfirm } from '@/nexora/dialog';
import { Bar, Btn, Card, Field, clientApi, errorText, getClientServer } from '@/nexora/server/ui';

const wrapIp = (v: string) => (/([a-f0-9:]+:+)+[a-f0-9]+/.test(v) ? `[${v}]` : v);

function CopyInput({ value, k, copied, copy }: { value: string; k: string; copied: string | null; copy: (k: string, v: string) => void }) {
    return (
        <span className={'esp-copy'}>
            <input className={'esp-input' + (k === 'host' ? ' nx-ip' : '')} readOnly value={value} onFocus={(e) => e.currentTarget.select()} />
            <button type={'button'} onClick={() => copy(k, value)} title={'Copy'}>
                <Fa icon={copied === k ? 'check' : 'copy'} />
            </button>
        </span>
    );
}

/** Settings: /server/<id>/settings */
export default function SettingsPage({ id }: { id: string }) {
    const queryClient = useQueryClient();
    const { data: details } = useServerDetails(id);
    const p = details?.permissions;
    const { data: server } = useQuery({ queryKey: ['nexora', 'client-server', id], queryFn: () => getClientServer(id) });
    const { data: account } = useQuery({
        queryKey: ['nexora', 'client-account'],
        queryFn: () => request<{ attributes: { username: string } }>('GET', '/api/client/account'),
        staleTime: 5 * 60_000,
    });
    const { copied, copy } = useCopy();

    const a = server?.attributes;
    const [name, setName] = useState('');
    const [desc, setDesc] = useState('');
    const [saving, setSaving] = useState(false);
    const [reinstalling, setReinstalling] = useState(false);

    useEffect(() => {
        if (!a) return;
        setName(a.name);
        setDesc(a.description ?? '');
    }, [a?.name, a?.description]);

    // The node's SFTP Alias (Admin → Nodes → Settings) is shown instead of the panel's own address.
    const sftpAddress = (details?.sftp_alias || a?.sftp_details.ip || '').trim();
    const sftpHost = a ? `${wrapIp(sftpAddress)}:${a.sftp_details.port}` : '';
    const sftpUser = a && account ? `${account.attributes.username}.${a.identifier}` : '';
    const dirty = !!a && (name.trim() !== a.name || desc.trim() !== (a.description ?? ''));

    const save = () => {
        if (!name.trim()) return;
        setSaving(true);
        request('POST', clientApi(id, '/settings/rename'), { name: name.trim(), description: desc.trim() })
            .then(() => {
                toast.success('Server details saved.');
                queryClient.invalidateQueries({ queryKey: ['nexora', 'client-server', id] });
                queryClient.invalidateQueries({ queryKey: ['nexora', 'server', id] });
                queryClient.invalidateQueries({ queryKey: ['nexora', 'dashboard'] });
            })
            .catch((e) => toast.error(errorText(e)))
            .finally(() => setSaving(false));
    };

    const reinstall = async () => {
        const ok = await askConfirm({
            title: 'Reinstall this server?',
            text: 'The server stops and the install script runs again. Some files may be deleted or changed, so make a backup first.',
            tone: 'danger',
            confirm: 'Reinstall',
        });
        if (!ok) return;
        setReinstalling(true);
        request('POST', clientApi(id, '/settings/reinstall'))
            .then(() => toast.success('Reinstall started.'))
            .catch((e) => toast.error(errorText(e)))
            .finally(() => setReinstalling(false));
    };

    const skip = !!a?.skip_scripts && a?.status !== 'installing';

    /** Opens the sftp:// link in the program the computer uses for it (FileZilla / WinSCP). */
    const openClient = (client: string) => {
        let left = false;
        const onBlur = () => {
            left = true;
        };
        window.addEventListener('blur', onBlur, { once: true });
        setTimeout(() => {
            window.removeEventListener('blur', onBlur);
            if (!left) toast.info(`Nothing opened? Install ${client} and let it open sftp:// links, or copy the address and username below.`);
        }, 1800);
    };

    return (
        <div className={'nx-page'}>
            <div className={'esp-grid2'}>
                <div className={'esp-col'}>
                    {can(p, 'file.sftp') && (
                        <Card>
                            <Bar title={'SFTP'} sub={'Connect with FileZilla, WinSCP or any SFTP client. The password is your panel password.'} />
                            {a && sftpUser && (
                                <div className={'nx-sftp-clients'}>
                                    {[
                                        { id: 'filezilla', name: 'FileZilla', hint: 'Open in FileZilla' },
                                        { id: 'winscp', name: 'WinSCP', hint: 'Open in WinSCP' },
                                    ].map((c) => (
                                        <a
                                            key={c.id}
                                            className={'nx-sftp-client'}
                                            data-client={c.id}
                                            href={`sftp://${encodeURIComponent(sftpUser)}@${sftpHost}`}
                                            title={`${c.hint}: connects to ${sftpHost} as ${sftpUser}`}
                                            onClick={() => openClient(c.name)}
                                        >
                                            <img src={`/nexora/sftp/${c.id}.png`} alt={''} width={30} height={30} />
                                            <span>
                                                <b>{c.name}</b>
                                                <small>Connect now</small>
                                            </span>
                                            <Fa icon={'arrow-up-right-from-square'} />
                                        </a>
                                    ))}
                                </div>
                            )}
                            <div className={'esp-body'}>
                                <Field label={'Address'}>
                                    <CopyInput value={a ? `sftp://${sftpHost}` : ''} k={'host'} copied={copied} copy={copy} />
                                </Field>
                                <Field label={'Username'}>
                                    <CopyInput value={sftpUser} k={'user'} copied={copied} copy={copy} />
                                </Field>
                            </div>
                        </Card>
                    )}
                    <Card>
                        <Bar title={'Server information'} />
                        <div className={'esp-kv'}>
                            <div>
                                <span>Node</span>
                                <code>{a?.node ?? '—'}</code>
                            </div>
                            <div>
                                <span>Server ID</span>
                                <button type={'button'} className={'esp-plain'} onClick={() => a && copy('uuid', a.uuid)} title={'Copy'}>
                                    <code>{a?.uuid ?? '—'}</code> <Fa icon={copied === 'uuid' ? 'check' : 'copy'} className={'esp-copy-ico'} />
                                </button>
                            </div>
                        </div>
                    </Card>
                </div>

                <div className={'esp-col'}>
                    {can(p, 'settings.rename') && (
                        <Card>
                            <Bar title={'Name & description'} sub={'Shown on the dashboard and at the top of the server pages.'} />
                            <div className={'esp-body'}>
                                <Field label={'Name'} aside={`${name.length}/191`}>
                                    <input className={'esp-input'} value={name} maxLength={191} onChange={(e) => setName(e.target.value)} />
                                </Field>
                                <Field label={'Description'}>
                                    <textarea value={desc} onChange={(e) => setDesc(e.target.value)} rows={3} />
                                </Field>
                                <div className={'esp-actions'}>
                                    <Btn primary busy={saving} disabled={!dirty || !name.trim()} onClick={save}>
                                        Save
                                    </Btn>
                                </div>
                            </div>
                        </Card>
                    )}
                    {can(p, 'settings.reinstall') && (
                        <Card className={'esp-danger'}>
                            <Bar title={'Reinstall server'} sub={'Stops the server and runs the install script again. Some files may be deleted or changed, so make a backup first.'}>
                                <Btn danger busy={reinstalling} disabled={skip} onClick={reinstall} title={skip ? 'This server skips its install script.' : undefined}>
                                    Reinstall
                                </Btn>
                            </Bar>
                            {skip && <p className={'esp-note'}>This server is set to skip its install script, so it cannot be reinstalled until an administrator changes that.</p>}
                        </Card>
                    )}
                </div>
            </div>
        </div>
    );
}
