/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:086575d554
 */
import { useEffect, useRef, useState } from 'react';
import Fa from '@/nexora/Fa';
import { getNexoraConfig } from '@/nexora/config';
import { request } from '@/nexora/dashboard/api';
import type { CardStyleName } from '@/nexora/config';
import { t, useLang } from '@/nexora/i18n';

export type CardStyle = CardStyleName;

const STYLES: {
    key: CardStyle;
    label:
        | 'dash.styleRow'
        | 'dash.styleGrid'
        | 'dash.styleBanner'
        | 'dash.styleCompact'
        | 'dash.styleShowcase'
        | 'dash.stylePoster'
        | 'dash.styleHud'
        | 'dash.styleArena'
        | 'dash.styleTable'
        | 'dash.styleTile'
        | 'dash.styleSplit'
        | 'dash.styleMinimal';
    icon: string;
}[] = [
    { key: 'row', label: 'dash.styleRow', icon: 'list' },
    { key: 'grid', label: 'dash.styleGrid', icon: 'table-cells-large' },
    { key: 'banner', label: 'dash.styleBanner', icon: 'image' },
    { key: 'compact', label: 'dash.styleCompact', icon: 'bars' },
    // 1.8.15: gaming styles
    { key: 'showcase', label: 'dash.styleShowcase', icon: 'panorama' },
    { key: 'poster', label: 'dash.stylePoster', icon: 'id-card' },
    { key: 'hud', label: 'dash.styleHud', icon: 'crosshairs' },
    { key: 'arena', label: 'dash.styleArena', icon: 'gamepad' },
    // 1.8.30
    { key: 'table', label: 'dash.styleTable', icon: 'table-list' },
    { key: 'tile', label: 'dash.styleTile', icon: 'grip' },
    { key: 'split', label: 'dash.styleSplit', icon: 'table-columns' },
    { key: 'minimal', label: 'dash.styleMinimal', icon: 'minus' },
];

const STORAGE = 'nexora:card-style';

