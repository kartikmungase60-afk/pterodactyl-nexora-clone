/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:1f7aa0b0e0
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, FormEvent, ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import PageHeader from '@/nexora/PageHeader';
import { EggArt, EggLogo } from '@/nexora/eggs';
import LocationBadge, { FlagImage, useCountry } from '@/nexora/dashboard/Location';
import { askConfirm } from '@/nexora/dialog';
import { GatewayBrands } from '@/nexora/billing/PaymentLogos';
import { DemoPaymentModal, StripeCardModal } from '@/nexora/billing/PaymentWindows';
import Addons from '@/nexora/billing/Addons';
import { BillingDetailsCard, BillingDetailsModal } from '@/nexora/billing/BillingDetails';
import { Btn, Card, Empty, Modal, Search, Skeleton, errorText } from '@/nexora/server/ui';
import { copyText } from '@/nexora/clipboard';
import { getNexoraConfig } from '@/nexora/config';
import { t, useLang } from '@/nexora/i18n';
import type { BmLocation, Catalog, CatalogCategory, Cycle, EggLook, Gateway, Invoice, OrderOptions, Overview, Plan, Service } from '@/nexora/billing/api';
import {
    CYCLE_LABEL,
    addonCents,
    defaultOptions,
    hasAddons,
    withOptions,
    CYCLE_SHORT,
    cancelOrder,
    cancelService,
    cpuText,
    createTopup,
    cyclesOf,
    dateText,
    daysUntil,
    downloadInvoicePdf,
    getCatalog,
    getInvoice,
    getInvoices,
    getLocations,
    getOverview,
    getQuote,
    getReferrals,
    getServices,
    setReferralCode,
    memText,
    money,
    payInvoice,
    placeOrder,
    renewService,
    savingPct,
    verifyInvoice,
} from '@/nexora/billing/api';
import { queryParams } from '@/nexora/query';

/*
 * Billing Module addon (Theme Editor → Addons → Billing Module). One page, chosen by the URL:
 *   /?billing=dashboard                the customer's own overview (default): counters, balance + top-up,
 *                                      services with the date they are paid until, Customer PIN, shortcuts
 *   /?billing=games                    categories (games)
 *   /?billing=games&cat=1              the plans of a category
 *   /?billing=games&cat=1&plan=4       order: 1. billing period  2. location  3. checkout
 *   /?billing=plans                    My Plans
 *   /?billing=invoices[&invoice=12]    Invoices, one invoice, payment return (pay=stripe|paypal|paypal-email|paddle|tebex|cancelled)
 */

type Go = (p: Record<string, string>, replace?: boolean) => void;

/**
 * The query string. The panel's router writes values that look like JSON with quotes
 * (?cat="1"), so the quotes are taken off when reading.
 */
export const params = () => {
    const raw = queryParams();
    return {
        get(name: string): string | null {
            const v = raw.get(name);
            if (v === null) return null;
            if (v.length >= 2 && v.startsWith('"') && v.endsWith('"')) {
                try {
                    return String(JSON.parse(v));
                } catch {
                    return v.slice(1, -1);
                }
            }
            return v;
        },
    };
};

/** Search values for navigate(): ids as numbers, so the router writes ?cat=1 (not ?cat="1"). */
export const toSearch = (p: Record<string, string>) =>
    Object.fromEntries(Object.entries(p).map(([k, v]) => [k, /^\d{1,15}$/.test(v) ? Number(v) : v]));

export function useCatalog() {
    return useQuery({ queryKey: ['nexora', 'bm', 'catalog'], queryFn: getCatalog, staleTime: 30_000 });
}

/* ------------------------------------------------------------------ small pieces */

export function StatusTag({ status, overdue }: { status: string; overdue?: boolean }) {
    const map: Record<string, [string, string, string]> = {
        active: ['is-ok', 'circle-check', 'Active'],
        paid: ['is-ok', 'circle-check', 'Paid'],
        pending: ['is-warn', 'hourglass-half', 'Pending'],
        unpaid: [overdue ? 'is-bad' : 'is-warn', overdue ? 'triangle-exclamation' : 'clock', overdue ? 'Overdue' : 'Unpaid'],
        suspended: ['is-bad', 'ban', 'Suspended'],
        cancelled: ['', 'circle-xmark', 'Cancelled'],
        terminated: ['', 'trash', 'Ended'],
        refunded: ['is-primary', 'rotate-left', 'Refunded'],
    };
    const [cls, icon, label] = map[status] ?? ['', 'circle', status];
    return (
        <span className={'esp-tag ' + cls}>
            <Fa icon={icon} /> {label}
        </span>
    );
}

function Specs({ plan }: { plan: Pick<Plan, 'memory' | 'cpu' | 'disk'> & Partial<Pick<Plan, 'databases' | 'backups' | 'allocations'>> }) {
    return (
        <ul className={'nx-bm-specs'}>
            <li><Fa icon={'memory'} /> <b>{memText(plan.memory)}</b> RAM</li>
            <li><Fa icon={'microchip'} /> <b>{cpuText(plan.cpu)}</b></li>
            <li><Fa icon={'hard-drive'} /> <b>{memText(plan.disk)}</b> Disk</li>
            {plan.databases !== undefined && plan.databases > 0 && <li><Fa icon={'database'} /> <b>{plan.databases}</b> Database{plan.databases === 1 ? '' : 's'}</li>}
            {plan.backups !== undefined && plan.backups > 0 && <li><Fa icon={'cloud-arrow-up'} /> <b>{plan.backups}</b> Backup{plan.backups === 1 ? '' : 's'}</li>}
            {plan.allocations !== undefined && plan.allocations > 0 && <li><Fa icon={'network-wired'} /> <b>+{plan.allocations}</b> Port{plan.allocations === 1 ? '' : 's'}</li>}
        </ul>
    );
}

/**
 * Cover of a category or plan: the image when there is one, otherwise (or when the image cannot be
 * loaded) the built-in background of the egg. The egg background is always available here, whatever
 * the dashboard card backgrounds are set to.
 */
export function Cover({ image, egg, className }: { image?: string; egg?: Plan['egg']; className?: string }) {
    const src = image || egg?.image || '';
    const [failed, setFailed] = useState('');
    const usable = src !== '' && failed !== src;
    return (
        <span className={'nx-bm-cover' + (className ? ` ${className}` : '')}>
            {egg?.kind && <EggArt kind={egg.kind} />}
            {usable && <img className={'nx-bm-cover-img'} src={src} alt={''} draggable={false} loading={'lazy'} onError={() => setFailed(src)} />}
        </span>
    );
}

/** CSS variable of the accent colour; empty = the theme colour. */
export function accentStyle(accent?: string): CSSProperties | undefined {
    return accent && /^#[0-9a-f]{6}$/i.test(accent) ? ({ '--bm-accent': accent } as CSSProperties) : undefined;
}

function BillingTabs({ view, go, title }: { view: string; go: Go; title: string }) {
    const tabs: [string, string, string][] = [
        ['dashboard', 'user-gear', 'Client Area'],
        ['games', 'gamepad', 'Games'],
        ['plans', 'layer-group', 'My Plans'],
        ['invoices', 'file-invoice-dollar', 'Invoices'],
    ];
    if (getNexoraConfig().billingModule?.referrals) tabs.push(['referrals', 'user-plus', 'Referrals']);
    return (
        <nav className={'nx-bm-nav'} aria-label={title}>
            {tabs.map(([id, icon, label]) => (
                <button key={id} type={'button'} data-active={view === id || undefined} onClick={() => go({ billing: id })}>
                    <Fa icon={icon} /> {label}
                </button>
            ))}
        </nav>
    );
}

/* ------------------------------------------------------------------ games */

export function CategoryCard({ cat, currency, onOpen }: { cat: CatalogCategory; currency: string; onOpen?: () => void }) {
    const egg = cat.items[0]?.egg;
    const text = cat.tagline || cat.description;
    return (
        <button type={'button'} className={'nx-bmc'} style={accentStyle(cat.accent)} onClick={onOpen}>
            <span className={'nx-bmc-cover'}>
                <Cover image={cat.image} egg={egg} />
                <span className={'nx-bmc-shade'} />
                {/* 1.8.40: the real logo of the game (egg logo / official logo) before the category's Font Awesome icon. */}
                {egg && (egg.logo || egg.kind) ? (
                    <span className={'nx-bmc-tile is-logo'}>
                        <EggLogo server={egg} fallback={cat.icon || 'gamepad'} />
                    </span>
                ) : (
                    cat.icon && (
                        <span className={'nx-bmc-tile'}>
                            <Fa icon={cat.icon} />
                        </span>
                    )
                )}
            </span>
            <span className={'nx-bmc-body'}>
                <strong>{cat.name}</strong>
                {text && <small>{text}</small>}
                <span className={'nx-bmc-meta'}>
                    <span><Fa icon={'layer-group'} /> {cat.plans} plan{cat.plans === 1 ? '' : 's'}</span>
                    {cat.from !== null && (
                        <span className={'nx-bmc-from'}>
                            from <b>{money(cat.from, currency)}</b>/mo
                        </span>
                    )}
                </span>
                <span className={'nx-bmc-cta'}>
                    View plans <Fa icon={'arrow-right'} />
                </span>
            </span>
        </button>
    );
}

/** The logo of a plan: its own logo when the admin set one, else the logo of the egg. */
export function PlanLogo({ plan, fallback }: { plan?: { name?: string; logo?: string; egg?: EggLook | null } | null; fallback: string }) {
    const [failed, setFailed] = useState('');
    const logo = plan?.logo && failed !== plan.logo ? plan.logo : '';
    useEffect(() => {
        if (!plan?.logo) return;
        const img = new Image();
        img.onerror = () => setFailed(plan.logo ?? '');
        img.src = plan.logo;
    }, [plan?.logo]);
    if (logo) return <span className={'nx-bm-plan-logo'} role={'img'} aria-label={plan?.name ? `${plan.name} logo` : ''} style={{ backgroundImage: `url("${logo.replace(/"/g, '%22')}")` }} />;
    if (plan?.egg) return <EggLogo server={plan.egg} fallback={fallback} />;

    return <Fa icon={fallback} />;
}

