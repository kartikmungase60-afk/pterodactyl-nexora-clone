/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:0e6e48d031
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Fa from '@/nexora/Fa';
import { MC_COLOR_NAMES, MC_COLORS } from '@/nexora/minecraft/motd';

/*
 * MOTD editor that works right inside the Minecraft server list preview:
 * type in the two lines, select text and press a colour or style to format it.
 * The value is classic "§" formatted text (two lines separated by "\n").
 */

interface Cell {
    ch: string;
    /** colour code ("0".."f"), "#rrggbb" for HEX, or "" for the default grey */
    c: string;
    l?: boolean;
    o?: boolean;
    n?: boolean;
    m?: boolean;
    k?: boolean;
}

const FLAGS = ['l', 'o', 'n', 'm', 'k'] as const;
type Flag = (typeof FLAGS)[number];
const DEFAULT_COLOR = '#AAAAAA';
const MOTD_WIDTH = 270;
/** Shown when the server has no server-icon.png (the same picture Minecraft uses). */
export const DEFAULT_ICON = '/nexora/minecraft/default-icon.png';
const NARROW: Record<string, number> = { '!': 2, ',': 2, '.': 2, ':': 2, ';': 2, i: 2, '|': 2, "'": 2, l: 3, '`': 3, I: 4, t: 4, '[': 4, ']': 4, ' ': 4, '"': 5, '(': 5, ')': 5, '*': 5, '<': 5, '>': 5, f: 5, k: 5, '{': 5, '}': 5, '@': 7, '~': 7 };
const SYMBOLS = ['★', '✦', '✪', '❤', '♦', '♠', '♣', '⚔', '☀', '☁', '☂', '✿', '❀', '✔', '✖', '➜', '»', '«', '•', '┃', '▶', '◀', '♪', '⚡', '☠', '⛏', '🗡', '✧'];

function parse(text: string): Cell[] {
    const cells: Cell[] = [];
    let st: Omit<Cell, 'ch'> = { c: '' };
    const chars = Array.from(text);
    for (let i = 0; i < chars.length; i++) {
        const ch = chars[i];
        if (ch === '§' && i + 1 < chars.length) {
            const code = chars[i + 1].toLowerCase();
            if (code === 'x') {
                const hex = [3, 5, 7, 9, 11, 13].map((o) => chars[i + o] ?? '').join('');
                if (/^[0-9a-f]{6}$/i.test(hex)) {
                    st = { c: `#${hex.toLowerCase()}` };
                    i += 13;
                    continue;
                }
            }
            if (code in MC_COLORS) {
                st = { c: code };
                i++;
                continue;
            }
            if (code === 'r') {
                st = { c: '' };
                i++;
                continue;
            }
            if ('lonmk'.includes(code)) {
                st = { ...st, [code]: true };
                i++;
                continue;
            }
        }
        cells.push({ ch, ...st });
    }
    return cells;
}

const colorCode = (c: string) => (c.startsWith('#') ? '§x' + Array.from(c.slice(1)).map((h) => `§${h}`).join('') : `§${c}`);
const same = (a: Omit<Cell, 'ch'>, b: Omit<Cell, 'ch'>) => a.c === b.c && FLAGS.every((f) => Boolean(a[f]) === Boolean(b[f]));

function serialize(cells: Cell[]): string {
    let out = '';
    let cur: Omit<Cell, 'ch'> = { c: '' };
    for (const cell of cells) {
        if (!same(cur, cell)) {
            const lost = FLAGS.some((f) => cur[f] && !cell[f]) || cur.c !== cell.c;
            if (lost) {
                out += cell.c ? colorCode(cell.c) : '§r';
                FLAGS.forEach((f) => cell[f] && (out += `§${f}`));
            } else {
                FLAGS.forEach((f) => cell[f] && !cur[f] && (out += `§${f}`));
            }
            cur = { c: cell.c, l: cell.l, o: cell.o, n: cell.n, m: cell.m, k: cell.k };
        }
        out += cell.ch;
    }
    return out;
}

const cssColor = (c: string) => (c ? (c.startsWith('#') ? c : MC_COLORS[c]) : DEFAULT_COLOR);

function width(cells: Cell[]): number {
    return cells.reduce((w, c) => w + (NARROW[c.ch] ?? 6) + (c.l ? 1 : 0), 0);
}