/** Small drawing of each style, in the theme colours. */
function Sketch({ kind }: { kind: CardStyle }) {
    const box = 'var(--nx-soft)';
    const line = 'currentColor';
    return (
        <svg viewBox={'0 0 64 40'} aria-hidden className={'nx-csp-sketch'}>
            {kind === 'row' &&
                [4, 16, 28].map((y) => (
                    <g key={y}>
                        <rect x={2} y={y} width={60} height={9} rx={2.5} fill={box} stroke={line} strokeOpacity={0.25} />
                        <circle cx={7} cy={y + 4.5} r={1.6} fill={'var(--nx-ok)'} />
                        <rect x={11} y={y + 2.5} width={14} height={2} rx={1} fill={line} opacity={0.7} />
                        <rect x={11} y={y + 5.5} width={9} height={1.5} rx={0.75} fill={line} opacity={0.35} />
                        <rect x={32} y={y + 3.5} width={14} height={2} rx={1} fill={line} opacity={0.35} />
                        <rect x={51} y={y + 2.5} width={8} height={4} rx={1.5} fill={'var(--primary)'} />
                    </g>
                ))}
            {kind === 'grid' &&
                [
                    [2, 3],
                    [33, 3],
                    [2, 21],
                    [33, 21],
                ].map(([x, y]) => (
                    <g key={`${x}-${y}`}>
                        <rect x={x} y={y} width={29} height={16} rx={3} fill={box} stroke={line} strokeOpacity={0.25} />
                        <rect x={x + 3} y={y + 3} width={5} height={5} rx={1.5} fill={line} opacity={0.4} />
                        <rect x={x + 10} y={y + 4} width={12} height={2} rx={1} fill={line} opacity={0.7} />
                        {[0, 1, 2].map((i) => (
                            <rect key={i} x={x + 3 + i * 8.3} y={y + 11} width={7} height={2.5} rx={1} fill={'var(--primary)'} opacity={0.6} />
                        ))}
                    </g>
                ))}
            {kind === 'banner' &&
                [2, 23, 44].map((x) => (
                    <g key={x}>
                        <rect x={x} y={4} width={18} height={32} rx={3} fill={box} stroke={line} strokeOpacity={0.25} />
                        <rect x={x} y={4} width={18} height={12} rx={3} fill={'var(--primary)'} opacity={0.55} />
                        <rect x={x + 3} y={13} width={6} height={6} rx={1.5} fill={'var(--card)'} stroke={line} strokeOpacity={0.3} />
                        <rect x={x + 3} y={22} width={11} height={2} rx={1} fill={line} opacity={0.7} />
                        <rect x={x + 3} y={29} width={12} height={4} rx={1.5} fill={'var(--primary)'} />
                    </g>
                ))}
            {kind === 'showcase' &&
                [2, 33].map((x) => (
                    <g key={x}>
                        <rect x={x} y={2} width={29} height={36} rx={3} fill={box} stroke={line} strokeOpacity={0.25} />
                        <rect x={x} y={2} width={29} height={16} rx={3} fill={'var(--primary)'} opacity={0.6} />
                        <rect x={x + 3} y={13} width={8} height={8} rx={2} fill={'var(--card)'} stroke={line} strokeOpacity={0.3} />
                        <rect x={x + 13} y={15} width={12} height={2.2} rx={1} fill={line} opacity={0.8} />
                        {[0, 1, 2].map((i) => (
                            <rect key={i} x={x + 3 + i * 8} y={25} width={7} height={5} rx={1.2} fill={line} opacity={0.18} />
                        ))}
                        <rect x={x + 3} y={32} width={23} height={3.5} rx={1.2} fill={'var(--primary)'} />
                    </g>
                ))}
            {kind === 'poster' &&
                [2, 23, 44].map((x) => (
                    <g key={x}>
                        <rect x={x} y={2} width={18} height={36} rx={3} fill={'var(--primary)'} opacity={0.5} />
                        <rect x={x} y={18} width={18} height={20} rx={3} fill={'#000'} opacity={0.55} />
                        <rect x={x + 3} y={22} width={11} height={2} rx={1} fill={'#fff'} opacity={0.9} />
                        <rect x={x + 3} y={27} width={12} height={2.5} rx={1} fill={'#fff'} opacity={0.3} />
                        <rect x={x + 3} y={32} width={12} height={3.5} rx={1.2} fill={'var(--primary)'} />
                    </g>
                ))}
            {kind === 'hud' &&
                [2, 33].map((x) => (
                    <g key={x}>
                        <rect x={x} y={4} width={29} height={32} rx={1} fill={box} stroke={line} strokeOpacity={0.2} />
                        <path d={`M${x} 9V4h5M${x + 24} 4h5v5M${x} 31v5h5M${x + 24} 36h5v-5`} stroke={'var(--nx-ok)'} strokeWidth={1.2} fill={'none'} />
                        <rect x={x + 3} y={9} width={6} height={6} fill={line} opacity={0.35} />
                        <rect x={x + 11} y={10} width={13} height={2} fill={line} opacity={0.75} />
                        {[0, 1, 2].map((i) => (
                            <g key={i}>
                                {[0, 1, 2, 3, 4].map((j) => (
                                    <rect key={j} x={x + 3 + j * 4.8} y={20 + i * 5} width={3.6} height={2.4} fill={j < 4 - i ? 'var(--nx-ok)' : line} opacity={j < 4 - i ? 0.85 : 0.2} />
                                ))}
                            </g>
                        ))}
                    </g>
                ))}
            {kind === 'arena' &&
                [3, 22].map((y) => (
                    <g key={y}>
                        <rect x={2} y={y} width={60} height={16} rx={3} fill={box} stroke={line} strokeOpacity={0.25} />
                        <path d={`M2 ${y + 3}a3 3 0 0 1 3-3h18l-5 16H5a3 3 0 0 1-3-3z`} fill={'var(--primary)'} opacity={0.6} />
                        <rect x={24} y={y + 3} width={16} height={2.2} rx={1} fill={line} opacity={0.75} />
                        {[0, 1, 2].map((i) => (
                            <rect key={i} x={24 + i * 9} y={y + 9} width={8} height={4} rx={1} fill={line} opacity={0.18} />
                        ))}
                        <rect x={53} y={y + 3} width={6} height={4} rx={1.2} fill={'var(--primary)'} />
                    </g>
                ))}
            {kind === 'table' && (
                <g>
                    <rect x={2} y={3} width={60} height={34} rx={3} fill={box} stroke={line} strokeOpacity={0.25} />
                    <rect x={2} y={3} width={60} height={7} rx={3} fill={line} opacity={0.12} />
                    {[12, 20, 28].map((y) => (
                        <g key={y}>
                            <rect x={2} y={y - 1.5} width={60} height={0.6} fill={line} opacity={0.25} />
                            <circle cx={6} cy={y + 2} r={1.3} fill={'var(--nx-ok)'} />
                            <rect x={10} y={y + 1} width={14} height={2} rx={1} fill={line} opacity={0.7} />
                            <rect x={30} y={y + 1} width={9} height={2} rx={1} fill={line} opacity={0.35} />
                            <rect x={43} y={y + 1} width={7} height={2} rx={1} fill={'var(--primary)'} opacity={0.7} />
                            <rect x={53} y={y + 1} width={6} height={2} rx={1} fill={line} opacity={0.35} />
                        </g>
                    ))}
                </g>
            )}
            {kind === 'tile' &&
                [
                    [2, 3],
                    [23, 3],
                    [44, 3],
                    [2, 21],
                    [23, 21],
                    [44, 21],
                ].map(([x, y]) => (
                    <g key={`${x}-${y}`}>
                        <rect x={x} y={y} width={18} height={16} rx={3} fill={box} stroke={line} strokeOpacity={0.25} />
                        <rect x={x + 6} y={y + 2.5} width={6} height={6} rx={1.8} fill={'var(--primary)'} opacity={0.65} />
                        <rect x={x + 3} y={y + 10.5} width={12} height={1.8} rx={0.9} fill={line} opacity={0.7} />
                        <rect x={x + 3} y={y + 13} width={12} height={1} rx={0.5} fill={line} opacity={0.2} />
                    </g>
                ))}
            {kind === 'split' &&
                [3, 21].map((y) => (
                    <g key={y}>
                        <rect x={2} y={y} width={60} height={16} rx={3} fill={box} stroke={line} strokeOpacity={0.25} />
                        <rect x={5} y={y + 3} width={6} height={6} rx={1.5} fill={line} opacity={0.4} />
                        <rect x={13} y={y + 4} width={14} height={2} rx={1} fill={line} opacity={0.7} />
                        <rect x={5} y={y + 11} width={22} height={2} rx={1} fill={line} opacity={0.25} />
                        <rect x={31} y={y + 2} width={0.6} height={12} fill={line} opacity={0.3} />
                        {[0, 1, 2].map((i) => (
                            <g key={i}>
                                <rect x={34 + i * 9.5} y={y + 3} width={7} height={2} rx={1} fill={line} opacity={0.6} />
                                <rect x={34 + i * 9.5} y={y + 10} width={7} height={3} rx={1} fill={'var(--primary)'} opacity={0.35 + i * 0.2} />
                            </g>
                        ))}
                    </g>
                ))}
            {kind === 'minimal' &&
                [5, 14, 23, 32].map((y) => (
                    <g key={y}>
                        <circle cx={5} cy={y + 2} r={1.3} fill={'var(--nx-ok)'} />
                        <rect x={9} y={y + 1} width={18} height={2} rx={1} fill={line} opacity={0.7} />
                        <rect x={40} y={y + 1} width={14} height={2} rx={1} fill={line} opacity={0.3} />
                        <rect x={2} y={y + 6} width={60} height={0.6} fill={line} opacity={0.25} />
                    </g>
                ))}
            {kind === 'compact' &&
                [3, 10, 17, 24, 31].map((y) => (
                    <g key={y}>
                        <rect x={2} y={y} width={60} height={5.5} rx={1.5} fill={box} stroke={line} strokeOpacity={0.2} />
                        <circle cx={5.5} cy={y + 2.75} r={1.2} fill={'var(--nx-ok)'} />
                        <rect x={9} y={y + 1.75} width={16} height={2} rx={1} fill={line} opacity={0.6} />
                        <rect x={36} y={y + 1.75} width={16} height={2} rx={1} fill={line} opacity={0.3} />
                    </g>
                ))}
        </svg>
    );
}

