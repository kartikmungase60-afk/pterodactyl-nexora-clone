/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. See LICENSE.txt.
 */
/**
 * 1.8.40 Nexora Code: languages and live error checking.
 *
 * Every language with a real parser (JSON, YAML, JavaScript / TypeScript, CSS, HTML, XML, PHP, Python, SQL, Java, Go,
 * Rust, C++) reports the spots its parser could not read. On top of that a few checks people hit every day on game
 * servers: JSON.parse messages, tabs in YAML, duplicate YAML keys, unbalanced brackets and quotes in Lua / config files,
 * broken lines in server.properties and missing "end"s in Lua.
 */
import type { Extension, Text } from '@codemirror/state';
import { StreamLanguage, syntaxTree } from '@codemirror/language';
import type { Diagnostic } from '@codemirror/lint';
import type { EditorView } from '@codemirror/view';
import { cpp } from '@codemirror/lang-cpp';
import { css } from '@codemirror/lang-css';
import { go } from '@codemirror/lang-go';
import { html } from '@codemirror/lang-html';
import { java } from '@codemirror/lang-java';
import { javascript } from '@codemirror/lang-javascript';
import { json } from '@codemirror/lang-json';
import { markdown } from '@codemirror/lang-markdown';
import { php } from '@codemirror/lang-php';
import { python } from '@codemirror/lang-python';
import { rust } from '@codemirror/lang-rust';
import { sass } from '@codemirror/lang-sass';
import { sql, MySQL } from '@codemirror/lang-sql';
import { xml } from '@codemirror/lang-xml';
import { yaml } from '@codemirror/lang-yaml';
import { lua } from '@codemirror/legacy-modes/mode/lua';
import { properties } from '@codemirror/legacy-modes/mode/properties';
import { shell } from '@codemirror/legacy-modes/mode/shell';
import { toml } from '@codemirror/legacy-modes/mode/toml';
import { nginx } from '@codemirror/legacy-modes/mode/nginx';
import { dockerFile } from '@codemirror/legacy-modes/mode/dockerfile';
import { c, csharp } from '@codemirror/legacy-modes/mode/clike';

export type LangId =
    | 'json' | 'yaml' | 'javascript' | 'typescript' | 'css' | 'scss' | 'html' | 'xml' | 'php' | 'python' | 'sql' | 'markdown'
    | 'lua' | 'properties' | 'ini' | 'toml' | 'shell' | 'java' | 'go' | 'rust' | 'cpp' | 'c' | 'csharp' | 'nginx' | 'docker' | 'text';

export interface Lang {
    id: LangId;
    label: string;
    /** The parser reports errors (syntax tree error nodes). */
    tree: boolean;
    ext: () => Extension | null;
    /** Comment token for Ctrl+/ (legacy modes have none built in). */
    comment?: string;
}

const legacy = (m: Parameters<typeof StreamLanguage.define>[0]) => StreamLanguage.define(m);

