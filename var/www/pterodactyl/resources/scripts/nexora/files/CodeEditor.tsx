/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. See LICENSE.txt.
 */
/**
 * 1.8.40 Nexora Code: the file editor on /server/<id>/files/edit and /files/new.
 *
 * A small IDE in the style of the theme: tabs (one editor state per file, undo history kept while switching),
 * syntax colours, live error checking with red underlines, red line numbers and a Problems list, search & replace,
 * JSON formatting, word wrap, a status bar (line, column, selection, language, line endings) and Ctrl+S.
 * Unsaved changes survive a reload of the page (kept in this browser tab) and closing a changed tab asks first.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from '@tanstack/react-router';
import { toast } from 'sonner';
import { basicSetup } from 'codemirror';
import { indentWithTab } from '@codemirror/commands';
import { Compartment, EditorState, Prec, RangeSetBuilder, Text } from '@codemirror/state';
import type { Extension } from '@codemirror/state';
import { HighlightStyle, indentUnit, syntaxHighlighting } from '@codemirror/language';
import { Decoration, EditorView, ViewPlugin, keymap } from '@codemirror/view';
import type { DecorationSet } from '@codemirror/view';
import type { ViewUpdate } from '@codemirror/view';
import { forEachDiagnostic, lintGutter, linter } from '@codemirror/lint';
import type { Diagnostic } from '@codemirror/lint';
import { openSearchPanel, search } from '@codemirror/search';
import { tags } from '@lezer/highlight';
import Fa from '@/nexora/Fa';
import { xsrfToken, can } from '@/nexora/dashboard/api';
import { useServerDetails } from '@/nexora/useServer';
import { askConfirm } from '@/nexora/dialog';
import { getNexoraConfig } from '@/nexora/config';
import { encodePath, hashToDir, join, lookOf } from '@/nexora/files/api';
import type { FileItem } from '@/nexora/files/api';
import { ALL_LANGS, diagnose, formatJson, langById, langOf } from '@/nexora/files/codeLint';
import type { Lang } from '@/nexora/files/codeLint';

/* ---------------------------------------------------------------- server */

const fileApi = (id: string, action: 'contents' | 'write', path: string) =>
    `/api/client/servers/${encodeURIComponent(id)}/files/${action}?file=${encodeURIComponent(path)}`;

async function readError(r: Response): Promise<string> {
    const data = await r.json().catch(() => null);
    return data?.errors?.[0]?.detail || data?.message || `Request failed (${r.status})`;
}

async function loadFile(id: string, path: string): Promise<string> {
    const r = await fetch(fileApi(id, 'contents', path), { credentials: 'same-origin', headers: { Accept: 'text/plain, application/json', 'X-Requested-With': 'XMLHttpRequest' } });
    if (!r.ok) throw new Error(r.status === 400 || r.status === 413 ? 'This file is too large or not a text file.' : await readError(r));
    return r.text();
}

async function saveFile(id: string, path: string, text: string): Promise<void> {
    const r = await fetch(fileApi(id, 'write', path), {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'text/plain', Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-XSRF-TOKEN': xsrfToken() },
        body: text,
    });
    if (!r.ok) throw new Error(await readError(r));
}

/* ---------------------------------------------------------------- look */

