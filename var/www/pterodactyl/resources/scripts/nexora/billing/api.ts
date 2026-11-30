/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:6b11b796e9
 */
import { request, xsrfToken } from '@/nexora/dashboard/api';
import type { EggKind } from '@/nexora/eggs';

/* Billing Module addon (Theme Editor → Addons → Billing Module). Money is always in cents. */

export type Cycle = 'weekly' | 'monthly' | 'quarterly' | 'semiannually' | 'annually' | 'onetime';
export const CYCLE_ORDER: Cycle[] = ['weekly', 'monthly', 'quarterly', 'semiannually', 'annually', 'onetime'];
export const CYCLE_LABEL: Record<Cycle, string> = {
    weekly: 'Weekly',
    monthly: 'Monthly',
    quarterly: 'Quarterly',
    semiannually: 'Every 6 months',
    annually: 'Yearly',
    onetime: 'One time',
};
export const CYCLE_SHORT: Record<Cycle, string> = {
    weekly: '/ week',
    monthly: '/ month',
    quarterly: '/ 3 months',
    semiannually: '/ 6 months',
    annually: '/ year',
    onetime: 'once',
};
const CYCLE_MONTHS: Record<Cycle, number> = { weekly: 7 / 30, monthly: 1, quarterly: 3, semiannually: 6, annually: 12, onetime: 0 };

export interface EggLook {
    name: string;
    image: string;
    logo: string;
    kind?: EggKind;
}

export interface Plan {
    id: number;
    category_id: number;
    name: string;
    description: string;
    image: string;
    /** Own logo of the plan, empty = the logo of the egg. */
    logo?: string;
    badge: string;
    /** Short line under the plan name. */
    subtitle?: string;
    /** Accent colour (#rrggbb) of the card, empty = theme colour. */
    accent?: string;
    /** Text of the order button, empty = "Order". */
    button?: string;
    /** Recommended plan: stands out from the others. */
    highlight?: boolean;
    features: string[];
    prices: Partial<Record<Cycle, number>>;
    setup_fee: number;
    memory: number;
    swap: number;
    disk: number;
    cpu: number;
    databases: number;
    backups: number;
    allocations: number;
    visible: boolean;
    sort: number;
    stock: number;
    sold_out: boolean;
    egg?: EggLook;
    /** Optional extras the customer can add (software, CPU priority, memory, storage, backups, databases). */
    addons?: PlanAddons;
}

/** Settings of the extras of a plan. Prices are cents per MONTH (per step / per piece). */
export interface PlanAddons {
    software: { enabled: boolean; egg_ids: number[]; eggs: { id: number; name: string; look: EggLook }[]; default: number };
    cpu: { enabled: boolean; boost_cpu: number; boost_price: number };
    memory: { enabled: boolean; step: number; max: number; price: number };
    disk: { enabled: boolean; step: number; max: number; price: number };
    backups: { enabled: boolean; max: number; price: number };
    databases: { enabled: boolean; max: number; price: number };
}

/** What the customer picked. memory / disk are numbers of steps, backups / databases are pieces. */
export interface OrderOptions {
    egg: number;
    cpu: 'standard' | 'boost';
    memory: number;
    disk: number;
    backups: number;
    databases: number;
}

/** The add-on price is given per month; the other periods are multiples of it (same table as the backend). */
export const ADDON_FACTOR: Record<Cycle, number> = { weekly: 0.25, monthly: 1, quarterly: 3, semiannually: 6, annually: 12, onetime: 12 };

export function hasAddons(a?: PlanAddons | null): boolean {
    return Boolean(a && (a.software.enabled || a.cpu.enabled || a.memory.enabled || a.disk.enabled || a.backups.enabled || a.databases.enabled));
}

export function defaultOptions(plan: Plan): OrderOptions {
    return { egg: plan.addons?.software.enabled ? plan.addons.software.default : 0, cpu: 'standard', memory: 0, disk: 0, backups: 0, databases: 0 };
}

