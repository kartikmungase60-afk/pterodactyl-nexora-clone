/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. See LICENSE.txt.
 */
/**
 * 1.8.40 Upload queue for the Files page and the Storage page.
 *
 * Files and whole folders (dropped or picked) go into one queue: three uploads at a time, each with its own progress,
 * speed and time left, and every upload can be cancelled or tried again. Folder structure is kept
 * ("world/region/r.0.0.mca" lands in <dir>/world/region).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { request } from '@/nexora/dashboard/api';
import { join, lookOf, size } from '@/nexora/files/api';
import type { FileItem } from '@/nexora/files/api';

export interface PickedFile {
    file: File;
    /** Folder of the file relative to the drop / pick ('' = none). */
    rel: string;
}

export type JobState = 'queued' | 'uploading' | 'done' | 'error' | 'cancelled';

export interface UploadJob {
    id: number;
    name: string;
    dir: string;
    file: File;
    loaded: number;
    state: JobState;
    error?: string;
}

const PARALLEL = 3;

/** Files of a drop, with the folders they came from (folders are walked, also in Chrome / Edge / Firefox / Safari). */
export async function filesFromDrop(dt: DataTransfer): Promise<PickedFile[]> {
    const items = Array.from(dt.items ?? []);
    const entries = items
        .map((i) => (typeof (i as DataTransferItem & { webkitGetAsEntry?: () => FileSystemEntry | null }).webkitGetAsEntry === 'function' ? i.webkitGetAsEntry() : null))
        .filter((e): e is FileSystemEntry => Boolean(e));
    if (!entries.length) return Array.from(dt.files ?? []).map((file) => ({ file, rel: '' }));
    const out: PickedFile[] = [];
    const walk = async (entry: FileSystemEntry, rel: string): Promise<void> => {
        if (entry.isFile) {
            const file = await new Promise<File>((resolve, reject) => (entry as FileSystemFileEntry).file(resolve, reject));
            out.push({ file, rel });
            return;
        }
        if (entry.isDirectory) {
            const reader = (entry as FileSystemDirectoryEntry).createReader();
            const sub = rel ? `${rel}/${entry.name}` : entry.name;
            // readEntries answers in pages of up to 100 entries.
            for (;;) {
                const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
                if (!batch.length) break;
                for (const child of batch) await walk(child, sub);
            }
        }
    };
    for (const e of entries) await walk(e, '');
    return out;
}

/** Files of an <input type=file> (with webkitdirectory the folder structure is kept). */
export function filesFromInput(list: FileList): PickedFile[] {
    return Array.from(list).map((file) => ({
        file,
        rel: ((file as File & { webkitRelativePath?: string }).webkitRelativePath || '').split('/').slice(0, -1).join('/'),
    }));
}

function speedText(bps: number): string {
    return bps > 0 ? `${size(bps)}/s` : '';
}

function etaText(sec: number): string {
    if (!Number.isFinite(sec) || sec <= 0) return '';
    if (sec < 60) return `${Math.ceil(sec)} s left`;
    if (sec < 3600) return `${Math.floor(sec / 60)} min ${Math.round(sec % 60)} s left`;
    return `${Math.floor(sec / 3600)} h ${Math.round((sec % 3600) / 60)} min left`;
}