export function PlanCard({ plan, currency, onOrder }: { plan: Plan; currency: string; onOrder?: () => void }) {
    const cycles = cyclesOf(plan.prices);
    const main: Cycle | undefined = plan.prices.monthly !== undefined ? 'monthly' : cycles[0];
    const best = cycles.reduce((top, c) => Math.max(top, savingPct(plan.prices, c)), 0);
    const ribbon = plan.badge || (plan.highlight ? 'Recommended' : '');
    return (
        <article className={'nx-bmp' + (plan.highlight ? ' is-highlight' : '')} style={accentStyle(plan.accent)}>
            {ribbon && <span className={'nx-bmp-ribbon'}>{ribbon}</span>}
            <div className={'nx-bmp-media'}>
                <Cover image={plan.image} egg={plan.egg} />
                <span className={'nx-bmp-fade'} />
            </div>
            <div className={'nx-bmp-head'}>
                {(plan.logo || plan.egg) && (
                    <span className={'nx-bmp-logo'}><PlanLogo plan={plan} fallback={'gamepad'} /></span>
                )}
                <div>
                    <h3>{plan.name}</h3>
                    {(plan.subtitle || plan.egg?.name) && <small>{plan.subtitle || plan.egg?.name}</small>}
                </div>
            </div>
            <div className={'nx-bmp-price'}>
                {main ? (
                    <>
                        <strong>{money(plan.prices[main], currency)}</strong>
                        <span>{CYCLE_SHORT[main]}</span>
                        {best > 0 && <em>Save up to {best}%</em>}
                    </>
                ) : (
                    <strong>—</strong>
                )}
            </div>
            {plan.description && <p className={'nx-bmp-desc'}>{plan.description}</p>}
            <Specs plan={plan} />
            {plan.features.length > 0 && (
                <ul className={'nx-bmp-features'}>
                    {plan.features.map((f) => (
                        <li key={f}><Fa icon={'check'} /> <span>{f}</span></li>
                    ))}
                </ul>
            )}
            <div className={'nx-bmp-foot'}>
                {cycles.length > 1 && <small>{cycles.length} billing periods available</small>}
                {plan.setup_fee > 0 && <small>+ {money(plan.setup_fee, currency)} setup fee</small>}
                <Btn primary icon={plan.sold_out ? 'ban' : 'cart-shopping'} disabled={plan.sold_out} onClick={onOrder}>
                    {plan.sold_out ? 'Sold out' : plan.button || 'Order now'}
                </Btn>
            </div>
        </article>
    );
}

function GamesView({ go }: { go: Go }) {
    const { data, error, refetch } = useCatalog();
    const p = params();
    const catId = Number(p.get('cat') || 0);
    const planId = Number(p.get('plan') || 0);

    if (error) {
        return (
            <Card>
                <Empty icon={'triangle-exclamation'} title={'Could not load the plans'} text={errorText(error)}>
                    <Btn onClick={() => void refetch()}>Retry</Btn>
                </Empty>
            </Card>
        );
    }
    if (!data) return <Card><Skeleton rows={4} /></Card>;

    const cat = data.categories.find((c) => c.id === catId) ?? null;
    const plan = cat?.items.find((x) => x.id === planId) ?? null;

    if (cat && plan) return <Checkout key={plan.id} data={data} cat={cat} plan={plan} go={go} />;

    if (cat) {
        return (
            <>
                <div className={'nx-bm-hero'} style={accentStyle(cat.accent)}>
                    <Cover image={cat.image} egg={cat.items[0]?.egg} />
                    <span className={'nx-bm-cat-shade'} />
                    <div className={'nx-bm-hero-body'}>
                        <button type={'button'} className={'nx-bm-back'} onClick={() => go({ billing: 'games' })}>
                            <Fa icon={'arrow-left'} /> All games
                        </button>
                        <h2>{cat.name}</h2>
                        {(cat.description || cat.tagline) && <p>{cat.description || cat.tagline}</p>}
                    </div>
                </div>
                {cat.items.length === 0 ? (
                    <Card><Empty icon={'box-open'} title={'No plans yet'} text={'There are no plans in this category right now.'} /></Card>
                ) : (
                    <div className={'nx-bm-plans nx-bmp-grid'}>
                        {cat.items.map((x) => (
                            <PlanCard key={x.id} plan={x} currency={data.currency} onOrder={() => go({ billing: 'games', cat: String(cat.id), plan: String(x.id) })} />
                        ))}
                    </div>
                )}
            </>
        );
    }

    const cats = data.categories.filter((c) => c.items.length > 0);
    return cats.length === 0 ? (
        <Card><Empty icon={'store'} title={'Nothing to order yet'} text={'There are no plans available right now. Please check back soon.'} /></Card>
    ) : (
        <div className={'nx-bm-cats nx-bmc-grid'}>
            {cats.map((c) => (
                <CategoryCard key={c.id} cat={c} currency={data.currency} onOpen={() => go({ billing: 'games', cat: String(c.id) })} />
            ))}
        </div>
    );
}

/* ------------------------------------------------------------------ checkout */

const STEPS = [
    { icon: 'calendar', title: 'Plan', text: 'Billing period' },
    { icon: 'earth-europe', title: 'Location', text: 'Where it runs' },
    { icon: 'credit-card', title: 'Checkout', text: 'Name and pay' },
];

function Stepper({ step, done, onStep }: { step: number; done: boolean[]; onStep: (i: number) => void }) {
    return (
        <ol className={'nx-free-steps'}>
            {STEPS.map((s, i) => {
                const reachable = i === 0 || done[i - 1];
                return (
                    <li key={s.title} data-state={i === step ? 'current' : done[i] ? 'done' : 'todo'}>
                        <button type={'button'} disabled={!reachable} onClick={() => onStep(i)}>
                            <span className={'nx-free-step-n'}>{done[i] && i !== step ? <Fa icon={'check'} /> : i + 1}</span>
                            <span className={'nx-free-step-t'}>
                                <b>{s.title}</b>
                                <small>{s.text}</small>
                            </span>
                        </button>
                    </li>
                );
            })}
        </ol>
    );
}

function LocationTile({ loc, selected, onPick }: { loc: BmLocation; selected: boolean; onPick: () => void }) {
    const { code, name, place } = useCountry(loc);
    return (
        <button
            type={'button'}
            className={'nx-free-tile nx-free-loc' + (selected ? ' is-on' : '') + (loc.available ? '' : ' is-full')}
            onClick={onPick}
            disabled={!loc.available}
            aria-pressed={selected}
        >
            <span className={'nx-free-flag'}><FlagImage code={code} label={name} /></span>
            <span className={'nx-free-tile-body'}>
                <strong>{name}</strong>
                <small>{place && place !== name ? place : loc.short.toUpperCase()}</small>
            </span>
            <span className={'nx-free-avail'} data-ok={loc.available || undefined}>
                <Fa icon={loc.available ? 'circle-check' : 'circle-xmark'} /> {loc.available ? 'In stock' : 'Full'}
            </span>
            {selected && <span className={'nx-free-tick'}><Fa icon={'check'} /></span>}
        </button>
    );
}

function LocName({ loc }: { loc: BmLocation }) {
    return <>{useCountry(loc).name}</>;
}

function LocFlag({ loc }: { loc: BmLocation }) {
    const { code, name } = useCountry(loc);
    return <FlagImage code={code} label={name} />;
}

const TEST_CARD: Record<string, string> = {
    stripe: 'Test card: 4242 4242 4242 4242, any future date, any CVC.',
    paddle: 'Test card: 4000 0566 5566 5556, any future date, any CVC.',
    paypal: 'Log in with a PayPal sandbox account.',
};

/** 1.8.25: what the checkout shows for each method: title, one line under it. */
function gatewayText(g: Gateway, total?: number, currency?: string): { title: string; sub: string } {
    if (g.id === 'balance') {
        const low = total !== undefined && (g.balance ?? 0) < total;
        return { title: 'Account balance', sub: `${money(g.balance ?? 0, currency ?? 'EUR')} available${low ? ' · not enough for this invoice' : ' · paid right away'}` };
    }
    if (g.id === 'paypal') return { title: 'PayPal', sub: 'Pay with your PayPal account or a card through PayPal' };
    if (g.id === 'paddle') return { title: g.label && g.label !== 'Paddle' ? g.label : 'Card, PayPal & more', sub: 'Secure checkout by Paddle, taxes included' };
    if (g.id === 'tebex') return { title: g.label && g.label !== 'Tebex' ? g.label : 'Card, PayPal, Paysafecard & more', sub: 'Secure checkout by Tebex' };
    if (g.id === 'demo') return { title: 'Credit / debit card', sub: 'Preview of the payment window' };
    const extra = (g.methods ?? []).some((m) => m !== 'card');
    return { title: g.label || 'Card & more payment methods', sub: extra ? 'Cards, wallets and local payment methods by Stripe' : 'Secure card payment by Stripe' };
}

/** The logo plate on the right of a method: the official logo, or a clean wordmark / icon. */
function GatewayLogo({ g }: { g: Gateway }) {
    if (g.logo) return <img src={g.logo} alt={g.id === 'paypal' ? 'PayPal' : g.id === 'stripe' ? 'Stripe' : g.id === 'paddle' ? 'Paddle' : g.id === 'tebex' ? 'Tebex' : ''} loading={'lazy'} decoding={'async'} />;
    if (g.id === 'paddle' || g.id === 'tebex') return <span className={'nx-gw2-word'}>{g.id === 'paddle' ? 'paddle' : 'tebex'}</span>;
    return <Fa icon={g.id === 'balance' ? 'wallet' : 'credit-card'} className={'nx-gw2-icon'} />;
}

export function GatewayPicker({ gateways, value, onChange, total, currency }: { gateways: Gateway[]; value: string; onChange: (v: string) => void; total?: number; currency?: string }) {
    return (
        <div className={'nx-gw2-list'} role={'radiogroup'} aria-label={'Payment method'}>
            {gateways.map((g) => {
                const low = g.id === 'balance' && total !== undefined && (g.balance ?? 0) < total;
                const on = value === g.id;
                const { title, sub } = gatewayText(g, total, currency);
                return (
                    <button
                        key={g.id}
                        type={'button'}
                        role={'radio'}
                        aria-checked={on}
                        disabled={low}
                        className={'nx-gw2' + (on ? ' is-on' : '') + (low ? ' is-low' : '')}
                        data-gw={g.id}
                        onClick={() => !low && onChange(g.id)}
                    >
                        <span className={'nx-gw2-radio'} aria-hidden />
                        <span className={'nx-gw2-main'}>
                            <span className={'nx-gw2-title'}>
                                <b>{title}</b>
                                {g.demo ? <em className={'nx-pay-test'}>DEMO</em> : g.test && <em className={'nx-pay-test'}>TEST</em>}
                            </span>
                            <small>{sub}</small>
                            {(g.id === 'stripe' || g.id === 'paypal') && <GatewayBrands id={g.id} methods={g.methods} />}
                            {g.demo && <small className={'nx-pay-testhint'}><Fa icon={'flask'} /> Demo only, nothing is charged.</small>}
                            {!g.demo && g.test && <small className={'nx-pay-testhint'}><Fa icon={'flask'} /> Test mode, nothing is charged. {TEST_CARD[g.id]}</small>}
                        </span>
                        <span className={'nx-gw2-logo'} data-kind={g.logo ? 'image' : 'mark'}>
                            <GatewayLogo g={g} />
                        </span>
                    </button>
                );
            })}
        </div>
    );
}

