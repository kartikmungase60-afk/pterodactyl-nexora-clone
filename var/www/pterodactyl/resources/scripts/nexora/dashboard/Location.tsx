/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:a48549c858
 */
import { useMemo, useState } from 'react';
import Fa from '@/nexora/Fa';
import { useLang } from '@/nexora/i18n';

export interface NodeLocation {
    short: string;
    long: string;
    /** Two letter ISO country code, '' when unknown. */
    country: string;
    /** Uploaded flag picture (Admin → Locations), '' = the country flag. */
    flag?: string;
}

/** All ISO region codes the browser knows a name for, with that name (English), for reverse lookups. */
let reverse: Map<string, string> | null = null;

function names(lang: string): Intl.DisplayNames | null {
    try {
        return new Intl.DisplayNames([lang, 'en'], { type: 'region' });
    } catch {
        return null;
    }
}

function reverseMap(): Map<string, string> {
    if (reverse) return reverse;
    reverse = new Map();
    const en = names('en');
    if (en) {
        const A = 65;
        for (let i = 0; i < 26; i++) {
            for (let j = 0; j < 26; j++) {
                const code = String.fromCharCode(A + i, A + j);
                try {
                    const name = en.of(code);
                    if (name && name !== code) reverse.set(name.toLowerCase(), code.toLowerCase());
                } catch {
                    // not a region
                }
            }
        }
        reverse.set('usa', 'us');
        reverse.set('uk', 'gb');
        reverse.set('england', 'gb');
        reverse.set('holland', 'nl');
        reverse.set('czech republic', 'cz');
    }
    return reverse;
}

/** Best guess of the country code: the panel's own code first, then the short code, then the long name. */
export function countryCode(location?: NodeLocation | null): string {
    if (!location) return '';
    if (/^[a-z]{2}$/i.test(location.country)) return location.country.toLowerCase();
    const short = (location.short || '').trim();
    const m = short.match(/^([a-z]{2})(?:$|[^a-z])/i);
    if (m) return m[1].toLowerCase() === 'uk' ? 'gb' : m[1].toLowerCase();
    const map = reverseMap();
    const long = (location.long || '').toLowerCase();
    if (long) {
        const whole = map.get(long.trim());
        if (whole) return whole;
        // "Frankfurt, Germany" / "Germany - DC1": look for a country name inside the text.
        for (const [name, code] of map) {
            if (name.length > 3 && new RegExp(`(^|[^a-z])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`).test(long)) return code;
        }
    }
    return '';
}

export function useCountry(location?: NodeLocation | null): { code: string; name: string; place: string } {
    const lang = useLang();
    return useMemo(() => {
        const code = countryCode(location);
        let name = '';
        if (code) {
            try {
                name = names(lang)?.of(code.toUpperCase()) ?? '';
            } catch {
                name = '';
            }
            if (name.toLowerCase() === code) name = '';
        }
        const place = (location?.long || '').trim();
        return { code, name: name || place || (location?.short ?? '').toUpperCase(), place };
    }, [location?.country, location?.short, location?.long, lang]);
}

/** Flag image: the bundled file first, then flagcdn, then the plain country code as text. */
export function FlagImage({ code, label, src }: { code: string; label: string; src?: string }) {
    const [stage, setStage] = useState(src ? -1 : 0);
    if (src && stage === -1) {
        return <img className={'nx-flag'} src={src} alt={label} loading={'lazy'} draggable={false} onError={() => setStage(0)} />;
    }
    if (!code || stage > 1) {
        return <span className={'nx-flag is-text'}>{(code || '??').toUpperCase()}</span>;
    }
    return (
        <img
            className={'nx-flag'}
            src={stage === 0 ? `/nexora/flags/${code}.svg` : `https://flagcdn.com/w40/${code}.png`}
            alt={label}
            loading={'lazy'}
            draggable={false}
            onError={() => setStage((s) => s + 1)}
        />
    );
}

/**
 * Flag + country name of the node's location, e.g. "FI" → 🇫🇮 Finland.
 * `node` adds the node name (server page); the tooltip always shows the full location.
 */
export default function LocationBadge({ location, node, className }: { location?: NodeLocation | null; node?: string; className?: string }) {
    const { code, name, place } = useCountry(location);
    if (!location || (!code && !location.short && !location.long)) return null;
    const title = [place && place !== name ? place : '', name, node ? `Node: ${node}` : ''].filter(Boolean).join(' · ') || name;
    return (
        <span className={'nx-loc' + (className ? ` ${className}` : '')} title={title}>
            <FlagImage code={code} label={name} src={location.flag} />
            <span className={'nx-loc-name'}>{name}</span>
            {node && (
                <span className={'nx-loc-node'}>
                    <Fa icon={'server'} /> {node}
                </span>
            )}
        </span>
    );
}