const LANGS: Record<LangId, Lang> = {
    json: { id: 'json', label: 'JSON', tree: true, ext: () => json() },
    yaml: { id: 'yaml', label: 'YAML', tree: true, ext: () => yaml(), comment: '#' },
    javascript: { id: 'javascript', label: 'JavaScript', tree: true, ext: () => javascript({ jsx: true }) },
    typescript: { id: 'typescript', label: 'TypeScript', tree: true, ext: () => javascript({ jsx: true, typescript: true }) },
    css: { id: 'css', label: 'CSS', tree: true, ext: () => css() },
    scss: { id: 'scss', label: 'SCSS', tree: true, ext: () => sass() },
    html: { id: 'html', label: 'HTML', tree: false, ext: () => html() },
    xml: { id: 'xml', label: 'XML', tree: true, ext: () => xml() },
    php: { id: 'php', label: 'PHP', tree: false, ext: () => php() },
    python: { id: 'python', label: 'Python', tree: true, ext: () => python() },
    sql: { id: 'sql', label: 'SQL', tree: false, ext: () => sql({ dialect: MySQL }) },
    markdown: { id: 'markdown', label: 'Markdown', tree: false, ext: () => markdown() },
    lua: { id: 'lua', label: 'Lua', tree: false, ext: () => legacy(lua), comment: '--' },
    properties: { id: 'properties', label: 'Properties', tree: false, ext: () => legacy(properties), comment: '#' },
    ini: { id: 'ini', label: 'INI / Config', tree: false, ext: () => legacy(properties), comment: '#' },
    toml: { id: 'toml', label: 'TOML', tree: false, ext: () => legacy(toml), comment: '#' },
    shell: { id: 'shell', label: 'Shell', tree: false, ext: () => legacy(shell), comment: '#' },
    java: { id: 'java', label: 'Java', tree: true, ext: () => java() },
    go: { id: 'go', label: 'Go', tree: true, ext: () => go() },
    rust: { id: 'rust', label: 'Rust', tree: true, ext: () => rust() },
    cpp: { id: 'cpp', label: 'C++', tree: true, ext: () => cpp() },
    c: { id: 'c', label: 'C', tree: false, ext: () => legacy(c), comment: '//' },
    csharp: { id: 'csharp', label: 'C#', tree: false, ext: () => legacy(csharp), comment: '//' },
    nginx: { id: 'nginx', label: 'Nginx', tree: false, ext: () => legacy(nginx), comment: '#' },
    docker: { id: 'docker', label: 'Dockerfile', tree: false, ext: () => legacy(dockerFile), comment: '#' },
    text: { id: 'text', label: 'Plain Text', tree: false, ext: () => null },
};

export const ALL_LANGS = Object.values(LANGS);

/** The language of a file name. */
export function langOf(name: string): Lang {
    const n = name.toLowerCase();
    const base = n.split('/').pop() ?? n;
    if (base === 'dockerfile') return LANGS.docker;
    if (base === 'server.properties' || base.endsWith('.properties') || base.endsWith('.lang')) return LANGS.properties;
    if (base === 'server.cfg' || base.endsWith('.cfg') || base.endsWith('.conf') && !base.includes('nginx') || base.endsWith('.ini') || base === '.env' || base.startsWith('.env.') || base.endsWith('.env')) return LANGS.ini;
    if (base.endsWith('nginx.conf')) return LANGS.nginx;
    const ext = base.includes('.') ? base.split('.').pop() ?? '' : '';
    const map: Record<string, LangId> = {
        json: 'json', json5: 'json', jsonc: 'json', mcmeta: 'json', lock: 'json',
        yml: 'yaml', yaml: 'yaml',
        js: 'javascript', mjs: 'javascript', cjs: 'javascript', jsx: 'javascript',
        ts: 'typescript', tsx: 'typescript', mts: 'typescript',
        css: 'css', scss: 'scss', sass: 'scss', less: 'css',
        html: 'html', htm: 'html', vue: 'html', ejs: 'html',
        xml: 'xml', svg: 'xml', pom: 'xml',
        php: 'php', py: 'python', sql: 'sql', md: 'markdown', markdown: 'markdown',
        lua: 'lua', toml: 'toml', sh: 'shell', bash: 'shell', zsh: 'shell', command: 'shell',
        java: 'java', kt: 'java', go: 'go', rs: 'rust', cpp: 'cpp', cc: 'cpp', hpp: 'cpp', h: 'c', c: 'c', cs: 'csharp',
        sk: 'yaml',
    };
    return LANGS[map[ext] ?? 'text'];
}

export function langById(id: string): Lang {
    return LANGS[id as LangId] ?? LANGS.text;
}

/* ---------------------------------------------------------------- checks */

const at = (doc: Text, line: number, from = 0, to?: number) => {
    const l = doc.line(Math.max(1, Math.min(doc.lines, line)));
    return { from: Math.min(l.to, l.from + from), to: Math.min(l.to, to === undefined ? l.to : l.from + to) };
};