/**
 * The user's own card style (1.57.0), saved on the account (and in this browser right away).
 * Returns the style to use and a setter; null = the admin's default.
 */
export function useCardStyle(): [CardStyle, CardStyle | null, (style: CardStyle | null) => void] {
    const config = getNexoraConfig();
    const fallback = config.layout.cardStyle ?? 'row';
    const allowed = config.layout.cardStyleUser !== false;
    const [own, setOwn] = useState<CardStyle | null>(() => {
        if (!allowed) return null;
        if (config.me && config.me.cardStyle !== undefined) return config.me.cardStyle ?? null;
        try {
            const saved = window.localStorage.getItem(STORAGE);
            return STYLES.some((s) => s.key === saved) ? (saved as CardStyle) : null;
        } catch {
            return null;
        }
    });

    const set = (style: CardStyle | null) => {
        setOwn(style);
        try {
            if (style) window.localStorage.setItem(STORAGE, style);
            else window.localStorage.removeItem(STORAGE);
        } catch {
            // private mode: only for this visit
        }
        if (config.me) {
            config.me.cardStyle = style;
            request('POST', '/nexora/api/prefs/card_style', { value: style }).catch(() => undefined);
        }
    };

    return [allowed && own ? own : fallback, allowed ? own : null, set];
}