const ideTheme = EditorView.theme({
    '&': { height: '100%', backgroundColor: 'var(--nxc-bg)', color: 'var(--nxc-fg)', fontSize: 'var(--nxc-font, 13px)' },
    '&.cm-focused': { outline: 'none' },
    '.cm-scroller': { fontFamily: 'var(--nxc-mono)', lineHeight: '1.62' },
    '.cm-content': { caretColor: 'var(--primary)', padding: '10px 0 40vh' },
    '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--primary)', borderLeftWidth: '2px' },
    '.cm-gutters': { backgroundColor: 'var(--nxc-bg)', color: 'var(--nxc-gutter)', border: 'none', paddingLeft: '6px' },
    '.cm-lineNumbers .cm-gutterElement': { padding: '0 12px 0 8px', minWidth: '34px' },
    '.cm-activeLine': { backgroundColor: 'var(--nxc-line)' },
    '.cm-activeLineGutter': { backgroundColor: 'transparent', color: 'var(--nxc-fg)' },
    '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, ::selection': { backgroundColor: 'var(--nxc-sel) !important' },
    '.cm-selectionMatch': { backgroundColor: 'var(--nxc-match)' },
    '.cm-matchingBracket, &.cm-focused .cm-matchingBracket': { backgroundColor: 'var(--nxc-match)', outline: '1px solid var(--nxc-gutter)' },
    '.cm-nonmatchingBracket, &.cm-focused .cm-nonmatchingBracket': { backgroundColor: 'color-mix(in oklab, var(--nx-bad) 30%, transparent)', color: 'var(--nxc-fg)' },
    '.cm-foldGutter .cm-gutterElement': { color: 'var(--nxc-gutter)', padding: '0 4px' },
    '.cm-foldPlaceholder': { backgroundColor: 'var(--nxc-match)', border: 'none', color: 'var(--nxc-fg)', padding: '0 6px', borderRadius: '4px' },
    '.cm-tooltip': { backgroundColor: 'var(--popover, var(--card))', color: 'var(--foreground)', border: '1px solid var(--nx-line)', borderRadius: '8px', overflow: 'hidden' },
    '.cm-tooltip-autocomplete > ul > li[aria-selected]': { backgroundColor: 'color-mix(in oklab, var(--primary) 22%, transparent)', color: 'var(--foreground)' },
    '.cm-tooltip-lint': { padding: '0' },
    '.cm-diagnostic': { padding: '7px 12px', borderLeft: '3px solid', fontFamily: 'var(--nxc-ui)', fontSize: '12.5px' },
    '.cm-diagnostic-error': { borderLeftColor: 'var(--nx-bad)' },
    '.cm-diagnostic-warning': { borderLeftColor: 'var(--nx-warn)' },
    '.cm-lintRange-error': { backgroundImage: 'none', textDecoration: 'underline wavy var(--nx-bad)', textDecorationThickness: '1.5px', textUnderlineOffset: '3px', backgroundColor: 'color-mix(in oklab, var(--nx-bad) 14%, transparent)' },
    '.cm-lintRange-warning': { backgroundImage: 'none', textDecoration: 'underline wavy var(--nx-warn)', textDecorationThickness: '1.5px', textUnderlineOffset: '3px' },
    '.cm-gutter-lint': { width: '14px' },
    '.cm-gutter-lint .cm-gutterElement': { padding: '0' },
    '.cm-lint-marker': { width: '8px', height: '8px', margin: '7px 3px', borderRadius: '50%', content: 'none' },
    '.cm-lint-marker-error': { backgroundColor: 'var(--nx-bad)' },
    '.cm-lint-marker-warning': { backgroundColor: 'var(--nx-warn)' },
    '.cm-panels': { backgroundColor: 'var(--nxc-panel)', color: 'var(--nxc-fg)', borderColor: 'var(--nx-line)' },
    '.cm-panels.cm-panels-top': { borderBottom: '1px solid var(--nx-line)' },
    '.cm-search': { padding: '8px 10px', fontFamily: 'var(--nxc-ui)', fontSize: '12.5px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' },
    '.cm-search input, .cm-search button': { font: 'inherit', borderRadius: '6px' },
    '.cm-textfield': { backgroundColor: 'var(--nxc-bg)', border: '1px solid var(--nx-line)', color: 'var(--nxc-fg)', padding: '4px 8px' },
    '.cm-button': { backgroundImage: 'none', backgroundColor: 'transparent', border: '1px solid var(--nx-line)', color: 'var(--nxc-fg)', padding: '4px 10px' },
    '.cm-searchMatch': { backgroundColor: 'color-mix(in oklab, var(--nx-warn) 28%, transparent)', outline: '1px solid color-mix(in oklab, var(--nx-warn) 55%, transparent)' },
    '.cm-searchMatch-selected': { backgroundColor: 'color-mix(in oklab, var(--primary) 40%, transparent)' },
});