/** Price of the extras for a billing period, in cents (the server calculates the same). */
export function addonCents(plan: Plan, o: OrderOptions, cycle: Cycle): number {
    const a = plan.addons;
    if (!a) return 0;
    let monthly = 0;
    if (a.cpu.enabled && o.cpu === 'boost') monthly += a.cpu.boost_price;
    if (a.memory.enabled) monthly += o.memory * a.memory.price;
    if (a.disk.enabled) monthly += o.disk * a.disk.price;
    if (a.backups.enabled) monthly += o.backups * a.backups.price;
    if (a.databases.enabled) monthly += o.databases * a.databases.price;

    return Math.round(monthly * ADDON_FACTOR[cycle]);
}

/** The plan with the resources the customer would get (plan + extras). */
export function withOptions(plan: Plan, o: OrderOptions): Plan {
    const a = plan.addons;
    if (!a) return plan;

    return {
        ...plan,
        memory: plan.memory + (a.memory.enabled ? o.memory * a.memory.step : 0),
        disk: plan.disk + (a.disk.enabled ? o.disk * a.disk.step : 0),
        cpu: a.cpu.enabled && o.cpu === 'boost' ? a.cpu.boost_cpu : plan.cpu,
        backups: plan.backups + (a.backups.enabled ? o.backups : 0),
        databases: plan.databases + (a.databases.enabled ? o.databases : 0),
    };
}

export interface AdminPlan extends Plan {
    io: number;
    egg_id: number;
    docker_image: string;
    environment: Record<string, string>;
    nodes: number[];
    features_text: string;
    active: number;
}

export interface Category {
    id: number;
    name: string;
    description: string;
    image: string;
    icon: string;
    /** Accent colour (#rrggbb), empty = theme colour. */
    accent?: string;
    /** Short line under the name, empty = the description. */
    tagline?: string;
    sort: number;
    visible: boolean;
    plans: number;
}

export interface CatalogCategory extends Category {
    from: number | null;
    items: Plan[];
}

export interface Gateway {
    id: 'stripe' | 'paypal' | 'paddle' | 'tebex' | 'demo' | 'balance';
    label: string;
    /** 1.68.0: the account balance (only in the list when the customer has some). */
    balance?: number;
    /** Stripe payment form inside the panel (publishable key entered) instead of a redirect. */
    embedded?: boolean;
    /** 1.8.24: Stripe methods the customer can use (card, link, paypal, klarna, ideal ...); empty = unknown. */
    methods?: string[];
    /** 1.8.25: URL of the official logo shown at checkout ('' = the name as a wordmark). */
    logo?: string;
    /** Demo checkout: a look-alike window, nothing is charged. Only offered while no real method is set up. */
    demo?: boolean;
    /** The method is in test mode (Stripe test keys, Paddle / PayPal sandbox): nothing real is charged. */
    test?: boolean;
}

export interface Catalog {
    title: string;
    intro: string;
    currency: string;
    terms: string;
    gateways: Gateway[];
    categories: CatalogCategory[];
    demo: boolean;
    /** 1.68.0: percent off the first order for a customer who signed up with a referral link (0: none). */
    referral?: number;
}

export interface BmLocation {
    id: number;
    short: string;
    long: string;
    country: string;
    available: boolean;
}

export interface Quote {
    /** Price of the plan alone, without extras. */
    base: number;
    /** Price of the extras. */
    addons: number;
    lines: { key: string; label: string; price: number }[];
    price: number;
    setup: number;
    subtotal: number;
    discount: number;
    total: number;
    recurring: number;
    coupon: { code: string; type: 'percent' | 'fixed'; value: number; recurring: boolean } | null;
    coupon_error: string;
    /** 1.68.0: the discount is the referral discount (percent), not a coupon. */
    referral?: number;
}

export type ServiceStatus = 'pending' | 'active' | 'suspended' | 'cancelled' | 'terminated';

