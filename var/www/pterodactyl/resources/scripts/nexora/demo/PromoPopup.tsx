/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:2afe580f53
 */
import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Fa from '@/nexora/Fa';
import { request } from '@/nexora/dashboard/api';
import { copyText } from '@/nexora/clipboard';

interface Promo {
    show: boolean;
    version?: string;
    session?: string;
    badge?: string;
    title?: string;
    text?: string;
    button?: string;
    url?: string;
    image?: string | null;
    coupon?: Coupon | null;
}

interface Coupon {
    percent: number;
    note: string;
    limit: number | null;
    left: number | null;
    claimed: boolean;
    code: string | null;
}

interface ClaimResult {
    ok: boolean;
    code: string | null;
    left: number | null;
    message: string;
}

const seenKey = (p: Promo) => `nexora:promo:${p.version}:${p.session}`;
const wasSeen = (p: Promo) => {
    try {
        return sessionStorage.getItem(seenKey(p)) === '1' || localStorage.getItem(seenKey(p)) === '1';
    } catch {
        return false;
    }
};
const markSeen = (p: Promo) => {
    try {
        localStorage.setItem(seenKey(p), '1');
    } catch {
        // storage blocked: closed for this page view only
    }
};
const safeUrl = (url?: string) => (url && /^https:\/\//i.test(url) ? url : 'https://builtbybit.com/resources/nexora-theme-all-in-one-pterodactyl-v2.130300/');

/** Drawn preview of the panel, used while no screenshot is uploaded on /control. Follows the theme colours. */
function PanelArt() {
    return (
        <div className={'nx-getnx-mock'} aria-hidden>
            <div className={'nx-getnx-mock-bar'}>
                <i />
                <i />
                <i />
                <span />
            </div>
            <div className={'nx-getnx-mock-body'}>
                <div className={'nx-getnx-mock-side'}>
                    <b />
                    {Array.from({ length: 6 }, (_, i) => (
                        <span key={i} data-on={i === 0 ? '' : undefined} />
                    ))}
                </div>
                <div className={'nx-getnx-mock-main'}>
                    <div className={'nx-getnx-mock-stats'}>
                        {['cpu', 'ram', 'disk'].map((k) => (
                            <div key={k}>
                                <small />
                                <strong />
                                <em style={{ ['--w' as string]: k === 'cpu' ? '42%' : k === 'ram' ? '68%' : '30%' }} />
                            </div>
                        ))}
                    </div>
                    <div className={'nx-getnx-mock-chart'}>
                        {[38, 52, 44, 66, 58, 80, 62, 74, 90, 70, 84, 96].map((h, i) => (
                            <span key={i} style={{ height: `${h}%` }} />
                        ))}
                    </div>
                    <div className={'nx-getnx-mock-rows'}>
                        {[0, 1, 2].map((i) => (
                            <div key={i}>
                                <i />
                                <span />
                                <em data-state={i === 2 ? 'off' : 'on'} />
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}

/**
 * 1.8.4: discount coupon (set on /control). The code is hidden until the visitor claims it; the counter shows how many
 * are left, so it is the same for everybody.
 */
function CouponCard({ coupon }: { coupon: Coupon }) {
    const [state, setState] = useState<Coupon>(coupon);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [copied, setCopied] = useState(false);
    const soldOut = !state.code && state.left === 0;

    const claim = () => {
        setBusy(true);
        setError('');
        request<ClaimResult>('POST', '/nexora/api/promo/claim')
            .then((r) => setState((c) => ({ ...c, claimed: true, code: r.code, left: r.left })))
            .catch((e: unknown) => {
                const msg = e instanceof Error ? e.message : '';
                if (/claimed/i.test(msg)) setState((c) => ({ ...c, left: 0 }));
                else setError('The coupon could not be claimed. Please try again.');
            })
            .finally(() => setBusy(false));
    };

    const copy = () => {
        if (!state.code) return;
        Promise.resolve(copyText(state.code))
            .then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1800);
            })
            .catch(() => undefined);
    };

    const used = state.limit && state.left !== null ? Math.min(100, Math.round(((state.limit - state.left) / state.limit) * 100)) : null;

    return (
        <div className={'nx-getnx-coupon'} data-state={soldOut ? 'out' : state.code ? 'claimed' : 'ready'}>
            <div className={'nx-getnx-coupon-off'}>
                <strong>{state.percent}%</strong>
                <span>OFF</span>
            </div>
            <div className={'nx-getnx-coupon-main'}>
                {soldOut ? (
                    <div className={'nx-getnx-coupon-code is-out'}>
                        <Fa icon={'face-frown'} /> All coupons have been claimed
                    </div>
                ) : state.code ? (
                    <button type={'button'} className={'nx-getnx-coupon-code is-code'} onClick={copy} title={'Copy the code'}>
                        <code>{state.code}</code>
                        <span>
                            <Fa icon={copied ? 'check' : 'copy'} /> {copied ? 'Copied' : 'Copy'}
                        </span>
                    </button>
                ) : (
                    <button type={'button'} className={'nx-getnx-coupon-code is-claim'} onClick={claim} disabled={busy}>
                        <code aria-hidden>••••••</code>
                        <span>
                            <Fa icon={busy ? 'circle-notch' : 'gift'} className={busy ? 'fa-spin' : undefined} /> Claim code
                        </span>
                    </button>
                )}
                {error ? (
                    <small className={'is-error'}>{error}</small>
                ) : state.code ? (
                    <small>{state.note}</small>
                ) : state.limit && state.left !== null && !soldOut ? (
                    <small>
                        Only <b>{state.left}</b> of {state.limit} left
                    </small>
                ) : !soldOut ? (
                    <small>Limited offer for demo visitors</small>
                ) : null}
                {used !== null && !state.code && !soldOut && (
                    <span className={'nx-getnx-coupon-bar'} aria-hidden>
                        <i style={{ width: `${used}%` }} />
                    </span>
                )}
            </div>
        </div>
    );
}

/**
 * 1.8.3: "Get Nexora" pop-up, switched on from /control (off by default). By default only the demo account sees it,
 * once after every sign in: text on the left, a picture of the panel on the right, "Buy now" opens the theme's page.
 */
export default function PromoPopup() {
    const { data } = useQuery({
        queryKey: ['nexora', 'promo'],
        queryFn: () => request<Promo>('GET', '/nexora/api/promo'),
        staleTime: Infinity,
        refetchOnWindowFocus: false,
        retry: 0,
    });
    const [open, setOpen] = useState(false);
    const [leaving, setLeaving] = useState(false);
    const buyRef = useRef<HTMLAnchorElement>(null);

    const close = () => {
        if (data?.show) markSeen(data);
        setLeaving(true);
        setTimeout(() => setOpen(false), 220);
    };

    useEffect(() => {
        if (!data?.show || wasSeen(data)) return;
        const timer = setTimeout(() => setOpen(true), 900);
        return () => clearTimeout(timer);
    }, [data]);

    useEffect(() => {
        if (!open) return;
        buyRef.current?.focus({ preventScroll: true });
        const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    if (!open || !data?.show) return null;

    return (
        <div className={'nx-getnx-wrap'} data-leaving={leaving ? '' : undefined} onMouseDown={(e) => e.target === e.currentTarget && close()}>
            <div className={'nx-getnx'} role={'dialog'} aria-modal={'true'} aria-labelledby={'nx-getnx-title'}>
                <button type={'button'} className={'nx-getnx-close'} onClick={close} aria-label={'Close'} title={'Close'}>
                    <Fa icon={'xmark'} />
                </button>

                <div className={'nx-getnx-copy'}>
                    {data.badge && (
                        <span className={'nx-getnx-badge'}>
                            <Fa icon={'crown'} /> {data.badge}
                        </span>
                    )}
                    <h2 id={'nx-getnx-title'}>{data.title}</h2>
                    {data.text && <p>{data.text}</p>}
                    {data.coupon && <CouponCard coupon={data.coupon} />}
                    <ul className={'nx-getnx-points'} hidden={data.coupon ? true : undefined}>
                        <li>
                            <Fa icon={'check'} /> Theme editor &amp; dark / light mode
                        </li>
                        <li>
                            <Fa icon={'check'} /> Billing, website and tickets built in
                        </li>
                        <li>
                            <Fa icon={'check'} /> Free updates and support
                        </li>
                    </ul>
                    <div className={'nx-getnx-actions'}>
                        <a ref={buyRef} className={'nx-getnx-buy'} href={safeUrl(data.url)} target={'_blank'} rel={'noopener noreferrer'} onClick={() => data && markSeen(data)}>
                            <Fa icon={'cart-shopping'} /> {data.button || 'Buy now'}
                            {data.coupon && (data.coupon.code || data.coupon.left !== 0) && <em className={'nx-getnx-buy-off'}>-{data.coupon.percent}%</em>}
                        </a>
                        <button type={'button'} className={'nx-getnx-later'} onClick={close}>
                            Just explore the demo
                        </button>
                    </div>
                </div>

                <div className={'nx-getnx-art'}>
                    {data.image ? <img src={data.image} alt={'Nexora panel preview'} loading={'eager'} /> : <PanelArt />}
                </div>
            </div>
        </div>
    );
}