function Checkout({ data, cat, plan, go }: { data: Catalog; cat: CatalogCategory; plan: Plan; go: Go }) {
    const queryClient = useQueryClient();
    const cycles = cyclesOf(plan.prices);
    const [step, setStep] = useState(0);
    const [cycle, setCycle] = useState<Cycle>(plan.prices.monthly !== undefined ? 'monthly' : cycles[0]);
    const [loc, setLoc] = useState<BmLocation | null>(null);
    const [opts, setOpts] = useState<OrderOptions>(() => defaultOptions(plan));
    const [name, setName] = useState(`My ${plan.egg?.name || cat.name} Server`.slice(0, 40));
    const [couponInput, setCouponInput] = useState('');
    const [coupon, setCoupon] = useState('');
    const [gateway, setGateway] = useState<string>(data.gateways[0]?.id ?? '');
    const [terms, setTerms] = useState(!data.terms);
    const [busy, setBusy] = useState(false);
    const [demoPay, setDemoPay] = useState(false);
    const [cardPay, setCardPay] = useState<{ invoice: number; total: number } | null>(null);

    const locations = useQuery({ queryKey: ['nexora', 'bm', 'locations', plan.id], queryFn: () => getLocations(plan.id), staleTime: 20_000 });
    const quote = useQuery({
        queryKey: ['nexora', 'bm', 'quote', plan.id, cycle, coupon, opts],
        queryFn: () => getQuote({ plan: plan.id, cycle, coupon, options: opts }),
        placeholderData: (prev) => prev,
        staleTime: 30_000,
    });

    useEffect(() => {
        const list = locations.data?.locations ?? [];
        if (!loc && list.filter((l) => l.available).length === 1) setLoc(list.find((l) => l.available) ?? null);
    }, [locations.data, loc]);

    const q = quote.data;
    const nameOk = /^[\p{L}\p{N}][\p{L}\p{N} _.'()&!-]*$/u.test(name.trim()) && name.trim().length >= 2 && name.trim().length <= 40;
    const free = q ? q.total === 0 : false;
    const needGateway = !free && data.gateways.length > 0;
    const balanceLow = gateway === 'balance' && (data.gateways.find((g) => g.id === 'balance')?.balance ?? 0) < (q?.total ?? 0);
    const canPay = Boolean(q) && Boolean(loc) && nameOk && terms && (free || (needGateway && gateway !== '' && !balanceLow)) && !data.demo;
    const done = [true, Boolean(loc), false];

    const [needProfile, setNeedProfile] = useState(false);
    const formRef = useRef<HTMLFormElement | null>(null);

    const applyCoupon = () => {
        const c = couponInput.trim().toUpperCase();
        setCoupon(c);
    };

    const submit = useCallback(
        async (e: FormEvent) => {
            e.preventDefault();
            if (!canPay || !loc || busy) return;
            // Demo checkout: only shows the payment window, nothing is ordered or saved.
            if (!free && gateway === 'demo') {
                setDemoPay(true);
                return;
            }
            setBusy(true);
            try {
                const r = await placeOrder({
                    plan: plan.id,
                    cycle,
                    location: loc.id,
                    name: name.trim(),
                    coupon: q?.coupon ? coupon : '',
                    gateway: free ? null : gateway,
                    embedded: !free && data.gateways.find((g) => g.id === gateway)?.embedded === true,
                    options: opts,
                });
                queryClient.invalidateQueries({ queryKey: ['nexora', 'bm'] });
                if (r.embedded) {
                    // Card form in the panel: the order is open, it is paid in the window.
                    setBusy(false);
                    setCardPay({ invoice: r.invoice, total: r.total });
                    return;
                }
                if (r.redirect) {
                    window.location.href = r.redirect;
                    return;
                }
                if (r.total === 0 || r.paid) {
                    toast.success('Your server is being created. It shows up in My Plans and on the dashboard.');
                    queryClient.invalidateQueries({ queryKey: ['nexora', 'dashboard'] });
                    go({ billing: 'plans' });
                    return;
                }
                if (r.message) toast.error(r.message);
                go({ billing: 'invoices', invoice: String(r.invoice) });
            } catch (err) {
                setBusy(false);
                // 1.8.47: "Billing Address Before Ordering": ask for it, then the order goes out again by itself.
                if ((err as { code?: string }).code === 'BillingProfileRequired') {
                    setNeedProfile(true);
                    return;
                }
                toast.error(errorText(err));
                void locations.refetch();
            }
        },
        [canPay, loc, busy, plan.id, cycle, name, q, coupon, free, gateway, queryClient, go, locations, data.gateways, opts],
    );

    const back = <Btn icon={'arrow-left'} onClick={() => go({ billing: 'games', cat: String(cat.id) })}>{cat.name}</Btn>;

    return (
        <>
            <div className={'nx-bm-order-head'}>
                <span className={'nx-bm-order-logo'}><PlanLogo plan={plan} fallback={'server'} /></span>
                <div>
                    <small>{cat.name}</small>
                    <h2>Order {plan.name}</h2>
                </div>
                <span className={'nx-toolbar-spacer'} />
                {back}
            </div>
            <Stepper step={step} done={done} onStep={setStep} />

            {step === 0 && (
                <section className={'nx-free-panel'}>
                    <div className={'nx-bm-plan-intro'}>
                        <span className={'nx-bm-intro-logo'}><PlanLogo plan={plan} fallback={'server'} /></span>
                        <div>
                            <h2>{plan.name}</h2>
                            {plan.description && <p>{plan.description}</p>}
                            <Specs plan={withOptions(plan, opts)} />
                        </div>
                    </div>
                    <div className={'nx-free-panel-head'}>
                        <div>
                            <h2>Billing period</h2>
                            <p>Pay for a longer period and save.</p>
                        </div>
                    </div>
                    <div className={'nx-bm-cycles'} role={'radiogroup'}>
                        {cycles.map((c) => {
                            const save = savingPct(plan.prices, c);
                            return (
                                <button key={c} type={'button'} role={'radio'} aria-checked={cycle === c} className={'nx-bm-cycle' + (cycle === c ? ' is-on' : '')} onClick={() => setCycle(c)}>
                                    <span className={'nx-bm-radio'} />
                                    <span className={'nx-bm-cycle-t'}>
                                        <b>{CYCLE_LABEL[c]}</b>
                                        {c !== 'onetime' && c !== 'monthly' && c !== 'weekly' && plan.prices[c] !== undefined && (
                                            <small>{money(Math.round(((plan.prices[c] ?? 0) + addonCents(plan, opts, c)) / ({ quarterly: 3, semiannually: 6, annually: 12 } as Record<string, number>)[c]), data.currency)} / month</small>
                                        )}
                                    </span>
                                    {save > 0 && <em className={'nx-bm-save'}>-{save}%</em>}
                                    <strong>{money((plan.prices[c] ?? 0) + addonCents(plan, opts, c), data.currency)}</strong>
                                </button>
                            );
                        })}
                    </div>
                    {hasAddons(plan.addons) && <Addons plan={plan} value={opts} onChange={setOpts} cycle={cycle} currency={data.currency} />}
                    {plan.setup_fee > 0 && (
                        <p className={'nx-free-hint'}><Fa icon={'circle-info'} /> One time setup fee: {money(plan.setup_fee, data.currency)}</p>
                    )}
                    <div className={'nx-free-nav'}>
                        {back}
                        <Btn primary icon={'arrow-right'} onClick={() => setStep(1)}>Continue</Btn>
                    </div>
                </section>
            )}

            {step === 1 && (
                <section className={'nx-free-panel'}>
                    <div className={'nx-free-panel-head'}>
                        <div>
                            <h2>Choose a location</h2>
                            <p>Pick the location closest to you and your players for the lowest ping.</p>
                        </div>
                    </div>
                    {locations.error ? (
                        <Empty icon={'triangle-exclamation'} title={'Could not load the locations'} text={errorText(locations.error)}>
                            <Btn onClick={() => void locations.refetch()}>Retry</Btn>
                        </Empty>
                    ) : !locations.data ? (
                        <Skeleton rows={2} />
                    ) : locations.data.locations.length === 0 ? (
                        <Empty icon={'earth-europe'} title={'No locations available'} text={'This plan can not be ordered right now.'} />
                    ) : (
                        <div className={'nx-free-grid is-locs'}>
                            {locations.data.locations.map((x) => (
                                <LocationTile key={x.id} loc={x} selected={loc?.id === x.id} onPick={() => { setLoc(x); setStep(2); }} />
                            ))}
                        </div>
                    )}
                    <div className={'nx-free-nav'}>
                        <Btn icon={'arrow-left'} onClick={() => setStep(0)}>Back</Btn>
                        <Btn primary icon={'arrow-right'} disabled={!loc} onClick={() => setStep(2)}>Continue</Btn>
                    </div>
                </section>
            )}

            {needProfile && (
                <BillingDetailsModal
                    reason={'Add your billing address to place the order. It is printed on your invoices.'}
                    onClose={() => setNeedProfile(false)}
                    onSaved={() => window.setTimeout(() => formRef.current?.requestSubmit(), 50)}
                />
            )}
            {step === 2 && loc && (
                <form ref={formRef} className={'nx-free-panel nx-free-final'} onSubmit={submit}>
                    <div className={'nx-free-form'}>
                        <div className={'nx-free-panel-head'}>
                            <div>
                                <h2>Checkout</h2>
                                <p>Name your server, add a coupon and choose how you pay.</p>
                            </div>
                        </div>
                        <label className={'nx-tk-f'}>
                            <span>Server name</span>
                            <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder={'My Server'} aria-invalid={!nameOk} />
                            {!nameOk && name.length > 0 && <small className={'nx-free-err'}>2-40 characters: letters, numbers, spaces and - _ . only.</small>}
                        </label>

                        <div className={'nx-tk-f'}>
                            <span>Coupon code</span>
                            <div className={'nx-bm-coupon'}>
                                <input
                                    value={couponInput}
                                    maxLength={40}
                                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault();
                                            applyCoupon();
                                        }
                                    }}
                                    placeholder={'SUMMER20'}
                                />
                                {q?.coupon ? (
                                    <Btn icon={'xmark'} onClick={() => { setCoupon(''); setCouponInput(''); }}>Remove</Btn>
                                ) : (
                                    <Btn icon={'ticket'} disabled={!couponInput.trim()} busy={quote.isFetching && coupon !== ''} onClick={applyCoupon}>Apply</Btn>
                                )}
                            </div>
                            {q?.coupon && (
                                <small className={'nx-bm-ok'}>
                                    <Fa icon={'circle-check'} /> {q.coupon.code}: {q.coupon.type === 'percent' ? `${q.coupon.value}% off` : `${money(q.coupon.value, data.currency)} off`}
                                    {q.coupon.recurring ? ', also on renewals' : ', first payment'}
                                </small>
                            )}
                            {q?.coupon_error && coupon && <small className={'nx-free-err'}>{q.coupon_error}</small>}
                            {(data.referral ?? 0) > 0 && (
                                <p className={'nx-bm-ref-hint'}><Fa icon={'gift'} /> You were invited: <b>{data.referral}% off</b> your first order{q?.referral ? '' : ' (a bigger coupon counts instead)'}.</p>
                            )}
                        </div>

                        {!free && (
                            <div className={'nx-tk-f'}>
                                <span>Payment method</span>
                                {data.gateways.length === 0 ? (
                                    <p className={'nx-free-err'}><Fa icon={'triangle-exclamation'} /> No payment method is set up yet. Please contact support.</p>
                                ) : (
                                    <GatewayPicker gateways={data.gateways} value={gateway} onChange={setGateway} total={q?.total} currency={data.currency} />
                                )}
                            </div>
                        )}

                        {data.terms && (
                            <label className={'nx-bm-terms'}>
                                <input type={'checkbox'} checked={terms} onChange={(e) => setTerms(e.target.checked)} />
                                <span>
                                    I accept the{' '}
                                    <a href={data.terms} target={'_blank'} rel={'noopener noreferrer'}>terms of service</a>
                                </span>
                            </label>
                        )}
                        {data.demo && <p className={'nx-free-err'}><Fa icon={'hand'} /> The demo account can not order servers.</p>}
                    </div>

                    <aside className={'nx-free-summary'}>
                        <h3>Order summary</h3>
                        <button type={'button'} className={'nx-free-sum-row'} onClick={() => setStep(0)}>
                            <span className={'nx-free-sum-ico'}><PlanLogo plan={plan} fallback={'server'} /></span>
                            <span><small>{cat.name}</small><b>{plan.name}</b></span>
                            <Fa icon={'pen'} />
                        </button>
                        <button type={'button'} className={'nx-free-sum-row'} onClick={() => setStep(1)}>
                            <span className={'nx-free-sum-ico'}><LocFlag loc={loc} /></span>
                            <span><small>Location</small><b><LocName loc={loc} /></b></span>
                            <Fa icon={'pen'} />
                        </button>
                        <div className={'nx-free-sum-specs'}>
                            <span><Fa icon={'memory'} /> {memText(withOptions(plan, opts).memory)}</span>
                            <span><Fa icon={'microchip'} /> {cpuText(withOptions(plan, opts).cpu)}</span>
                            <span><Fa icon={'hard-drive'} /> {memText(withOptions(plan, opts).disk)}</span>
                        </div>
                        {plan.addons?.software.enabled && (
                            <p className={'nx-bm-sum-soft'}><Fa icon={'cube'} /> {plan.addons.software.eggs.find((e) => e.id === opts.egg)?.name ?? plan.egg?.name}</p>
                        )}
                        <dl className={'nx-bm-totals'}>
                            {!q ? (
                                <Skeleton rows={2} />
                            ) : (
                                <>
                                    <div><dt>{plan.name} ({CYCLE_LABEL[cycle]})</dt><dd>{money(q.base ?? q.price, data.currency)}</dd></div>
                                    {(q.lines ?? []).map((l) => <div key={l.key} className={'is-extra'}><dt>{l.label}</dt><dd>{money(l.price, data.currency)}</dd></div>)}
                                    {q.setup > 0 && <div><dt>Setup fee</dt><dd>{money(q.setup, data.currency)}</dd></div>}
                                    {q.discount > 0 && <div className={'is-discount'}><dt>{q.referral ? `Referral discount (${q.referral}%)` : `Coupon ${q.coupon?.code ?? ''}`}</dt><dd>-{money(q.discount, data.currency)}</dd></div>}
                                    <div className={'is-total'}><dt>Due today</dt><dd>{money(q.total, data.currency)}</dd></div>
                                    {cycle !== 'onetime' && (
                                        <div className={'is-recurring'}><dt>Then</dt><dd>{money(q.recurring, data.currency)} {CYCLE_SHORT[cycle]}</dd></div>
                                    )}
                                </>
                            )}
                        </dl>
                        <Btn primary type={'submit'} icon={free ? 'rocket' : 'lock'} busy={busy} disabled={!canPay} className={'nx-free-create'}>
                            {busy ? 'Please wait…' : free ? 'Create Server' : q ? `Pay ${money(q.total, data.currency)}` : 'Pay'}
                        </Btn>
                        <p className={'nx-bm-secure'}><Fa icon={'shield-halved'} /> Secure payment. Your server is created right after the payment.</p>
                        <Btn icon={'arrow-left'} onClick={() => setStep(1)} disabled={busy}>Back</Btn>
                    </aside>
                </form>
            )}
            {demoPay && q && <DemoPaymentModal total={q.total} currency={data.currency} onClose={() => setDemoPay(false)} />}
            {cardPay && (
                <StripeCardModal
                    invoice={cardPay.invoice}
                    total={cardPay.total}
                    currency={data.currency}
                    onClose={() => go({ billing: 'invoices', invoice: String(cardPay.invoice) })}
                    onPaid={() => {
                        queryClient.invalidateQueries({ queryKey: ['nexora', 'bm'] });
                        queryClient.invalidateQueries({ queryKey: ['nexora', 'dashboard'] });
                        toast.success('Your server is being created. It shows up in My Plans and on the dashboard.');
                        go({ billing: 'plans' });
                    }}
                />
            )}
        </>
    );
}