export interface Service {
    id: number;
    name: string;
    status: ServiceStatus;
    cycle: Cycle;
    cycle_label: string;
    price: number;
    currency: string;
    next_due_at: string | null;
    cancel_at_end: boolean;
    suspended_at: string | null;
    delete_at: string | null;
    created_at: string | null;
    plan: { id: number; name: string; image: string; logo?: string; memory: number; cpu: number; disk: number; egg: EggLook } | null;
    /** Extras on top of the plan, e.g. "+2 GB RAM". */
    extras?: string[];
    category: string;
    server: { id: string; name: string; status: string | null } | null;
    location: { short: string; long: string; country: string } | null;
    unpaid_invoice: { id: number; total: number } | null;
    provisioning: boolean;
    provision_error: string | null;
    user?: { id: number; username: string; email: string } | null;
    provision_tries?: number;
}

export type InvoiceStatus = 'unpaid' | 'paid' | 'cancelled' | 'refunded';

export interface Invoice {
    id: number;
    number: string;
    type: 'new' | 'renewal' | 'topup';
    status: InvoiceStatus;
    description: string;
    subtotal: number;
    discount: number;
    total: number;
    currency: string;
    coupon: string | null;
    cycle: Cycle | null;
    gateway: string | null;
    service_id: number | null;
    due_at: string | null;
    paid_at: string | null;
    created_at: string | null;
    note: string | null;
    /** Paid in a gateway's test mode. */
    test?: boolean;
    user?: { id: number; username: string; email: string } | null;
    gateway_ref?: string | null;
}

export interface InvoiceDetail {
    invoice: Invoice;
    service: Service | null;
    billed_to: { name: string; username: string; email: string; address?: string[] };
    company: { name: string; details: string };
}

const BASE = '/nexora/api/billing';

export const getCatalog = () => request<Catalog>('GET', `${BASE}/catalog`);
export const getLocations = (plan: number) => request<{ locations: BmLocation[] }>('GET', `${BASE}/plans/${plan}/locations`);
export const getQuote = (body: { plan: number; cycle: string; coupon: string; options?: OrderOptions }) => request<Quote>('POST', `${BASE}/quote`, body);
export const placeOrder = (body: { plan: number; cycle: string; location: number; name: string; coupon: string; gateway: string | null; embedded?: boolean; options?: OrderOptions }) =>
    request<{ service: number; invoice: number; total: number; redirect: string | null; embedded?: boolean; message?: string; paid?: boolean }>('POST', `${BASE}/order`, body);
export const getServices = () =>
    request<{ title: string; currency: string; terminate_days: number; services: Service[] }>('GET', `${BASE}/services`);
export const renewService = (id: number) => request<{ invoice: number; status: InvoiceStatus }>('POST', `${BASE}/services/${id}/renew`);
export const cancelService = (id: number, undo = false) => request<{ cancel_at_end: boolean }>('POST', `${BASE}/services/${id}/cancel`, { undo });
export const getInvoices = () => request<{ title: string; currency: string; gateways: Gateway[]; invoices: Invoice[] }>('GET', `${BASE}/invoices`);
export const getInvoice = (id: number) => request<InvoiceDetail>('GET', `${BASE}/invoices/${id}`);
export const payInvoice = (id: number, gateway: string) => request<{ redirect: string | null; paid?: boolean }>('POST', `${BASE}/invoices/${id}/pay`, { gateway });

/* ------------------------------------------------------------------ referrals (1.68.0) */

export interface ReferralRules { type: 'percent' | 'fixed'; percent: number; fixed: number; months: number; hold: number; discount: number; cookie: number; landing: 'register' | 'home' }
export interface Referrals {
    code: string;
    link: string;
    clicks: number;
    signups: number;
    customers: number;
    earned: number;
    pending: number;
    balance: number;
    currency: string;
    rules: ReferralRules;
    referrals: { name: string; joined: string | null; earned: number; customer: boolean }[];
    rewards: { id: number; amount: number; status: 'pending' | 'available' | 'cancelled'; invoice: string; created_at: string | null; available_at: string | null }[];
}
export const getReferrals = () => request<Referrals>('GET', `${BASE}/referrals`);
export const setReferralCode = (code: string) => request<{ code: string; link: string }>('POST', `${BASE}/referrals/code`, { code });
export const createStripeIntent = (id: number) =>
    request<{ client_secret: string; publishable_key: string; id: string; test: boolean; layout?: 'tabs' | 'accordion' }>('POST', `${BASE}/invoices/${id}/stripe-intent`);
