/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:16aa70013e
 */
import { useMemo, useState } from 'react';
import Fa from '@/nexora/Fa';
import { McText } from '@/nexora/minecraft/motd';
import MotdInline from '@/nexora/minecraft/MotdInline';
import { loadSaved, MOTD_PRESETS as PRESETS, PRESET_CATEGORIES, storeSaved, toLegacy } from '@/nexora/minecraft/motdPresets';
import type { PresetCategory, SavedPreset } from '@/nexora/minecraft/motdPresets';

/*
 * MOTD Creator: two lines of Minecraft "§" formatted text with
 *  - one-click colours / styles that wrap the selected text (or insert at the cursor),
 *  - HEX colours and gradients (§x codes, Paper / Spigot 1.16+),
 *  - 40+ ready-made presets in categories (plus your own saved ones), centering, a live preview and the raw code.
 */


/* ----------------------------------------------------------- helpers */

const CODE = /§(x(§[0-9a-f]){6}|[0-9a-fk-or])/gi;

export const stripCodes = (s: string) => s.replace(new RegExp(CODE.source, 'gi'), '');

const NARROW: Record<string, number> = { '!': 2, ',': 2, '.': 2, ':': 2, ';': 2, i: 2, '|': 2, "'": 2, l: 3, '`': 3, I: 4, t: 4, '[': 4, ']': 4, ' ': 4, '"': 5, '(': 5, ')': 5, '*': 5, '<': 5, '>': 5, f: 5, k: 5, '{': 5, '}': 5, '@': 7, '~': 7 };

/** Width in Minecraft pixels (the server list is about 270px wide). */
export function pixelWidth(text: string): number {
    let w = 0;
    let bold = false;
    const chars = Array.from(text);
    for (let i = 0; i < chars.length; i++) {
        if (chars[i] === '§' && i + 1 < chars.length) {
            const c = chars[i + 1].toLowerCase();
            if (c === 'l') bold = true;
            else if (c === 'r' || /[0-9a-f]/.test(c)) bold = false;
            if (c === 'x') i += 12;
            i++;
            continue;
        }
        w += (NARROW[chars[i]] ?? 6) + (bold ? 1 : 0);
    }
    return w;
}

/* ----------------------------------------------------------- component */

interface Props {
    value: string;
    onChange: (value: string) => void;
    serverName: string;
    icon?: string;
    hex?: boolean;
    players?: { online: number; max: number };
    onIcon?: () => void;
    onIconFile?: (file: File) => void;
    onDefaultIcon?: () => void;
    onRemoveIcon?: () => void;
    iconBusy?: boolean;
}

