/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:ec2e06107c
 */
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { can, request } from '@/nexora/dashboard/api';
import { useServerDetails } from '@/nexora/useServer';
import { useCopy } from '@/nexora/clipboard';
import { askConfirm } from '@/nexora/dialog';
import { Bar, Btn, Card, Empty, ErrorRow, Kebab, Skeleton, clientApi, errorText } from '@/nexora/server/ui';

interface Allocation {
    attributes: { id: number; ip: string; ip_alias: string | null; port: number; notes: string | null; is_default: boolean };
}

/** Network (allocations): /server/<id>/network */
export default function NetworkPage({ id }: { id: string }) {
    const queryClient = useQueryClient();
    const { data: server } = useServerDetails(id);
    const p = server?.permissions;
    const key = ['nexora', 'network', id];
    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: key,
        queryFn: () => request<{ data: Allocation[] }>('GET', clientApi(id, '/network/allocations')),
    });
    const { copied, copy } = useCopy();
    const [adding, setAdding] = useState(false);
    const [editing, setEditing] = useState<number | null>(null);
    const [note, setNote] = useState('');

    const list = [...(data?.data ?? [])].sort((a, b) => Number(b.attributes.is_default) - Number(a.attributes.is_default) || a.attributes.port - b.attributes.port);
    const limit = server?.feature_limits.allocations ?? 0;
    const canAdd = can(p, 'allocation.create') && limit > list.length;
    const reload = () => queryClient.invalidateQueries({ queryKey: key });

    const act = (fn: () => Promise<unknown>, done: string) =>
        fn()
            .then(() => {
                toast.success(done);
                reload();
            })
            .catch((e) => toast.error(errorText(e)));

    const add = () => {
        setAdding(true);
        act(() => request('POST', clientApi(id, '/network/allocations')), 'Port added.').finally(() => setAdding(false));
    };

    const saveNote = (a: Allocation['attributes']) => {
        setEditing(null);
        if ((a.notes ?? '') === note.trim()) return;
        act(() => request('POST', clientApi(id, `/network/allocations/${a.id}`), { notes: note.trim() }), 'Note saved.');
    };

    const remove = async (a: Allocation['attributes']) => {
        const ok = await askConfirm({ title: `Remove port ${a.port}?`, text: 'Anything using this port on the server stops being reachable.', tone: 'danger', confirm: 'Remove' });
        if (ok) act(() => request('DELETE', clientApi(id, `/network/allocations/${a.id}`)), 'Port removed.');
    };

    return (
        <div className={'nx-page'}>
            <Card>
                <Bar title={'Network'} sub={limit > 0 ? `${list.length} of ${limit} ports used. The primary port is the one players connect to.` : 'The ports (allocations) of this server.'}>
                    {can(p, 'allocation.create') && limit > 0 && (
                        <Btn icon={'plus'} primary disabled={!canAdd} busy={adding} onClick={add} title={canAdd ? undefined : 'Port limit reached'}>
                            Add port
                        </Btn>
                    )}
                </Bar>
                <div className={'esp-th esp-net'}>
                    <span className={'is-main'}>Address</span>
                    <span>Note</span>
                    <span />
                    <span />
                </div>
                {isLoading && <Skeleton rows={2} />}
                {isError && <ErrorRow error={error} retry={() => refetch()} />}
                {data && list.length === 0 && <Empty icon={'network-wired'} title={'No ports'} />}
                {list.map(({ attributes: a }) => {
                    const host = a.ip_alias || a.ip;
                    const addr = `${host}:${a.port}`;
                    return (
                        <div key={a.id} className={'esp-tr esp-net'}>
                            <div className={'esp-cell-main'}>
                                <strong>
                                    <button type={'button'} className={'esp-plain esp-mono'} onClick={() => copy(addr, addr)} title={'Copy'}>
                                        <span className={'nx-ip'}>{addr}</span> <Fa icon={copied === addr ? 'check' : 'copy'} className={'esp-copy-ico'} />
                                    </button>
                                </strong>
                                {a.ip_alias && <small className={'esp-mono nx-ip'}>{a.ip}</small>}
                            </div>
                            <div className={'esp-note-cell'}>
                                {editing === a.id ? (
                                    <input
                                        className={'esp-input'}
                                        autoFocus
                                        value={note}
                                        maxLength={256}
                                        placeholder={'e.g. Dynmap, voice chat...'}
                                        onChange={(e) => setNote(e.target.value)}
                                        onBlur={() => saveNote(a)}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter') saveNote(a);
                                            if (e.key === 'Escape') setEditing(null);
                                        }}
                                    />
                                ) : (
                                    <button
                                        type={'button'}
                                        className={'esp-plain' + (a.notes ? '' : ' esp-muted')}
                                        disabled={!can(p, 'allocation.update')}
                                        onClick={() => {
                                            setNote(a.notes ?? '');
                                            setEditing(a.id);
                                        }}
                                    >
                                        {a.notes || (can(p, 'allocation.update') ? 'Add a note' : '—')}
                                    </button>
                                )}
                            </div>
                            <span className={'esp-right'}>{a.is_default ? <span className={'esp-tag is-primary'}>Primary</span> : null}</span>
                            <Kebab
                                items={[
                                    { label: 'Copy address', icon: 'copy', onClick: () => copy(addr, addr) },
                                    {
                                        label: 'Make primary',
                                        icon: 'star',
                                        hidden: a.is_default || !can(p, 'allocation.update'),
                                        onClick: () => act(() => request('POST', clientApi(id, `/network/allocations/${a.id}/primary`)), `${addr} is now the primary port.`),
                                    },
                                    { label: 'Remove', icon: 'trash-can', danger: true, hidden: a.is_default || !can(p, 'allocation.delete'), onClick: () => remove(a) },
                                ]}
                            />
                        </div>
                    );
                })}
            </Card>
        </div>
    );
}
