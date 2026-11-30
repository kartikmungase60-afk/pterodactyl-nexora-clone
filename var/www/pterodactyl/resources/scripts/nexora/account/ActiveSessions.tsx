/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:e9db27ea7a
 */
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { getSessions, revokeOtherSessions, revokeSession } from '@/nexora/account/api';
import type { SessionsData, UserSession } from '@/nexora/account/api';

const ICON: Record<UserSession['device'], string> = { computer: 'laptop', phone: 'mobile-screen-button', tablet: 'tablet-screen-button' };
const KIND: Record<UserSession['device'], string> = { computer: 'Computer', phone: 'Phone', tablet: 'Tablet' };

const parse = (s: string) => {
    const d = s ? new Date(s.replace(' ', 'T')) : null;
    return d && !Number.isNaN(d.getTime()) ? d : null;
};

function ago(s: string): string {
    const d = parse(s);
    if (!d) return '';
    const sec = Math.max(0, Math.round((Date.now() - d.getTime()) / 1000));
    if (sec < 300) return 'Active now';
    if (sec < 3600) return `${Math.round(sec / 60)} minutes ago`;
    if (sec < 86400) {
        const h = Math.round(sec / 3600);
        return `${h} hour${h === 1 ? '' : 's'} ago`;
    }
    const days = Math.round(sec / 86400);
    return `${days} day${days === 1 ? '' : 's'} ago`;
}

const since = (s: string) => {
    const d = parse(s);
    return d ? d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '';
};

function Row({ s, busy, onSignOut }: { s: UserSession; busy: boolean; onSignOut: (s: UserSession) => void }) {
    const last = ago(s.last_active_at);
    const live = last === 'Active now';
    return (
        <div className={'nx-ses' + (s.current ? ' is-current' : '')}>
            <span className={'nx-ses-icon'} aria-hidden>
                <Fa icon={ICON[s.device] ?? 'laptop'} />
                {live && <i className={'nx-ses-dot'} />}
            </span>
            <div className={'nx-ses-body'}>
                <div className={'nx-ses-title'}>
                    <strong>
                        {s.browser} on {s.os}
                    </strong>
                    {s.current && (
                        <span className={'nx-soc-badge is-on'}>
                            <Fa icon={'circle-check'} /> This device
                        </span>
                    )}
                </div>
                <p className={'nx-ses-meta'}>
                    <span>{KIND[s.device] ?? 'Computer'}</span>
                    {s.ip && <span>IP {s.ip}</span>}
                    {last && <span className={live ? 'is-live' : undefined}>{last}</span>}
                    {since(s.created_at) && <span>Signed in {since(s.created_at)}</span>}
                </p>
            </div>
            {!s.current && (
                <button type={'button'} className={'nx-btn nx-btn-sm nx-btn-ghost-danger'} onClick={() => onSignOut(s)} disabled={busy}>
                    {busy ? <Fa icon={'circle-notch'} className={'fa-spin'} /> : <Fa icon={'right-from-bracket'} />} Sign out
                </button>
            )}
        </div>
    );
}

/** Account → Overview: the browsers this account is signed in with (at most 3 at the same time). */
export default function ActiveSessions() {
    const queryClient = useQueryClient();
    const { data } = useQuery({ queryKey: ['nexora', 'sessions'], queryFn: getSessions, refetchInterval: 30_000, staleTime: 10_000, retry: 0 });
    const [busy, setBusy] = useState<number | 'all' | null>(null);
    const [confirmAll, setConfirmAll] = useState(false);

    if (!data) return null;
    const max = data.max || 3;
    const others = data.sessions.filter((s) => !s.current);

    const apply = (next: SessionsData) => queryClient.setQueryData(['nexora', 'sessions'], next);

    const signOut = (s: UserSession) => {
        setBusy(s.id);
        revokeSession(s.id)
            .then((next) => {
                apply(next);
                toast.success(`${s.browser} on ${s.os} was signed out.`);
            })
            .catch((e: Error) => toast.error(e.message))
            .finally(() => setBusy(null));
    };

    const signOutAll = () => {
        setBusy('all');
        revokeOtherSessions()
            .then((next) => {
                apply(next);
                setConfirmAll(false);
                toast.success('All other sessions were signed out.');
            })
            .catch((e: Error) => toast.error(e.message))
            .finally(() => setBusy(null));
    };

    return (
        <section className={'nx-acc-card nx-ses-card'}>
            <header className={'nx-acc-card-head'}>
                <span className={'nx-acc-card-icon'} aria-hidden>
                    <Fa icon={'laptop'} />
                </span>
                <div>
                    <h2>Active sessions</h2>
                    <p>
                        Browsers and devices where you are signed in. You can be signed in on up to {max} devices at the same time; when you sign in on another
                        one, the one you used least recently is signed out.
                    </p>
                </div>
                <span className={'nx-ses-count'} title={`${data.sessions.length} of ${max} sessions in use`}>
                    {data.sessions.length}/{max}
                </span>
            </header>
            <div className={'nx-acc-card-body nx-ses-list'}>
                {data.sessions.map((s) => (
                    <Row key={s.id} s={s} busy={busy === s.id} onSignOut={signOut} />
                ))}
                {!data.sessions.length && <p className={'nx-ses-empty'}>No active sessions found.</p>}
            </div>
            {others.length > 0 && (
                <footer className={'nx-ses-foot'}>
                    <button type={'button'} className={'nx-btn nx-btn-sm nx-btn-ghost-danger'} onClick={() => setConfirmAll(true)} disabled={busy !== null}>
                        <Fa icon={'right-from-bracket'} /> Sign out all other sessions
                    </button>
                </footer>
            )}

            {confirmAll && (
                <div className={'nx-modal-wrap'} onMouseDown={(e) => e.target === e.currentTarget && busy === null && setConfirmAll(false)}>
                    <div className={'nx-modal nx-modal-sm'} role={'alertdialog'} aria-modal={'true'}>
                        <div className={'nx-modal-head'}>
                            <span className={'nx-plg-icon is-danger'} aria-hidden>
                                <Fa icon={'right-from-bracket'} />
                            </span>
                            <div className={'nx-plg-title'}>
                                <strong>Sign out all other sessions?</strong>
                                <small>
                                    {others.length} {others.length === 1 ? 'session' : 'sessions'}
                                </small>
                            </div>
                        </div>
                        <div className={'nx-modal-pad'}>
                            <p className={'nx-modal-desc'}>You stay signed in here. Every other browser and device will have to sign in again.</p>
                        </div>
                        <div className={'nx-modal-foot'}>
                            <button type={'button'} className={'nx-btn nx-btn-sm'} onClick={() => setConfirmAll(false)} disabled={busy !== null}>
                                Cancel
                            </button>
                            <button type={'button'} className={'nx-btn nx-btn-sm nx-btn-danger'} onClick={signOutAll} disabled={busy !== null}>
                                {busy === 'all' ? <Fa icon={'circle-notch'} className={'fa-spin'} /> : <Fa icon={'right-from-bracket'} />} Sign out
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </section>
    );
}