/** The queue. onDone runs after every finished batch (refresh the folder). */
export function useUploader(serverId: string, onDone: () => void) {
    const [jobs, setJobs] = useState<UploadJob[]>([]);
    const xhrs = useRef(new Map<number, XMLHttpRequest>());
    const seq = useRef(0);
    const samples = useRef<{ t: number; b: number }[]>([]);
    const [speed, setSpeed] = useState(0);
    const active = jobs.filter((j) => j.state === 'uploading').length;
    const queued = jobs.filter((j) => j.state === 'queued');

    const patch = useCallback((id: number, p: Partial<UploadJob>) => setJobs((all) => all.map((j) => (j.id === id ? { ...j, ...p } : j))), []);

    const send = useCallback(
        async (job: UploadJob) => {
            patch(job.id, { state: 'uploading', loaded: 0, error: undefined });
            try {
                const r = await request<{ attributes: { url: string } }>('GET', `/api/client/servers/${encodeURIComponent(serverId)}/files/upload`);
                const url = r.attributes.url + (r.attributes.url.includes('?') ? '&' : '?') + 'directory=' + encodeURIComponent(job.dir);
                await new Promise<void>((resolve, reject) => {
                    const xhr = new XMLHttpRequest();
                    xhrs.current.set(job.id, xhr);
                    xhr.open('POST', url);
                    xhr.upload.onprogress = (e) => e.lengthComputable && patch(job.id, { loaded: e.loaded });
                    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(xhr.status === 413 ? 'The file is larger than the upload limit of the node.' : `Upload failed (${xhr.status}).`)));
                    xhr.onerror = () => reject(new Error('The connection was lost.'));
                    xhr.onabort = () => reject(new Error('cancelled'));
                    const form = new FormData();
                    form.append('files', job.file);
                    xhr.send(form);
                });
                patch(job.id, { state: 'done', loaded: job.file.size });
            } catch (e) {
                const msg = e instanceof Error ? e.message : 'Upload failed.';
                patch(job.id, msg === 'cancelled' ? { state: 'cancelled' } : { state: 'error', error: msg });
            } finally {
                xhrs.current.delete(job.id);
            }
        },
        [serverId, patch],
    );

    // Start the next uploads while there is room.
    useEffect(() => {
        if (active >= PARALLEL || !queued.length) return;
        queued.slice(0, PARALLEL - active).forEach((j) => void send(j));
    }, [active, queued.length, send]); // eslint-disable-line react-hooks/exhaustive-deps

    // All finished: refresh the folder once and tell how it went.
    const running = active > 0 || queued.length > 0;
    const wasRunning = useRef(false);
    useEffect(() => {
        if (running) {
            wasRunning.current = true;
            return;
        }
        if (!wasRunning.current) return;
        wasRunning.current = false;
        const ok = jobs.filter((j) => j.state === 'done').length;
        const bad = jobs.filter((j) => j.state === 'error').length;
        if (ok) toast.success(ok === 1 ? 'Upload finished.' : `${ok} files uploaded.`);
        if (bad) toast.error(bad === 1 ? 'One file could not be uploaded.' : `${bad} files could not be uploaded.`);
        onDone();
    }, [running]); // eslint-disable-line react-hooks/exhaustive-deps

    // Speed over the last 4 seconds.
    const loadedTotal = jobs.reduce((s, j) => s + (j.state === 'cancelled' ? 0 : j.loaded), 0);
    useEffect(() => {
        if (!running) {
            samples.current = [];
            setSpeed(0);
            return;
        }
        const now = Date.now();
        samples.current.push({ t: now, b: loadedTotal });
        samples.current = samples.current.filter((s) => now - s.t <= 4000);
        const first = samples.current[0];
        if (first && now - first.t > 300) setSpeed(((loadedTotal - first.b) * 1000) / (now - first.t));
    }, [loadedTotal, running]);

    const add = useCallback((picked: PickedFile[], baseDir: string) => {
        if (!picked.length) return;
        setJobs((all) => [
            ...all.filter((j) => j.state !== 'done' && j.state !== 'cancelled'),
            ...picked.map((p) => ({
                id: ++seq.current,
                name: p.rel ? `${p.rel}/${p.file.name}` : p.file.name,
                dir: p.rel ? join(baseDir, p.rel) : baseDir,
                file: p.file,
                loaded: 0,
                state: 'queued' as JobState,
            })),
        ]);
    }, []);
    const cancel = useCallback(
        (id: number) => {
            const x = xhrs.current.get(id);
            if (x) x.abort();
            else patch(id, { state: 'cancelled' });
        },
        [patch],
    );
    const cancelAll = useCallback(() => {
        setJobs((all) => all.map((j) => (j.state === 'queued' ? { ...j, state: 'cancelled' as JobState } : j)));
        xhrs.current.forEach((x) => x.abort());
    }, []);
    const retry = useCallback((id: number) => patch(id, { state: 'queued', loaded: 0, error: undefined }), [patch]);
    const clear = useCallback(() => setJobs((all) => all.filter((j) => j.state === 'queued' || j.state === 'uploading')), []);

    const total = jobs.reduce((s, j) => s + (j.state === 'cancelled' ? 0 : j.file.size), 0);
    return { jobs, add, cancel, cancelAll, retry, clear, running, speed, loaded: loadedTotal, total };
}

type Uploader = ReturnType<typeof useUploader>;

const jobIcon = (j: UploadJob) => lookOf({ name: j.file.name, is_file: true } as FileItem);