/** MOTD editor in the server list preview, with ready-made presets below. */
export default function MotdStudio({ value, onChange, serverName, icon, hex = true, players, onIcon, onIconFile, onDefaultIcon, onRemoveIcon, iconBusy }: Props) {
    const [cat, setCat] = useState<PresetCategory | 'all' | 'mine'>('all');
    const [saved, setSaved] = useState<SavedPreset[]>(() => loadSaved());
    const [naming, setNaming] = useState<string | null>(null);
    const name = serverName || 'My Server';
    const fit = (text: string) => (hex ? text : toLegacy(text));

    const list = useMemo(() => PRESETS.filter((p) => cat === 'all' || p.cat === cat), [cat]);

    const apply = (lines: [string, string]) => onChange(`${fit(lines[0])}\n${fit(lines[1])}`);

    const persist = (next: SavedPreset[]) => {
        setSaved(next);
        storeSaved(next);
    };
    const saveCurrent = () => {
        const label = (naming ?? '').trim();
        if (!label) return;
        persist([{ id: String(Date.now()), name: label.slice(0, 32), value }, ...saved]);
        setNaming(null);
        setCat('mine');
    };

    return (
        <div className={'motd motd-studio'}>
            <MotdInline
                value={value}
                onChange={onChange}
                serverName={serverName}
                icon={icon}
                hex={hex}
                players={players}
                onIcon={onIcon}
                onIconFile={onIconFile}
                onRemoveIcon={onRemoveIcon}
                iconBusy={iconBusy}
            />

            <div className={'mi-iconbar'}>
                <div className={'mi-iconbar-text'}>
                    <strong>Server icon</strong>
                    <small>Drop an image on the icon or upload one. It is cropped to a square and saved as a 64×64 PNG (server-icon.png).</small>
                </div>
                <div className={'mi-iconbar-actions'}>
                    {onIcon && (
                        <button type={'button'} className={'nx-btn nx-btn-sm'} onClick={onIcon} disabled={iconBusy}>
                            <Fa icon={iconBusy ? 'circle-notch' : 'upload'} className={iconBusy ? 'fa-spin' : undefined} /> Upload
                        </button>
                    )}
                    {onDefaultIcon && (
                        <button type={'button'} className={'nx-btn nx-btn-sm'} onClick={onDefaultIcon} disabled={iconBusy}>
                            <Fa icon={'image'} /> Use default
                        </button>
                    )}
                    {icon && onRemoveIcon && (
                        <button type={'button'} className={'nx-btn nx-btn-sm'} onClick={onRemoveIcon} disabled={iconBusy}>
                            <Fa icon={'trash'} /> Remove
                        </button>
                    )}
                </div>
            </div>

            <p className={'motd-hint'}>Click a line and type. Select text and press a colour or style to format it; with nothing selected the whole line changes.</p>

            <div className={'mp'}>
                <div className={'mp-head'}>
                    <strong>
                        <Fa icon={'swatchbook'} /> Presets
                    </strong>
                    {naming === null ? (
                        <button type={'button'} className={'nx-link-btn'} onClick={() => setNaming('')}>
                            <Fa icon={'floppy-disk'} /> Save current as preset
                        </button>
                    ) : (
                        <span className={'mp-save'}>
                            <input
                                autoFocus
                                value={naming}
                                maxLength={32}
                                placeholder={'Preset name'}
                                onChange={(e) => setNaming(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') saveCurrent();
                                    if (e.key === 'Escape') setNaming(null);
                                }}
                            />
                            <button type={'button'} className={'nx-btn nx-btn-primary nx-btn-sm'} onClick={saveCurrent} disabled={!naming.trim()}>
                                Save
                            </button>
                            <button type={'button'} className={'nx-btn nx-btn-sm'} onClick={() => setNaming(null)}>
                                Cancel
                            </button>
                        </span>
                    )}
                </div>
                <div className={'mp-cats'} role={'tablist'}>
                    {PRESET_CATEGORIES.map((c) => (
                        <button key={c.id} type={'button'} role={'tab'} aria-selected={cat === c.id} data-active={cat === c.id || undefined} onClick={() => setCat(c.id)}>
                            <Fa icon={c.icon} /> {c.label}
                            {c.id === 'mine' && saved.length > 0 && <em>{saved.length}</em>}
                        </button>
                    ))}
                </div>

                {cat === 'mine' ? (
                    saved.length === 0 ? (
                        <p className={'motd-hint'}>Nothing saved yet. Make a MOTD you like and press “Save current as preset” (kept in this browser).</p>
                    ) : (
                        <div className={'motd-presets'}>
                            {saved.map((p) => (
                                <div key={p.id} className={'motd-preset-wrap'}>
                                    <button type={'button'} className={'motd-preset'} onClick={() => onChange(p.value)}>
                                        <span className={'motd-preset-name'}>{p.name}</span>
                                        <span className={'motd-preset-text'}>
                                            <McText text={p.value} />
                                        </span>
                                    </button>
                                    <button type={'button'} className={'motd-preset-del'} aria-label={'Delete preset'} onClick={() => persist(saved.filter((x) => x.id !== p.id))}>
                                        <Fa icon={'xmark'} />
                                    </button>
                                </div>
                            ))}
                        </div>
                    )
                ) : (
                    <div className={'motd-presets'}>
                        {list.map((p) => {
                            const lines = p.lines(name);
                            const current = value === `${fit(lines[0])}\n${fit(lines[1])}`;
                            return (
                                <button key={p.id} type={'button'} className={'motd-preset'} data-current={current || undefined} onClick={() => apply(lines)}>
                                    <span className={'motd-preset-name'}>
                                        {p.name}
                                        {p.hex && <i>HEX</i>}
                                    </span>
                                    <span className={'motd-preset-text'}>
                                        <McText text={`${fit(lines[0])}\n${fit(lines[1])}`} />
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
}
