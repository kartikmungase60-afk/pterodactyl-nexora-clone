/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:69e8a9db39
 */
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { getSocial, unlinkSocial } from '@/nexora/account/api';
import type { SocialAccount } from '@/nexora/account/api';
import { queryParams } from '@/nexora/query';

const LOGO = {
    google: (
        <svg viewBox={'0 0 48 48'} width={22} height={22} aria-hidden>
            <path fill={'#EA4335'} d={'M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.5 17.7 9.5 24 9.5z'} />
            <path fill={'#4285F4'} d={'M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z'} />
            <path fill={'#FBBC05'} d={'M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z'} />
            <path fill={'#34A853'} d={'M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z'} />
        </svg>
    ),
    discord: <Fa icon={'discord'} brand style={{ color: '#5865F2', fontSize: 21 }} />,
    github: <Fa icon={'github'} brand style={{ fontSize: 21 }} />,
    apple: <Fa icon={'apple'} brand style={{ fontSize: 22 }} />,
    microsoft: (
        <svg viewBox={'0 0 23 23'} width={20} height={20} aria-hidden>
            <path fill={'#F25022'} d={'M1 1h10v10H1z'} />
            <path fill={'#7FBA00'} d={'M12 1h10v10H12z'} />
            <path fill={'#00A4EF'} d={'M1 12h10v10H1z'} />
            <path fill={'#FFB900'} d={'M12 12h10v10H12z'} />
        </svg>
    ),
    gitlab: <Fa icon={'gitlab'} brand style={{ color: '#FC6D26', fontSize: 21 }} />,
    facebook: <Fa icon={'facebook'} brand style={{ color: '#0866FF', fontSize: 21 }} />,
    whmcs: (
        <svg viewBox={'0 0 24 24'} width={22} height={22} fill={'none'} stroke={'#7fb03f'} strokeWidth={2.4} strokeLinecap={'round'} strokeLinejoin={'round'} aria-hidden>
            <path d={'M3 6l3.2 12L12 7l5.8 11L21 6'} />
        </svg>
    ),
};

const NAME: Record<string, string> = { google: 'Google', apple: 'Apple', microsoft: 'Microsoft', discord: 'Discord', github: 'GitHub', gitlab: 'GitLab', facebook: 'Facebook', whmcs: 'WHMCS' };

const VIA: Record<string, { icon: string; text: (p: string) => string }> = {
    signup: { icon: 'user-plus', text: (p) => `Your panel account was created with ${p}.` },
    auto: { icon: 'wand-magic-sparkles', text: (p) => `Linked automatically when you signed in with ${p} (same e-mail).` },
    manual: { icon: 'link', text: () => 'You connected it on this page.' },
};

const date = (s: string) => {
    const d = s ? new Date(s.replace(' ', 'T')) : null;
    return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '';
};

function Row({ a, onUnlink, busy }: { a: SocialAccount; onUnlink: (a: SocialAccount) => void; busy: boolean }) {
    const name = a.label || NAME[a.provider];
    const via = VIA[a.via];
    return (
        <div className={'nx-soc' + (a.linked ? ' is-linked' : '')} data-provider={a.provider}>
            <span className={'nx-soc-logo'}>{LOGO[a.provider]}</span>
            <div className={'nx-soc-body'}>
                <div className={'nx-soc-title'}>
                    <strong>{name}</strong>
                    {a.linked ? (
                        <span className={'nx-soc-badge is-on'}>
                            <Fa icon={'circle-check'} /> Connected
                        </span>
                    ) : (
                        <span className={'nx-soc-badge'}>Not connected</span>
                    )}
                    {a.linked && a.via === 'auto' && (
                        <span className={'nx-soc-badge is-auto'} title={via?.text(name)}>
                            <Fa icon={'wand-magic-sparkles'} /> Auto-linked
                        </span>
                    )}
                </div>
                {a.linked ? (
                    <div className={'nx-soc-who'}>
                        {a.avatar && <img src={a.avatar} alt={''} referrerPolicy={'no-referrer'} />}
                        <span>
                            {a.name && <b>{a.name}</b>}
                            {a.email && <small>{a.email}</small>}
                            {!a.name && !a.email && <small>Connected {name} account</small>}
                        </span>
                    </div>
                ) : (
                    <p className={'nx-soc-text'}>
                        {a.enabled ? `Sign in with ${name} in one click.` : `${name} sign in is turned off on this panel.`}
                    </p>
                )}
                {a.linked && (
                    <p className={'nx-soc-meta'}>
                        {via && (
                            <span>
                                <Fa icon={via.icon} /> {via.text(name)}
                            </span>
                        )}
                        {date(a.linked_at) && <span>Since {date(a.linked_at)}</span>}
                        {date(a.last_used) && a.last_used !== a.linked_at && <span>Last used {date(a.last_used)}</span>}
                    </p>
                )}
            </div>
            <div className={'nx-soc-action'}>
                {a.linked ? (
                    <button type={'button'} className={'nx-btn nx-btn-sm nx-btn-ghost-danger'} onClick={() => onUnlink(a)} disabled={busy}>
                        {busy ? <Fa icon={'circle-notch'} className={'fa-spin'} /> : <Fa icon={'link-slash'} />} Disconnect
                    </button>
                ) : (
                    a.enabled && (
                        <a className={'nx-btn nx-btn-sm nx-soc-connect'} href={`/nexora/social/${a.provider}/link`}>
                            <Fa icon={'link'} /> Connect
                        </a>
                    )
                )}
            </div>
        </div>
    );
}

