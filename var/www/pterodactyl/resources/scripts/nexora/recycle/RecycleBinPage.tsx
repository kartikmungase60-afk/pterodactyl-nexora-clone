/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:764888cc9b
 */
import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { askConfirm } from '@/nexora/dialog';
import { Bar, Btn, Card, Empty, ErrorRow, Search, Skeleton } from '@/nexora/server/ui';
import { ago, encodePath, lookOf, size } from '@/nexora/files/api';
import { emptyRecycle, getRecycle, purgeItems, restoreItems, timeLeft } from '@/nexora/recycle/api';
import type { RecycleItem } from '@/nexora/recycle/api';

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

function ItemIcon({ item }: { item: RecycleItem }) {
    if (item.is_dir) return <Fa icon={'folder'} className={'efm-ico is-folder'} />;
    const look = lookOf({ name: item.name, is_file: true, is_symlink: false, mimetype: '', mode: '', size: item.size, modified_at: '' });

    return <Fa icon={look.icon} brand={look.brand} className={'efm-ico'} title={look.label} />;
}

/** Recycle Bin addon: /server/<id>/recycle-bin – deleted files wait here until they are restored or expire. */
export default function RecycleBinPage({ id }: { id: string }) {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const key = ['nexora', 'recycle', id];
    const { data, isLoading, isError, error, refetch, isFetching } = useQuery({ queryKey: key, queryFn: () => getRecycle(id), staleTime: 5_000, retry: 0 });
    const [search, setSearch] = useState('');
    const [selected, setSelected] = useState<number[]>([]);
    const [busy, setBusy] = useState(false);

    const items = useMemo(() => {
        const q = search.trim().toLowerCase();

        return (data?.items ?? []).filter((i) => !q || i.name.toLowerCase().includes(q) || i.path.toLowerCase().includes(q));
    }, [data, search]);
    const allSelected = items.length > 0 && items.every((i) => selected.includes(i.id));
    const toggle = (n: number) => setSelected((s) => (s.includes(n) ? s.filter((x) => x !== n) : [...s, n]));
    const canRestore = data?.can.restore ?? false;
    const canDelete = data?.can.delete ?? false;

    const refresh = () => {
        setSelected([]);
        void queryClient.invalidateQueries({ queryKey: key });
        void queryClient.invalidateQueries({ queryKey: ['nexora', 'files', id] });
    };

    const run = async (label: string, fn: () => Promise<string>) => {
        setBusy(true);
        try {
            toast.success(await fn());
            refresh();
        } catch (e) {
            toast.error(`${label}: ${errorText(e)}`);
        } finally {
            setBusy(false);
        }
    };

    const restore = (ids: number[]) =>
        run('Unable to restore', async () => {
            const r = await restoreItems(id, ids);
            if (r.restored === 0 && r.missing > 0) return 'Those files are gone from the server already and were removed from the list.';

            return r.restored === 1 ? 'Restored.' : `${r.restored} items restored.`;
        });

    const remove = async (ids: number[]) => {
        const ok = await askConfirm({
            title: ids.length === 1 ? 'Delete this item for good?' : `Delete ${ids.length} items for good?`,
            text: 'They are removed from the server and cannot be restored.',
            tone: 'danger',
            confirm: 'Delete for good',
        });
        if (ok) void run('Unable to delete', async () => (await purgeItems(id, ids)).deleted + ' deleted for good.');
    };

    const empty = async () => {
        const ok = await askConfirm({ title: 'Empty the Recycle Bin?', text: 'Everything in it is removed from the server and cannot be restored.', tone: 'danger', confirm: 'Empty it' });
        if (ok) void run('Unable to empty the bin', async () => (await emptyRecycle(id)).deleted + ' deleted for good.');
    };

    const openFolder = (path: string) => navigate({ to: `/server/${id}/files` as never, hash: encodePath(path) } as never);

    return (
        <div className={'nx-page rcb-page'}>
            <Card className={'rcb'}>
                <Bar left={<Search value={search} onChange={setSearch} placeholder={'Search the Recycle Bin'} />}>
                    <Btn icon={'rotate-right'} onClick={() => refetch()} disabled={isFetching} className={isFetching ? 'is-spin' : ''}>
                        Refresh
                    </Btn>
                    <Btn icon={'folder-open'} onClick={() => openFolder('/')}>
                        Files
                    </Btn>
                    {canDelete && (
                        <Btn icon={'broom'} danger disabled={busy || !data?.items.length} onClick={() => void empty()}>
                            Empty bin
                        </Btn>
                    )}
                </Bar>

                <div className={'rcb-note'}>
                    <Fa icon={'clock-rotate-left'} />
                    <span>
                        Deleted files wait here for <strong>{data?.days ?? 7} days</strong>. After that they are removed automatically and cannot be restored. They still use disk space until then.
                    </span>
                </div>

                {selected.length > 0 && (
                    <div className={'efm-row efm-head is-bulk'}>
                        <strong>{selected.length} selected</strong>
                        <div className={'rcb-bulk'}>
                            {canRestore && (
                                <Btn icon={'trash-can-arrow-up'} primary busy={busy} onClick={() => void restore(selected)}>
                                    Restore
                                </Btn>
                            )}
                            {canDelete && (
                                <Btn icon={'trash-can'} danger disabled={busy} onClick={() => void remove(selected)}>
                                    Delete for good
                                </Btn>
                            )}
                            <Btn onClick={() => setSelected([])}>Clear</Btn>
                        </div>
                    </div>
                )}

                {isLoading && <Skeleton rows={5} />}
                {isError && <ErrorRow error={error} retry={() => void refetch()} />}
                {!isLoading && !isError && items.length === 0 && (
                    <Empty
                        icon={'trash-can-arrow-up'}
                        title={search ? 'Nothing matches your search' : 'The Recycle Bin is empty'}
                        text={search ? 'Try another name.' : 'Files and folders you delete in Files show up here, so you can get them back.'}
                    />
                )}

                {items.length > 0 && (
                    <div className={'rcb-list'}>
                        <div className={'rcb-row rcb-head'}>
                            <span className={'efm-check'}>
                                <input type={'checkbox'} checked={allSelected} onChange={() => setSelected(allSelected ? [] : items.map((i) => i.id))} aria-label={'Select all'} />
                            </span>
                            <span>Name</span>
                            <span>Deleted from</span>
                            <span>Size</span>
                            <span>Deleted</span>
                            <span>Time left</span>
                            <span />
                        </div>
                        {items.map((i) => {
                            const left = timeLeft(i.expires_at);

                            return (
                                <div key={i.id} className={'rcb-row' + (selected.includes(i.id) ? ' is-selected' : '')}>
                                    <span className={'efm-check'}>
                                        <input type={'checkbox'} checked={selected.includes(i.id)} onChange={() => toggle(i.id)} aria-label={'Select ' + i.name} />
                                    </span>
                                    <span className={'rcb-name'}>
                                        <ItemIcon item={i} />
                                        <span title={i.name}>{i.name}</span>
                                    </span>
                                    <span className={'rcb-path'} title={i.path}>
                                        <code>{i.path}</code>
                                    </span>
                                    <span className={'rcb-size'}>{i.is_dir ? 'Folder' : size(i.size)}</span>
                                    <span className={'rcb-date'} title={new Date(i.deleted_at).toLocaleString()}>
                                        {ago(i.deleted_at)}
                                        {i.by && <small> · {i.by}</small>}
                                    </span>
                                    <span className={'rcb-left'} data-tone={left.tone} title={`Removed for good on ${new Date(i.expires_at).toLocaleString()}`}>
                                        {left.text}
                                    </span>
                                    <span className={'rcb-actions'}>
                                        {canRestore && (
                                            <Btn icon={'trash-can-arrow-up'} disabled={busy} onClick={() => void restore([i.id])}>
                                                Restore
                                            </Btn>
                                        )}
                                        {canDelete && (
                                            <button type={'button'} className={'nx-icon-btn'} disabled={busy} title={'Delete for good'} onClick={() => void remove([i.id])}>
                                                <Fa icon={'trash-can'} />
                                            </button>
                                        )}
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                )}
            </Card>
        </div>
    );
}
