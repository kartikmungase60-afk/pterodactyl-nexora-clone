/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:5145f20401
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import Fa from '@/nexora/Fa';
import { request } from '@/nexora/dashboard/api';

/*
 * 1.68.2: the live preview next to Admin → Manage Website.
 *
 * The unsaved settings are sent to the panel (kept for this administrator only, nothing is published) and the real
 * website (/home?nx-preview=1) is loaded again in the background. The new copy replaces the old one as soon as it is
 * ready, at the same scroll position, so the page does not flash while you type. Changing the tab scrolls the preview
 * to the section you are editing.
 */

const API = '/nexora/api/admin/website';
type Device = 'desktop' | 'tablet' | 'mobile';
/** The width the website is drawn with (it is then scaled down to the panel, so "Desktop" really looks like desktop). */
const WIDTH: Record<Device, number> = { desktop: 1280, tablet: 820, mobile: 390 };
const DEVICES: [Device, string, string][] = [
    ['desktop', 'desktop', 'Desktop'],
    ['tablet', 'tablet-screen-button', 'Tablet'],
    ['mobile', 'mobile-screen', 'Mobile'],
];
/** Where the preview scrolls to for a tab ('' = stay where it is). */
const ANCHORS: Record<string, string> = { general: 'top', sections: '', features: 'features', faq: 'faq', reviews: 'reviews', pages: 'bottom', footer: 'bottom', languages: 'top' };

function place(w: Window, anchor: string, smooth: boolean): void {
    const doc = w.document;
    let top = 0;
    if (anchor === 'bottom') {
        top = doc.documentElement.scrollHeight;
    } else if (anchor !== 'top') {
        const el = doc.getElementById(anchor);
        if (!el) return;
        top = el.getBoundingClientRect().top + w.scrollY - 72;
    }
    w.scrollTo({ top, left: 0, behavior: smooth ? 'smooth' : ('instant' as ScrollBehavior) });
}

interface Props {
    /** The settings as they are in the form right now (saved or not). */
    config: unknown;
    tab: string;
    /** Changes whenever something the website shows from the database changes (reviews, pages): reloads the preview. */
    refreshKey?: string;
    websiteOn: boolean;
    onClose: () => void;
}

