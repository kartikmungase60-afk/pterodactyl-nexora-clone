/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:4817cb5aa9
 */
/*
 * Minimal ANSI (SGR) parser for the console: colours (16, 256 and true colour), bold,
 * dim, italic and underline. Every other escape sequence (cursor movement, clear line,
 * window title...) is dropped, which is what a log view needs.
 */

export interface Segment {
    text: string;
    fg?: string;
    bg?: string;
    bold?: boolean;
    dim?: boolean;
    italic?: boolean;
    underline?: boolean;
}

// Theme Editor → Console → Colour Theme sets --nx-ansi-0 … --nx-ansi-15.
const BASE = [
    '#3f3f46', '#f87171', '#4ade80', '#facc15', '#60a5fa', '#c084fc', '#22d3ee', '#d4d4d8',
    '#71717a', '#fca5a5', '#86efac', '#fde047', '#93c5fd', '#d8b4fe', '#67e8f9', '#fafafa',
].map((c, i) => `var(--nx-ansi-${i}, ${c})`);

function color256(n: number): string | undefined {
    if (n < 0 || n > 255) return undefined;
    if (n < 16) return BASE[n];
    if (n >= 232) {
        const v = 8 + (n - 232) * 10;
        return `rgb(${v},${v},${v})`;
    }
    const i = n - 16;
    const c = (x: number) => (x === 0 ? 0 : 55 + x * 40);
    return `rgb(${c(Math.floor(i / 36))},${c(Math.floor(i / 6) % 6)},${c(i % 6)})`;
}

// eslint-disable-next-line no-control-regex
const ESCAPES = /\x1b\[([0-9;?]*)([A-Za-z])|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[()][A-Za-z0-9]|\x1b[=>]/g;

/** Text after the last carriage return (progress bars and prompts rewrite the line). */
function lastFrame(line: string): string {
    const clean = line.replace(/\r+$/, '');
    const parts = clean.split('\r');
    for (let i = parts.length - 1; i >= 0; i--) {
        // eslint-disable-next-line no-control-regex
        if (parts[i].replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').trim() !== '') return parts[i];
    }
    return parts[parts.length - 1] ?? '';
}

export function parseAnsi(input: string): Segment[] {
    const line = lastFrame(input);
    const out: Segment[] = [];
    let style: Omit<Segment, 'text'> = {};
    let last = 0;
    let match: RegExpExecArray | null;
    ESCAPES.lastIndex = 0;

    const push = (text: string) => {
        if (!text) return;
        const prev = out[out.length - 1];
        if (
            prev &&
            prev.fg === style.fg && prev.bg === style.bg && prev.bold === style.bold &&
            prev.dim === style.dim && prev.italic === style.italic && prev.underline === style.underline
        ) {
            prev.text += text;
        } else {
            out.push({ text, ...style });
        }
    };

    while ((match = ESCAPES.exec(line)) !== null) {
        push(line.slice(last, match.index));
        last = ESCAPES.lastIndex;
        if (match[2] !== 'm') continue;

        const codes = (match[1] || '0').split(';').map((c) => (c === '' ? 0 : Number(c)));
        for (let i = 0; i < codes.length; i++) {
            const c = codes[i];
            if (c === 0) style = {};
            else if (c === 1) style = { ...style, bold: true };
            else if (c === 2) style = { ...style, dim: true };
            else if (c === 3) style = { ...style, italic: true };
            else if (c === 4) style = { ...style, underline: true };
            else if (c === 22) style = { ...style, bold: undefined, dim: undefined };
            else if (c === 23) style = { ...style, italic: undefined };
            else if (c === 24) style = { ...style, underline: undefined };
            else if (c >= 30 && c <= 37) style = { ...style, fg: BASE[c - 30] };
            else if (c >= 90 && c <= 97) style = { ...style, fg: BASE[c - 90 + 8] };
            else if (c >= 40 && c <= 47) style = { ...style, bg: BASE[c - 40] };
            else if (c >= 100 && c <= 107) style = { ...style, bg: BASE[c - 100 + 8] };
            else if (c === 39) style = { ...style, fg: undefined };
            else if (c === 49) style = { ...style, bg: undefined };
            else if (c === 38 || c === 48) {
                const key = c === 38 ? 'fg' : 'bg';
                if (codes[i + 1] === 5) {
                    style = { ...style, [key]: color256(codes[i + 2]) };
                    i += 2;
                } else if (codes[i + 1] === 2) {
                    style = { ...style, [key]: `rgb(${codes[i + 2] ?? 0},${codes[i + 3] ?? 0},${codes[i + 4] ?? 0})` };
                    i += 4;
                }
            }
        }
    }
    push(line.slice(last));

    // eslint-disable-next-line no-control-regex
    return out.map((s) => ({ ...s, text: s.text.replace(/[\x00-\x08\x0b-\x1f\x7f]/g, '') })).filter((s) => s.text !== '');
}

export const plainText = (segments: Segment[]) => segments.map((s) => s.text).join('');

export type Level = 'info' | 'warn' | 'error';

export function levelOf(text: string): Level {
    if (/\b(ERROR|SEVERE|FATAL|CRITICAL)\b|Exception\b|^\s*Caused by:|^\s+at [\w$.<>]+\(.*\)\s*$|\[(?:ERR|ERROR)\]/.test(text)) {
        return 'error';
    }
    if (/\b(WARN|WARNING)\b|\[WARN/.test(text)) return 'warn';
    return 'info';
}