/* ------------------------------------------------------------------ my plans */

function PayModal({ invoice, gateways, onClose }: { invoice: { id: number; total: number; currency: string; number?: string }; gateways: Gateway[]; onClose: () => void }) {
    const queryClient = useQueryClient();
    const [gateway, setGateway] = useState<string>(gateways[0]?.id ?? '');
    const [busy, setBusy] = useState(false);
    const [pane, setWindow] = useState<'demo' | 'card' | null>(null);
    const pay = async () => {
        const g = gateways.find((x) => x.id === gateway);
        if (gateway === 'demo') return setWindow('demo');
        if (g?.embedded) return setWindow('card');
        setBusy(true);
        try {
            const r = await payInvoice(invoice.id, gateway);
            if (r.paid || !r.redirect) {
                toast.success('Paid from your balance.');
                queryClient.invalidateQueries({ queryKey: ['nexora', 'bm'] });
                queryClient.invalidateQueries({ queryKey: ['nexora', 'dashboard'] });
                onClose();
                return;
            }
            window.location.href = r.redirect;
        } catch (e) {
            toast.error(errorText(e));
            setBusy(false);
        }
    };

    if (pane === 'demo') return <DemoPaymentModal total={invoice.total} currency={invoice.currency} number={invoice.number} onClose={() => setWindow(null)} />;
    if (pane === 'card') {
        return (
            <StripeCardModal
                invoice={invoice.id}
                total={invoice.total}
                currency={invoice.currency}
                number={invoice.number}
                onClose={() => setWindow(null)}
                onPaid={() => {
                    queryClient.invalidateQueries({ queryKey: ['nexora', 'bm'] });
                    queryClient.invalidateQueries({ queryKey: ['nexora', 'dashboard'] });
                    onClose();
                }}
            />
        );
    }

    return (
        <Modal
            title={`Pay ${money(invoice.total, invoice.currency)}`}
            text={invoice.number ? `Invoice ${invoice.number}` : undefined}
            onClose={onClose}
            busy={busy}
            footer={
                <>
                    <Btn onClick={onClose} disabled={busy}>Cancel</Btn>
                    <Btn primary icon={gateway === 'balance' ? 'wallet' : 'lock'} busy={busy} disabled={!gateway || (gateway === 'balance' && (gateways.find((x) => x.id === 'balance')?.balance ?? 0) < invoice.total)} onClick={() => void pay()}>{gateway === 'balance' ? 'Pay from balance' : gateway === 'demo' || gateways.find((x) => x.id === gateway)?.embedded ? 'Continue' : 'Continue to payment'}</Btn>
                </>
            }
        >
            {gateways.length === 0 ? (
                <p className={'nx-free-err'}>No payment method is set up yet. Please contact support.</p>
            ) : (
                <GatewayPicker gateways={gateways} value={gateway} onChange={setGateway} total={invoice.total} currency={invoice.currency} />
            )}
        </Modal>
    );
}