export default function WebsitePreview({ config, tab, refreshKey, websiteOn, onClose }: Props) {
    const mount = useRef<HTMLDivElement>(null);
    const current = useRef<HTMLIFrameElement | null>(null);
    const seq = useRef(0);
    const last = useRef('');
    const timer = useRef(0);
    const dead = useRef(false);
    const firstAnchor = useRef<string | undefined>(ANCHORS[tab] || undefined);
    const [device, setDevice] = useState<Device>('desktop');
    const [box, setBox] = useState({ w: 0, h: 0 });
    const [busy, setBusy] = useState(true);

    /** Loads the website in a hidden frame and swaps it in when it is ready (same scroll position). */
    const load = useCallback((anchor?: string) => {
        const holder = mount.current;
        if (!holder) return;
        let y = 0;
        try {
            y = current.current?.contentWindow?.scrollY ?? 0;
        } catch {
            y = 0;
        }
        const mine = ++seq.current;
        const next = document.createElement('iframe');
        next.className = 'nx-wsp-frame';
        next.title = 'Website preview';
        next.addEventListener('load', () => {
            if (mine !== seq.current) {
                next.remove(); // a newer copy is already on its way
                return;
            }
            try {
                const w = next.contentWindow;
                if (w) {
                    if (anchor) place(w, anchor, false);
                    else w.scrollTo({ top: y, left: 0, behavior: 'instant' as ScrollBehavior });
                    window.requestAnimationFrame(() => {
                        try {
                            if (anchor) place(w, anchor, false);
                            else w.scrollTo({ top: y, left: 0, behavior: 'instant' as ScrollBehavior });
                        } catch {
                            /* gone */
                        }
                    });
                }
            } catch {
                /* not reachable: shown from the top */
            }
            next.setAttribute('data-ready', '1');
            const old = current.current;
            current.current = next;
            if (old) window.setTimeout(() => old.remove(), 200);
            setBusy(false);
        });
        next.src = `/home?nx-preview=1&_=${Date.now()}`;
        holder.appendChild(next);
        setBusy(true);
    }, []);

    /** Sends the unsaved settings (a moment after the last change), then reloads the preview. */
    useEffect(() => {
        const json = JSON.stringify(config);
        if (json === last.current) return;
        const first = last.current === '';
        last.current = json;
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(
            () => {
                if (dead.current) return;
                const anchor = firstAnchor.current;
                firstAnchor.current = undefined;
                request('POST', `${API}/preview`, { config })
                    .catch(() => undefined)
                    .then(() => load(anchor));
            },
            first ? 0 : 450
        );
    }, [config, load]);
    useEffect(() => {
        dead.current = false;
        return () => {
            dead.current = true;
            seq.current += 1; // frames still loading remove themselves
        };
    }, []);

    /** Reviews / pages are saved straight away, so the preview just loads again. */
    const keyRef = useRef(refreshKey);
    useEffect(() => {
        if (keyRef.current === refreshKey) return;
        keyRef.current = refreshKey;
        load();
    }, [refreshKey, load]);

    /** Another tab: scroll to the section being edited. */
    const tabRef = useRef(tab);
    useEffect(() => {
        if (tabRef.current === tab) return;
        tabRef.current = tab;
        const anchor = ANCHORS[tab];
        if (!anchor) return;
        try {
            const w = current.current?.contentWindow;
            if (w) place(w, anchor, true);
        } catch {
            /* not loaded yet */
        }
    }, [tab]);

    /** The website is drawn at a real width and scaled to fit the panel. */
    useEffect(() => {
        const holder = mount.current;
        if (!holder) return;
        const read = () => setBox({ w: holder.clientWidth, h: holder.clientHeight });
        read();
        if (typeof ResizeObserver === 'undefined') return;
        const ro = new ResizeObserver(read);
        ro.observe(holder);
        return () => ro.disconnect();
    }, []);

    const vw = WIDTH[device];
    const scale = box.w > 0 ? Math.min(1, box.w / vw) : 1;
    const style = {
        '--wsp-w': `${vw}px`,
        '--wsp-s': String(scale),
        '--wsp-h': `${scale > 0 ? Math.ceil(box.h / scale) : 0}px`,
        '--wsp-l': `${Math.max(0, Math.round((box.w - vw * scale) / 2))}px`,
    } as CSSProperties;

    return (
        <aside className={'nx-wsp'} aria-label={'Live preview of the website'}>
            <div className={'nx-wsp-head'}>
                <b><Fa icon={'eye'} /> Live preview</b>
                <div className={'nx-wsp-devices'} role={'group'} aria-label={'Screen size'}>
                    {DEVICES.map(([id, icon, label]) => (
                        <button key={id} type={'button'} title={label} aria-label={label} data-active={device === id || undefined} onClick={() => setDevice(id)}>
                            <Fa icon={icon} />
                        </button>
                    ))}
                </div>
                <span className={'nx-wsp-state'} data-busy={busy || undefined}>{busy ? <><Fa icon={'rotate'} /> Updating…</> : 'Up to date'}</span>
                <button type={'button'} className={'nx-wsp-btn'} title={'Reload the preview'} aria-label={'Reload the preview'} onClick={() => load()}>
                    <Fa icon={'rotate'} />
                </button>
                <button type={'button'} className={'nx-wsp-btn'} title={'Hide the preview'} aria-label={'Hide the preview'} onClick={onClose}>
                    <Fa icon={'xmark'} />
                </button>
            </div>
            {!websiteOn && (
                <p className={'nx-wsp-note'}><Fa icon={'circle-info'} /> The website is off, visitors do not see it yet. Only you see it here.</p>
            )}
            <div className={'nx-wsp-stage'} ref={mount} style={style} />
            <p className={'nx-wsp-foot'}>Shows your changes right away, also before you save. Nothing is published until you press Save website.</p>
        </aside>
    );
}