function nearestLegacy(hex: string): string {
    const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const [r, g, b] = rgb(hex);
    let best = 'f';
    let dist = Infinity;
    Object.entries(MC_COLORS).forEach(([code, c]) => {
        const [r2, g2, b2] = rgb(c.toLowerCase());
        const d = (r - r2) ** 2 + (g - g2) ** 2 + (b - b2) ** 2;
        if (d < dist) {
            dist = d;
            best = code;
        }
    });
    return best;
}

function mix(a: string, b: string, t: number): string {
    const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
    const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
    return '#' + pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Cells as HTML: one span per run of equal formatting (the style is kept in data attributes). */
function toHtml(cells: Cell[]): string {
    if (!cells.length) return '';
    let html = '';
    let run: Cell[] = [];
    const flush = () => {
        if (!run.length) return;
        const s = run[0];
        const deco = [s.n && 'underline', s.m && 'line-through'].filter(Boolean).join(' ');
        const style = `color:${cssColor(s.c)};${s.l ? 'font-weight:700;' : ''}${s.o ? 'font-style:italic;' : ''}${deco ? `text-decoration:${deco};` : ''}`;
        html += `<span data-c="${s.c}" data-f="${FLAGS.filter((f) => s[f]).join('')}" style="${style}"${s.k ? ' class="is-magic"' : ''}>${esc(run.map((c) => c.ch).join(''))}</span>`;
        run = [];
    };
    cells.forEach((cell) => {
        if (run.length && !same(run[0], cell)) flush();
        run.push(cell);
    });
    flush();
    return html;
}

/** Reads the edited DOM back into cells: every character keeps the style of the span it is in. */
function fromDom(root: HTMLElement, fallback: Omit<Cell, 'ch'>): Cell[] {
    const cells: Cell[] = [];
    const walk = (node: Node, st: Omit<Cell, 'ch'>) => {
        if (node.nodeType === Node.TEXT_NODE) {
            Array.from((node.textContent ?? '').replace(/​/g, '').replace(/\n/g, ' ')).forEach((ch) => cells.push({ ch, ...st }));
            return;
        }
        if (node instanceof HTMLElement) {
            let next = st;
            if (node.dataset.c !== undefined) {
                const f = node.dataset.f ?? '';
                next = { c: /^(#[0-9a-f]{6}|[0-9a-f])$/i.test(node.dataset.c ?? '') ? (node.dataset.c as string) : '', l: f.includes('l'), o: f.includes('o'), n: f.includes('n'), m: f.includes('m'), k: f.includes('k') };
            }
            node.childNodes.forEach((child) => walk(child, next));
        }
    };
    root.childNodes.forEach((n) => walk(n, fallback));
    return cells;
}

/** Plain-text caret / selection offsets inside a line element. */
function getRange(root: HTMLElement): [number, number] | null {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return null;
    const r = sel.getRangeAt(0);
    if (!root.contains(r.startContainer) || !root.contains(r.endContainer)) return null;
    const offset = (container: Node, off: number) => {
        const pre = document.createRange();
        pre.selectNodeContents(root);
        pre.setEnd(container, off);
        return Array.from(pre.toString().replace(/​/g, '')).length;
    };
    return [offset(r.startContainer, r.startOffset), offset(r.endContainer, r.endOffset)];
}

function setRange(root: HTMLElement, start: number, end: number) {
    const sel = window.getSelection();
    if (!sel) return;
    const find = (pos: number): [Node, number] => {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let left = pos;
        let last: Node | null = null;
        while (walker.nextNode()) {
            const node = walker.currentNode;
            const chars = Array.from(node.textContent ?? '');
            if (left <= chars.length) return [node, chars.slice(0, left).join('').length];
            left -= chars.length;
            last = node;
        }
        return last ? [last, (last.textContent ?? '').length] : [root, 0];
    };
    const [sn, so] = find(start);
    const [en, eo] = find(end);
    const r = document.createRange();
    r.setStart(sn, so);
    r.setEnd(en, eo);
    sel.removeAllRanges();
    sel.addRange(r);
}

interface Props {
    value: string;
    onChange: (value: string) => void;
    serverName: string;
    icon?: string;
    hex?: boolean;
    players?: { online: number; max: number };
    onIcon?: () => void;
    onIconFile?: (file: File) => void;
    onRemoveIcon?: () => void;
    iconBusy?: boolean;
}

export default function MotdInline({ value, onChange, serverName, icon, hex = true, players, onIcon, onIconFile, iconBusy }: Props) {
    const [dropping, setDropping] = useState(false);
    const lines = value.split('\n');
    const model = [parse(lines[0] ?? ''), parse(lines.slice(1).join(' '))];
    const refs = [useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null)];
    const [focus, setFocus] = useState<0 | 1>(0);
    const lastSel = useRef<[number, number] | null>(null);
    const [panel, setPanel] = useState<null | 'hex' | 'gradient' | 'symbols' | 'code'>(null);
    const [hexColor, setHexColor] = useState('#4a63ff');
    const [gradFrom, setGradFrom] = useState('#ff4d6d');
    const [gradTo, setGradTo] = useState('#4a63ff');
    // HTML last written into each line; the browser rewrites inline styles, so compare with this.
    const shown = useRef<[string | null, string | null]>([null, null]);
    const paint = (i: 0 | 1, cells: Cell[]) => {
        const el = refs[i].current;
        if (!el) return;
        const html = toHtml(cells);
        el.innerHTML = html;
        shown.current[i] = html;
    };

    // Keep the lines in sync with the value (presets, undo, the code view...).
    useLayoutEffect(() => {
        ([0, 1] as const).forEach((i) => {
            if (toHtml(model[i]) !== shown.current[i]) paint(i, model[i]);
        });
    });

    useEffect(() => {
        const onSel = () => {
            const el = refs[focus].current;
            if (!el) return;
            const r = getRange(el);
            if (r) lastSel.current = r;
        };
        document.addEventListener('selectionchange', onSel);
        return () => document.removeEventListener('selectionchange', onSel);
    }, [focus]);

    const commit = (next: Cell[][]) => onChange(next[1].length ? `${serialize(next[0])}\n${serialize(next[1])}` : serialize(next[0]));

    const onInput = (i: 0 | 1) => {
        const el = refs[i].current;
        if (!el) return;
        const caret = getRange(el);
        const last = model[i][model[i].length - 1];
        const fallback: Omit<Cell, 'ch'> = last ? { c: last.c, l: last.l, o: last.o, n: last.n, m: last.m, k: last.k } : { c: '' };
        const cells = fromDom(el, fallback);
        const next = [...model];
        next[i] = cells;
        // Normalise the spans and put the caret back where it was.
        paint(i, cells);
        if (caret) setRange(el, caret[0], caret[1]);
        commit(next);
    };

    /** Applies a change to the selected characters (or the whole line when nothing is selected). */
    const format = (fn: (cells: Cell[], from: number, to: number) => void) => {
        const i = focus;
        const cells = model[i].map((c) => ({ ...c }));
        let [a, b] = lastSel.current ?? [0, 0];
        if (a === b) {
            a = 0;
            b = cells.length;
        }
        fn(cells, a, b);
        const next = [...model];
        next[i] = cells;
        commit(next);
        requestAnimationFrame(() => {
            const el = refs[i].current;
            if (!el) return;
            paint(i, cells);
            el.focus();
            setRange(el, a, b);
        });
    };

    const setColor = (code: string) => format((cells, a, b) => cells.slice(a, b).forEach((c) => (c.c = code)));
    const toggle = (flag: Flag) =>
        format((cells, a, b) => {
            const part = cells.slice(a, b);
            const all = part.length > 0 && part.every((c) => c[flag]);
            part.forEach((c) => (c[flag] = !all));
        });
    const reset = () =>
        format((cells, a, b) =>
            cells.slice(a, b).forEach((c) => {
                c.c = '';
                FLAGS.forEach((f) => (c[f] = false));
            })
        );
    const applyHex = (h: string) => setColor(hex ? h.toLowerCase() : nearestLegacy(h));
    const applyGradient = () =>
        format((cells, a, b) => {
            const part = cells.slice(a, b).filter((c) => c.ch !== ' ');
            const steps = Math.max(1, part.length - 1);
            part.forEach((c, n) => {
                const col = mix(gradFrom, gradTo, n / steps);
                c.c = hex ? col : nearestLegacy(col);
            });
        });

    const align = (how: 'left' | 'center' | 'right') => {
        const i = focus;
        const cells = model[i].map((c) => ({ ...c }));
        while (cells.length && cells[0].ch === ' ') cells.shift();
        const pad = how === 'left' ? 0 : Math.max(0, Math.floor((MOTD_WIDTH - width(cells)) / (how === 'center' ? 2 : 1) / 4));
        const style = cells[0] ? { c: cells[0].c } : { c: '' };
        const next = [...model];
        next[i] = [...Array.from({ length: pad }, () => ({ ch: ' ', ...style })), ...cells];
        commit(next);
    };

    const insert = (text: string) => {
        const i = focus;
        const cells = model[i].map((c) => ({ ...c }));
        const [a, b] = lastSel.current ?? [cells.length, cells.length];
        const st = cells[Math.max(0, a - 1)] ?? { c: '' };
        const add = Array.from(text).map((ch) => ({ ...st, ch }));
        cells.splice(a, b - a, ...add);
        const next = [...model];
        next[i] = cells;
        commit(next);
        lastSel.current = [a + add.length, a + add.length];
    };

    const widths = [width(model[0]), width(model[1])];
    const raw = value.replace(/\n/g, '\\n');

    return (
        <div className={'mi'}>
            <div className={'mi-list'}>
                <div className={'mi-row'}>
                    <div className={'mi-icon-col'}>
                        <button
                            type={'button'}
                            className={'mi-icon' + (dropping ? ' is-drop' : '')}
                            onClick={onIcon}
                            disabled={!onIcon || iconBusy}
                            title={onIcon ? 'Change the server icon (click, or drop an image here)' : undefined}
                            onDragOver={(e) => {
                                if (!onIconFile || iconBusy) return;
                                e.preventDefault();
                                setDropping(true);
                            }}
                            onDragLeave={() => setDropping(false)}
                            onDrop={(e) => {
                                e.preventDefault();
                                setDropping(false);
                                const file = e.dataTransfer.files?.[0];
                                if (file && onIconFile && !iconBusy) onIconFile(file);
                            }}
                        >
                            <img src={icon || DEFAULT_ICON} alt={''} draggable={false} />
                            {onIcon && (
                                <span className={'mi-icon-over'}>
                                    <Fa icon={iconBusy ? 'circle-notch' : 'camera'} className={iconBusy ? 'fa-spin' : undefined} />
                                </span>
                            )}
                        </button>
                    </div>
                    <div className={'mi-body'}>
                        <div className={'mi-top'}>
                            <strong>{serverName || 'Minecraft Server'}</strong>
                            <span className={'mi-right'}>
                                <span>{players ? `${players.online}/${players.max}` : '0/20'}</span>
                                <span className={'mi-ping'}>
                                    <i />
                                    <i />
                                    <i />
                                    <i />
                                    <i />
                                </span>
                            </span>
                        </div>
                        {([0, 1] as const).map((i) => (
                            <div
                                key={i}
                                ref={refs[i]}
                                className={'mi-line' + (focus === i ? ' is-focus' : '') + (widths[i] > MOTD_WIDTH ? ' is-over' : '')}
                                contentEditable
                                suppressContentEditableWarning
                                spellCheck={false}
                                role={'textbox'}
                                aria-label={`MOTD line ${i + 1}`}
                                data-placeholder={i === 0 ? 'A Minecraft Server' : 'Second line (optional)'}
                                onFocus={() => setFocus(i)}
                                onInput={() => onInput(i)}
                                onPaste={(e) => {
                                    e.preventDefault();
                                    const text = e.clipboardData.getData('text/plain').replace(/\r?\n/g, ' ');
                                    document.execCommand('insertText', false, text);
                                }}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        if (i === 0) {
                                            setFocus(1);
                                            refs[1].current?.focus();
                                        }
                                    }
                                }}
                            />
                        ))}
                    </div>
                </div>
            </div>

            <div className={'mi-toolbar'} onMouseDown={(e) => (e.target as HTMLElement).closest('button') && e.preventDefault()}>
                <button type={'button'} className={'mi-tool'} data-active={panel === 'code' || undefined} title={'Show the § code'} onClick={() => setPanel(panel === 'code' ? null : 'code')}>
                    §
                </button>
                <button type={'button'} className={'mi-tool'} data-active={panel === 'gradient' || undefined} title={'Gradient'} onClick={() => setPanel(panel === 'gradient' ? null : 'gradient')}>
                    <Fa icon={'wand-magic-sparkles'} />
                </button>
                <button type={'button'} className={'mi-tool'} data-active={panel === 'symbols' || undefined} title={'Symbols'} onClick={() => setPanel(panel === 'symbols' ? null : 'symbols')}>
                    <Fa icon={'face-smile'} />
                </button>
                {hex && (
                    <button type={'button'} className={'mi-tool'} data-active={panel === 'hex' || undefined} title={'HEX colour'} onClick={() => setPanel(panel === 'hex' ? null : 'hex')}>
                        <Fa icon={'eye-dropper'} />
                    </button>
                )}
                <span className={'mi-sep'} />
                {Object.keys(MC_COLORS).map((c) => (
                    <button
                        key={c}
                        type={'button'}
                        className={'mi-tool mi-color'}
                        style={{ color: MC_COLORS[c] }}
                        title={`${MC_COLOR_NAMES[c]} (§${c})`}
                        aria-label={MC_COLOR_NAMES[c]}
                        onClick={() => setColor(c)}
                    >
                        {c}
                    </button>
                ))}
                <span className={'mi-sep'} />
                <button type={'button'} className={'mi-tool'} title={'Bold (§l)'} onClick={() => toggle('l')}>
                    <b>l</b>
                </button>
                <button type={'button'} className={'mi-tool'} title={'Italic (§o)'} onClick={() => toggle('o')}>
                    <i>o</i>
                </button>
                <button type={'button'} className={'mi-tool'} title={'Underline (§n)'} onClick={() => toggle('n')}>
                    <u>n</u>
                </button>
                <button type={'button'} className={'mi-tool'} title={'Strikethrough (§m)'} onClick={() => toggle('m')}>
                    <s>m</s>
                </button>
                <button type={'button'} className={'mi-tool'} title={'Obfuscated (§k)'} onClick={() => toggle('k')}>
                    k
                </button>
                <button type={'button'} className={'mi-tool'} title={'Reset formatting (§r)'} onClick={reset}>
                    <Fa icon={'rotate-left'} />
                </button>
                <span className={'mi-sep'} />
                <button type={'button'} className={'mi-tool'} title={'Align left'} onClick={() => align('left')}>
                    <Fa icon={'align-left'} />
                </button>
                <button type={'button'} className={'mi-tool'} title={'Center'} onClick={() => align('center')}>
                    <Fa icon={'align-center'} />
                </button>
                <button type={'button'} className={'mi-tool'} title={'Align right'} onClick={() => align('right')}>
                    <Fa icon={'align-right'} />
                </button>
                <span className={'mi-width'} data-over={widths[focus] > MOTD_WIDTH || undefined} title={'Width of the focused line in the server list'}>
                    Line {focus + 1} · {Math.round((widths[focus] / MOTD_WIDTH) * 100)}%
                </span>
            </div>

            {panel === 'hex' && (
                <div className={'mi-panel'}>
                    <input type={'color'} value={hexColor} onChange={(e) => setHexColor(e.target.value)} aria-label={'HEX colour'} />
                    <code>{hexColor.toUpperCase()}</code>
                    <button type={'button'} className={'nx-btn nx-btn-sm'} onMouseDown={(e) => e.preventDefault()} onClick={() => applyHex(hexColor)}>
                        Apply colour
                    </button>
                    <small>HEX colours need Paper / Spigot 1.16 or newer.</small>
                </div>
            )}
            {panel === 'gradient' && (
                <div className={'mi-panel'}>
                    <input type={'color'} value={gradFrom} onChange={(e) => setGradFrom(e.target.value)} aria-label={'From'} />
                    <span className={'mi-grad'} style={{ background: `linear-gradient(90deg, ${gradFrom}, ${gradTo})` }} />
                    <input type={'color'} value={gradTo} onChange={(e) => setGradTo(e.target.value)} aria-label={'To'} />
                    <button type={'button'} className={'nx-btn nx-btn-primary nx-btn-sm'} onMouseDown={(e) => e.preventDefault()} onClick={applyGradient}>
                        <Fa icon={'wand-magic-sparkles'} /> Apply gradient
                    </button>
                    <small>{hex ? 'Select text first, or the whole line is coloured.' : 'HEX is off, so the nearest classic colours are used.'}</small>
                </div>
            )}
            {panel === 'symbols' && (
                <div className={'mi-panel mi-symbols'}>
                    {SYMBOLS.map((s) => (
                        <button key={s} type={'button'} onMouseDown={(e) => e.preventDefault()} onClick={() => insert(s)}>
                            {s}
                        </button>
                    ))}
                </div>
            )}
            {panel === 'code' && (
                <div className={'mi-panel mi-code'}>
                    <code>{raw || ' '}</code>
                    <button type={'button'} className={'nx-btn nx-btn-sm'} onClick={() => void navigator.clipboard?.writeText(raw)}>
                        <Fa icon={'copy'} /> Copy
                    </button>
                </div>
            )}
        </div>
    );
}