/** Spots the parser could not read. */
function treeErrors(view: EditorView, label: string): Diagnostic[] {
    const out: Diagnostic[] = [];
    const doc = view.state.doc;
    syntaxTree(view.state).cursor().iterate((node) => {
        if (!node.type.isError || out.length >= 50) return;
        let from = node.from;
        let to = node.to;
        if (from === to) {
            // An empty error node marks a missing token: underline the character before it (or the line end).
            const line = doc.lineAt(from);
            if (from > line.from) from -= 1;
            else to = Math.min(line.to, from + 1);
            if (from === to) to = Math.min(doc.length, from + 1);
        }
        const prev = out[out.length - 1];
        if (prev && from <= prev.to + 1) {
            prev.to = Math.max(prev.to, to);
            return;
        }
        out.push({ from, to, severity: 'error', source: label, message: `${label} syntax error: this part cannot be read.` });
    });
    return out;
}

/** JSON.parse with a readable message and the exact spot (Chrome, Firefox and Safari word it differently). */
function jsonCheck(doc: Text): Diagnostic[] {
    const text = doc.toString();
    if (!text.trim()) return [];
    // .jsonc / comments: strip them before parsing, keeping the positions.
    const clean = text.replace(/\/\*[\s\S]*?\*\/|("(?:\\.|[^"\\])*")|\/\/[^\n]*/g, (m, str) => (str ? str : m.replace(/[^\n]/g, ' ')));
    try {
        JSON.parse(clean);
        return [];
    } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        let pos = -1;
        const p1 = msg.match(/position (\d+)/i);
        const p2 = msg.match(/line (\d+) column (\d+)/i);
        if (p1) pos = Number(p1[1]);
        else if (p2) pos = doc.line(Math.min(doc.lines, Number(p2[1]))).from + Number(p2[2]) - 1;
        if (pos < 0 || pos > doc.length) pos = doc.length;
        // A missing comma / bracket is usually right after the last real token before the spot.
        let from = pos;
        while (from > 0 && /\s/.test(text[from - 1])) from--;
        const range = from < pos ? { from: Math.max(0, from - 1), to: from } : { from: Math.max(0, pos - (pos >= doc.length ? 1 : 0)), to: Math.min(doc.length, pos + 1) };
        const nice = msg
            .replace(/^JSON\.parse:\s*/i, '')
            .replace(/ in JSON at position \d+.*$/i, '')
            .replace(/ at line \d+ column \d+ of the JSON data$/i, '')
            .replace(/\s*\(line \d+ column \d+\)$/i, '');
        const hint = /trailing comma|Expected double-quoted property name/i.test(msg)
            ? ' (no comma after the last item)'
            : /Expected ',' or|after property value|after array element/i.test(msg)
              ? ' (a comma is probably missing)'
              : '';
        return [{ ...range, severity: 'error', source: 'JSON', message: `JSON: ${nice}${hint}` }];
    }
}