function ServiceCard({ s, terminateDays, onPay, onChanged, go }: { s: Service; terminateDays: number; onPay: (id: number, total: number) => void; onChanged: () => void; go: Go }) {
    const navigate = useNavigate();
    const [busy, setBusy] = useState<string | null>(null);
    const days = daysUntil(s.next_due_at);
    const ended = s.status === 'cancelled' || s.status === 'terminated';

    const act = async (what: 'renew' | 'cancel' | 'undo') => {
        if (what === 'cancel') {
            const ok = await askConfirm({
                title: `Cancel ${s.name}?`,
                text: `The server keeps running until ${dateText(s.next_due_at)}, then it is deleted with all its files. You can undo this until then.`,
                tone: 'danger',
                icon: 'circle-xmark',
                confirm: 'Cancel at the end of the period',
            });
            if (!ok) return;
        }
        setBusy(what);
        try {
            if (what === 'renew') {
                const r = await renewService(s.id);
                if (r.status === 'unpaid') onPay(r.invoice, s.price);
                else toast.success('Renewed.');
            } else {
                await cancelService(s.id, what === 'undo');
                toast.success(what === 'undo' ? 'The cancellation was undone.' : 'Your service will end at the end of the period.');
            }
            onChanged();
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setBusy(null);
        }
    };

    return (
        <article className={'nx-bm-svc'} data-status={s.status}>
            <div className={'nx-bm-svc-main'}>
                <span className={'nx-free-row-logo'}><PlanLogo plan={s.plan} fallback={'server'} /></span>
                <div className={'nx-free-row-main'}>
                    <strong>{s.name}</strong>
                    <span className={'nx-free-row-meta'}>
                        <span>{[s.category, s.plan?.name].filter(Boolean).join(' · ')}</span>
                        {s.location && <LocationBadge location={s.location} />}
                        {s.plan && (
                            <>
                                <span><Fa icon={'memory'} /> {memText(s.plan.memory)}</span>
                                <span><Fa icon={'microchip'} /> {cpuText(s.plan.cpu)}</span>
                                <span><Fa icon={'hard-drive'} /> {memText(s.plan.disk)}</span>
                            </>
                        )}
                    </span>
                    {s.extras && s.extras.length > 0 && (
                        <span className={'nx-bm-extras'}>{s.extras.map((x) => <em key={x}>{x}</em>)}</span>
                    )}
                </div>
                <StatusTag status={s.status} />
            </div>

            <div className={'nx-bm-svc-grid'}>
                <div>
                    <span>Price</span>
                    <b>{s.cycle === 'onetime' ? 'Paid once' : `${money(s.price, s.currency)} ${CYCLE_SHORT[s.cycle]}`}</b>
                </div>
                <div data-tone={days !== null && !ended ? (days < 0 ? 'bad' : days <= 3 ? 'warn' : '') : ''}>
                    <span>{s.cancel_at_end ? 'Ends on' : 'Next due'}</span>
                    <b>{s.cycle === 'onetime' ? 'Never' : dateText(s.next_due_at)}</b>
                    {days !== null && !ended && s.cycle !== 'onetime' && (
                        <small>{days < 0 ? `${-days} day${days === -1 ? '' : 's'} overdue` : days === 0 ? 'today' : `in ${days} day${days === 1 ? '' : 's'}`}</small>
                    )}
                </div>
                <div>
                    <span>Ordered</span>
                    <b>{dateText(s.created_at)}</b>
                </div>
            </div>

            {s.status === 'suspended' && (
                <p className={'nx-bm-alert is-bad'}>
                    <Fa icon={'ban'} /> Suspended because the invoice was not paid. Pay it to bring the server back
                    {s.delete_at ? `, otherwise it is deleted on ${dateText(s.delete_at)}` : ` within ${terminateDays} days`}.
                </p>
            )}
            {s.status === 'pending' && s.unpaid_invoice && (
                <p className={'nx-bm-alert is-warn'}><Fa icon={'hourglass-half'} /> Waiting for the payment. The server is created right after it.</p>
            )}
            {s.status === 'pending' && !s.unpaid_invoice && (
                <p className={'nx-bm-alert'}><Fa icon={'gear'} className={'fa-spin'} /> {s.provision_error || 'Your server is being created…'}</p>
            )}
            {s.cancel_at_end && !ended && (
                <p className={'nx-bm-alert is-warn'}><Fa icon={'circle-xmark'} /> Cancelled – the server is deleted on {dateText(s.next_due_at)}.</p>
            )}

            <div className={'nx-bm-svc-actions'}>
                {s.server && s.status === 'active' && (
                    <Btn icon={'arrow-up-right-from-square'} onClick={() => navigate({ to: `/server/${s.server!.id}` as never })}>Open server</Btn>
                )}
                {s.unpaid_invoice && (
                    <Btn primary icon={'credit-card'} onClick={() => onPay(s.unpaid_invoice!.id, s.unpaid_invoice!.total)}>
                        Pay {money(s.unpaid_invoice.total, s.currency)}
                    </Btn>
                )}
                {!s.unpaid_invoice && (s.status === 'active' || s.status === 'suspended') && s.cycle !== 'onetime' && !s.cancel_at_end && (
                    <Btn icon={'rotate'} busy={busy === 'renew'} onClick={() => void act('renew')}>Renew now</Btn>
                )}
                <span className={'nx-toolbar-spacer'} />
                {s.unpaid_invoice && (
                    <Btn icon={'file-invoice'} onClick={() => go({ billing: 'invoices', invoice: String(s.unpaid_invoice!.id) })}>Invoice</Btn>
                )}
                {(s.status === 'active' || s.status === 'suspended') && s.cycle !== 'onetime' && (
                    s.cancel_at_end ? (
                        <Btn icon={'rotate-left'} busy={busy === 'undo'} onClick={() => void act('undo')}>Undo cancel</Btn>
                    ) : (
                        <Btn danger icon={'circle-xmark'} busy={busy === 'cancel'} onClick={() => void act('cancel')}>Cancel</Btn>
                    )
                )}
            </div>
        </article>
    );
}

/** Does a service match what the customer typed in the search bar? (name, plan, game, location, extras, status) */
export function serviceMatches(s: Service, query: string): boolean {
    const q = query.trim().toLowerCase();
    if (q === '') return true;
    const hay = [s.name, s.plan?.name, s.category, s.status, s.cycle_label, s.location?.long, s.location?.short, s.location?.country, s.server?.name, ...(s.extras ?? [])]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

    return q.split(/\s+/).every((word) => hay.includes(word));
}

function PlansView({ go }: { go: Go }) {
    const { data, error, refetch } = useQuery({ queryKey: ['nexora', 'bm', 'services'], queryFn: getServices, staleTime: 10_000, refetchInterval: 30_000 });
    const inv = useQuery({ queryKey: ['nexora', 'bm', 'invoices'], queryFn: getInvoices, staleTime: 30_000 });
    const [paying, setPaying] = useState<{ id: number; total: number } | null>(null);
    const [search, setSearch] = useState('');
    const queryClient = useQueryClient();

    if (error) {
        return (
            <Card>
                <Empty icon={'triangle-exclamation'} title={'Could not load your plans'} text={errorText(error)}>
                    <Btn onClick={() => void refetch()}>Retry</Btn>
                </Empty>
            </Card>
        );
    }
    if (!data) return <Card><Skeleton rows={3} /></Card>;

    const found = data.services.filter((s) => serviceMatches(s, search));
    const live = found.filter((s) => s.status !== 'cancelled' && s.status !== 'terminated');
    const old = found.filter((s) => s.status === 'cancelled' || s.status === 'terminated');
    const changed = () => {
        queryClient.invalidateQueries({ queryKey: ['nexora', 'bm'] });
    };

    return (
        <>
            {data.services.length > 0 && (
                <div className={'nx-bm-find'}>
                    <Search value={search} onChange={setSearch} placeholder={'Search your services…'} />
                    {search.trim() !== '' && <small>{found.length} of {data.services.length} service{data.services.length === 1 ? '' : 's'}</small>}
                </div>
            )}
            {live.length === 0 && old.length === 0 && search.trim() !== '' ? (
                <Card>
                    <Empty icon={'magnifying-glass'} title={'No service found'} text={`Nothing matches "${search.trim()}".`}>
                        <Btn onClick={() => setSearch('')}>Clear search</Btn>
                    </Empty>
                </Card>
            ) : live.length === 0 && search.trim() === '' ? (
                <Card>
                    <Empty icon={'layer-group'} title={'No plans yet'} text={'Order a game server and it shows up here.'}>
                        <Btn primary icon={'cart-shopping'} onClick={() => go({ billing: 'games' })}>Browse games</Btn>
                    </Empty>
                </Card>
            ) : live.length === 0 ? null : (
                <div className={'nx-bm-svcs'}>
                    {live.map((s) => (
                        <ServiceCard key={s.id} s={s} terminateDays={data.terminate_days} onPay={(id, total) => setPaying({ id, total })} onChanged={changed} go={go} />
                    ))}
                </div>
            )}
            {old.length > 0 && (
                <details className={'nx-bm-old'}>
                    <summary><Fa icon={'clock-rotate-left'} /> Ended services ({old.length})</summary>
                    <div className={'nx-bm-svcs'}>
                        {old.map((s) => (
                            <ServiceCard key={s.id} s={s} terminateDays={data.terminate_days} onPay={(id, total) => setPaying({ id, total })} onChanged={changed} go={go} />
                        ))}
                    </div>
                </details>
            )}
            {paying && (
                <PayModal invoice={{ ...paying, currency: data.currency }} gateways={inv.data?.gateways ?? []} onClose={() => setPaying(null)} />
            )}
        </>
    );
}

/* ------------------------------------------------------------------ invoices */

/** "Download PDF" button: compact (icon only) in the list, with a label on the invoice page. */
function PdfBtn({ invoice, compact }: { invoice: { id: number; number?: string }; compact?: boolean }) {
    const [busy, setBusy] = useState(false);
    const run = async () => {
        if (busy) return;
        setBusy(true);
        try {
            await downloadInvoicePdf(invoice.id, invoice.number ?? '');
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setBusy(false);
        }
    };

    return compact ? (
        <Btn icon={'file-pdf'} busy={busy} onClick={() => void run()} aria-label={'Download PDF'} title={'Download PDF'} />
    ) : (
        <Btn icon={'file-pdf'} busy={busy} onClick={() => void run()}>Download PDF</Btn>
    );
}