/** Account → Overview: Google / Discord accounts connected to this panel account. */
export default function ConnectedAccounts() {
    const queryClient = useQueryClient();
    const { data } = useQuery({ queryKey: ['nexora', 'social'], queryFn: getSocial, staleTime: 30_000, retry: 0 });
    const [busy, setBusy] = useState<string | null>(null);
    const [confirm, setConfirm] = useState<SocialAccount | null>(null);

    // Result of the OAuth round trip (?nexora_linked=google / ?nexora_link_error=...).
    useEffect(() => {
        const q = queryParams();
        const linked = q.get('nexora_linked');
        const error = q.get('nexora_link_error');
        if (linked) toast.success(`${NAME[linked as 'google'] ?? linked} account connected.`);
        if (error) toast.error(error);
        if (linked || error) {
            q.delete('nexora_linked');
            q.delete('nexora_link_error');
            const rest = q.toString();
            window.history.replaceState(window.history.state, '', window.location.pathname + (rest ? `?${rest}` : ''));
        }
    }, []);

    const accounts = data?.accounts ?? [];
    if (!accounts.length) return null;

    const doUnlink = (a: SocialAccount) => {
        setBusy(a.provider);
        unlinkSocial(a.provider)
            .then(() => {
                toast.success(`${NAME[a.provider]} disconnected.`);
                setConfirm(null);
                queryClient.invalidateQueries({ queryKey: ['nexora', 'social'] });
            })
            .catch((e: Error) => toast.error(e.message))
            .finally(() => setBusy(null));
    };

    const linkedCount = accounts.filter((a) => a.linked).length;

    return (
        <section className={'nx-acc-card nx-soc-card'}>
            <header className={'nx-acc-card-head'}>
                <span className={'nx-acc-card-icon'} aria-hidden>
                    <Fa icon={'link'} />
                </span>
                <div>
                    <h2>Connected accounts</h2>
                    <p>
                        {linkedCount
                            ? `${linkedCount} connected. You can sign in with ${linkedCount === 1 ? 'it' : 'them'} instead of your password.`
                            : 'Connect Google or Discord to sign in with one click.'}
                    </p>
                </div>
            </header>
            <div className={'nx-acc-card-body nx-soc-list'}>
                {accounts.map((a) => (
                    <Row key={a.provider} a={a} busy={busy === a.provider} onUnlink={setConfirm} />
                ))}
            </div>

            {confirm && (
                <div className={'nx-modal-wrap'} onMouseDown={(e) => e.target === e.currentTarget && !busy && setConfirm(null)}>
                    <div className={'nx-modal nx-modal-sm'} role={'alertdialog'} aria-modal={'true'}>
                        <div className={'nx-modal-head'}>
                            <span className={'nx-plg-icon is-danger'} aria-hidden>
                                <Fa icon={'link-slash'} />
                            </span>
                            <div className={'nx-plg-title'}>
                                <strong>Disconnect {NAME[confirm.provider]}?</strong>
                                <small>{confirm.email || confirm.name}</small>
                            </div>
                        </div>
                        <div className={'nx-modal-pad'}>
                            <p className={'nx-modal-desc'}>
                                You will no longer be able to sign in with this {NAME[confirm.provider]} account.
                                {confirm.via === 'signup' &&
                                    ' Your account was created with it, so set a password first (Account → Password, or "Forgot password" on the sign in page) to keep access.'}
                            </p>
                        </div>
                        <div className={'nx-modal-foot'}>
                            <button type={'button'} className={'nx-btn nx-btn-sm'} onClick={() => setConfirm(null)} disabled={Boolean(busy)}>
                                Cancel
                            </button>
                            <button type={'button'} className={'nx-btn nx-btn-sm nx-btn-danger'} onClick={() => doUnlink(confirm)} disabled={Boolean(busy)}>
                                {busy ? <Fa icon={'circle-notch'} className={'fa-spin'} /> : <Fa icon={'link-slash'} />} Disconnect
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </section>
    );
}
