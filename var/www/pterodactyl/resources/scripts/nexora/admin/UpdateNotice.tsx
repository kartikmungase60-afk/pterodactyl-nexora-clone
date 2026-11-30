/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:9f9e03251c
 */
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCurrentUser } from '@/api/account/queries';
import Fa from '@/nexora/Fa';
import { request } from '@/nexora/dashboard/api';

interface UpdateInfo {
    update_available: boolean;
    installed_version: string | null;
    latest_version: string | null;
    dismissed: boolean;
    store_url: string;
    manage_url: string;
}

const QUERY_KEY = ['nexora', 'admin-update'] as const;
/** Version the admin closed with X (kept in the browser as well, so it stays closed when the request fails). */
const DISMISS_KEY = 'nexora:update:dismissed';
/** "Remind me later": hidden for the rest of this browser session only. */
const LATER_KEY = 'nexora:update:later';

const read = (storage: () => Storage, key: string): string => {
    try {
        return storage().getItem(key) || '';
    } catch {
        return '';
    }
};
const write = (storage: () => Storage, key: string, value: string) => {
    try {
        storage().setItem(key, value);
    } catch {
        // storage blocked: hidden for this page view only
    }
};

const storeHost = (url: string) => url.replace(/^https?:\/\//, '').replace(/\/.*$/, '') || 'pteromarket.com';
const safeUrl = (url: string, fallback: string) => (/^https:\/\//i.test(url) ? url : fallback);

/**
 * 1.79.0: "A new version is available" pop-up, only for root administrators.
 *
 * Shown on every panel page (bottom corner) as soon as PteroMarket reports a newer Nexora version than the one
 * installed. X hides it for that version (saved on the account, so it also stays closed in other browsers) until a
 * newer version is released; "Remind me later" hides it until the next browser session.
 */
export default function UpdateNotice() {
    const user = useCurrentUser();
    const isAdmin = Boolean(user?.rootAdmin);
    const queryClient = useQueryClient();
    const [hidden, setHidden] = useState<string | null>(null);
    const [ready, setReady] = useState(false);
    const [leaving, setLeaving] = useState(false);

    const { data } = useQuery({
        queryKey: QUERY_KEY,
        queryFn: () => request<UpdateInfo>('GET', '/nexora/api/admin/update'),
        enabled: isAdmin,
        staleTime: 30 * 60_000,
        refetchInterval: 60 * 60_000,
        refetchOnWindowFocus: false,
        retry: 0,
    });

    const latest = data?.update_available ? data.latest_version : null;
    const closed =
        !latest ||
        data?.dismissed ||
        hidden === latest ||
        read(() => localStorage, DISMISS_KEY) === latest ||
        read(() => sessionStorage, LATER_KEY) === latest;

    // A short pause before it slides in, so it does not jump at the admin while the page is still loading.
    useEffect(() => {
        if (closed) return;
        const timer = setTimeout(() => setReady(true), 1200);
        return () => clearTimeout(timer);
    }, [closed]);

    if (!isAdmin || closed || !ready || !data || !latest) return null;

    const store = storeHost(data.store_url);
    const getUrl = safeUrl(data.manage_url, 'https://pteromarket.com/account');

    const hide = (how: 'dismiss' | 'later') => {
        setLeaving(true);
        if (how === 'dismiss') {
            write(() => localStorage, DISMISS_KEY, latest);
            request('POST', '/nexora/api/admin/update/dismiss', { version: latest })
                .then(() => queryClient.setQueryData<UpdateInfo>(QUERY_KEY, (d) => (d ? { ...d, dismissed: true } : d)))
                .catch(() => undefined);
        } else {
            write(() => sessionStorage, LATER_KEY, latest);
        }
        setTimeout(() => setHidden(latest), 220);
    };

    return (
        <aside className={'nx-upd'} data-leaving={leaving ? '' : undefined} role={'status'} aria-live={'polite'} aria-label={'Theme update available'}>
            <button type={'button'} className={'nx-upd-close'} onClick={() => hide('dismiss')} aria-label={'Dismiss'} title={'Dismiss'}>
                <Fa icon={'xmark'} />
            </button>

            <div className={'nx-upd-head'}>
                <span className={'nx-upd-icon'}>
                    <Fa icon={'arrow-up'} />
                </span>
                <div className={'nx-upd-title'}>
                    <span className={'nx-upd-eyebrow'}>Nexora Theme · Admin only</span>
                    <strong>A new version is available</strong>
                </div>
            </div>

            <div className={'nx-upd-versions'} aria-label={`Installed v${data.installed_version}, available v${latest}`}>
                <span className={'nx-upd-ver'}>
                    <small>Installed</small>v{data.installed_version}
                </span>
                <Fa icon={'arrow-right-long'} className={'nx-upd-arrow'} />
                <span className={'nx-upd-ver'} data-new={''}>
                    <small>Available</small>v{latest}
                </span>
            </div>

            <p className={'nx-upd-text'}>
                Nexora <strong>v{latest}</strong> has been released on {store}. We recommend updating the theme to get the
                latest features, bug fixes and security improvements.
            </p>

            <div className={'nx-upd-actions'}>
                <a className={'nx-upd-btn'} href={getUrl} target={'_blank'} rel={'noopener noreferrer'}>
                    <Fa icon={'download'} /> Get the update
                </a>
                <button type={'button'} className={'nx-upd-later'} onClick={() => hide('later')}>
                    Remind me later
                </button>
            </div>
            <small className={'nx-upd-hint'}>
                Download the new installer from your library on {store} and run <code>sudo bash install-nexora.sh</code> on
                the panel server.
            </small>
        </aside>
    );
}