function InvoicesList({ go }: { go: Go }) {
    const { data, error, refetch } = useQuery({ queryKey: ['nexora', 'bm', 'invoices'], queryFn: getInvoices, staleTime: 10_000 });
    const [filter, setFilter] = useState<'all' | 'unpaid' | 'paid'>('all');
    const [paying, setPaying] = useState<Invoice | null>(null);

    if (error) {
        return (
            <Card>
                <Empty icon={'triangle-exclamation'} title={'Could not load your invoices'} text={errorText(error)}>
                    <Btn onClick={() => void refetch()}>Retry</Btn>
                </Empty>
            </Card>
        );
    }
    if (!data) return <Card><Skeleton rows={4} /></Card>;

    const unpaid = data.invoices.filter((i) => i.status === 'unpaid');
    const list = data.invoices.filter((i) => filter === 'all' || i.status === filter);
    const due = unpaid.reduce((a, i) => a + i.total, 0);

    return (
        <>
            {unpaid.length > 0 && (
                <div className={'nx-bm-due'}>
                    <span className={'nx-free-stat-ico'}><Fa icon={'file-invoice-dollar'} /></span>
                    <div>
                        <b>{unpaid.length} unpaid invoice{unpaid.length === 1 ? '' : 's'}</b>
                        <small>{money(due, data.currency)} in total</small>
                    </div>
                    <span className={'nx-toolbar-spacer'} />
                    {unpaid.length === 1 && <Btn primary icon={'credit-card'} onClick={() => setPaying(unpaid[0])}>Pay now</Btn>}
                </div>
            )}
            <Card>
                <div className={'esp-bar'}>
                    <div className={'nx-tabs'} role={'tablist'}>
                        {(['all', 'unpaid', 'paid'] as const).map((f) => (
                            <button key={f} type={'button'} data-active={filter === f} onClick={() => setFilter(f)} data-tone={f === 'unpaid' && unpaid.length ? 'warn' : undefined}>
                                {f === 'all' ? 'All' : f === 'unpaid' ? 'Unpaid' : 'Paid'}
                                <span>{f === 'all' ? data.invoices.length : data.invoices.filter((i) => i.status === f).length}</span>
                            </button>
                        ))}
                    </div>
                </div>
                {list.length === 0 ? (
                    <Empty icon={'file-invoice'} title={'No invoices'} text={filter === 'unpaid' ? 'You have nothing to pay.' : 'Your invoices show up here after your first order.'} />
                ) : (
                    <div className={'nx-bm-table'}>
                        <div className={'esp-th nx-bm-inv-row'}>
                            <span className={'is-main'}>Invoice</span>
                            <span>Date</span>
                            <span>Due</span>
                            <span>Total</span>
                            <span>Status</span>
                            <span />
                        </div>
                        {list.map((i) => {
                            const overdue = i.status === 'unpaid' && (daysUntil(i.due_at) ?? 1) < 0;
                            return (
                                <div key={i.id} className={'esp-tr is-link nx-bm-inv-row'} onClick={() => go({ billing: 'invoices', invoice: String(i.id) })}>
                                    <span className={'nx-bm-inv-name'}>
                                        <b>{i.number}{i.test && <em className={'nx-pay-test'}>TEST</em>}</b>
                                        <small>{i.description}</small>
                                    </span>
                                    <span>{dateText(i.created_at)}</span>
                                    <span>{dateText(i.due_at)}</span>
                                    <span className={'nx-bm-amount'}>{money(i.total, i.currency)}</span>
                                    <span><StatusTag status={i.status} overdue={overdue} /></span>
                                    <span className={'nx-bm-inv-act'} onClick={(e) => e.stopPropagation()}>
                                        <PdfBtn invoice={i} compact />
                                        {i.status === 'unpaid' ? (
                                            <Btn primary icon={'credit-card'} onClick={() => setPaying(i)}>Pay</Btn>
                                        ) : (
                                            <Btn icon={'eye'} onClick={() => go({ billing: 'invoices', invoice: String(i.id) })} aria-label={'View'} />
                                        )}
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                )}
            </Card>
            {paying && <PayModal invoice={paying} gateways={data.gateways} onClose={() => setPaying(null)} />}
        </>
    );
}

function InvoiceView({ id, go }: { id: number; go: Go }) {
    const queryClient = useQueryClient();
    const [waiting, setWaiting] = useState(false);
    const [checking, setChecking] = useState(false);
    const handled = useRef(false);
    const { data, error, refetch } = useQuery({
        queryKey: ['nexora', 'bm', 'invoice', id],
        queryFn: () => getInvoice(id),
        refetchInterval: waiting ? 4000 : false,
    });
    const list = useQuery({ queryKey: ['nexora', 'bm', 'invoices'], queryFn: getInvoices, staleTime: 30_000 });
    const [paying, setPaying] = useState(false);

    // Back from Stripe / PayPal: confirm the payment, then clean the URL.
    useEffect(() => {
        if (handled.current) return;
        handled.current = true;
        const p = params();
        const pay = p.get('pay');
        if (!pay) return;
        const clean = () => go({ billing: 'invoices', invoice: String(id) }, true);
        if (pay === 'cancelled') {
            toast('The payment was cancelled. You can pay the invoice at any time.');
            clean();
            return;
        }
        if (pay === 'paypal-email') {
            setWaiting(true);
            setTimeout(() => setWaiting(false), 120_000);
            clean();
            return;
        }
        // 1.8.24: a bank / wallet redirect (iDEAL, Bancontact, Klarna ...) that was cancelled or failed.
        if (pay === 'stripe' && p.get('redirect_status') === 'failed') {
            toast.error('The payment was not completed. You can try again or pick another payment method.');
            clean();
            return;
        }
        setChecking(true);
        verifyInvoice(id, { pay, session_id: p.get('session_id') ?? '', payment_intent: p.get('payment_intent') ?? '', token: p.get('token') ?? '', txn: p.get('txn') ?? '' })
            .then((r) => {
                if (r.invoice.status === 'paid') {
                    toast.success('Payment received. Thank you!');
                    queryClient.invalidateQueries({ queryKey: ['nexora', 'bm'] });
                    queryClient.invalidateQueries({ queryKey: ['nexora', 'dashboard'] });
                } else {
                    setWaiting(true);
                    setTimeout(() => setWaiting(false), 60_000);
                }
            })
            .catch((e) => toast.error(errorText(e)))
            .finally(() => {
                setChecking(false);
                void refetch();
                clean();
            });
    }, [id, go, queryClient, refetch]);

    useEffect(() => {
        if (waiting && data?.invoice.status === 'paid') {
            setWaiting(false);
            toast.success('Payment received. Thank you!');
            queryClient.invalidateQueries({ queryKey: ['nexora', 'bm'] });
        }
    }, [waiting, data, queryClient]);

    if (error) {
        return (
            <Card>
                <Empty icon={'triangle-exclamation'} title={'Could not load the invoice'} text={errorText(error)}>
                    <Btn onClick={() => go({ billing: 'invoices' })}>All invoices</Btn>
                </Empty>
            </Card>
        );
    }
    if (!data) return <Card><Skeleton rows={5} /></Card>;

    const i = data.invoice;
    const overdue = i.status === 'unpaid' && (daysUntil(i.due_at) ?? 1) < 0;

    const topup = i.type === 'topup';
    const cancel = async () => {
        const ok = await askConfirm({
            title: topup ? 'Cancel this top-up?' : 'Cancel this order?',
            text: topup ? 'The invoice is cancelled and nothing is added to your balance.' : 'The order is cancelled and no server is created.',
            tone: 'danger',
            icon: 'circle-xmark',
            confirm: topup ? 'Cancel top-up' : 'Cancel order',
        });
        if (!ok) return;
        try {
            await cancelOrder(i.id);
            toast.success(topup ? 'The top-up was cancelled.' : 'The order was cancelled.');
            queryClient.invalidateQueries({ queryKey: ['nexora', 'bm'] });
            void refetch();
        } catch (e) {
            toast.error(errorText(e));
        }
    };

    return (
        <>
            <div className={'nx-bm-inv-bar'}>
                <Btn icon={'arrow-left'} onClick={() => go({ billing: 'invoices' })}>All invoices</Btn>
                <span className={'nx-toolbar-spacer'} />
                <PdfBtn invoice={i} />
                <Btn icon={'print'} onClick={() => window.print()}>Print</Btn>
                {i.status === 'unpaid' && (i.type === 'new' || topup) && <Btn danger icon={'circle-xmark'} onClick={() => void cancel()}>{topup ? 'Cancel top-up' : 'Cancel order'}</Btn>}
                {i.status === 'unpaid' && (
                    <Btn primary icon={'credit-card'} onClick={() => setPaying(true)} disabled={checking}>Pay {money(i.total, i.currency)}</Btn>
                )}
            </div>

            {(checking || waiting) && i.status === 'unpaid' && (
                <p className={'nx-bm-alert is-warn'}>
                    <Fa icon={'circle-notch'} className={'fa-spin'} /> {checking ? 'Checking your payment…' : 'Waiting for the payment confirmation. This page updates by itself.'}
                </p>
            )}
            {i.status === 'paid' && topup && (
                <p className={'nx-bm-alert'}><Fa icon={'wallet'} /> The amount was added to your balance.</p>
            )}
            {i.status === 'paid' && data.service && data.service.status === 'pending' && (
                <p className={'nx-bm-alert'}><Fa icon={'gear'} className={'fa-spin'} /> Your server is being created. It shows up in My Plans and on the dashboard.</p>
            )}

            <article className={'nx-bm-invoice'} data-status={i.status}>
                <header>
                    <div>
                        <h2>{data.company.name}</h2>
                        {data.company.details && <p className={'nx-bm-pre'}>{data.company.details}</p>}
                    </div>
                    <div className={'nx-bm-invoice-no'}>
                        <small>Invoice</small>
                        <b>{i.number}{i.test && <em className={'nx-pay-test'}>TEST</em>}</b>
                        <StatusTag status={i.status} overdue={overdue} />
                    </div>
                </header>
                <div className={'nx-bm-invoice-meta'}>
                    <div>
                        <span>Billed to</span>
                        <b>{data.billed_to.name || data.billed_to.username}</b>
                        <small>{data.billed_to.email}</small>
                        {(data.billed_to.address ?? []).map((l) => (
                            <small key={l}>{l}</small>
                        ))}
                    </div>
                    <div>
                        <span>Invoice date</span>
                        <b>{dateText(i.created_at)}</b>
                    </div>
                    <div>
                        <span>{i.status === 'paid' ? 'Paid on' : 'Due date'}</span>
                        <b>{dateText(i.status === 'paid' ? i.paid_at : i.due_at)}</b>
                        {i.status === 'paid' && i.gateway && <small>{i.gateway === 'stripe' ? 'Stripe' : i.gateway === 'paypal' ? 'PayPal' : i.gateway === 'paddle' ? 'Paddle' : i.gateway === 'tebex' ? 'Tebex' : i.gateway === 'free' ? 'Free' : i.gateway === 'balance' ? 'Account balance' : 'Manual'}</small>}
                    </div>
                </div>
                <table className={'nx-bm-lines'}>
                    <thead>
                        <tr><th>Description</th><th>Amount</th></tr>
                    </thead>
                    <tbody>
                        <tr>
                            <td>
                                {i.description}
                                {data.service && <small>{data.service.name}{data.service.location ? ` · ${data.service.location.long || data.service.location.short}` : ''}</small>}
                            </td>
                            <td>{money(i.subtotal, i.currency)}</td>
                        </tr>
                    </tbody>
                    <tfoot>
                        {i.discount > 0 && (
                            <tr className={'is-discount'}><td>Discount {i.coupon ? `(${i.coupon})` : ''}</td><td>-{money(i.discount, i.currency)}</td></tr>
                        )}
                        <tr className={'is-total'}><td>Total</td><td>{money(i.total, i.currency)}</td></tr>
                    </tfoot>
                </table>
                {i.note && i.status !== 'paid' && <p className={'nx-bm-note'}><Fa icon={'circle-info'} /> {i.note}</p>}
            </article>

            {paying && <PayModal invoice={i} gateways={list.data?.gateways ?? []} onClose={() => setPaying(false)} />}
        </>
    );
}

function InvoicesView({ go }: { go: Go }) {
    const id = Number(params().get('invoice') || 0);
    return id > 0 ? <InvoiceView key={id} id={id} go={go} /> : <InvoicesList go={go} />;
}

/* ------------------------------------------------------------------ dashboard */

/** "Add balance": pick an amount, the invoice is created, then it is paid in the same payment window as every invoice. Also used by Account → Overview. */
export function TopUpModal({ data: raw, onClose }: { data: Pick<Overview, 'topup' | 'gateways' | 'currency'>; onClose: () => void }) {
    useLang();
    // The balance can not top up itself.
    const data = { ...raw, gateways: raw.gateways.filter((g) => g.id !== 'balance') };
    const { min, max, presets } = data.topup;
    const [amount, setAmount] = useState(presets.includes(2500) ? '25' : presets[0] ? String(presets[0] / 100) : String(min / 100));
    const [busy, setBusy] = useState(false);
    const [invoice, setInvoice] = useState<Invoice | null>(null);

    const cents = Math.round(Number(amount.replace(',', '.')) * 100);
    const valid = Number.isFinite(cents) && cents >= min && cents <= max;

    // Step 2: the invoice exists, pick the payment method and pay.
    if (invoice) return <PayModal invoice={invoice} gateways={data.gateways} onClose={onClose} />;

    const start = async () => {
        if (!valid || busy) return;
        setBusy(true);
        try {
            const r = await createTopup(cents);
            setInvoice(r.invoice);
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setBusy(false);
        }
    };

    return (
        <Modal
            title={t('bal.modalTitle')}
            text={t('bal.modalText')}
            onClose={onClose}
            busy={busy}
            footer={
                <>
                    <Btn onClick={onClose} disabled={busy}>{t('bal.cancel')}</Btn>
                    <Btn primary icon={'arrow-right'} busy={busy} disabled={!valid || data.gateways.length === 0} onClick={() => void start()}>
                        {valid ? t('bal.continueAmount', { amount: money(cents, data.currency) }) : t('bal.continue')}
                    </Btn>
                </>
            }
        >
            {data.gateways.length === 0 ? (
                <p className={'nx-free-err'}><Fa icon={'triangle-exclamation'} /> {t('bal.noGateway')}</p>
            ) : (
                <form
                    className={'nx-bm-topup'}
                    onSubmit={(e) => {
                        e.preventDefault();
                        void start();
                    }}
                >
                    {presets.length > 0 && (
                        <div className={'nx-bm-presets'} role={'radiogroup'} aria-label={t('bal.amount', { currency: data.currency })}>
                            {presets.map((p) => (
                                <button key={p} type={'button'} role={'radio'} aria-checked={cents === p} className={cents === p ? 'is-on' : ''} onClick={() => setAmount(String(p / 100))}>
                                    {money(p, data.currency)}
                                </button>
                            ))}
                        </div>
                    )}
                    <label className={'nx-tk-f'}>
                        <span>{t('bal.amount', { currency: data.currency })}</span>
                        <input value={amount} inputMode={'decimal'} maxLength={9} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.,]/g, ''))} aria-invalid={amount !== '' && !valid} autoFocus />
                        <small className={amount !== '' && !valid ? 'nx-free-err' : undefined}>
                            {t('bal.between', { min: money(min, data.currency), max: money(max, data.currency) })}
                        </small>
                    </label>
                </form>
            )}
        </Modal>
    );
}

