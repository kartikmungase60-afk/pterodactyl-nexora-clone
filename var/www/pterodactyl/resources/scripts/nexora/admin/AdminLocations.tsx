/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:f2d235fb1d
 */
import { useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Fa from '@/nexora/Fa';
import { FlagImage } from '@/nexora/dashboard/Location';
import { getAdminLocations, resetLocationFlag, setLocationFlag, uploadLocationFlag } from '@/nexora/admin/adminApi';
import type { AdminLocation, LocationsData } from '@/nexora/admin/adminApi';

/*
 * Admin → Locations (/panel/locations): the flag of every location, above the panel's own table.
 * The short code sets the flag by itself (FI, DE, de-fra, GER ...); a country can be picked by hand,
 * or an own flag picture uploaded.
 */

const QUERY = ['nexora', 'admin-locations'] as const;

function countryName(code: string): string {
    try {
        return new Intl.DisplayNames(['en'], { type: 'region' }).of(code.toUpperCase()) ?? code.toUpperCase();
    } catch {
        return code.toUpperCase();
    }
}

function sourceText(l: AdminLocation): { text: string; tone: string } {
    if (l.source === 'upload') return { text: 'Own flag (uploaded)', tone: 'up' };
    if (l.source === 'manual') return { text: `Picked by hand: ${l.country.toUpperCase()}`, tone: 'manual' };
    if (l.source === 'auto') return { text: `Automatic from “${l.short}”`, tone: 'auto' };
    return { text: 'No flag found: pick one or upload', tone: 'none' };
}

function Row({ l, flags, names }: { l: AdminLocation; flags: string[]; names: Record<string, string> }) {
    const qc = useQueryClient();
    const file = useRef<HTMLInputElement>(null);
    const [error, setError] = useState('');

    const apply = (next: AdminLocation) => {
        qc.setQueryData<LocationsData>(QUERY, (old) => (old ? { ...old, locations: old.locations.map((x) => (x.id === next.id ? { ...x, ...next, nodes: x.nodes } : x)) } : old));
        setError('');
    };
    const fail = (e: unknown) => setError(e instanceof Error ? e.message : 'Something went wrong.');

    const pick = useMutation({ mutationFn: (c: string) => setLocationFlag(l.id, c), onSuccess: apply, onError: fail });
    const upload = useMutation({ mutationFn: (f: File) => uploadLocationFlag(l.id, f), onSuccess: apply, onError: fail });
    const reset = useMutation({ mutationFn: () => resetLocationFlag(l.id), onSuccess: apply, onError: fail });
    const busy = pick.isPending || upload.isPending || reset.isPending;
    const src = sourceText(l);

    return (
        <article className={'nx-al-row'} data-busy={busy || undefined}>
            <span className={'nx-al-flag'}>
                <FlagImage code={l.country} label={l.long || l.short} src={l.flag} />
            </span>
            <div className={'nx-al-name'}>
                <strong>
                    {l.short} <em>{l.long}</em>
                </strong>
                <span className={'nx-al-src'} data-tone={src.tone}>
                    {src.text}
                </span>
                <small>
                    {l.nodes} node{l.nodes === 1 ? '' : 's'}
                </small>
            </div>
            <div className={'nx-al-controls'}>
                <label>
                    <span>Flag</span>
                    <select value={l.source === 'manual' ? l.country : ''} disabled={busy} onChange={(e) => pick.mutate(e.target.value)}>
                        <option value={''}>Automatic{l.auto ? ` (${names[l.auto] ?? l.auto.toUpperCase()})` : ' (none found)'}</option>
                        {flags.map((c) => (
                            <option key={c} value={c}>
                                {c.toUpperCase()} · {names[c] ?? c}
                            </option>
                        ))}
                    </select>
                </label>
                <input
                    ref={file}
                    type={'file'}
                    accept={'image/png,image/jpeg,image/webp,image/gif,image/svg+xml'}
                    hidden
                    onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (f) upload.mutate(f);
                    }}
                />
                <button type={'button'} className={'nx-btn nx-btn-sm'} disabled={busy} onClick={() => file.current?.click()}>
                    <Fa icon={upload.isPending ? 'spinner' : 'upload'} className={upload.isPending ? 'fa-spin' : undefined} /> Upload flag
                </button>
                {l.source !== 'auto' && l.source !== 'none' && (
                    <button type={'button'} className={'nx-btn nx-btn-sm nx-btn-ghost'} disabled={busy} onClick={() => reset.mutate()} title={'Back to the automatic flag'}>
                        <Fa icon={'rotate-left'} /> Automatic
                    </button>
                )}
            </div>
            {error && <p className={'nx-al-err'}>{error}</p>}
        </article>
    );
}

export default function AdminLocations() {
    const { data, isError } = useQuery({ queryKey: QUERY, queryFn: getAdminLocations, staleTime: 30_000, retry: 0 });
    const names = useMemo(() => {
        const out: Record<string, string> = {};
        (data?.flags ?? []).forEach((c) => (out[c] = countryName(c)));
        return out;
    }, [data?.flags]);

    if (isError) return null;

    const examples: [string, string][] = [
        ['FI', 'fi'],
        ['DE', 'de'],
        ['de-fra', 'de'],
        ['GER', 'de'],
        ['us.east', 'us'],
    ];

    return (
        <section className={'nx-al'} aria-label={'Location flags'}>
            <header className={'nx-an-head'}>
                <div>
                    <h1>Locations</h1>
                    <p>Flag of every location. It is shown on server cards, the node overview and the server list.</p>
                </div>
            </header>

            <div className={'nx-al-help'}>
                <p>
                    <Fa icon={'wand-magic-sparkles'} /> <b>Automatic:</b> the <b>short code</b> of the location sets the flag. Default are <b>FI</b> (Finland) and <b>DE</b> (Germany); any
                    two letter country code works, also with a suffix, and the usual abbreviations like GER, FIN or USA. If the short code does not say it, the long name (“Frankfurt, Germany”) is
                    searched.
                </p>
                <div className={'nx-al-examples'}>
                    {examples.map(([code, c]) => (
                        <span key={code}>
                            <code>{code}</code> <Fa icon={'arrow-right'} />
                            <FlagImage code={c} label={countryName(c)} /> {countryName(c)}
                        </span>
                    ))}
                </div>
                <p>
                    <Fa icon={'image'} /> <b>Your own flag:</b> pick another country from the list, or upload a picture (PNG, JPG, WebP, GIF or SVG, up to 1 MB, a 4:3 or 3:2 shape looks best).
                    “Automatic” takes it back.
                </p>
            </div>

            <div className={'nx-al-list'}>
                {!data && [0, 1, 2].map((i) => <div key={i} className={'nx-al-row is-skeleton'}><span className={'nx-skel'} /></div>)}
                {data?.locations.map((l) => <Row key={l.id} l={l} flags={data.flags} names={names} />)}
                {data && data.locations.length === 0 && <p className={'nx-ao-empty'}>No locations yet. Create one below, its flag appears here.</p>}
            </div>
        </section>
    );
}