export const verifyInvoice = (id: number, body: Record<string, string>) => request<{ invoice: Invoice }>('POST', `${BASE}/invoices/${id}/verify`, body);
export const cancelOrder = (id: number) => request<{ cancelled: boolean }>('POST', `${BASE}/invoices/${id}/cancel`);

/** The customer's own overview (Billing → Dashboard). */
export interface Overview {
    title: string;
    currency: string;
    terminate_days: number;
    client: { name: string; username: string; email: string; joined: string | null; pin: string };
    stats: { services: number; invoices: number; unpaid: number; tickets: number; open_tickets: number; balance: number };
    topup: { enabled: boolean; min: number; max: number; presets: number[] };
    gateways: Gateway[];
    services: Service[];
    referrals?: boolean;
}

export const getOverview = () => request<Overview>('GET', `${BASE}/overview`);
/** A payment method the customer has paid with (Account → Overview → Balance). The panel keeps no card data: it is read from Stripe / Paddle. */
export interface PaymentMethod {
    gateway: 'stripe' | 'paypal' | 'paddle' | 'tebex';
    /** card | paypal | link | ideal | sepa_debit ... ('other' when the provider did not tell) */
    type: string;
    /** visa, mastercard, amex, ... (cards only) */
    brand: string;
    last4: string;
    exp_month: number;
    exp_year: number;
    /** apple_pay | google_pay when the card was used through a wallet */
    wallet: string;
    /** PayPal: the masked PayPal e-mail when it is known */
    email: string;
    test: boolean;
    used_at: string | null;
}

/** What the Balance card on Account → Overview shows. */
export interface AccountBilling {
    currency: string;
    balance: number;
    topup: Overview['topup'];
    gateways: Gateway[];
    methods: PaymentMethod[];
}

export const getAccountBilling = () => request<AccountBilling>('GET', `${BASE}/account`);

/** Creates the unpaid top-up invoice (amount in cents); it is paid like any other invoice. */
export const createTopup = (amount: number) => request<{ invoice: Invoice }>('POST', `${BASE}/topup`, { amount });