/** YAML: tabs are not allowed for indentation; the same key twice in one block. */
function yamlCheck(doc: Text): Diagnostic[] {
    const out: Diagnostic[] = [];
    // One scope per indentation level; a list item ("- ") opens a new scope for its keys.
    const scopes: { depth: number; keys: Map<string, number> }[] = [];
    const scopeAt = (depth: number, fresh: boolean) => {
        while (scopes.length && scopes[scopes.length - 1].depth > depth) scopes.pop();
        if (fresh && scopes.length && scopes[scopes.length - 1].depth === depth) scopes.pop();
        if (!scopes.length || scopes[scopes.length - 1].depth < depth) scopes.push({ depth, keys: new Map() });
        return scopes[scopes.length - 1];
    };
    let block = -1; // inside a "key: |" block scalar: its lines are text
    for (let i = 1; i <= doc.lines && out.length < 60; i++) {
        const text = doc.line(i).text;
        const indent = (text.match(/^ */) ?? [''])[0].length;
        if (block >= 0) {
            if (text.trim() === '' || indent > block) continue;
            block = -1;
        }
        if (/^ *\t/.test(text)) {
            out.push({ ...at(doc, i, indent, indent + 1), severity: 'error', source: 'YAML', message: 'YAML: tabs are not allowed for indentation. Use spaces.' });
            continue;
        }
        if (/^\s*(#|$)/.test(text) || /^\s*(---|\.\.\.)\s*$/.test(text)) continue;
        let rest = text.slice(indent);
        let depth = indent;
        let fresh = false;
        while (rest.startsWith('- ') || rest === '-') {
            depth += 2;
            rest = rest.slice(2).replace(/^ +/, (m) => {
                depth += m.length;
                return '';
            });
            fresh = true;
        }
        const m = rest.match(/^("[^"]*"|'[^']*'|[^\s:#'"\[{][^:#]*?)\s*:(\s|$)/);
        if (!m) continue;
        const scope = scopeAt(depth, fresh);
        const key = m[1].replace(/^["']|["']$/g, '');
        const first = scope.keys.get(key);
        if (first) out.push({ ...at(doc, i, depth, depth + m[1].length), severity: 'warning', source: 'YAML', message: `YAML: "${key}" is already set on line ${first}. Only the last one counts.` });
        else scope.keys.set(key, i);
        if (/:\s*[|>][-+0-9]*\s*(#.*)?$/.test(rest)) block = indent;
    }
    return out;
}

/** Unbalanced ( ) [ ] { } and unclosed quotes; comment and string aware. Used for Lua, config files, shell and C-like legacy modes. */
function bracketCheck(doc: Text, label: string, lineComment: string, blockLua = false): Diagnostic[] {
    const text = doc.toString();
    const stack: { ch: string; pos: number }[] = [];
    const out: Diagnostic[] = [];
    const pairs: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
    let i = 0;
    while (i < text.length && out.length < 30) {
        const ch = text[i];
        if (blockLua && text.startsWith('--[[', i)) {
            const end = text.indexOf(']]', i + 4);
            i = end < 0 ? text.length : end + 2;
            continue;
        }
        if (lineComment && text.startsWith(lineComment, i)) {
            const nl = text.indexOf('\n', i);
            i = nl < 0 ? text.length : nl;
            continue;
        }
        if (blockLua && text.startsWith('[[', i)) {
            const end = text.indexOf(']]', i + 2);
            if (end < 0) {
                out.push({ from: i, to: i + 2, severity: 'error', source: label, message: `${label}: this long string [[ is never closed.` });
                break;
            }
            i = end + 2;
            continue;
        }
        if (ch === '"' || ch === "'" || ch === '`') {
            const start = i;
            i++;
            while (i < text.length && text[i] !== ch && text[i] !== '\n') i += text[i] === '\\' ? 2 : 1;
            if (text[i] !== ch && ch !== '`') {
                out.push({ from: start, to: Math.min(i, start + 1), severity: 'error', source: label, message: `${label}: the string that starts here is not closed on this line.` });
            }
            i++;
            continue;
        }
        if (ch === '(' || ch === '[' || ch === '{') stack.push({ ch, pos: i });
        else if (ch === ')' || ch === ']' || ch === '}') {
            const top = stack[stack.length - 1];
            if (!top || top.ch !== pairs[ch]) {
                out.push({ from: i, to: i + 1, severity: 'error', source: label, message: top ? `${label}: "${ch}" closes "${top.ch}" from line ${doc.lineAt(top.pos).number}.` : `${label}: "${ch}" has nothing to close.` });
                if (top && Object.values(pairs).includes(top.ch)) stack.pop();
            } else stack.pop();
        }
        i++;
    }
    stack.slice(-10).forEach((s) => out.push({ from: s.pos, to: s.pos + 1, severity: 'error', source: label, message: `${label}: "${s.ch}" is never closed.` }));
    return out;
}

/** Lua: function / if / for / while / do / repeat blocks need their end / until. */
function luaBlocks(doc: Text): Diagnostic[] {
    const stack: { word: string; line: number; pos: number }[] = [];
    const out: Diagnostic[] = [];
    let inBlockComment = false;
    for (let n = 1; n <= doc.lines; n++) {
        const line = doc.line(n);
        let t = line.text;
        if (inBlockComment) {
            const e = t.indexOf(']]');
            if (e < 0) continue;
            t = ' '.repeat(e + 2) + t.slice(e + 2);
            inBlockComment = false;
        }
        const bc = t.indexOf('--[[');
        if (bc >= 0) {
            const e = t.indexOf(']]', bc + 4);
            if (e < 0) {
                inBlockComment = true;
                t = t.slice(0, bc);
            } else t = t.slice(0, bc) + ' '.repeat(e + 2 - bc) + t.slice(e + 2);
        }
        t = t.replace(/--.*$/, '').replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\[\[.*?\]\]/g, (m) => ' '.repeat(m.length));
        const re = /\b(function|if|for|while|repeat|do|then|end|until|elseif)\b/g;
        let m: RegExpExecArray | null;
        while ((m = re.exec(t))) {
            const w = m[1];
            const pos = line.from + m.index;
            if (w === 'function' || w === 'if' || w === 'repeat') stack.push({ word: w, line: n, pos });
            else if (w === 'for' || w === 'while') stack.push({ word: w, line: n, pos });
            else if (w === 'do') {
                // "for ... do" / "while ... do" use the block that is already open on this line.
                const top = stack[stack.length - 1];
                if (!(top && (top.word === 'for' || top.word === 'while') && !('do' in top))) stack.push({ word: 'do', line: n, pos });
                else (top as typeof top & { do?: boolean }).do = true;
            } else if (w === 'end') {
                const top = stack.pop();
                if (!top || top.word === 'repeat') {
                    out.push({ from: pos, to: pos + 3, severity: 'error', source: 'Lua', message: top ? `Lua: "repeat" on line ${top.line} must be closed with "until", not "end".` : 'Lua: this "end" closes nothing.' });
                }
            } else if (w === 'until') {
                const top = stack.pop();
                if (!top || top.word !== 'repeat') out.push({ from: pos, to: pos + 5, severity: 'error', source: 'Lua', message: 'Lua: "until" without "repeat".' });
            }
        }
        if (out.length > 20) break;
    }
    stack.slice(-8).forEach((s) => out.push({ from: s.pos, to: s.pos + s.word.length, severity: 'error', source: 'Lua', message: `Lua: "${s.word}" on line ${s.line} is never closed with "${s.word === 'repeat' ? 'until' : 'end'}".` }));
    return out;
}

/** server.properties and other key=value files: lines that are not key=value / comments. */
function propertiesCheck(doc: Text, name: string): Diagnostic[] {
    const out: Diagnostic[] = [];
    const keys = new Map<string, number>();
    const mc = /server\.properties$/i.test(name);
    for (let i = 1; i <= doc.lines && out.length < 40; i++) {
        const raw = doc.line(i).text;
        const t = raw.trim();
        if (!t || t.startsWith('#') || t.startsWith('!') || t.startsWith(';') || t.startsWith('[')) continue;
        const m = raw.match(/^\s*([^=:\s]+)\s*[=:]/);
        if (!m) {
            if (mc) out.push({ ...at(doc, i), severity: 'error', source: 'Properties', message: 'This line has no "=": it should be key=value.' });
            continue;
        }
        const first = keys.get(m[1]);
        if (first) out.push({ ...at(doc, i, raw.indexOf(m[1]), raw.indexOf(m[1]) + m[1].length), severity: 'warning', source: 'Properties', message: `"${m[1]}" is already set on line ${first}.` });
        else keys.set(m[1], i);
        if (mc) {
            const v = raw.slice(raw.indexOf('=') + 1).trim();
            if (/^(server-port|query\.port|rcon\.port|max-players|view-distance|simulation-distance|spawn-protection)$/.test(m[1]) && v !== '' && !/^\d+$/.test(v)) {
                out.push({ ...at(doc, i, raw.indexOf('=') + 1), severity: 'error', source: 'Properties', message: `${m[1]} must be a whole number.` });
            }
            if (/^(online-mode|pvp|white-list|enable-command-block|hardcore|allow-flight|enforce-whitelist|enable-rcon|enable-query|spawn-monsters)$/.test(m[1]) && v !== '' && !/^(true|false)$/.test(v)) {
                out.push({ ...at(doc, i, raw.indexOf('=') + 1), severity: 'error', source: 'Properties', message: `${m[1]} must be true or false.` });
            }
        }
    }
    return out;
}

/** FiveM server.cfg: commands that need a value, and quotes. */
function cfgCheck(doc: Text): Diagnostic[] {
    const out: Diagnostic[] = [];
    for (let i = 1; i <= doc.lines && out.length < 40; i++) {
        const raw = doc.line(i).text;
        const t = raw.replace(/(^|\s)(#|\/\/).*$/, '').trim();
        if (!t) continue;
        if ((t.match(/"/g) ?? []).length % 2 === 1) out.push({ ...at(doc, i), severity: 'error', source: 'Config', message: 'A quote " is not closed on this line.' });
        if (/^(ensure|start|stop|restart|exec|endpoint_add_tcp|endpoint_add_udp|sv_licenseKey|sv_hostname|sv_maxclients)\s*$/i.test(t)) {
            out.push({ ...at(doc, i), severity: 'error', source: 'Config', message: `"${t}" needs a value.` });
        }
        if (/^sv_maxclients\s+(\S+)/i.test(t) && !/^sv_maxclients\s+\d+\s*$/i.test(t)) out.push({ ...at(doc, i), severity: 'error', source: 'Config', message: 'sv_maxclients must be a whole number.' });
    }
    return out;
}

/** All checks for a file; runs on every edit (debounced by the lint extension). */
export function diagnose(view: EditorView, lang: Lang, name: string): Diagnostic[] {
    const doc = view.state.doc;
    if (doc.length > 2_000_000) return [];
    const out: Diagnostic[] = [];
    switch (lang.id) {
        case 'json':
            out.push(...jsonCheck(doc));
            if (!out.length) out.push(...treeErrors(view, 'JSON'));
            break;
        case 'yaml':
            out.push(...yamlCheck(doc), ...treeErrors(view, 'YAML'));
            break;
        case 'lua':
            out.push(...bracketCheck(doc, 'Lua', '--', true), ...luaBlocks(doc));
            break;
        case 'properties':
            out.push(...propertiesCheck(doc, name));
            break;
        case 'ini':
            out.push(...(/\.cfg$/i.test(name) ? cfgCheck(doc) : propertiesCheck(doc, name)));
            break;
        case 'shell':
        case 'toml':
            out.push(...bracketCheck(doc, lang.label, '#'));
            break;
        case 'c':
        case 'csharp':
            out.push(...bracketCheck(doc, lang.label, '//'));
            break;
        default:
            if (lang.tree) out.push(...treeErrors(view, lang.label));
    }
    // Two checks on the same spot: keep the first (the more specific one).
    const seen = new Set<string>();
    return out
        .filter((d) => {
            const k = `${d.from}`;
            if (seen.has(k)) return false;
            seen.add(k);
            return true;
        })
        .sort((a, b) => a.from - b.from);
}

/** Pretty JSON (2 spaces); throws with the JSON.parse message when the file cannot be read. */
export function formatJson(text: string, indent = 2): string {
    return JSON.stringify(JSON.parse(text), null, indent) + (text.endsWith('\n') ? '\n' : '');
}