function StatTile({ icon, label, value, sub, onClick, children }: { icon: string; label: string; value: ReactNode; sub?: ReactNode; onClick?: () => void; children?: ReactNode }) {
    const body = (
        <>
            <span className={'nx-free-stat-ico'}><Fa icon={icon} /></span>
            <span className={'nx-bm-stat-main'}>
                <span>{label}</span>
                <b>{value}</b>
                {sub && <small>{sub}</small>}
            </span>
            {children}
        </>
    );

    return onClick ? (
        <button type={'button'} className={'nx-bm-stat is-link'} onClick={onClick}>{body}</button>
    ) : (
        <div className={'nx-bm-stat'}>{body}</div>
    );
}

/** One row of "Services": what it is, its status, and until when it is paid. */
function DashService({ s, onOpen }: { s: Service; onOpen: () => void }) {
    const days = daysUntil(s.next_due_at);
    const onetime = s.cycle === 'onetime';
    const tone = s.status === 'suspended' ? 'bad' : days !== null && days < 0 ? 'bad' : days !== null && days <= 3 ? 'warn' : '';
    const until = s.status === 'pending' ? 'Waiting for payment' : onetime ? 'Never expires' : s.next_due_at ? dateText(s.next_due_at) : '—';

    return (
        <div className={'esp-tr is-link nx-bm-dsvc'} data-status={s.status} onClick={onOpen} role={'link'} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onOpen()}>
            <span className={'nx-free-row-logo'}><PlanLogo plan={s.plan} fallback={'server'} /></span>
            <span className={'nx-bm-dsvc-name'}>
                <b>{s.name}</b>
                <small>{[s.category, s.plan?.name].filter(Boolean).join(' · ') || '—'}{s.location ? ` · ${s.location.long || s.location.short}` : ''}</small>
            </span>
            <span className={'nx-bm-dsvc-price'}>
                <b>{onetime ? 'Paid once' : money(s.price, s.currency)}</b>
                {!onetime && <small>{CYCLE_SHORT[s.cycle]}</small>}
            </span>
            <span className={'nx-bm-dsvc-until'} data-tone={tone || undefined}>
                <small>{s.cancel_at_end ? 'Ends on' : s.status === 'suspended' ? 'Suspended, was due' : 'Valid until'}</small>
                <b>{until}</b>
                {days !== null && s.status !== 'pending' && !onetime && (
                    <small>{days < 0 ? `${-days} day${days === -1 ? '' : 's'} overdue` : days === 0 ? 'today' : `${days} day${days === 1 ? '' : 's'} left`}</small>
                )}
            </span>
            <span><StatusTag status={s.status} /></span>
        </div>
    );
}

function DashboardView({ go }: { go: Go }) {
    const navigate = useNavigate();
    const { data, error, refetch } = useQuery({ queryKey: ['nexora', 'bm', 'overview'], queryFn: getOverview, staleTime: 10_000, refetchInterval: 30_000 });
    const [search, setSearch] = useState('');
    const [topup, setTopup] = useState(false);
    const [copied, setCopied] = useState(false);
    const ticketsOn = Boolean(getNexoraConfig().tickets);

    if (error) {
        return (
            <Card>
                <Empty icon={'triangle-exclamation'} title={'Could not load your dashboard'} text={errorText(error)}>
                    <Btn onClick={() => void refetch()}>Retry</Btn>
                </Empty>
            </Card>
        );
    }
    if (!data) return <Card><Skeleton rows={5} /></Card>;

    const { client, stats } = data;
    const found = data.services.filter((s) => serviceMatches(s, search));
    const copyPin = () => {
        void copyText(client.pin).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
        });
    };

    return (
        <div className={'nx-bm-dash'}>
            <div className={'nx-bm-stats'}>
                <StatTile icon={'server'} label={'Services'} value={stats.services} sub={stats.services === 1 ? 'active service' : 'active services'} onClick={() => go({ billing: 'plans' })} />
                <StatTile
                    icon={'file-invoice-dollar'}
                    label={'Invoices'}
                    value={stats.invoices}
                    sub={stats.unpaid > 0 ? `${stats.unpaid} unpaid` : 'nothing to pay'}
                    onClick={() => go({ billing: 'invoices' })}
                />
                <StatTile
                    icon={'life-ring'}
                    label={'Total Tickets'}
                    value={stats.tickets}
                    sub={stats.open_tickets > 0 ? `${stats.open_tickets} open` : 'no open tickets'}
                    onClick={ticketsOn ? () => navigate({ to: '/', search: { tickets: 1 } as never }) : undefined}
                />
                <StatTile icon={'wallet'} label={'Available Balance'} value={money(stats.balance, data.currency)} sub={data.topup.enabled ? undefined : 'Top-up is turned off'}>
                    {data.topup.enabled && (
                        <Btn primary icon={'plus'} className={'nx-bm-topup-btn'} onClick={() => setTopup(true)}>Add balance</Btn>
                    )}
                </StatTile>
            </div>

            <div className={'nx-bm-dash-grid'}>
                <aside className={'nx-bm-dash-side'}>
                    <Card>
                        <div className={'esp-bar'}>
                            <div className={'esp-bar-title'}>
                                <h2><Fa icon={'id-card'} /> Client Information</h2>
                            </div>
                        </div>
                        <dl className={'nx-bm-client'}>
                            <div>
                                <dt><Fa icon={'user'} /> Name</dt>
                                <dd>{client.name || client.username}</dd>
                            </div>
                            <div>
                                <dt><Fa icon={'envelope'} /> Email</dt>
                                <dd title={client.email}>{client.email}</dd>
                            </div>
                            <div>
                                <dt><Fa icon={'calendar-days'} /> Joined</dt>
                                <dd>{dateText(client.joined)}</dd>
                            </div>
                            <div>
                                <dt><Fa icon={'fingerprint'} /> Customer PIN</dt>
                                <dd>
                                    <span className={'nx-bm-pin'}>
                                        <code>{client.pin}</code>
                                        <button type={'button'} onClick={copyPin} aria-label={'Copy the customer PIN'} title={'Copy'}>
                                            <Fa icon={copied ? 'check' : 'copy'} />
                                        </button>
                                    </span>
                                    <small>Give this PIN to support to prove it is your account.</small>
                                </dd>
                            </div>
                        </dl>
                    </Card>

                    <BillingDetailsCard />

                    <Card>
                        <div className={'esp-bar'}>
                            <div className={'esp-bar-title'}>
                                <h2><Fa icon={'bolt'} /> Shortcuts</h2>
                            </div>
                        </div>
                        <div className={'nx-bm-shortcuts'}>
                            <button type={'button'} className={'is-primary'} onClick={() => go({ billing: 'games' })}>
                                <Fa icon={'cart-shopping'} /> <span>Order New Service</span> <Fa icon={'arrow-right'} />
                            </button>
                            <button type={'button'} onClick={() => go({ billing: 'plans' })}>
                                <Fa icon={'layer-group'} /> <span>My Plans</span> <Fa icon={'arrow-right'} />
                            </button>
                            <button type={'button'} onClick={() => go({ billing: 'invoices' })}>
                                <Fa icon={'file-invoice-dollar'} /> <span>Invoices</span> <Fa icon={'arrow-right'} />
                            </button>
                            {data.referrals && (
                                <button type={'button'} onClick={() => go({ billing: 'referrals' })}>
                                    <Fa icon={'user-plus'} /> <span>Invite Friends</span> <Fa icon={'arrow-right'} />
                                </button>
                            )}
                        </div>
                    </Card>
                </aside>

                <Card className={'nx-bm-dash-svcs'}>
                    <div className={'esp-bar'}>
                        <div className={'esp-bar-title'}>
                            <h2><Fa icon={'server'} /> Services</h2>
                            <p>Your active plans and until when they are paid.</p>
                        </div>
                        {data.services.length > 0 && (
                            <div className={'esp-bar-actions'}>
                                <Search value={search} onChange={setSearch} placeholder={'Search services…'} />
                            </div>
                        )}
                    </div>
                    {data.services.length === 0 ? (
                        <Empty icon={'layer-group'} title={'No services yet'} text={'Order a game server and it shows up here.'}>
                            <Btn primary icon={'cart-shopping'} onClick={() => go({ billing: 'games' })}>Order New Service</Btn>
                        </Empty>
                    ) : found.length === 0 ? (
                        <Empty icon={'magnifying-glass'} title={'No service found'} text={`Nothing matches "${search.trim()}".`}>
                            <Btn onClick={() => setSearch('')}>Clear search</Btn>
                        </Empty>
                    ) : (
                        <div className={'nx-bm-table'}>
                            {found.map((s) => (
                                <DashService key={s.id} s={s} onOpen={() => go({ billing: 'plans' })} />
                            ))}
                        </div>
                    )}
                </Card>
            </div>
            {topup && <TopUpModal data={data} onClose={() => setTopup(false)} />}
        </div>
    );
}