const ideHighlight = HighlightStyle.define([
    { tag: [tags.keyword, tags.controlKeyword, tags.moduleKeyword, tags.operatorKeyword, tags.definitionKeyword, tags.modifier], color: 'var(--nxc-kw)' },
    { tag: [tags.string, tags.special(tags.string), tags.regexp, tags.character], color: 'var(--nxc-str)' },
    { tag: [tags.number, tags.bool, tags.null, tags.atom], color: 'var(--nxc-num)' },
    { tag: [tags.comment, tags.lineComment, tags.blockComment, tags.docComment, tags.meta], color: 'var(--nxc-com)', fontStyle: 'italic' },
    { tag: [tags.function(tags.variableName), tags.function(tags.propertyName), tags.macroName], color: 'var(--nxc-fn)' },
    { tag: [tags.propertyName, tags.attributeName, tags.definition(tags.propertyName)], color: 'var(--nxc-prop)' },
    { tag: [tags.typeName, tags.className, tags.namespace, tags.tagName, tags.standard(tags.tagName)], color: 'var(--nxc-type)' },
    { tag: [tags.variableName, tags.labelName], color: 'var(--nxc-fg)' },
    // Keys of .properties / .ini files come in as definitions: same colour as YAML and JSON keys, not red.
    { tag: tags.definition(tags.variableName), color: 'var(--nxc-prop)' },
    { tag: [tags.self, tags.special(tags.variableName)], color: 'var(--nxc-var)' },
    { tag: [tags.operator, tags.punctuation, tags.bracket, tags.separator], color: 'var(--nxc-punct)' },
    { tag: [tags.heading], color: 'var(--nxc-kw)', fontWeight: '700' },
    { tag: [tags.link, tags.url], color: 'var(--nxc-str)', textDecoration: 'underline' },
    { tag: [tags.emphasis], fontStyle: 'italic' },
    { tag: [tags.strong], fontWeight: '700' },
    { tag: [tags.invalid], color: 'var(--nx-bad)' },
]);

/** Lines with an error get a red background (warnings an amber one), like a real IDE. */
const errorLines = ViewPlugin.fromClass(
    class {
        decorations: DecorationSet;
        constructor(view: EditorView) {
            this.decorations = this.build(view.state);
        }
        update(u: { state: EditorState; startState: EditorState; docChanged: boolean; transactions: readonly unknown[] }) {
            if (u.docChanged || u.transactions.length) this.decorations = this.build(u.state);
        }
        build(state: EditorState): DecorationSet {
            const lines = new Map<number, 'error' | 'warning'>();
            forEachDiagnostic(state, (d, from) => {
                const n = state.doc.lineAt(Math.min(from, state.doc.length)).from;
                if (d.severity === 'error') lines.set(n, 'error');
                else if (d.severity === 'warning' && !lines.has(n)) lines.set(n, 'warning');
            });
            const b = new RangeSetBuilder<Decoration>();
            [...lines.entries()].sort((a, c) => a[0] - c[0]).forEach(([pos, sev]) => b.add(pos, pos, Decoration.line({ class: sev === 'error' ? 'nxc-errline' : 'nxc-warnline' })));
            return b.finish();
        }
    },
    { decorations: (v) => v.decorations },
);

/* ---------------------------------------------------------------- tabs */

interface Doc {
    path: string;
    lang: Lang;
    state: EditorState | null;
    saved: Text;
    crlf: boolean;
    loading: boolean;
    error: string;
}

interface Problem {
    from: number;
    line: number;
    col: number;
    severity: Diagnostic['severity'];
    message: string;
}

const NEW = '\u0000new';
const name = (p: string) => p.split('/').pop() || p;
const tabsKey = (id: string) => `nexora.ide.tabs.${id}`;
const draftKey = (id: string, path: string) => `nexora.ide.draft.${id}.${path}`;
const store = {
    get<T>(k: string, d: T): T {
        try {
            const v = sessionStorage.getItem(k);
            return v ? (JSON.parse(v) as T) : d;
        } catch {
            return d;
        }
    },
    set(k: string, v: unknown) {
        try {
            if (v === null) sessionStorage.removeItem(k);
            else sessionStorage.setItem(k, JSON.stringify(v));
        } catch {
            // full or private mode: drafts are a convenience
        }
    },
};

function fingerprint(t: string): string {
    let h = 5381;
    for (let i = 0; i < t.length; i += Math.max(1, Math.floor(t.length / 4000))) h = ((h << 5) + h + t.charCodeAt(i)) | 0;
    return `${t.length}:${h}`;
}

const prefs = {
    wrap: () => store.get('nexora.ide.wrap', false),
};

/* ---------------------------------------------------------------- component */

