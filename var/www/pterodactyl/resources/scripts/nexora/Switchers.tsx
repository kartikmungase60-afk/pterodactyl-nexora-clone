/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:2d46b18a06
 */
import { useEffect, useRef, useState } from 'react';
import Fa from '@/nexora/Fa';
import { enabledLanguages, setLang, setMode, t, useLang, useMode } from '@/nexora/i18n';

export function FlagImg({ code }: { code: string }) {
    // The bundled flag first, the CDN only if the file is missing.
    return (
        <img
            className={'nx-tb-flag'}
            src={`/nexora/flags/${code}.svg`}
            onError={(e) => {
                const img = e.currentTarget;
                if (!img.dataset.fallback) {
                    img.dataset.fallback = '1';
                    img.src = `https://flagcdn.com/w40/${code}.png`;
                }
            }}
            alt={''}
            draggable={false}
        />
    );
}

/** Language dropdown with flags. */
export function LanguageMenu() {
    const lang = useLang();
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!open) return;
        const close = (e: MouseEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
        };
        const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
        document.addEventListener('mousedown', close);
        document.addEventListener('keydown', esc);
        return () => {
            document.removeEventListener('mousedown', close);
            document.removeEventListener('keydown', esc);
        };
    }, [open]);

    const languages = enabledLanguages();
    const current = languages.find((l) => l.code === lang) ?? languages[0];

    return (
        <div className={'nx-tb-lang'} ref={ref}>
            <button
                type={'button'}
                className={'nx-tb-pill'}
                onClick={() => setOpen((v) => !v)}
                aria-haspopup={'listbox'}
                aria-expanded={open}
                title={t('top.language')}
            >
                <FlagImg code={current.flag} />
                <span>{current.code.toUpperCase()}</span>
                <Fa icon={'chevron-down'} className={'nx-tb-caret'} />
            </button>
            {open && (
                <div className={'nx-tb-menu'} role={'listbox'}>
                    {languages.map((l) => (
                        <button
                            key={l.code}
                            type={'button'}
                            role={'option'}
                            aria-selected={l.code === lang}
                            onClick={() => {
                                setLang(l.code);
                                setOpen(false);
                            }}
                        >
                            <FlagImg code={l.flag} />
                            <span>{l.label}</span>
                            {l.code === lang && <Fa icon={'check'} className={'nx-tb-check'} />}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

/** Dark / light toggle. */
export function ModeToggle() {
    const mode = useMode();
    useLang();
    const label = mode === 'dark' ? t('top.light') : t('top.dark');
    return (
        <button
            type={'button'}
            className={'nx-tb-icon'}
            data-nx-mode-toggle={''}
            onClick={() => setMode(mode === 'dark' ? 'light' : 'dark')}
            title={label}
            aria-label={label}
        >
            <Fa icon={mode === 'dark' ? 'sun' : 'moon'} />
        </button>
    );
}