/* ------------------------------------------------------------------ referrals (1.68.0) */

function ReferralsView({ go }: { go: Go }) {
    const queryClient = useQueryClient();
    const { data, error, refetch } = useQuery({ queryKey: ['nexora', 'bm', 'referrals'], queryFn: getReferrals });
    const [copied, setCopied] = useState(false);
    const [editing, setEditing] = useState(false);
    const [code, setCode] = useState('');
    const [busy, setBusy] = useState(false);

    if (error) return <Card><Empty icon={'triangle-exclamation'} title={'Referrals could not be loaded'} text={errorText(error)}><Btn onClick={() => void refetch()}>Retry</Btn></Empty></Card>;
    if (!data) return <Card><Skeleton rows={6} /></Card>;

    const r = data.rules;
    const reward = r.type === 'percent' ? `${r.percent}% of everything they pay` : `${money(r.fixed, data.currency)} on their first order`;
    const copy = () => {
        void copyText(data.link).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
        });
    };
    const share = () => {
        const nav = navigator as Navigator & { share?: (d: { title: string; url: string }) => Promise<void> };
        if (nav.share) void nav.share({ title: document.title, url: data.link }).catch(() => undefined);
        else copy();
    };
    const save = async () => {
        if (busy) return;
        setBusy(true);
        try {
            await setReferralCode(code.trim().toLowerCase());
            toast.success('Your link is changed. Links with the old code do not work anymore.');
            setEditing(false);
            await queryClient.invalidateQueries({ queryKey: ['nexora', 'bm', 'referrals'] });
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setBusy(false);
        }
    };
    const base = data.link.slice(0, data.link.length - data.code.length);
    const statusText = { pending: 'Waiting', available: 'On your balance', cancelled: 'Cancelled' } as const;

    return (
        <div className={'nx-bm-refs'}>
            <Card className={'nx-bm-ref-hero'}>
                <div className={'nx-bm-ref-hero-in'}>
                    <div className={'nx-bm-ref-copy'}>
                        <span className={'nx-bm-ref-badge'}><Fa icon={'gift'} /> Invite & earn</span>
                        <h2>Earn {reward}</h2>
                        <p>
                            Share your link. Everybody who signs up with it is linked to you{r.months > 0 ? ` for ${r.months} month${r.months === 1 ? '' : 's'}` : ''}
                            {r.discount > 0 ? <>, and they get <b>{r.discount}% off</b> their first order</> : null}. Rewards go onto your balance
                            {r.hold > 0 ? ` after ${r.hold} day${r.hold === 1 ? '' : 's'}` : ''} and pay your own invoices.
                        </p>
                    </div>
                    <div className={'nx-bm-ref-link'}>
                        <label htmlFor={'nx-ref-link'}>Your referral link</label>
                        {editing ? (
                            <form className={'nx-bm-ref-edit'} onSubmit={(e) => { e.preventDefault(); void save(); }}>
                                <span className={'nx-bm-ref-base'}>{base}</span>
                                <input id={'nx-ref-link'} className={'esp-input'} value={code} maxLength={24} autoFocus onChange={(e) => setCode(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))} />
                                <Btn primary busy={busy} disabled={code.length < 3 || code === data.code} onClick={() => void save()}>Save</Btn>
                                <Btn disabled={busy} onClick={() => setEditing(false)}>Cancel</Btn>
                            </form>
                        ) : (
                            <div className={'nx-bm-ref-field'}>
                                <input id={'nx-ref-link'} readOnly value={data.link} onFocus={(e) => e.currentTarget.select()} />
                                <button type={'button'} onClick={copy} title={'Copy'} aria-label={'Copy the link'}><Fa icon={copied ? 'check' : 'copy'} /> {copied ? 'Copied' : 'Copy'}</button>
                            </div>
                        )}
                        {!editing && (
                            <div className={'nx-bm-ref-actions'}>
                                <Btn icon={'share-nodes'} onClick={share}>Share</Btn>
                                <Btn icon={'pen'} onClick={() => { setCode(data.code); setEditing(true); }}>Change the code</Btn>
                            </div>
                        )}
                    </div>
                </div>
            </Card>

            <div className={'nx-bm-stats'}>
                <StatTile icon={'arrow-pointer'} label={'Link clicks'} value={data.clicks} sub={'visitors, once a day each'} />
                <StatTile icon={'user-plus'} label={'Sign-ups'} value={data.signups} sub={`${data.customers} paying`} />
                <StatTile icon={'hourglass-half'} label={'Waiting'} value={money(data.pending, data.currency)} sub={r.hold > 0 ? `free after ${r.hold} days` : 'free right away'} />
                <StatTile icon={'wallet'} label={'Earned'} value={money(data.earned, data.currency)} sub={`balance ${money(data.balance, data.currency)}`} onClick={() => go({ billing: 'dashboard' })} />
            </div>

            <div className={'nx-bm-ref-grid'}>
                <Card>
                    <div className={'esp-bar'}><div className={'esp-bar-title'}><h2><Fa icon={'users'} /> People you invited</h2><p>Names are shortened for privacy.</p></div></div>
                    {data.referrals.length === 0 ? (
                        <Empty icon={'user-plus'} title={'Nobody yet'} text={'Share your link: people who sign up with it show up here.'} />
                    ) : (
                        <div className={'nx-bm-table nx-bm-ref-table'}>
                            {data.referrals.map((p, i) => (
                                <div key={i} className={'nx-bm-ref-row'}>
                                    <span className={'nx-bm-ref-av'}>{p.name.slice(0, 1).toUpperCase()}</span>
                                    <span><b>{p.name}</b><small>Joined {dateText(p.joined)}</small></span>
                                    <span className={'nx-bm-ref-tag' + (p.customer ? ' is-on' : '')}>{p.customer ? 'Customer' : 'Signed up'}</span>
                                    <b className={'nx-bm-ref-amt'}>{money(p.earned, data.currency)}</b>
                                </div>
                            ))}
                        </div>
                    )}
                </Card>
                <Card>
                    <div className={'esp-bar'}><div className={'esp-bar-title'}><h2><Fa icon={'coins'} /> Rewards</h2><p>One per payment of the people you invited.</p></div></div>
                    {data.rewards.length === 0 ? (
                        <Empty icon={'coins'} title={'No rewards yet'} text={`You get ${reward}.`} />
                    ) : (
                        <div className={'nx-bm-table nx-bm-ref-table'}>
                            {data.rewards.map((w) => (
                                <div key={w.id} className={'nx-bm-ref-row'}>
                                    <span className={'nx-bm-ref-av is-coin'}><Fa icon={w.status === 'available' ? 'circle-check' : w.status === 'pending' ? 'hourglass-half' : 'ban'} /></span>
                                    <span><b>{w.invoice}</b><small>{w.status === 'pending' ? `Free on ${dateText(w.available_at)}` : dateText(w.created_at)}</small></span>
                                    <span className={'nx-bm-ref-tag is-' + w.status}>{statusText[w.status]}</span>
                                    <b className={'nx-bm-ref-amt' + (w.status === 'cancelled' ? ' is-off' : '')}>+{money(w.amount, data.currency)}</b>
                                </div>
                            ))}
                        </div>
                    )}
                </Card>
            </div>
        </div>
    );
}

/* ------------------------------------------------------------------ page */

export default function BillingPage() {
    const navigate = useNavigate();
    const view = params().get('billing') || 'dashboard';
    const go = useCallback<Go>((p, replace) => navigate({ to: '/', search: toSearch(p) as never, replace }), [navigate]);
    const { data } = useCatalog();
    const title = data?.title || 'Billing';

    const head: Record<string, [string, string, string]> = useMemo(
        () => ({
            dashboard: ['user-gear', 'Client Area', 'Your services, balance, invoices and account details in one place.'],
            games: ['gamepad', 'Games', data?.intro || 'Pick a game, choose a plan and your server is online in a minute.'],
            plans: ['layer-group', 'My Plans', 'Your servers, their next due date, renewals and cancellations.'],
            invoices: ['file-invoice-dollar', 'Invoices', 'Every payment, paid and open. Pay with card or PayPal.'],
            ...(getNexoraConfig().billingModule?.referrals ? { referrals: ['user-plus', 'Referrals', 'Invite friends with your link and earn balance on what they pay.'] as [string, string, string] } : {}),
        }),
        [data?.intro],
    );
    const [icon, label, text] = head[view] ?? head.dashboard;

    useEffect(() => {
        document.title = `${label} | ${title}`;
    }, [label, title]);

    let body: ReactNode;
    if (view === 'plans') body = <PlansView go={go} />;
    else if (view === 'invoices') body = <InvoicesView go={go} />;
    else if (view === 'games') body = <GamesView go={go} />;
    else if (view === 'referrals' && head.referrals) body = <ReferralsView go={go} />;
    else body = <DashboardView go={go} />;

    return (
        <div className={'nx-page nx-free nx-bm'}>
            <PageHeader
                icon={icon}
                eyebrow={title}
                title={label}
                description={text}
                actions={<BillingTabs view={view in head ? view : 'dashboard'} go={go} title={title} />}
            />
            {body}
        </div>
    );
}