/** Downloads the invoice as a PDF file (own invoices only). Throws with a readable message on failure. */
export async function downloadInvoicePdf(id: number, number: string): Promise<void> {
    const res = await fetch(`${BASE}/invoices/${id}/pdf`, {
        credentials: 'same-origin',
        headers: { Accept: 'application/pdf', 'X-Requested-With': 'XMLHttpRequest' },
    });
    if (!res.ok) {
        let message = 'The PDF could not be created. Please try again.';
        try {
            const j = (await res.json()) as { message?: string };
            if (j.message) message = j.message;
        } catch {
            /* not JSON */
        }
        throw new Error(message);
    }
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement('a');
    a.href = url;
    a.download = `${number || `invoice-${id}`}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/* ---------------------------------------------------------------- admin */

export interface AdminEgg {
    id: number;
    name: string;
    group: string;
    /** Logo, image and built-in background of the egg, for the live preview. */
    look?: EggLook;
    images: string[];
    image_labels: string[];
    variables: { name: string; env: string; default: string; description: string; rules: string }[];
}

export interface Coupon {
    id: number;
    code: string;
    type: 'percent' | 'fixed';
    value: number;
    recurring: boolean;
    max_uses: number;
    uses: number;
    once_per_user: boolean;
    plans: number[];
    expires_at: string | null;
    active: boolean;
}

export interface AdminData {
    enabled: boolean;
    currency: string;
    title: string;
    stats: {
        revenue_month: number;
        revenue_total: number;
        mrr: number;
        active: number;
        suspended: number;
        pending: number;
        failed: number;
        unpaid: number;
        unpaid_total: number;
        /** Paid invoices made in a test mode (not counted as revenue). */
        test_payments?: number;
    };
    recent: Invoice[];
    categories: Category[];
    plans: AdminPlan[];
    coupons: Coupon[];
    options: {
        eggs: AdminEgg[];
        locations: { id: number; short: string; long: string; country: string }[];
        nodes: { id: number; name: string; fqdn: string; location_id: number; memory: number; disk: number }[];
    };
    gateways: string[];
    /** Payment methods that are in test mode right now. */
    test_gateways?: string[];
    cycles: Record<Cycle, string>;
    currencies: string[];
}

const ADMIN = '/nexora/api/admin/billing';

export const getAdmin = () => request<AdminData>('GET', `${ADMIN}/`);
export interface AdminReferrals {
    enabled: boolean;
    currency: string;
    totals: { signups: number; paid: number; pending: number; clicks: number };
    top: { id: number; username: string; email: string; code: string; signups: number; earned: number }[];
    rewards: { id: number; referrer: string; customer: string; invoice: string; amount: number; status: 'pending' | 'available' | 'cancelled'; created_at: string | null; available_at: string | null }[];
}
export const getAdminReferrals = () => request<AdminReferrals>('GET', `${ADMIN}/referrals`);
export const cancelReferralReward = (id: number) => request<{ cancelled: boolean }>('POST', `${ADMIN}/referrals/${id}/cancel`);
export const saveCategory = (body: Partial<Category>) => request<{ id: number }>('POST', `${ADMIN}/categories`, body);
export const deleteCategory = (id: number) => request<unknown>('POST', `${ADMIN}/categories/${id}/delete`);
export const savePlan = (body: Record<string, unknown>) => request<{ id: number }>('POST', `${ADMIN}/plans`, body);
export const deletePlan = (id: number) => request<unknown>('POST', `${ADMIN}/plans/${id}/delete`);
export const saveCoupon = (body: Record<string, unknown>) => request<{ id: number }>('POST', `${ADMIN}/coupons`, body);
export const deleteCoupon = (id: number) => request<unknown>('POST', `${ADMIN}/coupons/${id}/delete`);
export const getAdminServices = (status: string, q: string, page: number) =>
    request<{ total: number; pages: number; services: Service[] }>(
        'GET',
        `${ADMIN}/services?status=${encodeURIComponent(status)}&q=${encodeURIComponent(q)}&page=${page}`,
    );
export const serviceAction = (id: number, action: string, extra: Record<string, string> = {}) =>
    request<{ service: Service }>('POST', `${ADMIN}/services/${id}`, { action, ...extra });
export const getAdminInvoices = (status: string, q: string, page: number) =>
    request<{ total: number; pages: number; invoices: Invoice[] }>(
        'GET',
        `${ADMIN}/invoices?status=${encodeURIComponent(status)}&q=${encodeURIComponent(q)}&page=${page}`,
    );
export const invoiceAction = (id: number, action: string, note = '') => request<{ invoice: Invoice }>('POST', `${ADMIN}/invoices/${id}`, { action, note });
/** Admin: sets any status on any invoice (paid / unpaid / cancelled / refunded). */
export const setInvoiceStatus = (id: number, status: InvoiceStatus, note = '') =>
    request<{ invoice: Invoice }>('POST', `${ADMIN}/invoices/${id}`, { action: 'status', status, note });
export const getSettings = () =>
    request<{
        values: Record<string, string>;
        webhooks: { stripe: string; paypal: string; paddle?: string; paddle_checkout?: string; tebex?: string };
        /** 1.8.24: every Stripe method that can be picked (type => name). */
        stripe_methods?: Record<string, string>;
        /** 1.8.24: methods on in the Stripe Dashboard (automatic mode), null when picked by hand. */
        stripe_dashboard?: string[] | null;
    }>('GET', `${ADMIN}/settings`);
/** 1.8.24: registers the panel's domain at Stripe for Apple Pay / Google Pay / Link. */
export const registerStripeDomain = () => request<{ domain: string; apple_pay: string; google_pay: string; link: string; paypal: string }>('POST', `${ADMIN}/settings/stripe-domain`);
export const saveSettings = (values: Record<string, string>) => request<{ saved: boolean; gateways: string[] }>('POST', `${ADMIN}/settings`, { values });
export const testSettings = () => request<{ results: Record<string, string> }>('POST', `${ADMIN}/settings/test`);

/** Uploads an image (admins), returns its URL. */
export async function uploadImage(file: File): Promise<string> {
    const form = new FormData();
    form.append('file', file);
    const res = await fetch('/nexora/api/upload', {
        method: 'POST',
        body: form,
        credentials: 'same-origin',
        headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-XSRF-TOKEN': xsrfToken() },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.url) throw new Error(data?.message || data?.errors?.[0]?.detail || `Upload failed (${res.status})`);
    return data.url as string;
}

/* ---------------------------------------------------------------- formatting */

export function money(cents: number | null | undefined, currency: string): string {
    const value = (cents ?? 0) / 100;
    try {
        return new Intl.NumberFormat(undefined, { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }).format(value);
    } catch {
        return `${value.toFixed(2)} ${currency}`;
    }
}

export function perMonth(prices: Partial<Record<Cycle, number>>): number | null {
    let best: number | null = null;
    for (const c of CYCLE_ORDER) {
        const p = prices[c];
        if (p === undefined) continue;
        const per = c === 'onetime' ? p : Math.round(p / CYCLE_MONTHS[c]);
        best = best === null ? per : Math.min(best, per);
    }
    return best;
}

export function cyclesOf(prices: Partial<Record<Cycle, number>>): Cycle[] {
    return CYCLE_ORDER.filter((c) => prices[c] !== undefined);
}

/** Saving against paying monthly, in percent (0 when none). */
export function savingPct(prices: Partial<Record<Cycle, number>>, c: Cycle): number {
    const m = prices.monthly;
    const p = prices[c];
    if (!m || p === undefined || c === 'monthly' || c === 'onetime' || c === 'weekly') return 0;
    const full = m * CYCLE_MONTHS[c];
    return full > 0 ? Math.max(0, Math.round((1 - p / full) * 100)) : 0;
}

export function memText(mb: number): string {
    if (mb <= 0) return 'Unlimited';
    return mb >= 1024 ? `${(mb / 1024).toFixed(mb % 1024 === 0 ? 0 : 1)} GB` : `${mb} MB`;
}

export function cpuText(pct: number): string {
    if (pct <= 0) return 'Unlimited';
    const cores = pct / 100;
    return `${cores % 1 === 0 ? cores : cores.toFixed(2).replace(/0$/, '')} vCore${cores === 1 ? '' : 's'}`;
}

export function dateText(iso?: string | null): string {
    if (!iso) return '—';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function daysUntil(iso?: string | null): number | null {
    if (!iso) return null;
    const t = new Date(iso).getTime();
    return Number.isNaN(t) ? null : Math.ceil((t - Date.now()) / 86_400_000);
}

export function toCents(v: string): number | null {
    const n = Number(String(v).replace(',', '.').trim());
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
}

export function fromCents(c: number | undefined | null): string {
    return c === undefined || c === null ? '' : (c / 100).toFixed(2);
}

/* 1.8.47 Billing details: country + address of the customer (sign up, Client Area, checkout, invoices). */
export interface BillingAddress {
    company: string;
    vat: string;
    line1: string;
    line2: string;
    city: string;
    postal: string;
    region: string;
}
export interface BillingProfileData {
    country: string;
    address: BillingAddress;
    complete: boolean;
    required: boolean;
    company: boolean;
    name: string;
}
export const EMPTY_ADDRESS: BillingAddress = { company: '', vat: '', line1: '', line2: '', city: '', postal: '', region: '' };
export const fetchProfile = () => request<BillingProfileData>('GET', '/nexora/api/billing/profile');
export const saveProfile = (body: BillingAddress & { country: string }) => request<BillingProfileData>('POST', '/nexora/api/billing/profile', body);