export default function CodeEditor({ id }: { id: string }) {
    const navigate = useNavigate();
    const location = useLocation();
    const isNew = location.pathname.endsWith('/files/new');
    const target = hashToDir(location.hash ?? '');
    const { data: server } = useServerDetails(id);
    const p = server?.permissions;
    const canWrite = isNew ? can(p, 'file.create') : can(p, 'file.update');
    const font = getNexoraConfig().pages?.ide?.font ?? 13;

    const host = useRef<HTMLDivElement>(null);
    const view = useRef<EditorView | null>(null);
    const docs = useRef(new Map<string, Doc>());
    const comp = useRef({ lang: new Compartment(), lint: new Compartment(), wrap: new Compartment(), ro: new Compartment() });
    const [tabs, setTabs] = useState<string[]>(() => store.get<string[]>(tabsKey(id), []).filter((t) => t !== NEW).slice(0, 12));
    const [active, setActive] = useState<string>('');
    const [, bump] = useState(0);
    const rerender = useCallback(() => bump((n) => n + 1), []);
    const [cursor, setCursor] = useState({ line: 1, col: 1, sel: 0 });
    const [problems, setProblems] = useState<Problem[]>([]);
    const [showProblems, setShowProblems] = useState(false);
    const [wrap, setWrap] = useState(prefs.wrap);
    const [saving, setSaving] = useState(false);
    const [newName, setNewName] = useState('');
    const newDir = isNew ? target : '';
    const activeRef = useRef('');
    activeRef.current = active;
    const writeRef = useRef(canWrite);
    writeRef.current = canWrite;

    const dirty = (d?: Doc) => Boolean(d?.state && !d.state.doc.eq(d.saved));

    /** Editor extensions of one file. */
    const extensionsFor = useCallback(
        (doc: Doc): Extension[] => {
            const c = comp.current;
            return [
                basicSetup,
                // Search and replace opens above the code, under the path bar.
                search({ top: true }),
                keymap.of([indentWithTab]),
                Prec.highest(
                    keymap.of([
                        { key: 'Mod-s', preventDefault: true, run: () => (void saveRef.current(), true) },
                        { key: 'Shift-Alt-f', preventDefault: true, run: () => (formatRef.current(), true) },
                    ]),
                ),
                indentUnit.of(doc.lang.id === 'yaml' || doc.lang.id === 'json' ? '  ' : '    '),
                EditorState.tabSize.of(4),
                ideTheme,
                syntaxHighlighting(ideHighlight),
                lintGutter(),
                errorLines,
                c.lang.of(doc.lang.ext() ?? []),
                c.lint.of(linter((v) => diagnose(v, doc.lang, doc.path === NEW ? newName : doc.path), { delay: 300 })),
                c.wrap.of(prefs.wrap() ? EditorView.lineWrapping : []),
                c.ro.of(EditorState.readOnly.of(!writeRef.current)),
                EditorView.updateListener.of((u: ViewUpdate) => onUpdateRef.current(u)),
            ];
        },
        [],
    );

    /** Problems and cursor of the shown file. */
    const sync = useCallback((state: EditorState) => {
        const list: Problem[] = [];
        forEachDiagnostic(state, (d, from) => {
            const line = state.doc.lineAt(from);
            list.push({ from, line: line.number, col: from - line.from + 1, severity: d.severity, message: d.message });
        });
        setProblems(list);
        const sel = state.selection.main;
        const line = state.doc.lineAt(sel.head);
        setCursor({ line: line.number, col: sel.head - line.from + 1, sel: Math.abs(sel.to - sel.from) });
    }, []);

    const onUpdateRef = useRef<(u: ViewUpdate) => void>(() => undefined);
    onUpdateRef.current = (u: ViewUpdate) => {
        const d = docs.current.get(activeRef.current);
        if (!d) return;
        const wasDirty = dirty(d);
        d.state = u.state;
        if (u.docChanged || u.selectionSet || u.transactions.length) sync(u.state);
        if (u.docChanged) {
            const now = dirty(d);
            if (now !== wasDirty) rerender();
            if (d.path !== NEW) draftLater(d);
        }
    };

    // Unsaved text is kept in this browser tab, so a reload or a misclick does not lose it.
    const draftTimer = useRef<number | undefined>(undefined);
    const draftLater = (d: Doc) => {
        window.clearTimeout(draftTimer.current);
        draftTimer.current = window.setTimeout(() => {
            if (!d.state) return;
            store.set(draftKey(id, d.path), dirty(d) ? { base: fingerprint(d.saved.toString()), text: d.state.doc.toString() } : null);
        }, 600);
    };

    /** Shows a document in the editor. */
    const show = useCallback(
        (key: string) => {
            const v = view.current;
            const d = docs.current.get(key);
            if (!v || !d) return;
            if (d.state) {
                v.setState(d.state);
                // Settings changed while the file was in the background.
                v.dispatch({
                    effects: [comp.current.wrap.reconfigure(prefs.wrap() ? EditorView.lineWrapping : []), comp.current.ro.reconfigure(EditorState.readOnly.of(!writeRef.current))],
                });
                d.state = v.state;
                sync(v.state);
                window.requestAnimationFrame(() => v.contentDOM.focus({ preventScroll: true }));
            } else {
                v.setState(EditorState.create({ doc: '', extensions: [EditorState.readOnly.of(true), ideTheme] }));
                setProblems([]);
            }
        },
        [sync],
    );

    /** Opens (loads) a file into a tab. */
    const open = useCallback(
        async (path: string) => {
            let d = docs.current.get(path);
            setActive(path);
            activeRef.current = path;
            if (!d) {
                d = { path, lang: langOf(path), state: null, saved: Text.empty, crlf: false, loading: true, error: '' };
                docs.current.set(path, d);
                setTabs((t) => (t.includes(path) ? t : [...t, path].slice(-12)));
                rerender();
                try {
                    const raw = await loadFile(id, path);
                    const crlf = raw.includes('\r\n');
                    const text = raw.replace(/\r\n?/g, '\n');
                    d.saved = Text.of(text.split('\n'));
                    d.crlf = crlf;
                    let start = text;
                    const draft = store.get<{ base: string; text: string } | null>(draftKey(id, path), null);
                    if (draft && draft.base === fingerprint(text) && draft.text !== text) {
                        start = draft.text;
                        toast.info(`Unsaved changes of ${name(path)} restored.`);
                    } else if (draft) store.set(draftKey(id, path), null);
                    d.state = EditorState.create({ doc: start, extensions: extensionsFor(d) });
                } catch (e) {
                    d.error = e instanceof Error ? e.message : 'The file could not be opened.';
                } finally {
                    d.loading = false;
                }
                rerender();
            }
            if (activeRef.current === path) show(path);
        },
        [id, extensionsFor, rerender, show],
    );

    // The editor view, once.
    useEffect(() => {
        if (!host.current) return;
        const v = new EditorView({ parent: host.current, state: EditorState.create({ doc: '', extensions: [ideTheme] }) });
        view.current = v;
        return () => {
            v.destroy();
            view.current = null;
        };
    }, []);

    // The address decides the file: /files/edit#/path opens it, /files/new#/dir starts a new file there.
    useEffect(() => {
        if (isNew) {
            if (!docs.current.has(NEW)) {
                const d: Doc = { path: NEW, lang: langOf(newName || 'untitled.txt'), state: null, saved: Text.empty, crlf: false, loading: false, error: '' };
                d.state = EditorState.create({ doc: '', extensions: extensionsFor(d) });
                docs.current.set(NEW, d);
            }
            setTabs((t) => (t.includes(NEW) ? t : [...t, NEW]));
            setActive(NEW);
            activeRef.current = NEW;
            show(NEW);
        } else if (target && target !== '/') {
            void open(target);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isNew, target]);

    // Permissions arrived (or changed): the shown file follows.
    useEffect(() => {
        if (activeRef.current) show(activeRef.current);
    }, [canWrite, show]);

    useEffect(() => store.set(tabsKey(id), tabs.filter((t) => t !== NEW)), [id, tabs]);

    // Ctrl+S / Cmd+S anywhere on the page (explorer, toolbar) saves instead of the browser's "Save page".
    useEffect(() => {
        const key = (e: KeyboardEvent) => {
            if (!(e.ctrlKey || e.metaKey) || e.altKey || e.key.toLowerCase() !== 's') return;
            if ((e.target as HTMLElement | null)?.closest?.('.cm-editor')) return; // the editor's own key map does it
            e.preventDefault();
            void saveRef.current();
        };
        window.addEventListener('keydown', key);
        return () => window.removeEventListener('keydown', key);
    }, []);

    // Leaving the page with unsaved changes.
    useEffect(() => {
        const warn = (e: BeforeUnloadEvent) => {
            if ([...docs.current.values()].some((d) => dirty(d))) {
                e.preventDefault();
                e.returnValue = '';
            }
        };
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, []);

    // A new file: the name decides the language.
    useEffect(() => {
        const d = docs.current.get(NEW);
        if (!d || !d.state) return;
        const lang = langOf(newName || 'untitled.txt');
        if (lang.id === d.lang.id) return;
        d.lang = lang;
        if (activeRef.current === NEW && view.current) {
            view.current.dispatch({ effects: [comp.current.lang.reconfigure(lang.ext() ?? []), comp.current.lint.reconfigure(linter((v) => diagnose(v, lang, newName), { delay: 300 }))] });
            d.state = view.current.state;
        }
        rerender();
    }, [newName, rerender]);

    /* ------------------------------------------------------------ actions */

    const errors = problems.filter((x) => x.severity === 'error').length;
    const warnings = problems.length - errors;
    const cur = docs.current.get(active);

    const save = async () => {
        const d = docs.current.get(activeRef.current);
        const v = view.current;
        if (!d || !d.state || !v || saving) return;
        if (!canWrite) { toast.error('You may not change files on this server.'); return; }
        let path = d.path;
        if (path === NEW) {
            const n = newName.trim();
            if (!n) { toast.error('Give the file a name first.'); return; }
            if (/(^|\/)\.\.(\/|$)|^\/|\\/.test(n)) { toast.error('Use a plain file name (folders like config/app.yml are fine, ".." is not).'); return; }
            path = join(newDir || '/', n);
        }
        const errs = problems.filter((x) => x.severity === 'error');
        if (errs.length) {
            const ok = await askConfirm({
                title: `Save with ${errs.length} error${errs.length === 1 ? '' : 's'}?`,
                text: `Line ${errs[0].line}: ${errs[0].message} A server often fails to start with a broken file.`,
                confirm: 'Save anyway',
                tone: 'warn',
            });
            if (!ok) return;
        }
        setSaving(true);
        try {
            const text = d.state.doc.toString();
            await saveFile(id, path, d.crlf ? text.replace(/\n/g, '\r\n') : text);
            d.saved = d.state.doc;
            store.set(draftKey(id, path), null);
            toast.success(`${name(path)} saved.`);
            if (d.path === NEW) {
                docs.current.delete(NEW);
                const saved: Doc = { ...d, path, lang: langOf(path), state: null, loading: false };
                saved.state = EditorState.create({ doc: text, selection: d.state.selection, extensions: extensionsFor(saved) });
                saved.saved = saved.state.doc;
                docs.current.set(path, saved);
                setTabs((t) => t.map((x) => (x === NEW ? path : x)).filter((x, i, a) => a.indexOf(x) === i));
                setNewName('');
                navigate({ to: `/server/${id}/files/edit` as never, hash: encodePath(path), replace: true } as never);
            }
            rerender();
        } catch (e) {
            toast.error(e instanceof Error ? e.message : 'The file could not be saved.');
        } finally {
            setSaving(false);
        }
    };
    const saveRef = useRef(save);
    saveRef.current = save;

    const format = () => {
        const d = docs.current.get(activeRef.current);
        const v = view.current;
        if (!d || !v) return;
        if (d.lang.id !== 'json') { toast.info('Formatting is available for JSON files.'); return; }
        try {
            const out = formatJson(v.state.doc.toString());
            v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: out } });
            toast.success('Formatted.');
        } catch (e) {
            toast.error(`Cannot format: ${e instanceof Error ? e.message : 'invalid JSON'}`);
        }
    };
    const formatRef = useRef(format);
    formatRef.current = format;

    const toggleWrap = () => {
        const next = !wrap;
        setWrap(next);
        store.set('nexora.ide.wrap', next);
        view.current?.dispatch({ effects: comp.current.wrap.reconfigure(next ? EditorView.lineWrapping : []) });
    };

    const setLang = (lid: string) => {
        const d = docs.current.get(activeRef.current);
        const v = view.current;
        if (!d || !v) return;
        d.lang = langById(lid);
        v.dispatch({ effects: [comp.current.lang.reconfigure(d.lang.ext() ?? []), comp.current.lint.reconfigure(linter((x) => diagnose(x, d.lang, d.path), { delay: 300 }))] });
        d.state = v.state;
        rerender();
    };

    const jump = (pr: Problem) => {
        const v = view.current;
        if (!v) return;
        v.dispatch({ selection: { anchor: pr.from }, effects: EditorView.scrollIntoView(pr.from, { y: 'center' }) });
        v.contentDOM.focus({ preventScroll: true });
    };

    const select = (path: string) => {
        if (path === activeRef.current) return;
        if (path === NEW) navigate({ to: `/server/${id}/files/new` as never, hash: encodePath(newDir || '/') } as never);
        else navigate({ to: `/server/${id}/files/edit` as never, hash: encodePath(path) } as never);
    };

    const close = async (path: string) => {
        const d = docs.current.get(path);
        if (d && dirty(d)) {
            const ok = await askConfirm({ title: `Close ${path === NEW ? 'the new file' : name(path)}?`, text: 'Your changes are not saved and will be lost.', confirm: 'Close without saving', tone: 'danger' });
            if (!ok) return;
        }
        docs.current.delete(path);
        if (path !== NEW) store.set(draftKey(id, path), null);
        const rest = tabs.filter((t) => t !== path);
        setTabs(rest);
        if (path === activeRef.current) {
            const next = rest[Math.max(0, tabs.indexOf(path) - 1)];
            if (next) select(next);
            else navigate({ to: `/server/${id}/files` as never, hash: encodePath(path === NEW ? newDir || '/' : path.replace(/\/[^/]*$/, '') || '/') } as never);
        }
    };

    const crumbs = useMemo(() => (active && active !== NEW ? active : join(newDir || '/', newName || 'untitled')).split('/').filter(Boolean), [active, newDir, newName]);
    const look = (path: string) => lookOf({ name: name(path), is_file: true } as FileItem);
    const openFolder = (dir: string) => navigate({ to: `/server/${id}/files` as never, hash: encodePath(dir) } as never);

    return (
        <div className={'nxc'} style={{ ['--nxc-font' as string]: `${font}px` }} data-wrap={wrap ? '' : undefined}>
            <div className={'nxc-tabs'} role={'tablist'}>
                {tabs.map((t) => {
                    const d = docs.current.get(t);
                    const lk = look(t === NEW ? newName || 'untitled.txt' : t);
                    const isOn = t === active;
                    return (
                        <div key={t} role={'tab'} aria-selected={isOn} className={'nxc-tab' + (isOn ? ' is-on' : '') + (dirty(d) ? ' is-dirty' : '')} title={t === NEW ? 'New file' : t}>
                            <button type={'button'} className={'nxc-tab-main'} onClick={() => select(t)}>
                                <Fa icon={lk.icon} brand={lk.brand} style={{ color: lk.color }} />
                                <span>{t === NEW ? newName || 'untitled' : name(t)}</span>
                            </button>
                            <button type={'button'} className={'nxc-tab-x'} onClick={() => void close(t)} aria-label={'Close'} title={dirty(d) ? 'Unsaved changes' : 'Close'}>
                                <i className={'nxc-dot'} aria-hidden />
                                <Fa icon={'xmark'} />
                            </button>
                        </div>
                    );
                })}
            </div>

            <div className={'nxc-bar'}>
                <nav className={'nxc-crumbs'} aria-label={'Path'}>
                    <button type={'button'} className={'nxc-crumb-root'} onClick={() => openFolder('/')} title={'Open the folder in Files'}>
                        <Fa icon={'server'} />
                        <span>container</span>
                    </button>
                    {crumbs.map((c, i) => {
                        const last = i === crumbs.length - 1;
                        const dir = '/' + crumbs.slice(0, i + 1).join('/');
                        return (
                            <span key={i} className={last ? 'is-last' : ''}>
                                <Fa icon={'chevron-right'} className={'nxc-sep'} />
                                {last ? (
                                    c
                                ) : (
                                    <button type={'button'} onClick={() => openFolder(dir)} title={'Open the folder in Files'}>
                                        {c}
                                    </button>
                                )}
                            </span>
                        );
                    })}
                </nav>
                {active === NEW && (
                    <input
                        className={'nxc-name'}
                        value={newName}
                        onChange={(e) => setNewName(e.target.value.replace(/^\/+/, ''))}
                        placeholder={'file-name.yml'}
                        spellCheck={false}
                        autoFocus
                        aria-label={'File name'}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') view.current?.contentDOM.focus({ preventScroll: true });
                        }}
                    />
                )}
                <div className={'nxc-actions'}>
                    {cur?.lang.id === 'json' && (
                        <button type={'button'} className={'nxc-btn'} onClick={format} title={'Format JSON (Shift+Alt+F)'}>
                            <Fa icon={'align-left'} /> <span>Format</span>
                        </button>
                    )}
                    <button type={'button'} className={'nxc-btn'} onClick={() => view.current && openSearchPanel(view.current)} title={'Search and replace (Ctrl+F)'}>
                        <Fa icon={'magnifying-glass'} />
                    </button>
                    <button type={'button'} className={'nxc-btn' + (wrap ? ' is-on' : '')} onClick={toggleWrap} title={'Word wrap'} aria-pressed={wrap}>
                        <Fa icon={'paragraph'} />
                    </button>
                    <button type={'button'} className={'nxc-btn is-primary'} onClick={() => void save()} disabled={!canWrite || saving || !cur?.state || (active !== NEW && !dirty(cur))} title={'Save (Ctrl+S)'}>
                        <Fa icon={saving ? 'circle-notch' : 'floppy-disk'} className={saving ? 'fa-spin' : undefined} /> <span>{active === NEW ? 'Create' : 'Save'}</span>
                    </button>
                </div>
            </div>

            <div className={'nxc-body'}>
                <div ref={host} className={'nxc-view'} data-errors={errors ? '' : undefined} />
                {cur?.loading && (
                    <div className={'nxc-overlay'}>
                        <Fa icon={'circle-notch'} className={'fa-spin'} /> Opening {name(cur.path)}…
                    </div>
                )}
                {cur?.error && (
                    <div className={'nxc-overlay is-error'}>
                        <Fa icon={'triangle-exclamation'} />
                        <strong>{cur.error}</strong>
                        <button type={'button'} className={'nxc-btn'} onClick={() => { docs.current.delete(cur.path); void open(cur.path); }}>
                            <Fa icon={'rotate-right'} /> <span>Try again</span>
                        </button>
                    </div>
                )}
                {!tabs.length && !isNew && (
                    <div className={'nxc-overlay'}>
                        <Fa icon={'code'} />
                        <strong>Pick a file in the explorer.</strong>
                    </div>
                )}
            </div>

            {showProblems && (
                <div className={'nxc-problems'}>
                    <header>
                        <strong>Problems</strong>
                        <span>{problems.length ? `${errors} error${errors === 1 ? '' : 's'}, ${warnings} warning${warnings === 1 ? '' : 's'}` : 'None'}</span>
                        <button type={'button'} onClick={() => setShowProblems(false)} aria-label={'Close'}>
                            <Fa icon={'xmark'} />
                        </button>
                    </header>
                    <ul>
                        {!problems.length && <li className={'is-empty'}>No problems found in this file.</li>}
                        {problems.slice(0, 200).map((pr, i) => (
                            <li key={i}>
                                <button type={'button'} data-sev={pr.severity} onClick={() => jump(pr)}>
                                    <Fa icon={pr.severity === 'error' ? 'circle-xmark' : 'triangle-exclamation'} />
                                    <span className={'nxc-pmsg'}>{pr.message}</span>
                                    <span className={'nxc-ppos'}>
                                        Ln {pr.line}, Col {pr.col}
                                    </span>
                                </button>
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            <footer className={'nxc-status'}>
                <button type={'button'} className={'nxc-st-problems' + (errors ? ' is-error' : warnings ? ' is-warn' : ' is-ok')} onClick={() => setShowProblems((v) => !v)} title={'Problems'}>
                    <Fa icon={errors ? 'circle-xmark' : warnings ? 'triangle-exclamation' : 'circle-check'} />
                    {errors || warnings ? (
                        <span>
                            {errors} error{errors === 1 ? '' : 's'} · {warnings} warning{warnings === 1 ? '' : 's'}
                        </span>
                    ) : (
                        <span>No problems</span>
                    )}
                </button>
                {!canWrite && server && (
                    <span className={'nxc-st-item'}>
                        <Fa icon={'lock'} /> Read only
                    </span>
                )}
                <span className={'nxc-st-item' + (dirty(cur) ? ' is-dirty' : '')}>{dirty(cur) ? 'Unsaved' : active === NEW ? 'New file' : 'Saved'}</span>
                <span className={'nxc-st-spacer'} />
                <span className={'nxc-st-item'}>
                    Ln {cursor.line}, Col {cursor.col}
                    {cursor.sel ? ` (${cursor.sel} selected)` : ''}
                </span>
                <span className={'nxc-st-item'}>{cur?.lang.id === 'yaml' || cur?.lang.id === 'json' ? 'Spaces: 2' : 'Spaces: 4'}</span>
                <span className={'nxc-st-item'}>UTF-8</span>
                <span className={'nxc-st-item'}>{cur?.crlf ? 'CRLF' : 'LF'}</span>
                <label className={'nxc-st-lang'}>
                    <select value={cur?.lang.id ?? 'text'} onChange={(e) => setLang(e.target.value)} disabled={!cur?.state} aria-label={'Language'}>
                        {ALL_LANGS.map((l) => (
                            <option key={l.id} value={l.id}>
                                {l.label}
                            </option>
                        ))}
                    </select>
                </label>
            </footer>
        </div>
    );
}
