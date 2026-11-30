/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:8a348ce09f
 */
import { useEffect, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';

export const MC_COLORS: Record<string, string> = {
    '0': '#000000', '1': '#0000AA', '2': '#00AA00', '3': '#00AAAA', '4': '#AA0000', '5': '#AA00AA', '6': '#FFAA00', '7': '#AAAAAA',
    '8': '#555555', '9': '#5555FF', a: '#55FF55', b: '#55FFFF', c: '#FF5555', d: '#FF55FF', e: '#FFFF55', f: '#FFFFFF',
};

export const MC_COLOR_NAMES: Record<string, string> = {
    '0': 'Black', '1': 'Dark Blue', '2': 'Dark Green', '3': 'Dark Aqua', '4': 'Dark Red', '5': 'Dark Purple', '6': 'Gold', '7': 'Gray',
    '8': 'Dark Gray', '9': 'Blue', a: 'Green', b: 'Aqua', c: 'Red', d: 'Light Purple', e: 'Yellow', f: 'White',
};

/** Renders legacy "§" formatted text (colours, bold, italic, underline, strike, obfuscated, reset, §x hex). */
export function McText({ text, base = '#AAAAAA' }: { text: string; base?: string }) {
    const out: ReactNode[] = [];
    let style: { color: string; b?: boolean; i?: boolean; u?: boolean; s?: boolean; k?: boolean } = { color: base };
    let buf = '';
    let key = 0;
    const flush = () => {
        if (!buf) return;
        const css: CSSProperties = {
            color: style.color,
            fontWeight: style.b ? 700 : undefined,
            fontStyle: style.i ? 'italic' : undefined,
            textDecoration: [style.u && 'underline', style.s && 'line-through'].filter(Boolean).join(' ') || undefined,
        };
        out.push(
            <span key={key++} style={css}>
                {style.k ? <Obfuscated text={buf} /> : buf}
            </span>
        );
        buf = '';
    };
    const chars = Array.from(text);
    for (let i = 0; i < chars.length; i++) {
        const ch = chars[i];
        if (ch === '§' && i + 1 < chars.length) {
            const code = chars[i + 1].toLowerCase();
            if (code === 'x' && i + 13 < chars.length + 0) {
                const hex = [3, 5, 7, 9, 11, 13].map((o) => chars[i + o]).join('');
                if (/^[0-9a-f]{6}$/i.test(hex)) {
                    flush();
                    style = { color: `#${hex}` };
                    i += 13;
                    continue;
                }
            }
            if (code in MC_COLORS) {
                flush();
                style = { color: MC_COLORS[code] };
                i++;
                continue;
            }
            if ('klmnor'.includes(code)) {
                flush();
                if (code === 'r') style = { color: base };
                else style = { ...style, [code === 'l' ? 'b' : code === 'o' ? 'i' : code === 'n' ? 'u' : code === 'm' ? 's' : 'k']: true };
                i++;
                continue;
            }
        }
        if (ch === '\n') {
            flush();
            out.push(<br key={key++} />);
            continue;
        }
        buf += ch;
    }
    flush();
    return <>{out}</>;
}

/** "minecraft:diamond_sword" -> "Diamond Sword" */
export function itemName(id: string): string {
    return id
        .replace(/^[a-z0-9_.-]+:/, '')
        .split('_')
        .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
        .join(' ');
}

/** Item picture on minecraft.wiki ("Invicon_Diamond_Sword.png"); vanilla items only. */
export function itemIcon(id: string): string | null {
    if (!id.startsWith('minecraft:')) return null;
    return `https://minecraft.wiki/images/Invicon_${itemName(id).replace(/ /g, '_')}.png`;
}

const OBF_CHARS = 'ABCDEFGHJKMNOPQRSUVWXYZabcdeghjmnopqrsuvwxyz0123456789#$%&?+=';

/** §k text: random characters that change constantly, like in game. */
function Obfuscated({ text }: { text: string }) {
    const [tick, setTick] = useState(0);
    useEffect(() => {
        if (typeof window === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
        const t = window.setInterval(() => setTick((n) => n + 1), 90);
        return () => window.clearInterval(t);
    }, []);
    const chars = Array.from(text)
        .map((c) => (c === ' ' ? ' ' : OBF_CHARS[Math.floor(Math.random() * OBF_CHARS.length)]))
        .join('');
    return (
        <span className={'mc-obf'} data-tick={tick % 2} aria-label={text}>
            {chars}
        </span>
    );
}
