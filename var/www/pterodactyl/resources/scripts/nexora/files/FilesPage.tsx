/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:f56fd05e69
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { DragEvent, FormEvent, MouseEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from '@tanstack/react-router';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { Bar, Btn, Card, Field, Kebab, Modal, Search } from '@/nexora/server/ui';
import type { MenuItem } from '@/nexora/server/ui';
import { can } from '@/nexora/dashboard/api';
import { useServerDetails } from '@/nexora/useServer';
import { DropZone, UploadDock, UploadPanel, filesFromDrop, filesFromInput, useUploader } from '@/nexora/files/Uploader';
import { trashFiles } from '@/nexora/recycle/api';
import type { FileItem } from '@/nexora/files/api';
import {
    ago,
    compressFiles,
    createFolder,
    decompressFile,
    deleteFiles,
    downloadUrl,
    encodePath,
    hashToDir,
    isArchive,
    isEditable,
    join,
    listFiles,
    lookOf,
    renameFile,
    size,
} from '@/nexora/files/api';

type SortKey = 'name' | 'size' | 'modified';
type ModalState = { type: 'folder' } | { type: 'rename'; file: FileItem } | { type: 'delete'; files: string[] } | null;

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

/** Small icon: yellow folder, grey file glyph. */
function FileIcon({ file }: { file: FileItem }) {
    if (!file.is_file) return <Fa icon={'folder'} className={'efm-ico is-folder'} />;
    const look = lookOf(file);
    return <Fa icon={look.icon} brand={look.brand} className={'efm-ico'} title={look.label} />;
}

/** Nexora file manager: /server/<id>/files (the folder is in the #hash, like the panel). */
export default function FilesPage({ id }: { id: string }) {
    const navigate = useNavigate();
    const location = useLocation() as { hash?: string };
    const dir = hashToDir(location.hash ?? (typeof window !== 'undefined' ? window.location?.hash ?? '' : ''));
    const queryClient = useQueryClient();
    const key = ['nexora', 'files', id, dir];
    const { data: server } = useServerDetails(id);
    const p = server?.permissions;
    // Recycle Bin addon: deleted files wait in the bin for a few days instead of being removed at once.
    const recycle = Boolean(server?.recycle);
    const recycleDays = server?.recycle_days ?? 7;
    const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
        queryKey: key,
        queryFn: () => listFiles(id, dir),
        staleTime: 10_000,
        retry: 0,
    });

    const [search, setSearch] = useState('');
    const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'name', desc: false });
    const [selected, setSelected] = useState<string[]>([]);
    const [modal, setModal] = useState<ModalState>(null);
    const [busy, setBusy] = useState(false);
    const [drag, setDrag] = useState(false);
    const [uploadOpen, setUploadOpen] = useState(false);
    const uploadRef = useRef<HTMLInputElement>(null);
    const folderRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        setSelected([]);
        setSearch('');
    }, [dir]);


    const items = useMemo(() => {
        const list = (data ?? []).filter((f) => !search || f.name.toLowerCase().includes(search.toLowerCase()));
        const dirFactor = sort.desc ? -1 : 1;
        return list.sort((a, b) => {
            if (a.is_file !== b.is_file) return a.is_file ? 1 : -1;
            let r = 0;
            if (sort.key === 'size') r = a.size - b.size;
            else if (sort.key === 'modified') r = new Date(a.modified_at).getTime() - new Date(b.modified_at).getTime();
            if (r === 0) r = a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
            return r * dirFactor;
        });
    }, [data, search, sort]);

    const crumbs = dir.split('/').filter(Boolean);
    const go = (target: string) => navigate({ to: `/server/${id}/files` as never, hash: encodePath(target) } as never);
    const refresh = () => queryClient.invalidateQueries({ queryKey: ['nexora', 'files', id] });
    const totalSize = (data ?? []).reduce((s, f) => s + (f.is_file ? f.size : 0), 0);

    const open = (f: FileItem, e?: MouseEvent) => {
        if (e && (e.metaKey || e.ctrlKey || e.shiftKey)) {
            toggle(f.name);
            return;
        }
        if (!f.is_file) {
            go(join(dir, f.name));
            return;
        }
        if (isEditable(f) && can(p, ['file.read-content', 'file.read'])) {
            void navigate({ to: `/server/${id}/files/edit` as never, hash: encodePath(join(dir, f.name)) } as never);
            return;
        }
        if (isArchive(f) && can(p, 'file.archive')) {
            void unarchive(f);
            return;
        }
        void download(f);
    };

    const toggle = (name: string) => setSelected((s) => (s.includes(name) ? s.filter((x) => x !== name) : [...s, name]));
    const allSelected = items.length > 0 && items.every((f) => selected.includes(f.name));

    const run = async (label: string, fn: () => Promise<unknown>, done?: string) => {
        setBusy(true);
        try {
            await fn();
            if (done) toast.success(done);
            refresh();
            return true;
        } catch (e) {
            toast.error(`${label}: ${errorText(e)}`);
            return false;
        } finally {
            setBusy(false);
        }
    };

    const download = (f: FileItem) =>
        downloadUrl(id, join(dir, f.name))
            .then((url) => {
                window.location.href = url;
            })
            .catch((e) => toast.error(errorText(e)));
    const unarchive = (f: FileItem) => run('Unable to unarchive', () => decompressFile(id, dir, f.name), `${f.name} unarchived.`);
    const archive = (names: string[]) =>
        run('Unable to archive', () => compressFiles(id, dir, names), names.length === 1 ? `${names[0]} archived.` : `${names.length} items archived.`).then(
            (ok) => ok && setSelected([])
        );

    const up = useUploader(id, () => refresh());
    const startUpload = (files: FileList) => up.add(filesFromInput(files), dir);

    const onDrop = (e: DragEvent) => {
        e.preventDefault();
        setDrag(false);
        if (can(p, 'file.create') && e.dataTransfer.types.includes('Files')) void filesFromDrop(e.dataTransfer).then((list) => up.add(list, dir));
    };

    const submitModal = (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!modal) return;
        const value = String(new FormData(e.currentTarget).get('name') ?? '').trim();
        if (modal.type === 'folder') {
            if (!value) return;
            run('Unable to create the folder', () => createFolder(id, dir, value), `Folder ${value} created.`).then((ok) => ok && setModal(null));
        } else if (modal.type === 'rename') {
            if (!value || value === modal.file.name) return setModal(null);
            run('Unable to rename', () => renameFile(id, dir, modal.file.name, value), `Renamed to ${value}.`).then((ok) => ok && setModal(null));
        } else if (modal.type === 'delete') {
            run(
                'Unable to delete',
                () => (recycle ? trashFiles(id, dir, modal.files) : deleteFiles(id, dir, modal.files)),
                recycle
                    ? modal.files.length === 1
                        ? `${modal.files[0]} moved to the Recycle Bin.`
                        : `${modal.files.length} items moved to the Recycle Bin.`
                    : modal.files.length === 1
                      ? `${modal.files[0]} deleted.`
                      : `${modal.files.length} items deleted.`
            ).then(
                (ok) => {
                    if (ok) {
                        setModal(null);
                        setSelected([]);
                    }
                }
            );
        }
    };

    const sortBy = (k: SortKey) => setSort((s) => ({ key: k, desc: s.key === k ? !s.desc : k !== 'name' }));
    const sortIcon = (k: SortKey) => (sort.key === k ? <Fa icon={sort.desc ? 'chevron-down' : 'chevron-up'} className={'efm-sort'} /> : null);

    const menuFor = (f: FileItem): MenuItem[] => [
        { label: 'Edit', icon: 'pen', hidden: !(f.is_file && isEditable(f)), onClick: () => open(f) },
        { label: 'Open', icon: 'folder-open', hidden: f.is_file, onClick: () => open(f) },
        { label: 'Download', icon: 'download', hidden: !(f.is_file && can(p, 'file.read-content')), onClick: () => download(f) },
        { label: 'Rename', icon: 'i-cursor', hidden: !can(p, 'file.update'), onClick: () => setModal({ type: 'rename', file: f }) },
        { label: 'Archive', icon: 'box-archive', hidden: !can(p, 'file.archive') || isArchive(f), onClick: () => archive([f.name]) },
        { label: 'Unarchive', icon: 'box-open', hidden: !can(p, 'file.archive') || !isArchive(f), onClick: () => unarchive(f) },
        { label: 'Delete', icon: 'trash-can', danger: true, hidden: !can(p, 'file.delete'), onClick: () => setModal({ type: 'delete', files: [f.name] }) },
    ];

    const create = can(p, 'file.create');

    return (
        <div
            className={'nx-page efm-page' + (drag ? ' is-drag' : '')}
            onDragOver={(e) => {
                if (!create || !e.dataTransfer.types.includes('Files')) return;
                e.preventDefault();
                setDrag(true);
            }}
            onDragLeave={(e) => e.currentTarget === e.target && setDrag(false)}
            onDrop={onDrop}
        >
            <Card className={'efm'}>
                <Bar left={<Search value={search} onChange={setSearch} placeholder={'Search this folder'} />}>
                    <Btn icon={'rotate-right'} onClick={() => refetch()} disabled={isFetching} className={isFetching ? 'is-spin' : ''}>
                        Refresh
                    </Btn>
                    {recycle && (
                        <Btn icon={'trash-can-arrow-up'} onClick={() => navigate({ to: `/server/${id}/recycle-bin` as never } as never)}>
                            Recycle Bin
                        </Btn>
                    )}
                    {create && (
                        <>
                            <Btn icon={'folder-plus'} onClick={() => setModal({ type: 'folder' })}>
                                New folder
                            </Btn>
                            <Btn icon={'cloud-arrow-up'} onClick={() => setUploadOpen(true)}>
                                Upload
                            </Btn>
                            <Btn icon={'file-circle-plus'} primary onClick={() => navigate({ to: `/server/${id}/files/new` as never, hash: encodePath(dir) } as never)}>
                                New file
                            </Btn>
                            <input
                                ref={uploadRef}
                                type={'file'}
                                multiple
                                hidden
                                onChange={(e) => {
                                    if (e.target.files) startUpload(e.target.files);
                                    e.target.value = '';
                                }}
                            />
                            <input
                                ref={(el) => {
                                    folderRef.current = el;
                                    if (el) el.setAttribute('webkitdirectory', '');
                                }}
                                type={'file'}
                                multiple
                                hidden
                                onChange={(e) => {
                                    if (e.target.files) startUpload(e.target.files);
                                    e.target.value = '';
                                }}
                            />
                        </>
                    )}
                </Bar>

                <nav className={'efm-crumbs'} aria-label={'Folder'}>
                    <span className={'efm-crumb-root'}>home</span>
                    <Fa icon={'chevron-right'} />
                    <button type={'button'} onClick={() => go('/')} className={crumbs.length ? '' : 'is-current'}>
                        container
                    </button>
                    {crumbs.map((c, i) => (
                        <span key={i} className={'efm-crumb'}>
                            <Fa icon={'chevron-right'} />
                            <button type={'button'} className={i === crumbs.length - 1 ? 'is-current' : ''} onClick={() => go('/' + crumbs.slice(0, i + 1).join('/'))}>
                                {c}
                            </button>
                        </span>
                    ))}
                </nav>

                {selected.length > 0 ? (
                    <div className={'efm-row efm-head is-selbar'}>
                        <span className={'efm-check'}>
                            <input type={'checkbox'} checked={allSelected} onChange={() => setSelected(allSelected ? [] : items.map((f) => f.name))} aria-label={'Select all'} />
                        </span>
                        <strong className={'efm-selcount'}>{selected.length} selected</strong>
                        <div className={'efm-selactions'}>
                            {can(p, 'file.archive') && (
                                <Btn icon={'box-archive'} onClick={() => archive(selected)} disabled={busy}>
                                    Archive
                                </Btn>
                            )}
                            {can(p, 'file.delete') && (
                                <Btn icon={'trash-can'} danger onClick={() => setModal({ type: 'delete', files: selected })} disabled={busy}>
                                    Delete
                                </Btn>
                            )}
                            <Btn onClick={() => setSelected([])}>Clear</Btn>
                        </div>
                    </div>
                ) : (
                    <div className={'efm-row efm-head'}>
                        <span className={'efm-check'}>
                            <input type={'checkbox'} checked={allSelected} onChange={() => setSelected(allSelected ? [] : items.map((f) => f.name))} aria-label={'Select all'} />
                        </span>
                        <button type={'button'} className={'efm-col is-name' + (sort.key === 'name' ? ' is-on' : '')} onClick={() => sortBy('name')}>
                            Name {sortIcon('name')}
                        </button>
                        <button type={'button'} className={'efm-col is-size' + (sort.key === 'size' ? ' is-on' : '')} onClick={() => sortBy('size')}>
                            Size {sortIcon('size')}
                        </button>
                        <button type={'button'} className={'efm-col is-date' + (sort.key === 'modified' ? ' is-on' : '')} onClick={() => sortBy('modified')}>
                            Modified {sortIcon('modified')}
                        </button>
                        <span />
                    </div>
                )}

                {dir !== '/' && (
                    <button type={'button'} className={'efm-row is-up'} onClick={() => go('/' + crumbs.slice(0, -1).join('/'))}>
                        <span className={'efm-check'} />
                        <span className={'efm-name'}>
                            <Fa icon={'arrow-turn-up'} className={'efm-ico'} />
                            <span>..</span>
                        </span>
                    </button>
                )}

                {isLoading &&
                    [0, 1, 2, 3, 4, 5].map((i) => (
                        <div key={i} className={'efm-row is-skeleton'}>
                            <span className={'nx-skel'} style={{ width: `${25 + ((i * 13) % 30)}%` }} />
                        </div>
                    ))}
                {isError && (
                    <div className={'esp-error'}>
                        <span>{errorText(error)}</span>
                        <Btn icon={'rotate'} onClick={() => refetch()}>
                            Try again
                        </Btn>
                    </div>
                )}
                {!isLoading && !isError && items.length === 0 && (
                    <div className={'efm-empty'}>
                        <strong>{search ? 'Nothing matches your search.' : 'This folder is empty.'}</strong>
                        {!search && create && <DropZone compact dir={dir} onFiles={(f) => up.add(f, dir)} />}
                    </div>
                )}

                {items.map((f) => {
                    const sel = selected.includes(f.name);
                    return (
                        <div
                            key={(f.is_file ? 'f' : 'd') + f.name}
                            className={'efm-row' + (sel ? ' is-selected' : '')}
                            onClick={(e) => open(f, e)}
                            role={'button'}
                            tabIndex={0}
                            onKeyDown={(e) => e.key === 'Enter' && open(f)}
                        >
                            <span className={'efm-check'} onClick={(e) => e.stopPropagation()}>
                                <input type={'checkbox'} checked={sel} onChange={() => toggle(f.name)} aria-label={'Select ' + f.name} />
                            </span>
                            <span className={'efm-name'}>
                                <FileIcon file={f} />
                                <span title={f.name}>{f.name}</span>
                                {f.is_symlink && <Fa icon={'link'} className={'efm-link'} title={'Symbolic link'} />}
                            </span>
                            <span className={'efm-size'}>{f.is_file ? size(f.size) : ''}</span>
                            <span className={'efm-date'} title={ago(f.modified_at)}>
                                {new Date(f.modified_at).toLocaleString()}
                            </span>
                            <Kebab items={menuFor(f)} />
                        </div>
                    );
                })}
            </Card>

            {data && data.length > 0 && (
                <p className={'efm-foot'}>
                    {data.filter((f) => !f.is_file).length} folders · {data.filter((f) => f.is_file).length} files · {size(totalSize)}
                </p>
            )}

            <UploadDock up={up} />

            {drag && (
                <div className={'nx-files-drop'}>
                    <div className={'nx-files-drop-card'}>
                        <span className={'nx-files-drop-ico'}>
                            <Fa icon={'arrow-down'} />
                        </span>
                        <strong>Drop to upload</strong>
                        <span>
                            into <code>{dir}</code> · folders keep their structure
                        </span>
                    </div>
                </div>
            )}

            {uploadOpen && <UploadPanel dir={dir} onFiles={(f) => up.add(f, dir)} onClose={() => setUploadOpen(false)} />}

            {modal && (
                <Modal
                    title={
                        modal.type === 'folder'
                            ? 'New folder'
                            : modal.type === 'rename'
                              ? `Rename ${modal.file.name}`
                              : modal.files.length === 1
                                ? `Delete ${modal.files[0]}?`
                                : `Delete ${modal.files.length} items?`
                    }
                    text={modal.type === 'delete' ? (recycle ? `It moves to the Recycle Bin. You can restore it for ${recycleDays} days, then it is deleted for good.` : 'This cannot be undone.') : undefined}
                    busy={busy}
                    onClose={() => setModal(null)}
                >
                    <form id={'efm-form'} onSubmit={submitModal}>
                        {modal.type === 'delete' ? (
                            modal.files.length > 1 && <p className={'esp-muted'}>{modal.files.slice(0, 6).join(', ')}{modal.files.length > 6 ? '…' : ''}</p>
                        ) : (
                            <Field label={'Name'} hint={<>In <code>{dir}</code>{modal.type === 'rename' ? '. Use ../name to move it up a folder.' : ''}</>}>
                                <input name={'name'} autoFocus className={'esp-input'} defaultValue={modal.type === 'rename' ? modal.file.name : ''} placeholder={modal.type === 'folder' ? 'folder-name' : ''} />
                            </Field>
                        )}
                        <div className={'esp-modal-foot is-inline'}>
                            <Btn onClick={() => setModal(null)} disabled={busy}>
                                Cancel
                            </Btn>
                            <Btn type={'submit'} primary={modal.type !== 'delete'} danger={modal.type === 'delete'} busy={busy} className={modal.type === 'delete' ? 'is-solid' : ''}>
                                {modal.type === 'folder' ? 'Create' : modal.type === 'rename' ? 'Rename' : 'Delete'}
                            </Btn>
                        </div>
                    </form>
                </Modal>
            )}
        </div>
    );
}
