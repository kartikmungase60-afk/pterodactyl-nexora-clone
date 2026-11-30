/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:24860f86e4
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useLocation, useNavigate } from '@tanstack/react-router';
import Fa from '@/nexora/Fa';
import type { FileItem } from '@/nexora/files/api';
import { encodePath, hashToDir, isEditable, join, listFiles, lookOf } from '@/nexora/files/api';

/*
 * File explorer next to the panel's code editor (/server/<id>/files/edit and /files/new).
 * A VS Code like tree: folders open in place (loaded on demand), a click on a file opens it in the editor.
 * Ctrl+B (or the button) shows / hides it; the choice is remembered.
 */

const KEY = 'nexora.editorTree';
const sortItems = (a: FileItem, b: FileItem) => (a.is_file === b.is_file ? a.name.localeCompare(b.name, undefined, { numeric: true }) : a.is_file ? 1 : -1);
const parent = (p: string) => p.replace(/\/[^/]*$/, '') || '/';

/** "/a/b/c.txt" -> ["/", "/a", "/a/b"] */
function ancestors(file: string): string[] {
    const out = ['/'];
    let cur = '';
    file.split('/').filter(Boolean).slice(0, -1).forEach((s) => out.push((cur += '/' + s)));
    return out;
}

export default function EditorTree({ id, children }: { id: string; children: ReactNode }) {
    const navigate = useNavigate();
    // 1.8.42: explorer and editor fill the window below the top bar exactly: no page scroll around the editor.
    const splitRef = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        const el = splitRef.current;
        if (!el) return;
        const fit = () => {
            if (window.matchMedia('(max-width: 900px)').matches) {
                el.style.removeProperty('--nx-ed-h');
                return;
            }
            const root = document.scrollingElement ?? document.documentElement;
            const top = el.getBoundingClientRect().top + root.scrollTop;
            let h = Math.max(420, Math.round(window.innerHeight - Math.max(0, top) - 16));
            el.style.setProperty('--nx-ed-h', `${h}px`);
            // Paddings below the page (footer, frame) would still make the page scroll: take them off too.
            const over = root.scrollHeight - window.innerHeight;
            if (over > 0 && h - over >= 420) {
                h -= over;
                el.style.setProperty('--nx-ed-h', `${h}px`);
            }
            if (root.scrollTop > 0 && root.scrollHeight <= window.innerHeight + 1) root.scrollTop = 0;
        };
        fit();
        const late = window.setTimeout(fit, 300); // banners above the page may appear a moment later
        window.addEventListener('resize', fit);
        return () => {
            window.clearTimeout(late);
            window.removeEventListener('resize', fit);
        };
    }, []);
    const hash = useLocation().hash;
    const isNew = useLocation().pathname.endsWith('/files/new');
    // On /files/new the hash is the target directory, on /files/edit it is the open file.
    const current = hashToDir(hash ?? '');
    const activeDir = isNew ? current : parent(current);

    const [open, setOpen] = useState(() => {
        try {
            const saved = localStorage.getItem(KEY);
            return saved ? saved !== '0' : window.innerWidth >= 900;
        } catch {
            return window.innerWidth >= 900;
        }
    });
    const [tree, setTree] = useState<Record<string, FileItem[]>>({});
    const [expanded, setExpanded] = useState<Set<string>>(new Set(['/']));
    const [loading, setLoading] = useState<Set<string>>(new Set());
    const [error, setError] = useState('');
    const [filter, setFilter] = useState('');
    const loaded = useRef<Set<string>>(new Set());

    const load = useCallback(
        async (dir: string, force = false) => {
            if (!force && loaded.current.has(dir)) return;
            loaded.current.add(dir);
            setLoading((s) => new Set(s).add(dir));
            try {
                const items = await listFiles(id, dir);
                setTree((t) => ({ ...t, [dir]: items.sort(sortItems) }));
                setError('');
            } catch (e) {
                loaded.current.delete(dir);
                setError(e instanceof Error ? e.message : 'Could not load the folder.');
            } finally {
                setLoading((s) => {
                    const n = new Set(s);
                    n.delete(dir);
                    return n;
                });
            }
        },
        [id],
    );

    // Server changed: start over.
    useEffect(() => {
        loaded.current = new Set();
        setTree({});
        setExpanded(new Set(['/']));
    }, [id]);

    // Open every folder on the way to the current file, so it is always visible.
    useEffect(() => {
        const dirs = ancestors(isNew ? join(current, 'x') : current);
        setExpanded((s) => new Set([...s, ...dirs]));
        dirs.forEach((d) => void load(d));
    }, [current, isNew, load]);

    useEffect(() => {
        try {
            localStorage.setItem(KEY, open ? '1' : '0');
        } catch {
            // private mode
        }
    }, [open]);

    useEffect(() => {
        const key = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'b') {
                e.preventDefault();
                setOpen((o) => !o);
            }
        };
        window.addEventListener('keydown', key);
        return () => window.removeEventListener('keydown', key);
    }, []);

    const toggle = (dir: string) => {
        const opening = !expanded.has(dir);
        setExpanded((s) => {
            const n = new Set(s);
            if (opening) n.add(dir);
            else n.delete(dir);
            return n;
        });
        // Loading is a side effect: kept out of the state updater (React may run that twice).
        if (opening) void load(dir);
    };

    const openFile = (path: string) => navigate({ to: `/server/${id}/files/edit` as never, hash: encodePath(path) } as never);
    const refresh = () => {
        loaded.current = new Set();
        expanded.forEach((d) => void load(d, true));
    };
    const collapse = () => setExpanded(new Set(['/', ...ancestors(isNew ? join(current, 'x') : current)]));

    const q = filter.trim().toLowerCase();

    const rows = useMemo(() => {
        const out: { item: FileItem; path: string; depth: number }[] = [];
        // Does this folder (already loaded) contain a match somewhere below it?
        const hasMatch = (dir: string): boolean =>
            (tree[dir] ?? []).some((i) => (i.is_file ? i.name.toLowerCase().includes(q) : hasMatch(join(dir, i.name))));
        const walk = (dir: string, depth: number) => {
            (tree[dir] ?? []).forEach((item) => {
                const path = join(dir, item.name);
                if (item.is_file) {
                    if (!q || item.name.toLowerCase().includes(q)) out.push({ item, path, depth });
                    return;
                }
                if (q && !hasMatch(path)) return;
                out.push({ item, path, depth });
                if (q || expanded.has(path)) walk(path, depth + 1);
            });
        };
        walk('/', 0);
        return out;
    }, [tree, expanded, q]);

    const list = (
        <aside className={'nx-tree'} aria-label={'File explorer'}>
            <header className={'nx-tree-head'}>
                <span className={'nx-tree-title'}>
                    <Fa icon={'folder-tree'} /> Explorer
                </span>
                <span className={'nx-tree-actions'}>
                    <button type={'button'} onClick={refresh} title={'Refresh'}>
                        <Fa icon={'rotate'} />
                    </button>
                    <button type={'button'} onClick={collapse} title={'Collapse folders'}>
                        <Fa icon={'minus'} />
                    </button>
                    <button type={'button'} onClick={() => navigate({ to: `/server/${id}/files` as never, hash: encodePath(activeDir) } as never)} title={'Back to Files'}>
                        <Fa icon={'arrow-up-right-from-square'} />
                    </button>
                    <button type={'button'} onClick={() => setOpen(false)} title={'Hide (Ctrl+B)'}>
                        <Fa icon={'angles-left'} />
                    </button>
                </span>
            </header>
            <input className={'nx-tree-search'} value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={'Filter files…'} spellCheck={false} />
            <div className={'nx-tree-list'} role={'tree'}>
                {error && <div className={'nx-tree-error'}>{error}</div>}
                {!rows.length && !loading.size && !error && <div className={'nx-tree-empty'}>{q ? 'No match in opened folders.' : 'Empty.'}</div>}
                {rows.map(({ item, path, depth }) => {
                    const look = lookOf(item);
                    const isDir = !item.is_file;
                    const isOpen = isDir && (expanded.has(path) || Boolean(q));
                    const active = item.is_file ? path === current && !isNew : false;
                    const editable = item.is_file ? isEditable(item) : true;
                    return (
                        <button
                            key={path}
                            type={'button'}
                            role={'treeitem'}
                            aria-expanded={isDir ? isOpen : undefined}
                            disabled={!editable}
                            title={path}
                            className={'nx-tree-row' + (active ? ' is-active' : '') + (isDir && path === activeDir ? ' is-here' : '')}
                            style={{ paddingLeft: 8 + depth * 14 }}
                            onClick={() => (isDir ? toggle(path) : openFile(path))}
                        >
                            <span className={'nx-tree-caret'}>
                                {isDir && <Fa icon={loading.has(path) ? 'spinner' : isOpen ? 'chevron-down' : 'chevron-right'} className={loading.has(path) ? 'fa-spin' : ''} />}
                            </span>
                            <span className={'nx-tree-ico'}>
                                <Fa icon={isDir && isOpen ? 'folder-open' : look.icon} brand={look.brand} style={{ color: look.color }} />
                            </span>
                            <span className={'nx-tree-name'}>{item.name}</span>
                        </button>
                    );
                })}
            </div>
        </aside>
    );

    return (
        <div className={'nx-editor-split'} ref={splitRef}>
            {open ? (
                list
            ) : (
                <button type={'button'} className={'nx-tree-reopen'} onClick={() => setOpen(true)} title={'Show explorer (Ctrl+B)'}>
                    <Fa icon={'folder-tree'} />
                </button>
            )}
            <div className={'nx-editor-main'}>{children}</div>
        </div>
    );
}
