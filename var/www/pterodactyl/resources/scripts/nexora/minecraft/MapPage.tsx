/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:332a2515e8
 */
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { getMap, saveMapUrl } from '@/nexora/minecraft/api';

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

const SUPPORTED = [
    { name: 'BlueMap', text: '3D map', port: 8100 },
    { name: 'Dynmap', text: 'Classic 2D/3D', port: 8123 },
    { name: 'squaremap', text: 'Fast 2D', port: 8080 },
    { name: 'Pl3xMap', text: 'Fast 2D', port: 8080 },
];

/** Live Map addon: /server/<id>/map – the web map of Dynmap / BlueMap / squaremap / Pl3xMap. */
export default function MapPage({ id }: { id: string }) {
    const queryClient = useQueryClient();
    const key = ['nexora', 'mc-map', id];
    const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: key, queryFn: () => getMap(id), staleTime: 30_000, retry: 0 });
    const [editing, setEditing] = useState(false);
    const [input, setInput] = useState('');
    const [saving, setSaving] = useState(false);
    const [frameKey, setFrameKey] = useState(0);
    const [full, setFull] = useState(false);

    useEffect(() => {
        if (!full) return;
        const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setFull(false);
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [full]);

    const url = data?.url ?? '';
    const blocked = url.startsWith('http://') && typeof window !== 'undefined' && window.location.protocol === 'https:';

    const save = (value: string) => {
        setSaving(true);
        saveMapUrl(id, value.trim())
            .then(() => {
                toast.success(value.trim() ? 'Map address saved.' : 'Using the detected address again.');
                setEditing(false);
                queryClient.invalidateQueries({ queryKey: key });
            })
            .catch((e) => toast.error(errorText(e)))
            .finally(() => setSaving(false));
    };

    if (isError) {
        return (
            <div className={'nx-page'}>
                <div className={'nx-empty'}>
                    <p>{errorText(error)}</p>
                    <button type={'button'} className={'nx-btn'} onClick={() => refetch()}>
                        Try again
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className={'nx-page mc-page map-page'}>
            <div className={'props-bar'}>
                <div>
                    <strong>
                        World Viewer
                        {data?.plugin && <span className={'nx-badge is-ok'}>{data.plugin.name}</span>}
                    </strong>
                    <small>{url ? url : data ? 'No map found yet' : 'Looking for a map plugin…'}</small>
                </div>
                <div className={'props-actions'}>
                    {url && (
                        <>
                            <button type={'button'} className={'nx-btn nx-btn-sm'} onClick={() => setFrameKey((k) => k + 1)} title={'Reload map'}>
                                <Fa icon={'rotate-right'} /> <span className={'nx-hide-sm'}>Reload</span>
                            </button>
                            {!blocked && (
                                <button type={'button'} className={'nx-btn nx-btn-sm'} onClick={() => setFull(true)} title={'Full screen'}>
                                    <Fa icon={'expand'} /> <span className={'nx-hide-sm'}>Full screen</span>
                                </button>
                            )}
                            <a className={'nx-btn nx-btn-sm nx-btn-primary'} href={url} target={'_blank'} rel={'noopener noreferrer'}>
                                <Fa icon={'arrow-up-right-from-square'} /> Open in new tab
                            </a>
                        </>
                    )}
                    {data?.can.custom && (
                        <button
                            type={'button'}
                            className={'nx-icon-btn'}
                            title={'Map address'}
                            aria-label={'Map address'}
                            onClick={() => {
                                setInput(data.custom_url || data.auto_url);
                                setEditing((v) => !v);
                            }}
                        >
                            <Fa icon={'gear'} />
                        </button>
                    )}
                </div>
            </div>

            {editing && data && (
                <form
                    className={'map-edit'}
                    onSubmit={(e) => {
                        e.preventDefault();
                        save(input);
                    }}
                >
                    <label className={'nx-search'}>
                        <Fa icon={'link'} />
                        <input type={'url'} value={input} onChange={(e) => setInput(e.target.value)} placeholder={'https://map.example.com'} />
                    </label>
                    <button type={'submit'} className={'nx-btn nx-btn-sm nx-btn-primary'} disabled={saving}>
                        {saving ? <Fa icon={'circle-notch'} className={'fa-spin'} /> : <Fa icon={'floppy-disk'} />} Save
                    </button>
                    {data.custom_url && (
                        <button type={'button'} className={'nx-btn nx-btn-sm'} onClick={() => save('')} disabled={saving}>
                            Use detected
                        </button>
                    )}
                    <small>{data.auto_url ? `Detected: ${data.auto_url}` : 'Nothing detected. Type the address of your map (a domain with HTTPS works best).'}</small>
                </form>
            )}

            {isLoading && <div className={'map-frame is-loading'}><span className={'nx-skel'} /></div>}

            {data && data.plugin && !data.allocated && !data.custom_url && (
                <div className={'nx-plg-banner is-warn'}>
                    <Fa icon={'triangle-exclamation'} />
                    <span>
                        {data.plugin.name} uses port <b>{data.plugin.port}</b>, which is not one of this server&apos;s ports
                        {data.ports.length ? ` (${data.ports.join(', ')})` : ''}. Set the map port in <code>{data.plugin.config}</code> to an allocated port, or
                        ask an admin for one.
                    </span>
                </div>
            )}

            {data && url && blocked && (
                <div className={'map-frame map-blocked'}>
                    <Fa icon={'shield-halved'} />
                    <h3>The map can not be shown inside the panel</h3>
                    <p>
                        The panel uses HTTPS and the map uses plain HTTP, so the browser blocks it here. Open it in a new tab, or put the
                        map behind a domain with HTTPS.
                    </p>
                    <a className={'nx-btn nx-btn-primary'} href={url} target={'_blank'} rel={'noopener noreferrer'}>
                        <Fa icon={'map-location-dot'} /> Open the live map
                    </a>
                </div>
            )}

            {data && url && !blocked && (
                <div className={'map-frame' + (full ? ' is-full' : '')}>
                    {full && (
                        <button type={'button'} className={'map-close'} onClick={() => setFull(false)} aria-label={'Exit full screen'}>
                            <Fa icon={'compress'} />
                        </button>
                    )}
                    <iframe key={frameKey} src={url} title={'World Viewer'} loading={'lazy'} referrerPolicy={'no-referrer'} allow={'fullscreen'} />
                </div>
            )}

            {data && !url && (
                <div className={'map-frame map-blocked'}>
                    <Fa icon={'map'} />
                    <h3>No live map found</h3>
                    <p>Install one of these map plugins (or mods), start the server once, and the map shows up here automatically.</p>
                    <div className={'map-supported'}>
                        {SUPPORTED.map((m) => (
                            <span key={m.name}>
                                <strong>{m.name}</strong>
                                <small>
                                    {m.text} · port {m.port}
                                </small>
                            </span>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}