/** The dock in the bottom right corner with the queue. */
export function UploadDock({ up }: { up: Uploader }) {
    const [small, setSmall] = useState(false);
    const box = useRef<HTMLDivElement>(null);
    const done = up.jobs.filter((j) => j.state === 'done').length;
    const errors = up.jobs.filter((j) => j.state === 'error').length;
    const failed = up.jobs.filter((j) => j.state === 'error' || j.state === 'cancelled');
    const live = up.jobs.filter((j) => j.state !== 'cancelled').length;
    const pct = up.total > 0 ? Math.min(100, Math.floor((up.loaded / up.total) * 100)) : 0;
    const eta = up.speed > 0 ? (up.total - up.loaded) / up.speed : 0;
    const list = useMemo(() => [...up.jobs].sort((a, b) => order(a.state) - order(b.state)), [up.jobs]);
    const state = up.running ? 'run' : errors ? 'error' : 'done';

    // Toasts move up while the dock is open, so they never cover it.
    useEffect(() => {
        const el = box.current;
        const root = document.documentElement;
        if (!el) return;
        const set = () => root.style.setProperty('--nx-updock-h', `${el.offsetHeight}px`);
        set();
        root.setAttribute('data-nx-updock', '');
        const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(set) : null;
        ro?.observe(el);
        return () => {
            ro?.disconnect();
            root.removeAttribute('data-nx-updock');
            root.style.removeProperty('--nx-updock-h');
        };
    }, [up.jobs.length > 0]); // eslint-disable-line react-hooks/exhaustive-deps

    if (!up.jobs.length) return null;
    return (
        <div ref={box} className={'nx-updock' + (small ? ' is-small' : '')} role={'region'} aria-label={'Uploads'} data-state={state}>
            <span className={'nx-updock-track'} aria-hidden>
                <i style={{ width: `${state === 'run' ? pct : 100}%` }} />
            </span>
            <header className={'nx-updock-head'}>
                <span className={'nx-updock-badge'}>
                    {state === 'run' ? <b>{pct}%</b> : <Fa icon={errors ? 'triangle-exclamation' : 'check'} />}
                </span>
                <div className={'nx-updock-title'}>
                    <strong>
                        {state === 'run'
                            ? `Uploading ${live - done - errors} of ${live} file${live === 1 ? '' : 's'}`
                            : errors
                              ? `${errors} failed · ${done} uploaded`
                              : `${done} file${done === 1 ? '' : 's'} uploaded`}
                    </strong>
                    <small>
                        <span>
                            {size(up.loaded)} of {size(up.total)}
                        </span>
                        {state === 'run' && up.speed > 0 && <span>{speedText(up.speed)}</span>}
                        {state === 'run' && eta > 0 && <span>{etaText(eta)}</span>}
                    </small>
                </div>
                {up.running ? (
                    <button type={'button'} className={'nx-updock-btn'} onClick={up.cancelAll} title={'Cancel all'} aria-label={'Cancel all'}>
                        <Fa icon={'ban'} />
                    </button>
                ) : (
                    <button type={'button'} className={'nx-updock-btn'} onClick={up.clear} title={'Close'} aria-label={'Close'}>
                        <Fa icon={'xmark'} />
                    </button>
                )}
                <button type={'button'} className={'nx-updock-btn'} onClick={() => setSmall((v) => !v)} title={small ? 'Show the list' : 'Hide the list'} aria-expanded={!small}>
                    <Fa icon={small ? 'chevron-up' : 'chevron-down'} />
                </button>
            </header>
            {!small && (
                <ul className={'nx-updock-list'}>
                    {list.slice(0, 200).map((j) => {
                        const p = j.file.size > 0 ? Math.floor((j.loaded / j.file.size) * 100) : j.state === 'done' ? 100 : 0;
                        const lk = jobIcon(j);
                        return (
                            <li key={j.id} className={'nx-upjob'} data-state={j.state}>
                                <span className={'nx-upjob-ico'}>
                                    <Fa icon={lk.icon} brand={lk.brand} style={{ color: lk.color }} />
                                    <i className={'nx-upjob-mark'}>
                                        <Fa icon={j.state === 'done' ? 'check' : j.state === 'error' ? 'exclamation' : j.state === 'cancelled' ? 'minus' : j.state === 'uploading' ? 'arrow-up' : 'clock'} />
                                    </i>
                                </span>
                                <div className={'nx-upjob-main'}>
                                    <div className={'nx-upjob-top'}>
                                        <span className={'nx-upjob-name'} title={j.name}>
                                            {j.name}
                                        </span>
                                        <span className={'nx-upjob-pct'}>{j.state === 'uploading' ? `${p}%` : j.state === 'queued' ? 'Waiting' : j.state === 'done' ? size(j.file.size) : ''}</span>
                                    </div>
                                    {j.state === 'error' || j.state === 'cancelled' ? (
                                        <span className={'nx-upjob-sub'}>{j.state === 'error' ? j.error : 'Cancelled'}</span>
                                    ) : j.state !== 'done' ? (
                                        <span className={'nx-upjob-bar'}>
                                            <i style={{ width: `${p}%` }} />
                                        </span>
                                    ) : (
                                        <span className={'nx-upjob-sub'}>Uploaded to {j.dir}</span>
                                    )}
                                </div>
                                {(j.state === 'uploading' || j.state === 'queued') && (
                                    <button type={'button'} className={'nx-updock-btn is-sm'} onClick={() => up.cancel(j.id)} title={'Cancel'} aria-label={'Cancel ' + j.name}>
                                        <Fa icon={'xmark'} />
                                    </button>
                                )}
                                {(j.state === 'error' || j.state === 'cancelled') && (
                                    <button type={'button'} className={'nx-updock-btn is-sm'} onClick={() => up.retry(j.id)} title={'Try again'} aria-label={'Try ' + j.name + ' again'}>
                                        <Fa icon={'rotate-right'} />
                                    </button>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}
            {!small && !up.running && failed.length > 1 && (
                <footer className={'nx-updock-foot'}>
                    <button type={'button'} onClick={() => failed.forEach((j) => up.retry(j.id))}>
                        <Fa icon={'rotate-right'} /> Try all {failed.length} again
                    </button>
                </footer>
            )}
        </div>
    );
}

/** "Upload" on the Files page: a window with the drop area, the target folder and both pickers. */
export function UploadPanel({ dir, onFiles, onClose }: { dir: string; onFiles: (f: PickedFile[]) => void; onClose: () => void }) {
    useEffect(() => {
        const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
        window.addEventListener('keydown', key);
        return () => window.removeEventListener('keydown', key);
    }, [onClose]);
    const panel = (
        <div className={'nx-modal-wrap nx-dlg-wrap'} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
            <div className={'nx-uppanel'} role={'dialog'} aria-modal={'true'} aria-label={'Upload'}>
                <header>
                    <div>
                        <strong>Upload</strong>
                        <span>
                            to <code>{dir}</code>
                        </span>
                    </div>
                    <button type={'button'} className={'nx-updock-btn'} onClick={onClose} aria-label={'Close'}>
                        <Fa icon={'xmark'} />
                    </button>
                </header>
                <DropZone
                    dir={dir}
                    onFiles={(f) => {
                        onFiles(f);
                        onClose();
                    }}
                />
                <ul className={'nx-uppanel-facts'}>
                    <li>
                        <Fa icon={'layer-group'} /> Three files at a time, each with its own progress
                    </li>
                    <li>
                        <Fa icon={'folder-tree'} /> Folders keep their structure
                    </li>
                    <li>
                        <Fa icon={'rotate-right'} /> Failed files can be tried again
                    </li>
                </ul>
            </div>
        </div>
    );
    return typeof document === 'undefined' ? panel : createPortal(panel, document.body);
}

const order = (s: JobState) => ({ uploading: 0, queued: 1, error: 2, cancelled: 3, done: 4 })[s];

/** A big drop area (Storage page, empty folders). */
export function DropZone({ onFiles, dir, compact }: { onFiles: (f: PickedFile[]) => void; dir: string; compact?: boolean }) {
    const [over, setOver] = useState(false);
    const fileRef = useRef<HTMLInputElement>(null);
    const folderRef = useRef<HTMLInputElement | null>(null);
    return (
        <div
            className={'nx-dropzone' + (over ? ' is-over' : '') + (compact ? ' is-compact' : '')}
            onDragOver={(e) => {
                if (!e.dataTransfer.types.includes('Files')) return;
                e.preventDefault();
                e.stopPropagation();
                setOver(true);
            }}
            onDragLeave={(e) => e.currentTarget === e.target && setOver(false)}
            onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setOver(false);
                void filesFromDrop(e.dataTransfer).then(onFiles);
            }}
        >
            <span className={'nx-dropzone-ico'}>
                <Fa icon={over ? 'arrow-down' : 'cloud-arrow-up'} />
            </span>
            <strong>{over ? 'Let go to upload' : 'Drop files or folders here'}</strong>
            <small>
                They go to <code>{dir}</code>. Very large files: SFTP is faster.
            </small>
            <div className={'nx-dropzone-btns'}>
                <button type={'button'} className={'esp-btn is-primary'} onClick={() => fileRef.current?.click()}>
                    <Fa icon={'file-arrow-up'} /> <span>Choose files</span>
                </button>
                <button type={'button'} className={'esp-btn'} onClick={() => folderRef.current?.click()}>
                    <Fa icon={'folder-open'} /> <span>Choose a folder</span>
                </button>
            </div>
            <input
                ref={fileRef}
                type={'file'}
                multiple
                hidden
                onChange={(e) => {
                    if (e.target.files) onFiles(filesFromInput(e.target.files));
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
                    if (e.target.files) onFiles(filesFromInput(e.target.files));
                    e.target.value = '';
                }}
            />
        </div>
    );
}
