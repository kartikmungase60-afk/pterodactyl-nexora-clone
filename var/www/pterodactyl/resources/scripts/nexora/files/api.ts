/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:4c6aea19da
 */
import { request } from '@/nexora/dashboard/api';

/* Server files through the panel's client API (/api/client/servers/<id>/files/...). */

export interface FileItem {
    name: string;
    mode: string;
    size: number;
    is_file: boolean;
    is_symlink: boolean;
    mimetype: string;
    modified_at: string;
}

/** Hidden folder of the Recycle Bin addon (server root). */
export const TRASH_FOLDER = '.nexora-trash';

const base = (id: string) => `/api/client/servers/${id}/files`;
const q = (v: string) => encodeURIComponent(v);

export const join = (dir: string, name: string) => (dir.replace(/\/+$/, '') + '/' + name).replace(/\/+/g, '/');

export const encodePath = (path: string) =>
    path
        .split('/')
        .map((s) => encodeURIComponent(s))
        .join('/');

export const hashToDir = (hash: string): string => {
    let path = hash.replace(/^#/, '');
    try {
        path = decodeURIComponent(path);
    } catch {
        // keep as is
    }
    const parts = path.split('/').filter((p) => p && p !== '.' && p !== '..');
    return parts.length ? '/' + parts.join('/') : '/';
};

export async function listFiles(id: string, dir: string): Promise<FileItem[]> {
    const r = await request<{ data: { attributes: FileItem }[] }>('GET', `${base(id)}/list?directory=${q(dir)}`);
    const all = (r.data ?? []).map((d) => d.attributes);
    // The Recycle Bin addon keeps deleted files in a hidden folder in the server root: it is not shown here.
    return dir === '/' || dir === '' ? all.filter((f) => f.name !== TRASH_FOLDER) : all;
}

export const createFolder = (id: string, root: string, name: string) => request('POST', `${base(id)}/create-folder`, { root, name });
export const renameFile = (id: string, root: string, from: string, to: string) => request('PUT', `${base(id)}/rename`, { root, files: [{ from, to }] });
export const deleteFiles = (id: string, root: string, files: string[]) => request('POST', `${base(id)}/delete`, { root, files });
export const compressFiles = (id: string, root: string, files: string[]) => request<{ attributes?: FileItem }>('POST', `${base(id)}/compress`, { root, files });
export const decompressFile = (id: string, root: string, file: string) => request('POST', `${base(id)}/decompress`, { root, file });

export async function downloadUrl(id: string, file: string): Promise<string> {
    const r = await request<{ attributes: { url: string } }>('GET', `${base(id)}/download?file=${q(file)}`);
    return r.attributes.url;
}

/** Uploads one file into dir; progress is 0..1. */
export async function uploadFile(id: string, dir: string, file: File, progress: (p: number) => void): Promise<void> {
    const r = await request<{ attributes: { url: string } }>('GET', `${base(id)}/upload`);
    const url = r.attributes.url + (r.attributes.url.includes('?') ? '&' : '?') + 'directory=' + q(dir);
    await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', url);
        xhr.upload.onprogress = (e) => e.lengthComputable && progress(e.loaded / e.total);
        xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Upload of ${file.name} failed (${xhr.status}).`)));
        xhr.onerror = () => reject(new Error(`Upload of ${file.name} failed.`));
        const form = new FormData();
        form.append('files', file);
        xhr.send(form);
    });
}

const ARCHIVES = [
    'application/vnd.rar', 'application/x-rar-compressed', 'application/x-tar', 'application/x-br', 'application/x-bzip2',
    'application/gzip', 'application/x-gzip', 'application/x-lzip', 'application/x-sz', 'application/x-xz',
    'application/zstd', 'application/zip', 'application/x-7z-compressed',
];

export const isArchive = (f: FileItem) => f.is_file && (ARCHIVES.includes(f.mimetype) || /\.(zip|tar|tgz|gz|xz|bz2|7z|rar|zst)$/i.test(f.name));

/** Same rule as the panel: text-like files open in the editor. */
export const isEditable = (f: FileItem) =>
    f.is_file && !isArchive(f) && !/^(application\/jar|application\/octet-stream|inode\/directory)$/.test(f.mimetype) && !/^image\/(?!svg\+xml)/.test(f.mimetype);

export interface Look {
    icon: string;
    brand?: boolean;
    color: string;
    label: string;
}

const FOLDERS: Record<string, string> = {
    plugins: 'puzzle-piece', mods: 'cubes', config: 'gear', configs: 'gear', logs: 'file-lines', cache: 'clock-rotate-left',
    resources: 'box-open', world: 'earth-americas', world_nether: 'fire', world_the_end: 'moon', backups: 'box-archive',
    libraries: 'book', txdata: 'gauge-high', node_modules: 'cubes', src: 'code', public: 'globe', scripts: 'terminal',
};

const EXT: [RegExp, Look][] = [
    [/\.(jar)$/i, { icon: 'java', brand: true, color: '#f87171', label: 'Java archive' }],
    [/\.(ya?ml)$/i, { icon: 'file-lines', color: '#a78bfa', label: 'YAML' }],
    [/\.(json|json5)$/i, { icon: 'file-code', color: '#fbbf24', label: 'JSON' }],
    [/\.(properties|cfg|conf|ini|toml|env)$|^\.env/i, { icon: 'sliders', color: '#60a5fa', label: 'Config' }],
    [/\.(log|txt|out)$/i, { icon: 'file-lines', color: '#94a3b8', label: 'Text' }],
    [/\.(zip|tar|tgz|gz|xz|bz2|7z|rar|zst)$/i, { icon: 'file-zipper', color: '#f472b6', label: 'Archive' }],
    [/\.(png|jpe?g|gif|webp|bmp|ico|svg)$/i, { icon: 'file-image', color: '#34d399', label: 'Image' }],
    [/\.(m?js|cjs|ts|tsx|jsx)$/i, { icon: 'js', brand: true, color: '#facc15', label: 'JavaScript' }],
    [/\.(lua)$/i, { icon: 'moon', color: '#818cf8', label: 'Lua' }],
    [/\.(py)$/i, { icon: 'python', brand: true, color: '#60a5fa', label: 'Python' }],
    [/\.(sh|bash|bat|cmd|ps1)$/i, { icon: 'terminal', color: '#4ade80', label: 'Script' }],
    [/\.(sql|db|sqlite|mv\.db)$/i, { icon: 'database', color: '#2dd4bf', label: 'Database' }],
    [/\.(html?|css|scss|php|vue|xml)$/i, { icon: 'file-code', color: '#fb923c', label: 'Code' }],
    [/\.(md)$/i, { icon: 'markdown', brand: true, color: '#cbd5e1', label: 'Markdown' }],
    [/\.(mca|dat|nbt|mcmeta|schem|schematic)$/i, { icon: 'cube', color: '#84cc16', label: 'World data' }],
    [/\.(exe|dll|so)$/i, { icon: 'gears', color: '#94a3b8', label: 'Binary' }],
];

export function lookOf(f: FileItem): Look {
    if (!f.is_file) {
        const special = FOLDERS[f.name.toLowerCase()];
        return { icon: special ?? 'folder', color: '#f5b942', label: 'Folder' };
    }
    for (const [re, look] of EXT) if (re.test(f.name)) return look;
    return { icon: 'file', color: '#94a3b8', label: 'File' };
}

export function size(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    const u = ['KB', 'MB', 'GB', 'TB'];
    let v = bytes / 1024;
    let i = 0;
    while (v >= 1024 && i < u.length - 1) {
        v /= 1024;
        i++;
    }
    return `${v < 10 ? v.toFixed(1) : Math.round(v)} ${u[i]}`;
}

export function ago(iso: string): string {
    const t = new Date(iso).getTime();
    if (!t) return '';
    const s = Math.max(0, (Date.now() - t) / 1000);
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.floor(s / 60)} min ago`;
    if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
    if (s < 86400 * 30) return `${Math.floor(s / 86400)} d ago`;
    return new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}
