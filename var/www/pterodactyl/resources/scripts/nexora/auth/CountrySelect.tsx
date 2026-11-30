/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:07381131f7
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import Fa from '@/nexora/Fa';
import { getNexoraConfig } from '@/nexora/config';
import { t, useLang } from '@/nexora/i18n';
import { COUNTRY_CODES, countryLanguage, countryName, flagUrl, guessCountry } from '@/nexora/auth/countries';

interface Props {
    value: string;
    onChange: (code: string) => void;
    onBlur?: () => void;
    error?: string;
    disabled?: boolean;
    /** Show which language the account will start in. */
    showLanguage?: boolean;
}

/** Lower case without accents, so "srb", "Србија" and "cote" all match. */
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase();

/**
 * Sign up country (1.55.0): a searchable list with flags in the style of the sign in inputs.
 * Names are in the visitor's language; the country of the browser is listed first.
 */
export default function CountrySelect({ value, onChange, onBlur, error, disabled, showLanguage }: Props) {
    const lang = useLang();
    const id = useId();
    const icons = getNexoraConfig().auth.icons !== false;
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [active, setActive] = useState(0);
    const root = useRef<HTMLDivElement>(null);
    const list = useRef<HTMLUListElement>(null);
    const button = useRef<HTMLButtonElement>(null);
    const guess = useMemo(guessCountry, []);

    const all = useMemo(() => {
        const items = COUNTRY_CODES.map((code) => {
            const name = countryName(code, lang);
            return { code, name, search: fold(`${name} ${countryName(code, 'en')} ${code}`) };
        });
        items.sort((a, b) => a.name.localeCompare(b.name, lang === 'zh-tw' ? 'zh-Hant' : lang));
        return items;
    }, [lang]);

    const items = useMemo(() => {
        const q = fold(query.trim());
        if (q) {
            // Names that start with the text first, then the rest that contain it.
            const hits = all.filter((c) => c.search.includes(q));
            return [...hits.filter((c) => fold(c.name).startsWith(q)), ...hits.filter((c) => !fold(c.name).startsWith(q))];
        }
        const top = guess ? all.find((c) => c.code === guess) : undefined;
        return top ? [top, ...all.filter((c) => c !== top)] : all;
    }, [all, query, guess]);

    useEffect(() => {
        if (!open) return;
        const close = (e: MouseEvent) => {
            if (root.current && !root.current.contains(e.target as Node)) {
                setOpen(false);
                onBlur?.();
            }
        };
        document.addEventListener('mousedown', close);
        return () => document.removeEventListener('mousedown', close);
    }, [open, onBlur]);

    useEffect(() => {
        if (!open) return;
        const at = Math.max(0, items.findIndex((c) => c.code === value));
        setActive(query ? 0 : at);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, query]);

    useEffect(() => {
        if (!open) return;
        list.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
    }, [active, open]);

    const pick = (code: string) => {
        onChange(code);
        setOpen(false);
        setQuery('');
        onBlur?.();
        button.current?.focus();
    };

    const onKey = (e: KeyboardEvent) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((i) => Math.min(items.length - 1, i + 1));
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((i) => Math.max(0, i - 1));
        } else if (e.key === 'Enter') {
            e.preventDefault();
            if (items[active]) pick(items[active].code);
        } else if (e.key === 'Escape') {
            e.preventDefault();
            setOpen(false);
            button.current?.focus();
        } else if (e.key === 'Tab') {
            setOpen(false);
        }
    };

    const startLang = value && showLanguage ? countryLanguage(value) : null;

    return (
        <div className={'nx-ai nx-cs'} ref={root} data-open={open ? '' : undefined}>
            <label className={'nx-ai-label'} id={`${id}-label`} htmlFor={`${id}-button`}>
                {t('auth.country')}
            </label>
            <div className={'nx-cs-anchor'}>
                <button
                    ref={button}
                    id={`${id}-button`}
                    type={'button'}
                    className={'nx-ai-box nx-cs-button'}
                    data-error={error ? '' : undefined}
                    data-disabled={disabled ? '' : undefined}
                    disabled={disabled}
                    aria-haspopup={'listbox'}
                    aria-expanded={open}
                    aria-labelledby={`${id}-label ${id}-button`}
                    onClick={() => setOpen((o) => !o)}
                    onKeyDown={(e) => {
                        if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
                            e.preventDefault();
                            setOpen(true);
                        }
                    }}
                >
                    {value ? (
                        <img className={'nx-cs-flag'} src={flagUrl(value)} alt={''} width={22} height={16} />
                    ) : (
                        icons && <Fa icon={'earth-europe'} className={'nx-ai-icon'} />
                    )}
                    <span className={'nx-cs-value'} data-empty={value ? undefined : ''}>
                        {value ? countryName(value, lang) : t('auth.countryPick')}
                    </span>
                    <Fa icon={'chevron-down'} className={'nx-cs-caret'} />
                </button>

                {open && (
                    <div className={'nx-cs-pop'}>
                        <div className={'nx-cs-search'}>
                            <Fa icon={'magnifying-glass'} />
                            <input
                                autoFocus
                                type={'text'}
                                value={query}
                                placeholder={t('auth.countrySearch')}
                                onChange={(e) => setQuery(e.target.value)}
                                onKeyDown={onKey}
                                aria-controls={`${id}-list`}
                                aria-activedescendant={items[active] ? `${id}-${items[active].code}` : undefined}
                                autoComplete={'off'}
                                spellCheck={false}
                            />
                        </div>
                        <ul className={'nx-cs-list'} role={'listbox'} id={`${id}-list`} ref={list} aria-labelledby={`${id}-label`}>
                            {items.map((c, i) => (
                                <li
                                    key={c.code}
                                    id={`${id}-${c.code}`}
                                    role={'option'}
                                    aria-selected={c.code === value}
                                    data-index={i}
                                    data-active={i === active ? '' : undefined}
                                    data-guess={!query && i === 0 && c.code === guess ? '' : undefined}
                                    onMouseEnter={() => setActive(i)}
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => pick(c.code)}
                                >
                                    <img src={flagUrl(c.code)} alt={''} width={22} height={16} loading={'lazy'} />
                                    <span>{c.name}</span>
                                    {c.code === value && <Fa icon={'check'} className={'nx-cs-check'} />}
                                </li>
                            ))}
                            {!items.length && <li className={'nx-cs-empty'}>{t('auth.countryNone')}</li>}
                        </ul>
                    </div>
                )}
            </div>

            {error ? (
                <p className={'nx-ai-error'}>{error}</p>
            ) : startLang ? (
                <p className={'nx-cs-hint'}>
                    <img src={flagUrl(startLang.flag)} alt={''} width={16} height={12} />
                    <span>{t('auth.countryLang', { lang: startLang.label })}</span>
                </p>
            ) : null}
        </div>
    );
}