/** "Card style" button next to "New folder": the four styles with a small drawing each, and Default. */
export default function CardStylePicker({ current, own, onPick }: { current: CardStyle; own: CardStyle | null; onPick: (s: CardStyle | null) => void }) {
    useLang();
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);
    const fallback = getNexoraConfig().layout.cardStyle ?? 'row';
    const active = STYLES.find((s) => s.key === current) ?? STYLES[0];

    useEffect(() => {
        if (!open) return;
        const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
        const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
        document.addEventListener('mousedown', close);
        document.addEventListener('keydown', esc);
        return () => {
            document.removeEventListener('mousedown', close);
            document.removeEventListener('keydown', esc);
        };
    }, [open]);

    const pick = (s: CardStyle | null) => {
        onPick(s);
        setOpen(false);
    };

    return (
        <div className={'nx-csp'} ref={ref}>
            <button type={'button'} className={'nx-btn'} onClick={() => setOpen((v) => !v)} aria-haspopup={'dialog'} aria-expanded={open} title={t('dash.cardStyle')}>
                <Fa icon={active.icon} /> <span className={'nx-csp-label'}>{t('dash.cardStyle')}</span>
                <Fa icon={'chevron-down'} className={'nx-csp-caret'} />
            </button>
            {open && (
                <div className={'nx-csp-pop'} role={'dialog'} aria-label={t('dash.cardStyle')}>
                    <p className={'nx-csp-title'}>{t('dash.cardStyle')}</p>
                    <div className={'nx-csp-grid'}>
                        {STYLES.map((s) => (
                            <button key={s.key} type={'button'} className={'nx-csp-opt'} aria-pressed={current === s.key} onClick={() => pick(s.key)}>
                                <Sketch kind={s.key} />
                                <span>
                                    <Fa icon={s.icon} /> {t(s.label)}
                                </span>
                                {current === s.key && <Fa icon={'circle-check'} className={'nx-csp-check'} />}
                            </button>
                        ))}
                    </div>
                    <button type={'button'} className={'nx-csp-default'} aria-pressed={own === null} onClick={() => pick(null)}>
                        <Fa icon={own === null ? 'circle-check' : 'rotate-left'} />
                        {t('dash.styleDefault', { style: t((STYLES.find((s) => s.key === fallback) ?? STYLES[0]).label) })}
                    </button>
                </div>
            )}
        </div>
    );
}
