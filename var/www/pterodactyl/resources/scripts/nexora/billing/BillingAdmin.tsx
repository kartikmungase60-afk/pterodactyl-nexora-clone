/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:9a214a6650
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { BrandIcon, TebexLogo } from '@/nexora/billing/PaymentLogos';
import PageHeader from '@/nexora/PageHeader';
import { EggLogo } from '@/nexora/eggs';
import { askConfirm, askText } from '@/nexora/dialog';
import { Bar, Btn, Card, Empty, Field, Kebab, Modal, Pager, Search, Skeleton, Toggle, errorText } from '@/nexora/server/ui';
import { CategoryCard, Cover, PlanCard, StatusTag, params } from '@/nexora/billing/BillingPage';
import type { InvoiceStatus } from '@/nexora/billing/api';
import type { AdminData, AdminPlan, CatalogCategory, Category, Coupon, Cycle, Invoice, Plan, Service } from '@/nexora/billing/api';
import {
    CYCLE_LABEL,
    CYCLE_ORDER,
    CYCLE_SHORT,
    cpuText,
    dateText,
    deleteCategory,
    deleteCoupon,
    deletePlan,
    fromCents,
    getAdmin,
    cancelReferralReward,
    getAdminInvoices,
    getAdminReferrals,
    getAdminServices,
    getSettings,
    registerStripeDomain,
    invoiceAction,
    setInvoiceStatus,
    memText,
    money,
    saveCategory,
    saveCoupon,
    savePlan,
    saveSettings,
    serviceAction,
    testSettings,
    toCents,
    uploadImage,
} from '@/nexora/billing/api';

/*
 * Admin → Billing Module (/?billing=admin&tab=...): overview, categories, plans, coupons,
 * services, invoices and the payment settings of the Billing Module addon.
 */

type Tab = 'overview' | 'categories' | 'plans' | 'coupons' | 'services' | 'invoices' | 'referrals' | 'settings';
const TABS: [Tab, string, string][] = [
    ['overview', 'chart-line', 'Overview'],
    ['categories', 'gamepad', 'Categories'],
    ['plans', 'layer-group', 'Plans'],
    ['coupons', 'ticket', 'Coupons'],
    ['services', 'server', 'Services'],
    ['invoices', 'file-invoice-dollar', 'Invoices'],
    ['referrals', 'user-plus', 'Referrals'],
    ['settings', 'gear', 'Payments & Settings'],
];

const KEY = ['nexora', 'bm', 'admin'] as const;

function useAdmin() {
    return useQuery({ queryKey: KEY, queryFn: getAdmin, staleTime: 15_000 });
}

/* ------------------------------------------------------------------ inputs */

function Text({ value, onChange, placeholder, type = 'text', maxLength, min, step }: {
    value: string | number; onChange: (v: string) => void; placeholder?: string; type?: string; maxLength?: number; min?: number; step?: string;
}) {
    return (
        <input className={'esp-input'} type={type} value={value} placeholder={placeholder} maxLength={maxLength} min={min} step={step} onChange={(e) => onChange(e.target.value)} />
    );
}

function NumberField({ label, value, onChange, unit, hint, min = 0 }: { label: string; value: number; onChange: (v: number) => void; unit?: string; hint?: ReactNode; min?: number }) {
    return (
        <Field label={label} aside={unit} hint={hint}>
            <input className={'esp-input'} type={'number'} min={min} value={Number.isFinite(value) ? value : 0} onChange={(e) => onChange(Math.max(min, Math.floor(Number(e.target.value) || 0)))} />
        </Field>
    );
}

export function ImageField({ label, value, onChange, hint }: { label: string; value: string; onChange: (v: string) => void; hint?: string }) {
    const input = useRef<HTMLInputElement>(null);
    const [busy, setBusy] = useState(false);
    const pick = async (file?: File | null) => {
        if (!file) return;
        setBusy(true);
        try {
            onChange(await uploadImage(file));
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setBusy(false);
            if (input.current) input.current.value = '';
        }
    };
    return (
        <div className={'esp-field'}>
            <span className={'esp-field-label'}>{label}</span>
            <div className={'nx-bm-img'}>
                <span className={'nx-bm-img-prev'} style={value ? { backgroundImage: `url("${value}")` } : undefined}>
                    {!value && <Fa icon={'image'} />}
                </span>
                <div className={'nx-bm-img-ctl'}>
                    <input className={'esp-input'} value={value} placeholder={'https://… or upload'} onChange={(e) => onChange(e.target.value)} />
                    <div>
                        <Btn icon={'upload'} busy={busy} onClick={() => input.current?.click()}>Upload</Btn>
                        {value && <Btn icon={'xmark'} onClick={() => onChange('')}>Remove</Btn>}
                    </div>
                </div>
                <input ref={input} type={'file'} accept={'image/png,image/jpeg,image/webp,image/gif'} hidden onChange={(e) => void pick(e.target.files?.[0])} />
            </div>
            {hint && <small className={'esp-field-hint'}>{hint}</small>}
        </div>
    );
}

const SWATCHES = ['#4a63ff', '#22c55e', '#f59e0b', '#ef4444', '#a855f7', '#ec4899', '#06b6d4', '#f97316'];

/** Accent colour: a few ready colours, a free picker and "theme colour" (empty). */
function ColorField({ label, value, onChange, hint }: { label: string; value: string; onChange: (v: string) => void; hint?: string }) {
    const valid = /^#[0-9a-f]{6}$/i.test(value);
    return (
        <div className={'esp-field'}>
            <span className={'esp-field-label'}>{label}</span>
            <div className={'nx-bm-color'}>
                <button type={'button'} className={'nx-bm-swatch is-none'} data-on={value === '' || undefined} title={'Theme colour'} aria-label={'Use the theme colour'} onClick={() => onChange('')} />
                {SWATCHES.map((c) => (
                    <button key={c} type={'button'} className={'nx-bm-swatch'} style={{ ['--c' as string]: c }} data-on={value.toLowerCase() === c || undefined} title={c} aria-label={c} onClick={() => onChange(c)} />
                ))}
                <input type={'color'} value={valid ? value : '#4a63ff'} aria-label={'Pick a colour'} onChange={(e) => onChange(e.target.value)} />
                <input className={'esp-input'} value={value} placeholder={'Theme colour'} maxLength={7} onChange={(e) => onChange(e.target.value.trim())} />
            </div>
            {hint && <small className={'esp-field-hint'}>{hint}</small>}
        </div>
    );
}

export function Switch({ label, on, onChange, hint }: { label: string; on: boolean; onChange: (v: boolean) => void; hint?: string }) {
    return (
        <div className={'nx-bm-switch'}>
            <div>
                <b>{label}</b>
                {hint && <small>{hint}</small>}
            </div>
            <Toggle on={on} onChange={onChange} label={label} />
        </div>
    );
}

export function Section({ title, children, text }: { title: string; text?: string; children: ReactNode }) {
    return (
        <section className={'nx-bm-sec'}>
            <h4>{title}</h4>
            {text && <p>{text}</p>}
            {children}
        </section>
    );
}

/* ------------------------------------------------------------------ overview */

function Stat({ icon, label, value, sub, tone }: { icon: string; label: string; value: ReactNode; sub?: ReactNode; tone?: string }) {
    return (
        <div className={'nx-free-stat nx-bm-stat'} data-tone={tone}>
            <span className={'nx-free-stat-ico'}><Fa icon={icon} /></span>
            <div className={'nx-free-stat-main'}>
                <span>{label}</span>
                <b>{value}</b>
                {sub && <small>{sub}</small>}
            </div>
        </div>
    );
}

function OverviewTab({ data, go }: { data: AdminData; go: (t: Tab) => void }) {
    const c = data.currency;
    const steps: [boolean, string, Tab][] = [
        [data.enabled, 'Turn on the addon (Theme Editor → Addons → Billing Module)', 'settings'],
        [data.gateways.length > 0, 'Set up Stripe or PayPal', 'settings'],
        [data.categories.length > 0, 'Add a category (game) with an image', 'categories'],
        [data.plans.length > 0, 'Add a plan with prices, resources, egg and nodes', 'plans'],
    ];
    const todo = steps.filter((s) => !s[0]);
    return (
        <>
            {todo.length > 0 && (
                <Card>
                    <Bar title={'Get started'} sub={`${steps.length - todo.length} of ${steps.length} done`} />
                    <ul className={'nx-bm-check'}>
                        {steps.map(([done, text, tab]) => (
                            <li key={text} data-done={done || undefined}>
                                <Fa icon={done ? 'circle-check' : 'circle'} />
                                <span>{text}</span>
                                {!done && <Btn onClick={() => go(tab)}>Open</Btn>}
                            </li>
                        ))}
                    </ul>
                </Card>
            )}
            {(data.test_gateways?.length ?? 0) > 0 && (
                <p className={'nx-bm-alert is-warn'}>
                    <Fa icon={'flask'} /> Test mode is on for {data.test_gateways!.map((g) => (g === 'stripe' ? 'Stripe' : g === 'paddle' ? 'Paddle' : g === 'tebex' ? 'Tebex' : 'PayPal')).join(', ')}. Customers can pay with test cards, nothing real is charged, and these payments do not count as revenue
                    {(data.stats.test_payments ?? 0) > 0 ? ` (${data.stats.test_payments} test payment${data.stats.test_payments === 1 ? '' : 's'} so far).` : '.'} Turn test mode off in Settings before you go live.
                    <Btn onClick={() => go('settings')}>Settings</Btn>
                </p>
            )}
            <div className={'nx-free-stats'}>
                <Stat icon={'sack-dollar'} label={'Revenue this month'} value={money(data.stats.revenue_month, c)} sub={`${money(data.stats.revenue_total, c)} all time`} />
                <Stat icon={'arrows-rotate'} label={'Monthly recurring'} value={money(data.stats.mrr, c)} sub={'from active services'} />
                <Stat icon={'server'} label={'Active services'} value={data.stats.active} sub={`${data.stats.suspended} suspended · ${data.stats.pending} pending`} />
                <Stat icon={'file-invoice-dollar'} label={'Unpaid invoices'} value={data.stats.unpaid} sub={money(data.stats.unpaid_total, c)} tone={data.stats.unpaid ? 'warn' : undefined} />
            </div>
            {data.stats.failed > 0 && (
                <p className={'nx-bm-alert is-bad'}>
                    <Fa icon={'triangle-exclamation'} /> {data.stats.failed} paid service{data.stats.failed === 1 ? '' : 's'} could not be created (no room / no free port on the nodes?).
                    <Btn onClick={() => go('services')}>Show</Btn>
                </p>
            )}
            <Card>
                <Bar title={'Latest payments'} sub={'Test payments are marked TEST'} />
                {data.recent.length === 0 ? (
                    <Empty icon={'receipt'} title={'No payments yet'} text={'Paid invoices show up here.'} />
                ) : (
                    <div className={'nx-bm-table'}>
                        {data.recent.map((i) => (
                            <div key={i.id} className={'esp-tr nx-bm-recent'}>
                                <span className={'nx-bm-inv-name'}><b>{i.number}{i.test && <em className={'nx-pay-test'}>TEST</em>}</b><small>{i.description}</small></span>
                                <span>{i.user?.username ?? '—'}</span>
                                <span>{dateText(i.paid_at)}</span>
                                <span className={'esp-tag'}>{i.gateway ?? '—'}</span>
                                <span className={'nx-bm-amount'}>{money(i.total, i.currency)}</span>
                            </div>
                        ))}
                    </div>
                )}
            </Card>
        </>
    );
}

/* ------------------------------------------------------------------ categories */

function CategoryModal({ initial, data, onClose, onSaved }: { initial: Partial<Category> | null; data: AdminData; onClose: () => void; onSaved: () => void }) {
    const [c, setC] = useState<Partial<Category>>({ name: '', description: '', tagline: '', image: '', icon: '', accent: '', sort: 0, visible: true, ...initial });
    const [busy, setBusy] = useState(false);
    const save = async () => {
        setBusy(true);
        try {
            await saveCategory(c);
            toast.success('Category saved.');
            onSaved();
            onClose();
        } catch (e) {
            toast.error(errorText(e));
            setBusy(false);
        }
    };

    // Live preview: the same card users see on Billing → Games.
    const own = data.plans.filter((p) => p.category_id === c.id);
    const monthly = own.map((p) => p.prices.monthly).filter((v): v is number => v !== undefined);
    const preview: CatalogCategory = {
        id: c.id ?? 0,
        name: c.name?.trim() || 'Category name',
        description: c.description ?? '',
        tagline: c.tagline ?? '',
        image: c.image ?? '',
        icon: c.icon ?? '',
        accent: c.accent ?? '',
        sort: c.sort ?? 0,
        visible: c.visible ?? true,
        plans: own.length,
        from: monthly.length > 0 ? Math.min(...monthly) : null,
        items: own.slice(0, 1),
    };

    return (
        <Modal
            wide
            title={c.id ? `Edit ${initial?.name}` : 'New category'}
            text={'A category is a game (Minecraft, Rust, FiveM…). Users pick it first, then one of its plans.'}
            onClose={onClose}
            busy={busy}
            footer={
                <>
                    <Btn onClick={onClose} disabled={busy}>Cancel</Btn>
                    <Btn primary icon={'check'} busy={busy} disabled={!c.name?.trim()} onClick={() => void save()}>Save</Btn>
                </>
            }
        >
            <div className={'nx-bm-design'}>
                <div>
                    <Field label={'Name'}><Text value={c.name ?? ''} maxLength={80} onChange={(v) => setC({ ...c, name: v })} placeholder={'Minecraft'} /></Field>
                    <Field label={'Tagline'} aside={'optional'} hint={'One short line on the card, e.g. "Java & Bedrock". Empty: the description is used.'}>
                        <Text value={c.tagline ?? ''} maxLength={120} onChange={(v) => setC({ ...c, tagline: v })} placeholder={'Java & Bedrock servers'} />
                    </Field>
                    <Field label={'Description'} aside={'optional'} hint={'Shown on top of the plans when the category is open.'}>
                        <Text value={c.description ?? ''} maxLength={500} onChange={(v) => setC({ ...c, description: v })} placeholder={'Fast servers with mods, plugins and instant setup.'} />
                    </Field>
                    <ImageField label={'Cover image'} value={c.image ?? ''} onChange={(v) => setC({ ...c, image: v })} hint={'Landscape, at least 800×450px. Empty: the built-in background of the egg of its first plan is used.'} />
                    <ColorField label={'Accent colour'} value={c.accent ?? ''} onChange={(v) => setC({ ...c, accent: v })} hint={'Colour of the top line, the icons and the button of this category.'} />
                    <div className={'esp-grid2'}>
                        <Field label={'Icon'} aside={'optional'} hint={'Font Awesome name, e.g. cube, car-side, radiation. Empty: the logo of the egg.'}>
                            <Text value={c.icon ?? ''} maxLength={60} onChange={(v) => setC({ ...c, icon: v.toLowerCase().replace(/[^a-z0-9-]/g, '') })} placeholder={'cube'} />
                        </Field>
                        <NumberField label={'Order'} value={c.sort ?? 0} onChange={(v) => setC({ ...c, sort: v })} hint={'Lower numbers come first.'} />
                    </div>
                    <Switch label={'Visible'} hint={'Hidden categories are not shown to users.'} on={c.visible ?? true} onChange={(v) => setC({ ...c, visible: v })} />
                </div>
                <div className={'nx-bm-design-preview'}>
                    <small>Preview</small>
                    <CategoryCard cat={preview} currency={data.currency} />
                </div>
            </div>
        </Modal>
    );
}

function CategoriesTab({ data, reload }: { data: AdminData; reload: () => void }) {
    const [editing, setEditing] = useState<Partial<Category> | null>(null);
    const remove = async (c: Category) => {
        if (!(await askConfirm({ title: `Delete ${c.name}?`, text: 'Only empty categories can be deleted.', tone: 'danger', icon: 'trash', confirm: 'Delete' }))) return;
        try {
            await deleteCategory(c.id);
            toast.success('Category deleted.');
            reload();
        } catch (e) {
            toast.error(errorText(e));
        }
    };
    return (
        <>
            <div className={'nx-bm-admin-head'}>
                <p>Games users can buy servers for. Each one has its own image and plans.</p>
                <Btn primary icon={'plus'} onClick={() => setEditing({})}>New category</Btn>
            </div>
            {data.categories.length === 0 ? (
                <Card><Empty icon={'gamepad'} title={'No categories yet'} text={'Add your first game, e.g. Minecraft.'}><Btn primary icon={'plus'} onClick={() => setEditing({})}>New category</Btn></Empty></Card>
            ) : (
                <div className={'nx-bm-acats'}>
                    {data.categories.map((c) => (
                        <article key={c.id} className={'nx-bm-acat'} data-hidden={!c.visible || undefined}>
                            <span className={'nx-bm-acat-img'}>
                                <Cover image={c.image} egg={data.plans.find((p) => p.category_id === c.id)?.egg} />
                                {!c.visible && <em>Hidden</em>}
                            </span>
                            <div className={'nx-bm-acat-body'}>
                                <b>{c.name}</b>
                                <small>{c.plans} plan{c.plans === 1 ? '' : 's'} · order {c.sort}</small>
                            </div>
                            <Kebab items={[
                                { label: 'Edit', icon: 'pen', onClick: () => setEditing(c) },
                                { label: c.visible ? 'Hide' : 'Show', icon: c.visible ? 'eye-slash' : 'eye', onClick: () => void saveCategory({ ...c, visible: !c.visible }).then(reload).catch((e) => toast.error(errorText(e))) },
                                { label: 'Delete', icon: 'trash', danger: true, onClick: () => void remove(c) },
                            ]} />
                        </article>
                    ))}
                </div>
            )}
            {editing && <CategoryModal initial={editing} data={data} onClose={() => setEditing(null)} onSaved={reload} />}
        </>
    );
}

/* ------------------------------------------------------------------ plans */

interface PlanForm {
    id?: number;
    category_id: number;
    name: string;
    description: string;
    image: string;
    logo: string;
    badge: string;
    subtitle: string;
    accent: string;
    button: string;
    highlight: boolean;
    features: string;
    prices: Partial<Record<Cycle, string>>;
    setup_fee: string;
    memory: number;
    swap: number;
    disk: number;
    cpu: number;
    io: number;
    databases: number;
    backups: number;
    allocations: number;
    egg_id: number;
    docker_image: string;
    environment: Record<string, string>;
    nodes: number[];
    stock: number;
    sort: number;
    visible: boolean;
    addons: AddonsForm;
}

/** Extras of a plan as the admin edits them (prices as text, per MONTH). */
interface AddonsForm {
    software: { enabled: boolean; eggs: number[] };
    cpu: { enabled: boolean; boost_cpu: number; boost_price: string };
    memory: { enabled: boolean; step: number; max: number; price: string };
    disk: { enabled: boolean; step: number; max: number; price: string };
    backups: { enabled: boolean; max: number; price: string };
    databases: { enabled: boolean; max: number; price: string };
}

function addonsToForm(p?: Partial<AdminPlan> | null): AddonsForm {
    const a = p?.addons;
    const pr = (c?: number) => (c ? fromCents(c) : '');
    return {
        software: { enabled: a?.software.enabled ?? false, eggs: a?.software.egg_ids ?? [] },
        cpu: { enabled: a?.cpu.enabled ?? false, boost_cpu: a?.cpu.boost_cpu ?? 200, boost_price: pr(a?.cpu.boost_price) },
        memory: { enabled: a?.memory.enabled ?? false, step: a?.memory.step ?? 1024, max: a?.memory.max ?? 8192, price: pr(a?.memory.price) },
        disk: { enabled: a?.disk.enabled ?? false, step: a?.disk.step ?? 5120, max: a?.disk.max ?? 51200, price: pr(a?.disk.price) },
        backups: { enabled: a?.backups.enabled ?? false, max: a?.backups.max ?? 5, price: pr(a?.backups.price) },
        databases: { enabled: a?.databases.enabled ?? false, max: a?.databases.max ?? 5, price: pr(a?.databases.price) },
    };
}

function addonsPrices(f: AddonsForm): string[] {
    return [f.cpu.boost_price, f.memory.price, f.disk.price, f.backups.price, f.databases.price];
}

function addonsPayload(f: AddonsForm) {
    const c = (v: string) => (v.trim() === '' ? 0 : toCents(v) ?? 0);
    return {
        software: f.software,
        cpu: { enabled: f.cpu.enabled, boost_cpu: f.cpu.boost_cpu, boost_price: c(f.cpu.boost_price) },
        memory: { ...f.memory, price: c(f.memory.price) },
        disk: { ...f.disk, price: c(f.disk.price) },
        backups: { ...f.backups, price: c(f.backups.price) },
        databases: { ...f.databases, price: c(f.databases.price) },
    };
}

function toForm(p: Partial<AdminPlan> | null, data: AdminData): PlanForm {
    const prices: Partial<Record<Cycle, string>> = {};
    if (p?.prices) for (const c of CYCLE_ORDER) if (p.prices[c] !== undefined) prices[c] = fromCents(p.prices[c]);
    if (!p?.id && Object.keys(prices).length === 0) prices.monthly = '';
    return {
        id: p?.id,
        category_id: p?.category_id ?? data.categories[0]?.id ?? 0,
        name: p?.name ?? '',
        description: p?.description ?? '',
        image: p?.image ?? '',
        logo: p?.logo ?? '',
        badge: p?.badge ?? '',
        subtitle: p?.subtitle ?? '',
        accent: p?.accent ?? '',
        button: p?.button ?? '',
        highlight: p?.highlight ?? false,
        features: p?.features_text ?? '',
        prices,
        setup_fee: p?.setup_fee ? fromCents(p.setup_fee) : '',
        memory: p?.memory ?? 2048,
        swap: p?.swap ?? 0,
        disk: p?.disk ?? 10240,
        cpu: p?.cpu ?? 100,
        io: p?.io ?? 500,
        databases: p?.databases ?? 1,
        backups: p?.backups ?? 1,
        allocations: p?.allocations ?? 0,
        egg_id: p?.egg_id ?? data.options.eggs[0]?.id ?? 0,
        docker_image: p?.docker_image ?? '',
        environment: { ...(p?.environment ?? {}) },
        nodes: p?.nodes ?? [],
        stock: p?.stock ?? 0,
        sort: p?.sort ?? 0,
        visible: p?.visible ?? true,
        addons: addonsToForm(p),
    };
}

function AddonBox({ icon, title, text, on, onToggle, children }: { icon: string; title: string; text: string; on: boolean; onToggle: (v: boolean) => void; children?: ReactNode }) {
    return (
        <div className={'nx-bm-aed' + (on ? ' is-on' : '')}>
            <div className={'nx-bm-aed-head'}>
                <span className={'nx-bm-ao-ico'}><Fa icon={icon} /></span>
                <div>
                    <b>{title}</b>
                    <small>{text}</small>
                </div>
                <Toggle on={on} onChange={onToggle} label={title} />
            </div>
            {on && children && <div className={'nx-bm-aed-body'}>{children}</div>}
        </div>
    );
}

function AddonsEditor({ value: v, onChange, eggs, currency }: { value: AddonsForm; onChange: (v: AddonsForm) => void; eggs: AdminData['options']['eggs']; currency: string }) {
    const [filter, setFilter] = useState('');
    const list = useMemo(() => {
        const q = filter.trim().toLowerCase();
        return eggs.filter((e) => !q || `${e.name} ${e.group}`.toLowerCase().includes(q) || v.software.eggs.includes(e.id));
    }, [eggs, filter, v.software.eggs]);
    const price = (val: string, on: (s: string) => void, label = 'Price per month') => (
        <Field label={label} aside={currency}>
            <Text value={val} onChange={on} placeholder={'0.00'} />
        </Field>
    );

    return (
        <div className={'nx-bm-aeds'}>
            <AddonBox icon={'cube'} title={'Server Software'} text={'The customer picks the software (egg) of the server from the ones you allow.'} on={v.software.enabled} onToggle={(x) => onChange({ ...v, software: { ...v.software, enabled: x } })}>
                {eggs.length > 8 && <Search value={filter} onChange={setFilter} placeholder={'Search eggs…'} />}
                <div className={'nx-bm-eggs'}>
                    {list.map((e) => {
                        const on = v.software.eggs.includes(e.id);
                        return (
                            <button key={e.id} type={'button'} className={'nx-bm-egg' + (on ? ' is-on' : '')} onClick={() => onChange({ ...v, software: { ...v.software, eggs: on ? v.software.eggs.filter((x) => x !== e.id) : [...v.software.eggs, e.id] } })}>
                                <b>{e.name}</b>
                                {e.group && <small>{e.group}</small>}
                            </button>
                        );
                    })}
                </div>
                <small className={'esp-field-hint'}>{v.software.eggs.length === 0 ? 'Pick at least one egg, otherwise this option stays off.' : `${v.software.eggs.length} selected. The egg of the plan is the default when it is in the list.`}</small>
            </AddonBox>

            <AddonBox icon={'bolt'} title={'CPU Priority'} text={'Standard (the CPU of the plan, included) or Boost (more CPU, extra price).'} on={v.cpu.enabled} onToggle={(x) => onChange({ ...v, cpu: { ...v.cpu, enabled: x } })}>
                <div className={'esp-grid2'}>
                    <NumberField label={'Boost CPU'} unit={'%'} value={v.cpu.boost_cpu} onChange={(x) => onChange({ ...v, cpu: { ...v.cpu, boost_cpu: x } })} hint={`${cpuText(v.cpu.boost_cpu)} (100% = 1 core, 0 = unlimited)`} />
                    {price(v.cpu.boost_price, (x) => onChange({ ...v, cpu: { ...v.cpu, boost_price: x } }), 'Boost price per month')}
                </div>
            </AddonBox>

            {(['memory', 'disk'] as const).map((k) => (
                <AddonBox
                    key={k}
                    icon={k === 'memory' ? 'memory' : 'hard-drive'}
                    title={k === 'memory' ? 'Extra Memory' : 'Extra Storage'}
                    text={k === 'memory' ? 'A slider: the customer adds RAM in steps, the price grows with every step.' : 'A slider: the customer adds disk space in steps, the price grows with every step.'}
                    on={v[k].enabled}
                    onToggle={(x) => onChange({ ...v, [k]: { ...v[k], enabled: x } })}
                >
                    <div className={'nx-bm-grid3'}>
                        <NumberField label={'Step'} unit={'MB'} value={v[k].step} min={64} onChange={(x) => onChange({ ...v, [k]: { ...v[k], step: x } })} hint={memText(v[k].step)} />
                        <NumberField label={'Max. extra'} unit={'MB'} value={v[k].max} onChange={(x) => onChange({ ...v, [k]: { ...v[k], max: x } })} hint={`${memText(v[k].max)} · ${Math.floor(v[k].max / Math.max(1, v[k].step))} steps`} />
                        {price(v[k].price, (x) => onChange({ ...v, [k]: { ...v[k], price: x } }), 'Price per step / month')}
                    </div>
                </AddonBox>
            ))}

            {(['backups', 'databases'] as const).map((k) => (
                <AddonBox
                    key={k}
                    icon={k === 'backups' ? 'cloud-arrow-up' : 'database'}
                    title={k === 'backups' ? 'Extra Backup Slots' : 'Extra Databases'}
                    text={'The customer adds pieces with + and −.'}
                    on={v[k].enabled}
                    onToggle={(x) => onChange({ ...v, [k]: { ...v[k], enabled: x } })}
                >
                    <div className={'esp-grid2'}>
                        <NumberField label={'Max. extra'} value={v[k].max} onChange={(x) => onChange({ ...v, [k]: { ...v[k], max: Math.min(100, x) } })} hint={'How many the customer can add (max 100).'} />
                        {price(v[k].price, (x) => onChange({ ...v, [k]: { ...v[k], price: x } }), 'Price each / month')}
                    </div>
                </AddonBox>
            ))}
        </div>
    );
}

function PlanModal({ initial, data, onClose, onSaved }: { initial: Partial<AdminPlan> | null; data: AdminData; onClose: () => void; onSaved: () => void }) {
    const [f, setF] = useState<PlanForm>(() => toForm(initial, data));
    const [busy, setBusy] = useState(false);
    const [eggFilter, setEggFilter] = useState('');
    const set = (patch: Partial<PlanForm>) => setF((x) => ({ ...x, ...patch }));
    const egg = data.options.eggs.find((e) => e.id === f.egg_id);
    const eggs = useMemo(() => {
        const q = eggFilter.trim().toLowerCase();
        return data.options.eggs.filter((e) => !q || `${e.name} ${e.group}`.toLowerCase().includes(q) || e.id === f.egg_id);
    }, [data.options.eggs, eggFilter, f.egg_id]);

    const priceErrors = CYCLE_ORDER.filter((c) => f.prices[c] !== undefined && toCents(f.prices[c] ?? '') === null);
    const hasPrice = CYCLE_ORDER.some((c) => f.prices[c] !== undefined && f.prices[c] !== '' && toCents(f.prices[c] ?? '') !== null);
    const valid = f.name.trim() !== '' && f.category_id > 0 && f.egg_id > 0 && hasPrice && priceErrors.length === 0 && (f.setup_fee === '' || toCents(f.setup_fee) !== null)
        && addonsPrices(f.addons).every((v) => v.trim() === '' || toCents(v) !== null);

    const save = async () => {
        setBusy(true);
        const prices: Record<string, number> = {};
        for (const c of CYCLE_ORDER) {
            const v = f.prices[c];
            if (v !== undefined && v !== '') prices[c] = toCents(v) ?? 0;
        }
        try {
            await savePlan({
                ...f,
                prices,
                setup_fee: f.setup_fee === '' ? 0 : toCents(f.setup_fee) ?? 0,
                addons: addonsPayload(f.addons),
                environment: Object.fromEntries(Object.entries(f.environment).filter(([k]) => egg?.variables.some((v) => v.env === k))),
            });
            toast.success('Plan saved.');
            onSaved();
            onClose();
        } catch (e) {
            toast.error(errorText(e));
            setBusy(false);
        }
    };

    // Live preview: the same card users see on Billing → Games → plans.
    const previewPrices: Plan['prices'] = {};
    for (const c of CYCLE_ORDER) {
        const cents = f.prices[c] !== undefined && f.prices[c] !== '' ? toCents(f.prices[c] ?? '') : null;
        if (cents !== null) previewPrices[c] = cents;
    }
    const preview: Plan = {
        id: f.id ?? 0,
        category_id: f.category_id,
        name: f.name.trim() || 'Plan name',
        description: f.description,
        image: f.image,
        logo: f.logo,
        badge: f.badge,
        subtitle: f.subtitle,
        accent: f.accent,
        button: f.button,
        highlight: f.highlight,
        features: f.features.split(/\r?\n/).map((t) => t.trim()).filter(Boolean),
        prices: Object.keys(previewPrices).length > 0 ? previewPrices : { monthly: 0 },
        setup_fee: f.setup_fee === '' ? 0 : toCents(f.setup_fee) ?? 0,
        memory: f.memory,
        swap: f.swap,
        disk: f.disk,
        cpu: f.cpu,
        databases: f.databases,
        backups: f.backups,
        allocations: f.allocations,
        visible: f.visible,
        sort: f.sort,
        stock: f.stock,
        sold_out: false,
        egg: egg?.look,
    };

    const nodesByLoc = data.options.locations
        .map((l) => ({ loc: l, nodes: data.options.nodes.filter((n) => n.location_id === l.id) }))
        .filter((x) => x.nodes.length > 0);

    return (
        <Modal
            wide
            title={f.id ? `Edit ${initial?.name}` : 'New plan'}
            text={'What the user gets, what it costs, and where the server is created.'}
            onClose={onClose}
            busy={busy}
            footer={
                <>
                    <Btn onClick={onClose} disabled={busy}>Cancel</Btn>
                    <Btn primary icon={'check'} busy={busy} disabled={!valid} onClick={() => void save()}>Save plan</Btn>
                </>
            }
        >
            <div className={'nx-bm-design'}>
                <div>
                    <Section title={'Plan'}>
                        <div className={'esp-grid2'}>
                            <Field label={'Category'}>
                                <select value={f.category_id} onChange={(e) => set({ category_id: Number(e.target.value) })}>
                                    {data.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                                </select>
                            </Field>
                            <Field label={'Name'}><Text value={f.name} maxLength={80} onChange={(v) => set({ name: v })} placeholder={'Diamond'} /></Field>
                        </div>
                        <Field label={'Subtitle'} aside={'optional'} hint={'One short line under the name. Empty: the name of the egg.'}>
                            <Text value={f.subtitle} maxLength={120} onChange={(v) => set({ subtitle: v })} placeholder={'For 20-40 players'} />
                        </Field>
                        <Field label={'Description'} aside={'optional'}><Text value={f.description} maxLength={1000} onChange={(v) => set({ description: v })} placeholder={'Great for communities with plugins and mods.'} /></Field>
                        <Field label={'Features'} aside={'one per line'}>
                            <textarea value={f.features} maxLength={3000} onChange={(e) => set({ features: e.target.value })} placeholder={'DDoS protection\nFree subdomain\n24/7 support'} />
                        </Field>
                        <NumberField label={'Order'} value={f.sort} onChange={(v) => set({ sort: v })} hint={'Lower numbers come first.'} />
                    </Section>

                    <Section title={'Appearance'} text={'How the plan card looks. The preview updates while you type.'}>
                        <Switch label={'Highlight this plan'} hint={'The card gets a glowing border, so it stands out as the recommended plan.'} on={f.highlight} onChange={(v) => set({ highlight: v })} />
                        <div className={'esp-grid2'}>
                            <Field label={'Badge'} aside={'optional'} hint={'Ribbon on the card, e.g. Popular, Best value. A highlighted plan without a badge shows "Recommended".'}>
                                <Text value={f.badge} maxLength={30} onChange={(v) => set({ badge: v })} placeholder={'Best value'} />
                            </Field>
                            <Field label={'Button text'} aside={'optional'} hint={'Empty: "Order now".'}>
                                <Text value={f.button} maxLength={30} onChange={(v) => set({ button: v })} placeholder={'Order now'} />
                            </Field>
                        </div>
                        <ColorField label={'Accent colour'} value={f.accent} onChange={(v) => set({ accent: v })} hint={'Colour of the ribbon, icons, border and button of this plan. Empty: the theme colour.'} />
                        <ImageField label={'Cover image'} value={f.image} onChange={(v) => set({ image: v })} hint={'Empty: the built-in background of the egg is used.'} />
                        <ImageField label={'Plan logo'} value={f.logo} onChange={(v) => set({ logo: v })} hint={'Square, at least 128×128px (PNG with a transparent background looks best). Shown next to the plan name. Empty: the logo of the egg is used.'} />
                    </Section>
                </div>
                <div className={'nx-bm-design-preview'}>
                    <small>Preview</small>
                    <PlanCard plan={preview} currency={data.currency} />
                </div>
            </div>

            <Section title={'Prices'} text={`In ${data.currency}. Turn on every billing period users can pick.`}>
                <div className={'nx-bm-prices'}>
                    {CYCLE_ORDER.map((c) => {
                        const on = f.prices[c] !== undefined;
                        return (
                            <div key={c} className={'nx-bm-price-row'} data-on={on || undefined}>
                                <Toggle
                                    on={on}
                                    label={CYCLE_LABEL[c]}
                                    onChange={(v) => {
                                        const prices = { ...f.prices };
                                        if (v) prices[c] = '';
                                        else delete prices[c];
                                        set({ prices });
                                    }}
                                />
                                <span>{CYCLE_LABEL[c]}</span>
                                <input
                                    className={'esp-input'}
                                    inputMode={'decimal'}
                                    disabled={!on}
                                    value={f.prices[c] ?? ''}
                                    placeholder={'0.00'}
                                    aria-invalid={priceErrors.includes(c)}
                                    onChange={(e) => set({ prices: { ...f.prices, [c]: e.target.value } })}
                                />
                                <small>{data.currency} {CYCLE_SHORT[c]}</small>
                            </div>
                        );
                    })}
                </div>
                <div className={'esp-grid2'}>
                    <Field label={'Setup fee'} aside={`${data.currency}, optional`} hint={'Paid once with the first invoice.'}>
                        <Text value={f.setup_fee} onChange={(v) => set({ setup_fee: v })} placeholder={'0.00'} />
                    </Field>
                    <NumberField label={'Stock'} value={f.stock} onChange={(v) => set({ stock: v })} hint={'Most active servers of this plan. 0 = unlimited.'} />
                </div>
            </Section>

            <Section title={'Resources'}>
                <div className={'nx-bm-grid4'}>
                    <NumberField label={'Memory'} unit={'MB'} value={f.memory} min={64} onChange={(v) => set({ memory: v })} hint={memText(f.memory)} />
                    <NumberField label={'CPU'} unit={'%'} value={f.cpu} onChange={(v) => set({ cpu: v })} hint={`${cpuText(f.cpu)} (100% = 1 core, 0 = unlimited)`} />
                    <NumberField label={'Disk'} unit={'MB'} value={f.disk} onChange={(v) => set({ disk: v })} hint={memText(f.disk)} />
                    <NumberField label={'Swap'} unit={'MB'} value={f.swap} min={-1} onChange={(v) => set({ swap: v })} hint={'-1 = unlimited'} />
                    <NumberField label={'Databases'} value={f.databases} onChange={(v) => set({ databases: v })} />
                    <NumberField label={'Backups'} value={f.backups} onChange={(v) => set({ backups: v })} />
                    <NumberField label={'Extra ports'} value={f.allocations} onChange={(v) => set({ allocations: v })} />
                    <NumberField label={'Block IO'} value={f.io} min={10} onChange={(v) => set({ io: Math.min(1000, v) })} hint={'10-1000, default 500'} />
                </div>
            </Section>

            <Section title={'Egg'} text={'The server software that is installed.'}>
                {data.options.eggs.length > 8 && (
                    <Search value={eggFilter} onChange={setEggFilter} placeholder={'Search eggs…'} />
                )}
                <div className={'nx-bm-eggs'}>
                    {eggs.map((e) => (
                        <button key={e.id} type={'button'} className={'nx-bm-egg' + (e.id === f.egg_id ? ' is-on' : '')} onClick={() => set({ egg_id: e.id, docker_image: '', environment: {} })}>
                            <b>{e.name}</b>
                            {e.group && <small>{e.group}</small>}
                        </button>
                    ))}
                </div>
                {egg && egg.images.length > 1 && (
                    <Field label={'Docker image'} hint={'Empty: the first image of the egg.'}>
                        <select value={f.docker_image} onChange={(e) => set({ docker_image: e.target.value })}>
                            <option value={''}>Default ({egg.image_labels[0] || egg.images[0]})</option>
                            {egg.images.map((img, i) => <option key={img} value={img}>{egg.image_labels[i] || img}</option>)}
                        </select>
                    </Field>
                )}
                {egg && egg.variables.length > 0 && (
                    <details className={'nx-bm-vars'} open={egg.variables.some((v) => /required/.test(v.rules) && !v.default)}>
                        <summary><Fa icon={'sliders'} /> Startup variables ({egg.variables.length})</summary>
                        <div className={'esp-grid2'}>
                            {egg.variables.map((v) => (
                                <Field key={v.env} label={v.name} aside={v.env} hint={v.description || v.rules}>
                                    <Text value={f.environment[v.env] ?? ''} placeholder={v.default || '(empty)'} onChange={(val) => {
                                        const env = { ...f.environment };
                                        if (val === '') delete env[v.env];
                                        else env[v.env] = val;
                                        set({ environment: env });
                                    }} />
                                </Field>
                            ))}
                        </div>
                        <small className={'esp-field-hint'}>Empty fields use the default value of the egg.</small>
                    </details>
                )}
            </Section>

            <Section title={'Extras (add-ons)'} text={'Optional upgrades the customer can add in the checkout. Prices are per MONTH; longer billing periods are multiplied (3 months = ×3, a year = ×12).'}>
                <AddonsEditor value={f.addons} onChange={(addons) => set({ addons })} eggs={data.options.eggs} currency={data.currency} />
            </Section>

            <Section title={'Nodes'} text={'Where servers of this plan may be created. The user picks a location; the emptiest of these nodes in it is used. None picked: every node.'}>
                {nodesByLoc.length === 0 ? (
                    <p className={'nx-free-err'}>There are no nodes yet.</p>
                ) : (
                    <div className={'nx-bm-nodes'}>
                        {nodesByLoc.map(({ loc, nodes }) => (
                            <div key={loc.id} className={'nx-bm-node-loc'}>
                                <span className={'nx-bm-node-loc-t'}><Fa icon={'location-dot'} /> {loc.long || loc.short} <small>{loc.short}</small></span>
                                {nodes.map((n) => {
                                    const on = f.nodes.includes(n.id);
                                    return (
                                        <label key={n.id} className={'nx-bm-node' + (on ? ' is-on' : '')}>
                                            <input type={'checkbox'} checked={on} onChange={() => set({ nodes: on ? f.nodes.filter((x) => x !== n.id) : [...f.nodes, n.id] })} />
                                            <span><b>{n.name}</b><small>{n.fqdn} · {memText(n.memory)} RAM</small></span>
                                        </label>
                                    );
                                })}
                            </div>
                        ))}
                    </div>
                )}
            </Section>

            <Switch label={'Visible'} hint={'Hidden plans can not be ordered; existing servers keep running.'} on={f.visible} onChange={(v) => set({ visible: v })} />
        </Modal>
    );
}

function PlansTab({ data, reload }: { data: AdminData; reload: () => void }) {
    const [editing, setEditing] = useState<Partial<AdminPlan> | null>(null);
    const [cat, setCat] = useState<number>(0);
    const plans = data.plans.filter((p) => !cat || p.category_id === cat);
    const catName = (id: number) => data.categories.find((c) => c.id === id)?.name ?? '—';

    const remove = async (p: AdminPlan) => {
        if (!(await askConfirm({ title: `Delete ${p.name}?`, text: 'Plans with active customers can only be hidden.', tone: 'danger', icon: 'trash', confirm: 'Delete' }))) return;
        try {
            await deletePlan(p.id);
            toast.success('Plan deleted.');
            reload();
        } catch (e) {
            toast.error(errorText(e));
        }
    };

    if (data.categories.length === 0) {
        return <Card><Empty icon={'gamepad'} title={'Add a category first'} text={'Plans live inside a category (game).'} /></Card>;
    }

    return (
        <>
            <div className={'nx-bm-admin-head'}>
                <div className={'nx-tabs'} role={'tablist'}>
                    <button type={'button'} data-active={cat === 0} onClick={() => setCat(0)}>All <span>{data.plans.length}</span></button>
                    {data.categories.map((c) => (
                        <button key={c.id} type={'button'} data-active={cat === c.id} onClick={() => setCat(c.id)}>
                            {c.name} <span>{data.plans.filter((p) => p.category_id === c.id).length}</span>
                        </button>
                    ))}
                </div>
                <Btn primary icon={'plus'} onClick={() => setEditing({ category_id: cat || undefined })}>New plan</Btn>
            </div>
            <Card>
                {plans.length === 0 ? (
                    <Empty icon={'layer-group'} title={'No plans yet'} text={'Add a plan with its prices, resources, egg and nodes.'}>
                        <Btn primary icon={'plus'} onClick={() => setEditing({ category_id: cat || undefined })}>New plan</Btn>
                    </Empty>
                ) : (
                    <div className={'nx-bm-table'}>
                        <div className={'esp-th nx-bm-plan-row'}>
                            <span className={'is-main'}>Plan</span>
                            <span>Resources</span>
                            <span>Prices</span>
                            <span>Customers</span>
                            <span />
                        </div>
                        {plans.map((p) => {
                            const egg = data.options.eggs.find((e) => e.id === p.egg_id);
                            return (
                                <div key={p.id} className={'esp-tr nx-bm-plan-row'} data-hidden={!p.visible || undefined}>
                                    <span className={'nx-bm-plan-cell'}>
                                        <span className={'nx-bm-thumb'}><Cover image={p.image} egg={p.egg} />{p.logo && <img className={'nx-bm-thumb-logo'} src={p.logo} alt={''} />}</span>
                                        <span>
                                            <b>{p.name} {p.highlight && <em className={'esp-tag is-primary'}>Highlighted</em>} {p.badge && <em className={'esp-tag is-primary'}>{p.badge}</em>} {!p.visible && <em className={'esp-tag'}>Hidden</em>}</b>
                                            <small>{catName(p.category_id)} · {egg?.name ?? 'egg missing'} · {p.nodes.length ? `${p.nodes.length} node${p.nodes.length === 1 ? '' : 's'}` : 'all nodes'}</small>
                                        </span>
                                    </span>
                                    <span className={'nx-bm-res'}>{memText(p.memory)} · {cpuText(p.cpu)} · {memText(p.disk)}</span>
                                    <span className={'nx-bm-res'}>
                                        {CYCLE_ORDER.filter((c) => p.prices[c] !== undefined).map((c) => (
                                            <span key={c}>{money(p.prices[c], data.currency)} <small>{CYCLE_SHORT[c]}</small></span>
                                        ))}
                                    </span>
                                    <span>{p.active}{p.stock ? ` / ${p.stock}` : ''}</span>
                                    <Kebab items={[
                                        { label: 'Edit', icon: 'pen', onClick: () => setEditing(p) },
                                        { label: 'Duplicate', icon: 'copy', onClick: () => setEditing({ ...p, id: undefined, name: `${p.name} (copy)` }) },
                                        { label: 'Delete', icon: 'trash', danger: true, onClick: () => void remove(p) },
                                    ]} />
                                </div>
                            );
                        })}
                    </div>
                )}
            </Card>
            {editing && <PlanModal initial={editing} data={data} onClose={() => setEditing(null)} onSaved={reload} />}
        </>
    );
}

/* ------------------------------------------------------------------ coupons */

function CouponModal({ initial, data, onClose, onSaved }: { initial: Partial<Coupon>; data: AdminData; onClose: () => void; onSaved: () => void }) {
    const [c, setC] = useState({
        id: initial.id,
        code: initial.code ?? '',
        type: initial.type ?? ('percent' as 'percent' | 'fixed'),
        value: initial.type === 'fixed' ? fromCents(initial.value) : String(initial.value ?? 10),
        recurring: initial.recurring ?? false,
        max_uses: initial.max_uses ?? 0,
        once_per_user: initial.once_per_user ?? true,
        plans: initial.plans ?? [],
        expires_at: initial.expires_at ?? '',
        active: initial.active ?? true,
    });
    const [busy, setBusy] = useState(false);
    const value = c.type === 'fixed' ? toCents(c.value) : Math.floor(Number(c.value));
    const valid = /^[A-Za-z0-9_-]{2,40}$/.test(c.code) && value !== null && Number.isFinite(value) && value > 0 && (c.type === 'fixed' || value <= 100);
    const save = async () => {
        setBusy(true);
        try {
            await saveCoupon({ ...c, code: c.code.toUpperCase(), value, expires_at: c.expires_at || null });
            toast.success('Coupon saved.');
            onSaved();
            onClose();
        } catch (e) {
            toast.error(errorText(e));
            setBusy(false);
        }
    };
    return (
        <Modal
            wide
            title={c.id ? `Edit ${initial.code}` : 'New coupon'}
            onClose={onClose}
            busy={busy}
            footer={
                <>
                    <Btn onClick={onClose} disabled={busy}>Cancel</Btn>
                    <Btn primary icon={'check'} busy={busy} disabled={!valid} onClick={() => void save()}>Save</Btn>
                </>
            }
        >
            <div className={'esp-grid2'}>
                <Field label={'Code'} hint={'Letters, numbers, - and _'}>
                    <div className={'nx-bm-coupon'}>
                        <Text value={c.code} maxLength={40} onChange={(v) => setC({ ...c, code: v.toUpperCase().replace(/[^A-Z0-9_-]/g, '') })} placeholder={'SUMMER20'} />
                        <Btn icon={'dice'} title={'Random code'} onClick={() => setC({ ...c, code: Math.random().toString(36).slice(2, 10).toUpperCase() })} />
                    </div>
                </Field>
                <Field label={'Discount'}>
                    <div className={'nx-bm-coupon'}>
                        <Text value={c.value} onChange={(v) => setC({ ...c, value: v })} placeholder={c.type === 'percent' ? '10' : '5.00'} />
                        <select className={'esp-input'} value={c.type} onChange={(e) => setC({ ...c, type: e.target.value as 'percent' | 'fixed' })}>
                            <option value={'percent'}>%</option>
                            <option value={'fixed'}>{data.currency}</option>
                        </select>
                    </div>
                </Field>
                <NumberField label={'Max. uses'} value={c.max_uses} onChange={(v) => setC({ ...c, max_uses: v })} hint={'0 = unlimited'} />
                <Field label={'Expires'} aside={'optional'}>
                    <Text type={'date'} value={c.expires_at} onChange={(v) => setC({ ...c, expires_at: v })} />
                </Field>
            </div>
            <Switch label={'Also on renewals'} hint={'Off: only the first payment is discounted.'} on={c.recurring} onChange={(v) => setC({ ...c, recurring: v })} />
            <Switch label={'Once per user'} on={c.once_per_user} onChange={(v) => setC({ ...c, once_per_user: v })} />
            <Switch label={'Active'} on={c.active} onChange={(v) => setC({ ...c, active: v })} />
            <Field label={'Only for plans'} aside={'none = every plan'}>
                <div className={'nx-bm-chips'}>
                    {data.plans.map((p) => {
                        const on = c.plans.includes(p.id);
                        return (
                            <button key={p.id} type={'button'} className={'nx-bm-chip' + (on ? ' is-on' : '')} onClick={() => setC({ ...c, plans: on ? c.plans.filter((x) => x !== p.id) : [...c.plans, p.id] })}>
                                {on && <Fa icon={'check'} />} {p.name}
                            </button>
                        );
                    })}
                </div>
            </Field>
        </Modal>
    );
}

function CouponsTab({ data, reload }: { data: AdminData; reload: () => void }) {
    const [editing, setEditing] = useState<Partial<Coupon> | null>(null);
    const remove = async (c: Coupon) => {
        if (!(await askConfirm({ title: `Delete ${c.code}?`, tone: 'danger', icon: 'trash', confirm: 'Delete' }))) return;
        try {
            await deleteCoupon(c.id);
            reload();
        } catch (e) {
            toast.error(errorText(e));
        }
    };
    return (
        <>
            <div className={'nx-bm-admin-head'}>
                <p>Discount codes users enter at the checkout.</p>
                <Btn primary icon={'plus'} onClick={() => setEditing({})}>New coupon</Btn>
            </div>
            <Card>
                {data.coupons.length === 0 ? (
                    <Empty icon={'ticket'} title={'No coupons yet'} text={'Create a code like SUMMER20 for 20% off.'} />
                ) : (
                    <div className={'nx-bm-table'}>
                        <div className={'esp-th nx-bm-coupon-row'}>
                            <span className={'is-main'}>Code</span>
                            <span>Discount</span>
                            <span>Used</span>
                            <span>Expires</span>
                            <span>Status</span>
                            <span />
                        </div>
                        {data.coupons.map((c) => {
                            const expired = c.expires_at ? new Date(`${c.expires_at}T23:59:59`).getTime() < Date.now() : false;
                            return (
                                <div key={c.id} className={'esp-tr nx-bm-coupon-row'}>
                                    <span><code className={'nx-bm-code'}>{c.code}</code></span>
                                    <span>
                                        {c.type === 'percent' ? `${c.value}%` : money(c.value, data.currency)}
                                        <small> {c.recurring ? 'recurring' : 'first payment'}</small>
                                    </span>
                                    <span>{c.uses}{c.max_uses ? ` / ${c.max_uses}` : ''}</span>
                                    <span>{c.expires_at ? dateText(c.expires_at) : 'Never'}</span>
                                    <span>{!c.active ? <span className={'esp-tag'}>Off</span> : expired ? <span className={'esp-tag is-bad'}>Expired</span> : <span className={'esp-tag is-ok'}>Active</span>}</span>
                                    <Kebab items={[
                                        { label: 'Edit', icon: 'pen', onClick: () => setEditing(c) },
                                        { label: 'Delete', icon: 'trash', danger: true, onClick: () => void remove(c) },
                                    ]} />
                                </div>
                            );
                        })}
                    </div>
                )}
            </Card>
            {editing && <CouponModal initial={editing} data={data} onClose={() => setEditing(null)} onSaved={reload} />}
        </>
    );
}

/* ------------------------------------------------------------------ services */

function ServicesTab({ data }: { data: AdminData }) {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const [status, setStatus] = useState('all');
    const [q, setQ] = useState('');
    const [query, setQuery] = useState('');
    const [page, setPage] = useState(1);
    useEffect(() => {
        const t = setTimeout(() => { setQuery(q); setPage(1); }, 300);
        return () => clearTimeout(t);
    }, [q]);
    const list = useQuery({ queryKey: ['nexora', 'bm', 'admin-services', status, query, page], queryFn: () => getAdminServices(status, query, page), placeholderData: keepPreviousData });

    const run = async (s: Service, action: string) => {
        const confirmText: Record<string, [string, string]> = {
            terminate: [`Delete the server of ${s.name}?`, 'The server and all its files are deleted, the service ends. This can not be undone.'],
            suspend: [`Suspend ${s.name}?`, 'The server is stopped and the user can not start it.'],
        };
        let extra: Record<string, string> = {};
        if (confirmText[action]) {
            const [title, text] = confirmText[action];
            if (!(await askConfirm({ title, text, tone: action === 'terminate' ? 'danger' : 'warn', icon: action === 'terminate' ? 'trash' : 'ban', confirm: action === 'terminate' ? 'Delete server' : 'Suspend' }))) return;
        }
        if (action === 'due') {
            const v = await askText({ title: 'Next due date', label: 'Date (YYYY-MM-DD)', value: (s.next_due_at ?? new Date().toISOString()).slice(0, 10), confirm: 'Save' });
            if (!v) return;
            extra = { date: v };
        }
        try {
            await serviceAction(s.id, action, extra);
            toast.success('Done.');
            queryClient.invalidateQueries({ queryKey: ['nexora', 'bm'] });
        } catch (e) {
            toast.error(errorText(e));
        }
    };

    const filters: [string, string][] = [['all', 'All'], ['active', 'Active'], ['suspended', 'Suspended'], ['pending', 'Pending'], ['failed', 'Failed'], ['cancelled', 'Cancelled'], ['terminated', 'Ended']];

    return (
        <Card>
            <div className={'esp-bar'}>
                <div className={'nx-tabs'} role={'tablist'}>
                    {filters.map(([id, label]) => (
                        <button key={id} type={'button'} data-active={status === id} onClick={() => { setStatus(id); setPage(1); }} data-tone={id === 'failed' && data.stats.failed ? 'error' : undefined}>
                            {label}
                            {id === 'failed' && data.stats.failed > 0 && <span>{data.stats.failed}</span>}
                        </button>
                    ))}
                </div>
                <Search value={q} onChange={setQ} placeholder={'Name, user, e-mail, #id'} />
            </div>
            {list.error ? (
                <Empty icon={'triangle-exclamation'} title={'Could not load'} text={errorText(list.error)} />
            ) : !list.data ? (
                <Skeleton rows={4} />
            ) : list.data.services.length === 0 ? (
                <Empty icon={'server'} title={'No services'} text={'Orders show up here.'} />
            ) : (
                <div className={'nx-bm-table'}>
                    <div className={'esp-th nx-bm-svc-row'}>
                        <span className={'is-main'}>Service</span>
                        <span>User</span>
                        <span>Price</span>
                        <span>Next due</span>
                        <span>Status</span>
                        <span />
                    </div>
                    {list.data.services.map((s) => (
                        <div key={s.id} className={'esp-tr nx-bm-svc-row'}>
                            <span className={'nx-bm-plan-cell'}>
                                <span className={'nx-free-row-logo is-sm'}>{s.plan?.egg ? <EggLogo server={s.plan.egg} /> : <Fa icon={'server'} />}</span>
                                <span>
                                    <b>#{s.id} {s.name}</b>
                                    <small>{[s.category, s.plan?.name, s.location?.short].filter(Boolean).join(' · ')}</small>
                                    {s.provision_error && <small className={'nx-free-err'}><Fa icon={'triangle-exclamation'} /> {s.provision_error}</small>}
                                </span>
                            </span>
                            <span className={'nx-bm-user'}>{s.user ? <><b>{s.user.username}</b><small>{s.user.email}</small></> : '—'}</span>
                            <span>{s.cycle === 'onetime' ? 'One time' : `${money(s.price, s.currency)} ${CYCLE_SHORT[s.cycle]}`}</span>
                            <span>{s.cycle === 'onetime' ? '—' : dateText(s.next_due_at)}{s.cancel_at_end && <small className={'nx-free-err'}> cancelled</small>}</span>
                            <span><StatusTag status={s.status} /></span>
                            <Kebab items={[
                                { label: 'Open server', icon: 'arrow-up-right-from-square', hidden: !s.server, onClick: () => navigate({ to: `/server/${s.server!.id}` as never }) },
                                { label: 'Create server now', icon: 'rocket', hidden: !(s.status === 'pending' && !s.server && !s.unpaid_invoice), onClick: () => void run(s, 'provision') },
                                { label: 'Suspend', icon: 'ban', hidden: s.status !== 'active', onClick: () => void run(s, 'suspend') },
                                { label: 'Unsuspend', icon: 'play', hidden: s.status !== 'suspended', onClick: () => void run(s, 'unsuspend') },
                                { label: 'Create renewal invoice', icon: 'file-invoice', hidden: !(s.status === 'active' || s.status === 'suspended') || s.cycle === 'onetime' || Boolean(s.unpaid_invoice), onClick: () => void run(s, 'invoice') },
                                { label: 'Change due date', icon: 'calendar', hidden: !(s.status === 'active' || s.status === 'suspended') || s.cycle === 'onetime', onClick: () => void run(s, 'due') },
                                { label: s.cancel_at_end ? 'Undo cancellation' : 'Cancel at end of period', icon: 'circle-xmark', hidden: !(s.status === 'active' || s.status === 'suspended') || s.cycle === 'onetime', onClick: () => void run(s, 'cancel') },
                                { label: 'Delete server now', icon: 'trash', danger: true, hidden: s.status === 'terminated' || s.status === 'cancelled', onClick: () => void run(s, 'terminate') },
                            ]} />
                        </div>
                    ))}
                </div>
            )}
            {list.data && <Pager page={page} pages={list.data.pages} onPage={setPage} />}
        </Card>
    );
}

/* ------------------------------------------------------------------ invoices */

/** Admin: change the status of an invoice (paid / unpaid / cancelled / refunded) with a short explanation of what it does. */
const STATUS_CHOICES: { id: InvoiceStatus; icon: string; label: string; tone: string }[] = [
    { id: 'paid', icon: 'circle-check', label: 'Paid', tone: 'is-ok' },
    { id: 'unpaid', icon: 'clock', label: 'Unpaid', tone: 'is-warn' },
    { id: 'cancelled', icon: 'circle-xmark', label: 'Cancelled', tone: 'is-mute' },
    { id: 'refunded', icon: 'rotate-left', label: 'Refunded', tone: 'is-primary' },
];

function statusEffect(i: Invoice, to: InvoiceStatus): string {
    const order = i.type === 'new';
    if (i.type === 'topup') {
        if (to === 'paid') return i.status === 'refunded' ? 'The top-up is marked as paid again and the amount is added to the customer\'s balance again.' : 'Counts as a received payment: the amount is added to the customer\'s balance.';
        if (i.status === 'paid') return 'The amount is taken off the customer\'s balance again (never below zero).';

        return to === 'cancelled' ? 'The top-up invoice is cancelled, nothing is added to the balance.' : 'The top-up invoice is open again, the customer can pay it.';
    }
    if (to === 'paid') {
        if (i.status === 'refunded') return 'Only the invoice is marked as paid again, nothing else changes.';

        return order
            ? 'Counts as a received payment: the server of this order is created now.'
            : 'Counts as a received payment: the due date moves forward by one period and a suspended server is unsuspended.';
    }
    if (to === 'cancelled') {
        return i.status === 'unpaid'
            ? (order ? 'The invoice and the order are cancelled, no server is created.' : 'The invoice is cancelled. A new renewal invoice is created later if the service is still due.')
            : 'Only the invoice is marked as cancelled. An existing server is not touched.';
    }
    if (to === 'refunded') return 'Only marks the invoice. Refund the money in Stripe / PayPal yourself. The server is not touched.';

    return i.status === 'cancelled' && order
        ? 'The invoice is open again and the cancelled order comes back, so the customer can pay it.'
        : 'The invoice is open again and the paid date is cleared. An existing server is not touched, but an overdue unpaid renewal is suspended and later deleted by the scheduler.';
}

function InvoiceStatusModal({ invoice, onClose, onDone }: { invoice: Invoice; onClose: () => void; onDone: () => void }) {
    const [to, setTo] = useState<InvoiceStatus | null>(null);
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);
    const save = async () => {
        if (!to) return;
        setBusy(true);
        try {
            await setInvoiceStatus(invoice.id, to, note.trim());
            toast.success(`${invoice.number} is now ${to}.`);
            onDone();
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setBusy(false);
        }
    };

    return (
        <Modal
            title={`Change status of ${invoice.number}`}
            text={<>{invoice.user ? `${invoice.user.username} · ` : ''}{money(invoice.total, invoice.currency)} · currently <StatusTag status={invoice.status} /></>}
            onClose={onClose}
            busy={busy}
            footer={
                <>
                    <Btn onClick={onClose} disabled={busy}>Cancel</Btn>
                    <Btn primary icon={'check'} busy={busy} disabled={!to} onClick={() => void save()}>Save status</Btn>
                </>
            }
        >
            <div className={'nx-bm-stpick'} role={'radiogroup'}>
                {STATUS_CHOICES.map((c) => {
                    const current = c.id === invoice.status;
                    const blocked = c.id === 'refunded' && invoice.status !== 'paid';

                    return (
                        <button
                            key={c.id}
                            type={'button'}
                            role={'radio'}
                            aria-checked={to === c.id}
                            disabled={current || blocked}
                            className={`nx-bm-stopt ${c.tone}` + (to === c.id ? ' is-on' : '')}
                            onClick={() => setTo(c.id)}
                            title={current ? 'Current status' : blocked ? 'Only paid invoices can be refunded' : undefined}
                        >
                            <Fa icon={c.icon} />
                            <b>{c.label}</b>
                            {current && <small>current</small>}
                        </button>
                    );
                })}
            </div>
            {to && <p className={'nx-bm-stinfo'}><Fa icon={'circle-info'} /> {statusEffect(invoice, to)}</p>}
            <label className={'nx-bm-stnote'}>
                <span>Note (optional)</span>
                <input className={'esp-input'} value={note} maxLength={200} placeholder={'e.g. Paid by bank transfer'} onChange={(e) => setNote(e.target.value)} />
            </label>
        </Modal>
    );
}

function InvoicesTab() {
    const queryClient = useQueryClient();
    const [status, setStatus] = useState('all');
    const [q, setQ] = useState('');
    const [query, setQuery] = useState('');
    const [page, setPage] = useState(1);
    useEffect(() => {
        const t = setTimeout(() => { setQuery(q); setPage(1); }, 300);
        return () => clearTimeout(t);
    }, [q]);
    const list = useQuery({ queryKey: ['nexora', 'bm', 'admin-invoices', status, query, page], queryFn: () => getAdminInvoices(status, query, page), placeholderData: keepPreviousData });

    const [editing, setEditing] = useState<Invoice | null>(null);

    const run = async (i: Invoice, action: 'paid' | 'cancel' | 'refunded') => {
        const titles = { paid: `Mark ${i.number} as paid?`, cancel: `Cancel ${i.number}?`, refunded: `Mark ${i.number} as refunded?` };
        const texts = {
            paid: 'Use this for payments you received another way. A new order creates its server, a renewal moves the due date.',
            cancel: 'The invoice is cancelled. A cancelled first invoice also cancels its order.',
            refunded: 'Only marks the invoice. Refund the money in Stripe / PayPal yourself.',
        };
        const note = await askText({ title: titles[action], text: texts[action], label: 'Note (optional)', optional: true, confirm: 'Confirm', tone: action === 'paid' ? 'default' : 'warn' });
        if (note === null) return;
        try {
            await invoiceAction(i.id, action, note);
            toast.success('Done.');
            queryClient.invalidateQueries({ queryKey: ['nexora', 'bm'] });
        } catch (e) {
            toast.error(errorText(e));
        }
    };

    const filters: [string, string][] = [['all', 'All'], ['unpaid', 'Unpaid'], ['paid', 'Paid'], ['cancelled', 'Cancelled'], ['refunded', 'Refunded']];
    return (
        <Card>
            <div className={'esp-bar'}>
                <div className={'nx-tabs'} role={'tablist'}>
                    {filters.map(([id, label]) => (
                        <button key={id} type={'button'} data-active={status === id} onClick={() => { setStatus(id); setPage(1); }}>{label}</button>
                    ))}
                </div>
                <Search value={q} onChange={setQ} placeholder={'INV-000012, user, e-mail, payment id'} />
            </div>
            {list.error ? (
                <Empty icon={'triangle-exclamation'} title={'Could not load'} text={errorText(list.error)} />
            ) : !list.data ? (
                <Skeleton rows={4} />
            ) : list.data.invoices.length === 0 ? (
                <Empty icon={'file-invoice'} title={'No invoices'} />
            ) : (
                <div className={'nx-bm-table'}>
                    <div className={'esp-th nx-bm-ainv-row'}>
                        <span className={'is-main'}>Invoice</span>
                        <span>User</span>
                        <span>Date</span>
                        <span>Total</span>
                        <span>Status</span>
                        <span />
                    </div>
                    {list.data.invoices.map((i) => (
                        <div key={i.id} className={'esp-tr nx-bm-ainv-row'}>
                            <span className={'nx-bm-inv-name'}>
                                <b>{i.number} <small className={'esp-tag'}>{i.type === 'new' ? 'Order' : i.type === 'topup' ? 'Top-up' : 'Renewal'}</small>{i.test && <em className={'nx-pay-test'}>TEST</em>}</b>
                                <small>{i.description}</small>
                                {i.gateway_ref && <small className={'nx-bm-ref'} title={i.gateway_ref}>{i.gateway}: {i.gateway_ref}</small>}
                            </span>
                            <span className={'nx-bm-user'}>{i.user ? <><b>{i.user.username}</b><small>{i.user.email}</small></> : '—'}</span>
                            <span>{dateText(i.created_at)}{i.paid_at && <small> paid {dateText(i.paid_at)}</small>}</span>
                            <span className={'nx-bm-amount'}>{money(i.total, i.currency)}{i.discount > 0 && <small> −{money(i.discount, i.currency)}</small>}</span>
                            <span><StatusTag status={i.status} /></span>
                            <Kebab items={[
                                { label: 'Change status…', icon: 'pen-to-square', onClick: () => setEditing(i) },
                                { label: 'Mark as paid', icon: 'circle-check', hidden: i.status !== 'unpaid', onClick: () => void run(i, 'paid') },
                                { label: 'Cancel', icon: 'circle-xmark', hidden: i.status !== 'unpaid', onClick: () => void run(i, 'cancel') },
                                { label: 'Mark as refunded', icon: 'rotate-left', hidden: i.status !== 'paid', danger: true, onClick: () => void run(i, 'refunded') },
                            ]} />
                        </div>
                    ))}
                </div>
            )}
            {list.data && <Pager page={page} pages={list.data.pages} onPage={setPage} />}
            {editing && (
                <InvoiceStatusModal
                    invoice={editing}
                    onClose={() => setEditing(null)}
                    onDone={() => { setEditing(null); queryClient.invalidateQueries({ queryKey: ['nexora', 'bm'] }); }}
                />
            )}
        </Card>
    );
}

/* ------------------------------------------------------------------ settings */

/* ------------------------------------------------------------------ referrals (1.68.0) */

function ReferralsTab({ go }: { go: (t: Tab) => void }) {
    const q = useQuery({ queryKey: ['nexora', 'bm', 'admin-referrals'], queryFn: getAdminReferrals });
    const [busy, setBusy] = useState<number | null>(null);
    if (q.error) return <Card><Empty icon={'triangle-exclamation'} title={'Could not load the referrals'} text={errorText(q.error)} /></Card>;
    if (!q.data) return <Card><Skeleton rows={5} /></Card>;
    const d = q.data;
    const cancel = async (id: number) => {
        if (!(await askConfirm({ title: 'Cancel this reward?', text: 'When it is already on the customer\'s balance, it is taken off again (never below zero).', tone: 'warn', icon: 'ban', confirm: 'Cancel reward' }))) return;
        setBusy(id);
        try {
            await cancelReferralReward(id);
            toast.success('Reward cancelled.');
            void q.refetch();
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setBusy(null);
        }
    };
    return (
        <>
            {!d.enabled && (
                <p className={'nx-bm-alert'}><Fa icon={'circle-info'} /> Referrals are off. Turn them on in <button type={'button'} className={'nx-bm-ref-go'} onClick={() => go('settings')}>Payments & Settings → Referrals</button>.</p>
            )}
            <div className={'nx-bm-ref-kpis'}>
                {[['arrow-pointer', 'Link clicks', String(d.totals.clicks)], ['user-plus', 'Sign-ups', String(d.totals.signups)], ['wallet', 'Paid out', money(d.totals.paid, d.currency)], ['hourglass-half', 'Waiting', money(d.totals.pending, d.currency)]].map(([icon, label, value]) => (
                    <div key={label} className={'nx-bm-ref-kpi'}><small><Fa icon={icon} /> {label}</small><b>{value}</b></div>
                ))}
            </div>
            <Card>
                <Bar title={'Top referrers'} sub={'Customers with the most sign-ups through their link.'} />
                {d.top.length === 0 ? (
                    <Empty icon={'user-plus'} title={'No referrals yet'} text={'Sign-ups through referral links show up here.'} />
                ) : (
                    <div className={'nx-bm-pad'}>
                        <table className={'nx-bm-itable'}>
                            <thead><tr><th>Customer</th><th>Code</th><th>Sign-ups</th><th>Earned</th></tr></thead>
                            <tbody>
                                {d.top.map((t) => (
                                    <tr key={t.id}><td><b>{t.username}</b><br /><small>{t.email}</small></td><td><code>{t.code}</code></td><td>{t.signups}</td><td>{money(t.earned, d.currency)}</td></tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </Card>
            <Card>
                <Bar title={'Rewards'} sub={'One per paid invoice of a referred customer. Waiting rewards go onto the balance after the waiting time.'} />
                {d.rewards.length === 0 ? (
                    <Empty icon={'coins'} title={'No rewards yet'} text={'They appear when a referred customer pays.'} />
                ) : (
                    <div className={'nx-bm-pad'}>
                        <table className={'nx-bm-itable'}>
                            <thead><tr><th>Referrer</th><th>Customer</th><th>Invoice</th><th>Amount</th><th>Status</th><th /></tr></thead>
                            <tbody>
                                {d.rewards.map((r) => (
                                    <tr key={r.id}>
                                        <td>{r.referrer}</td>
                                        <td>{r.customer}</td>
                                        <td>{r.invoice}</td>
                                        <td>{money(r.amount, d.currency)}</td>
                                        <td><span className={'nx-bm-ref-tag is-' + r.status}>{r.status === 'pending' ? `Waiting until ${dateText(r.available_at)}` : r.status === 'available' ? 'Paid out' : 'Cancelled'}</span></td>
                                        <td>{r.status !== 'cancelled' && <Btn icon={'ban'} busy={busy === r.id} onClick={() => void cancel(r.id)}>Cancel</Btn>}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </Card>
        </>
    );
}

/**
 * 1.8.24: which Stripe methods the customer gets (automatic from the Stripe Dashboard, or picked), the name at
 * checkout, the form layout, and the Apple Pay / Google Pay domain registration.
 */
function StripeMethods({ v, set, catalog, dashboard }: { v: Record<string, string>; set: (k: string, val: string) => void; catalog: Record<string, string>; dashboard: string[] | null | undefined }) {
    const [domain, setDomain] = useState<{ domain: string; apple_pay: string; google_pay: string; link: string; paypal: string } | null>(null);
    const [registering, setRegistering] = useState(false);
    const custom = v.bm_stripe_methods === 'custom';
    const picked = (v.bm_stripe_method_list || 'card,link').split(',').map((x) => x.trim()).filter((x) => x in catalog);
    const flip = (m: string) => {
        const next = picked.includes(m) ? picked.filter((x) => x !== m) : [...picked, m];
        set('bm_stripe_method_list', (next.length ? next : ['card']).join(','));
    };
    const register = async () => {
        setRegistering(true);
        try {
            setDomain(await registerStripeDomain());
            toast.success('Domain registered at Stripe.');
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setRegistering(false);
        }
    };

    return (
        <>
            <Field label={'Payment methods'} hint={custom ? 'Each picked method must also be switched on in Stripe → Settings → Payment methods, and fit your currency.' : 'Stripe shows every method that is on in your Stripe Dashboard and fits the currency and the customer\'s country.'}>
                <div className={'nx-bm-methods'} role={'radiogroup'}>
                    <button type={'button'} role={'radio'} aria-checked={!custom} className={'nx-bm-method'} aria-pressed={!custom} onClick={() => set('bm_stripe_methods', 'auto')}>
                        <Fa icon={'wand-magic-sparkles'} /> Automatic (Stripe Dashboard)
                    </button>
                    <button type={'button'} role={'radio'} aria-checked={custom} className={'nx-bm-method'} aria-pressed={custom} onClick={() => set('bm_stripe_methods', 'custom')}>
                        <Fa icon={'list-check'} /> Pick the methods
                    </button>
                </div>
            </Field>
            {custom ? (
                <div className={'nx-bm-methods'}>
                    {Object.entries(catalog).map(([k, label]) => (
                        <button key={k} type={'button'} className={'nx-bm-method'} aria-pressed={picked.includes(k)} onClick={() => flip(k)}>
                            <Fa icon={picked.includes(k) ? 'check' : 'plus'} /> {label}
                        </button>
                    ))}
                </div>
            ) : dashboard && dashboard.length > 0 ? (
                <Field label={'On in your Stripe Dashboard'} hint={'Read from Stripe (updated every hour). Change them in Stripe → Settings → Payment methods.'}>
                    <ul className={'nx-bm-detected'}>
                        {dashboard.map((m) => (
                            <li key={m}>
                                <Fa icon={'check'} /> {catalog[m] ?? m}
                            </li>
                        ))}
                    </ul>
                </Field>
            ) : null}
            <div className={'esp-grid2'}>
                <Field label={'Name at checkout'} aside={'optional'}>
                    <Text value={v.bm_stripe_label ?? ''} maxLength={60} onChange={(x) => set('bm_stripe_label', x)} placeholder={custom && picked.length === 1 && picked[0] === 'card' ? 'Credit / debit card' : 'Card & more payment methods'} />
                </Field>
                <Field label={'Payment form'}>
                    <select value={v.bm_stripe_layout || 'tabs'} onChange={(e) => set('bm_stripe_layout', e.target.value)}>
                        <option value={'tabs'}>Tabs – methods side by side</option>
                        <option value={'accordion'}>List – one method per row</option>
                    </select>
                </Field>
            </div>
            <Field label={'Apple Pay & Google Pay'} hint={'Apple Pay only shows on a domain registered at Stripe. Save the keys first, then register the panel domain once.'}>
                <div className={'nx-bm-domain'}>
                    <div>
                        <Btn icon={'apple-whole'} busy={registering} onClick={() => void register()}>
                            Register this domain at Stripe
                        </Btn>
                    </div>
                    {domain && (
                        <div className={'nx-bm-domain-states'}>
                            <span data-ok>
                                <Fa icon={'globe'} /> {domain.domain}
                            </span>
                            {(['apple_pay', 'google_pay', 'link', 'paypal'] as const).map((k) => (
                                <span key={k} data-ok={domain[k] === 'active' || undefined}>
                                    <Fa icon={domain[k] === 'active' ? 'circle-check' : 'circle-exclamation'} /> {k === 'apple_pay' ? 'Apple Pay' : k === 'google_pay' ? 'Google Pay' : k === 'link' ? 'Link' : 'PayPal'}: {domain[k]}
                                </span>
                            ))}
                        </div>
                    )}
                </div>
            </Field>
        </>
    );
}

function SettingsTab({ data, reload }: { data: AdminData; reload: () => void }) {
    const s = useQuery({ queryKey: ['nexora', 'bm', 'admin-settings'], queryFn: getSettings });
    const [v, setV] = useState<Record<string, string> | null>(null);
    const [busy, setBusy] = useState(false);
    const [testing, setTesting] = useState(false);
    const [results, setResults] = useState<Record<string, string> | null>(null);
    useEffect(() => {
        if (s.data && !v) setV(s.data.values);
    }, [s.data, v]);

    if (s.error) return <Card><Empty icon={'triangle-exclamation'} title={'Could not load the settings'} text={errorText(s.error)} /></Card>;
    if (!v || !s.data) return <Card><Skeleton rows={6} /></Card>;

    const set = (k: string, val: string) => setV({ ...v, [k]: val });
    const on = (k: string) => v[k] === '1';
    const tog = (k: string) => (x: boolean) => set(k, x ? '1' : '0');
    const copy = (text: string) => {
        void navigator.clipboard?.writeText(text).then(() => toast.success('Copied.'));
    };

    const save = async () => {
        setBusy(true);
        try {
            await saveSettings(v);
            toast.success('Settings saved.');
            reload();
            void s.refetch().then((r) => r.data && setV(r.data.values));
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setBusy(false);
        }
    };
    const test = async () => {
        setTesting(true);
        try {
            await saveSettings(v);
            const r = await testSettings();
            setResults(r.results);
            reload();
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setTesting(false);
        }
    };
    const secret = (k: string, label: string, placeholder: string, hint?: string) => (
        <Field label={label} hint={hint} aside={v[k] === '********' ? 'saved' : undefined}>
            <input className={'esp-input'} type={'password'} autoComplete={'new-password'} value={v[k] ?? ''} placeholder={placeholder}
                onFocus={(e) => v[k] === '********' && e.currentTarget.select()} onChange={(e) => set(k, e.target.value)} />
        </Field>
    );
    const result = (k: string) => results?.[k] && (
        <p className={'nx-bm-alert ' + (results[k] === 'ok' ? 'is-ok' : 'is-bad')}>
            <Fa icon={results[k] === 'ok' ? 'circle-check' : 'triangle-exclamation'} /> {results[k] === 'ok' ? 'Connected.' : results[k]}
        </p>
    );

    return (
        <div className={'nx-bm-settings'}>
            <Card>
                <Bar title={'General'} />
                <div className={'nx-bm-pad'}>
                    <Switch label={'Billing Module enabled'} hint={'Shows Billing in the sidebar for every user.'} on={on('bm_enabled')} onChange={tog('bm_enabled')} />
                    <div className={'esp-grid2'}>
                        <Field label={'Currency'} hint={'PayPal does not accept RSD, BAM and MKD.'}>
                            <select value={v.bm_currency} onChange={(e) => set('bm_currency', e.target.value)}>
                                {data.currencies.map((c) => <option key={c} value={c}>{c}</option>)}
                            </select>
                        </Field>
                        <Field label={'Sidebar title'}><Text value={v.bm_title ?? ''} maxLength={40} onChange={(x) => set('bm_title', x)} placeholder={'Billing'} /></Field>
                    </div>
                    <Field label={'Games page text'}><Text value={v.bm_intro ?? ''} maxLength={300} onChange={(x) => set('bm_intro', x)} /></Field>
                    <Field label={'Terms of service link'} aside={'optional'}><Text value={v.bm_terms_url ?? ''} onChange={(x) => set('bm_terms_url', x)} placeholder={'https://example.com/terms'} /></Field>
                    <Field label={'Company details on invoices'} aside={'optional'}>
                        <textarea value={v.bm_company ?? ''} onChange={(e) => set('bm_company', e.target.value)} placeholder={'Company Ltd.\nStreet 1, City\nVAT: …'} />
                    </Field>
                    <Switch label={'Order button on the dashboard'} on={on('bm_dashboard_button')} onChange={tog('bm_dashboard_button')} />
                </div>
            </Card>

            <Card>
                <Bar title={<><Fa icon={'image'} /> Checkout logos</>} sub={'The logo next to each payment method at checkout. Stripe and PayPal come with the theme; for Paddle and Tebex upload the official logo from their brand kit.'} />
                <div className={'nx-bm-pad'}>
                    <div className={'esp-grid2'}>
                        <ImageField label={'Stripe'} value={v.bm_logo_stripe ?? ''} onChange={(x) => set('bm_logo_stripe', x)} hint={'Empty: the Stripe logo of the theme.'} />
                        <ImageField label={'PayPal'} value={v.bm_logo_paypal ?? ''} onChange={(x) => set('bm_logo_paypal', x)} hint={'Empty: the PayPal logo of the theme.'} />
                        <ImageField label={'Paddle'} value={v.bm_logo_paddle ?? ''} onChange={(x) => set('bm_logo_paddle', x)} hint={'PNG or WebP on a transparent background. Empty: the name as text.'} />
                        <ImageField label={'Tebex'} value={v.bm_logo_tebex ?? ''} onChange={(x) => set('bm_logo_tebex', x)} hint={'PNG or WebP on a transparent background. Empty: the name as text.'} />
                    </div>
                </div>
            </Card>

            <Card>
                <Bar title={<><Fa icon={'credit-card'} /> Stripe</>} sub={'Cards, Apple Pay, Google Pay, Link, PayPal, Klarna, iDEAL, Bancontact, BLIK, EPS… The customer pays right in the panel.'}>
                    <Toggle on={on('bm_stripe_enabled')} onChange={tog('bm_stripe_enabled')} label={'Stripe'} />
                </Bar>
                {on('bm_stripe_enabled') && (
                    <div className={'nx-bm-pad'}>
                        {secret('bm_stripe_client_secret', 'Secret key (live)', 'sk_live_…', 'Stripe Dashboard → Developers → API keys.')}
                        <Field label={'Publishable key (live)'} aside={'recommended'} hint={'pk_live_… from the same page. With it the customer pays with the secure Stripe payment form inside the panel. Without it they are sent to the Stripe page.'}>
                            <Text value={v.bm_stripe_publishable_key ?? ''} onChange={(x) => set('bm_stripe_publishable_key', x.trim())} placeholder={'pk_live_…'} />
                        </Field>
                        <StripeMethods v={v} set={set} catalog={s.data.stripe_methods ?? {}} dashboard={s.data.stripe_dashboard} />
                        <Switch label={'Test mode'} hint={'Uses your test keys: no real money moves. Pay with card 4242 4242 4242 4242, any future date, any CVC. Test payments are marked TEST and are not revenue. Turn off to accept real payments.'} on={on('bm_stripe_test')} onChange={tog('bm_stripe_test')} />
                        {on('bm_stripe_test') && (
                            <>
                                {secret('bm_stripe_test_client_secret', 'Secret key (test)', 'sk_test_…', 'Stripe with Test mode switched on → Developers → API keys.')}
                                <Field label={'Publishable key (test)'} hint={'pk_test_… for the payment form in the panel.'}>
                                    <Text value={v.bm_stripe_test_publishable_key ?? ''} onChange={(x) => set('bm_stripe_test_publishable_key', x.trim())} placeholder={'pk_test_…'} />
                                </Field>
                                {secret('bm_stripe_test_webhook_client_secret', 'Webhook signing secret (test)', 'whsec_…', 'Optional: whsec_… of a webhook created in Stripe test mode with the URL below.')}
                            </>
                        )}
                        <Field label={'Webhook URL'} hint={'Developers → Webhooks → Add endpoint with the events "payment_intent.succeeded", "checkout.session.completed" and "checkout.session.async_payment_succeeded". Needed for methods that confirm later (SEPA, Klarna, bank redirects).'}>
                            <div className={'nx-bm-coupon'}>
                                <input className={'esp-input'} readOnly value={s.data.webhooks.stripe} />
                                <Btn icon={'copy'} onClick={() => copy(s.data!.webhooks.stripe)} />
                            </div>
                        </Field>
                        {secret('bm_stripe_webhook_client_secret', 'Webhook signing secret (live)', 'whsec_…', 'Recommended: confirms payments even when the user closes the page right after paying.')}
                        {result('stripe')}
                    </div>
                )}
            </Card>

            <Card>
                <Bar title={<><BrandIcon name={'paypal'} /> PayPal</>} sub={'Pay with a PayPal account (and cards through PayPal).'}>
                    <Toggle on={on('bm_paypal_enabled')} onChange={tog('bm_paypal_enabled')} label={'PayPal'} />
                </Bar>
                {on('bm_paypal_enabled') && (
                    <div className={'nx-bm-pad'}>
                        <div className={'nx-segment nx-bm-seg'}>
                            <button type={'button'} data-active={v.bm_paypal_mode !== 'api'} onClick={() => set('bm_paypal_mode', 'email')}>E-mail address</button>
                            <button type={'button'} data-active={v.bm_paypal_mode === 'api'} onClick={() => set('bm_paypal_mode', 'api')}>REST API (recommended)</button>
                        </div>
                        {v.bm_paypal_mode === 'api' ? (
                            <>
                                <Field label={'Client ID'} hint={'developer.paypal.com → Apps & Credentials → your app.'}>
                                    <Text value={v.bm_paypal_client_id ?? ''} onChange={(x) => set('bm_paypal_client_id', x.trim())} />
                                </Field>
                                {secret('bm_paypal_client_secret', 'Secret', 'Secret key 1')}
                                <p className={'esp-field-hint'}>The money goes to the PayPal account that owns the app. Payments are confirmed when the user comes back from PayPal.</p>
                            </>
                        ) : (
                            <>
                                <Field label={'PayPal e-mail (where the money goes)'}>
                                    <Text type={'email'} value={v.bm_paypal_email ?? ''} onChange={(x) => set('bm_paypal_email', x.trim())} placeholder={'payments@example.com'} />
                                </Field>
                                <Field label={'IPN URL'} hint={'PayPal → Account Settings → Notifications → Instant payment notifications: turn on with this URL.'}>
                                    <div className={'nx-bm-coupon'}>
                                        <input className={'esp-input'} readOnly value={s.data.webhooks.paypal} />
                                        <Btn icon={'copy'} onClick={() => copy(s.data!.webhooks.paypal)} />
                                    </div>
                                </Field>
                            </>
                        )}
                        <Switch label={'Sandbox (testing)'} hint={'Use sandbox accounts and keys. Turn off for real payments.'} on={on('bm_paypal_sandbox')} onChange={tog('bm_paypal_sandbox')} />
                        {result('paypal')}
                    </div>
                )}
            </Card>

            <Card>
                <Bar title={<><Fa icon={'wallet'} /> Paddle</>} sub={'Merchant of record: cards, PayPal, Apple Pay, Google Pay. Paddle handles the sales tax.'}>
                    <Toggle on={on('bm_paddle_enabled')} onChange={tog('bm_paddle_enabled')} label={'Paddle'} />
                </Bar>
                {on('bm_paddle_enabled') && (
                    <div className={'nx-bm-pad'}>
                        {secret('bm_paddle_client_secret', 'API key', 'pdl_live_apikey_…', 'Developer Tools → Authentication → API keys (Transactions: read and write).')}
                        <Field label={'Client-side token'} hint={'Developer Tools → Authentication → Client-side tokens (live_… or test_…).'}>
                            <Text value={v.bm_paddle_token ?? ''} onChange={(x) => set('bm_paddle_token', x.trim())} placeholder={'live_…'} />
                        </Field>
                        {s.data.webhooks.paddle_checkout && (
                            <Field label={'Default payment link'} hint={'Paddle → Checkout → Checkout settings → Default payment link. Also approve your domain in Paddle (Checkout → Website approval).'}>
                                <div className={'nx-bm-coupon'}>
                                    <input className={'esp-input'} readOnly value={s.data.webhooks.paddle_checkout} />
                                    <Btn icon={'copy'} onClick={() => copy(s.data!.webhooks.paddle_checkout!)} />
                                </div>
                            </Field>
                        )}
                        {s.data.webhooks.paddle && (
                            <Field label={'Webhook URL'} hint={'Developer Tools → Notifications → New destination, event "transaction.completed".'}>
                                <div className={'nx-bm-coupon'}>
                                    <input className={'esp-input'} readOnly value={s.data.webhooks.paddle} />
                                    <Btn icon={'copy'} onClick={() => copy(s.data!.webhooks.paddle!)} />
                                </div>
                            </Field>
                        )}
                        {secret('bm_paddle_webhook_client_secret', 'Webhook secret key', 'pdl_ntfset_…', 'Recommended: confirms payments even when the user closes the page right after paying.')}
                        <Switch label={'Sandbox (testing)'} hint={'Keys from sandbox-vendors.paddle.com. Turn off for real payments.'} on={on('bm_paddle_sandbox')} onChange={tog('bm_paddle_sandbox')} />
                        {result('paddle')}
                    </div>
                )}
            </Card>

            <Card>
                <Bar title={<><TebexLogo mark className={'nx-pay-tebex-mark'} /> Tebex</>} sub={'Headless API. Merchant of record: cards, PayPal, Paysafecard and local methods. Tebex handles the sales tax.'}>
                    <Toggle on={on('bm_tebex_enabled')} onChange={tog('bm_tebex_enabled')} label={'Tebex'} />
                </Bar>
                {on('bm_tebex_enabled') && (
                    <div className={'nx-bm-pad'}>
                        <Field label={'Public token'} hint={'Tebex creator panel → Integrations → API Keys → Public Token.'}>
                            <Text value={v.bm_tebex_public_token ?? ''} onChange={(x) => set('bm_tebex_public_token', x.trim())} placeholder={'t66x-7cd928b1e9…'} />
                        </Field>
                        {secret('bm_tebex_private_client_secret', 'Private key', 'Private key', 'Same page → Private Key. It stays on the server, customers never see it.')}
                        <Field label={'Dynamic category ID'} hint={'Packages → Create Category → type "Dynamic". Every invoice is added to it with its exact amount. The webstore currency must be ' + (v.bm_currency || 'EUR') + '.'}>
                            <Text value={v.bm_tebex_category ?? ''} onChange={(x) => set('bm_tebex_category', x.replace(/\D/g, ''))} placeholder={'1234567'} />
                        </Field>
                        {s.data.webhooks.tebex && (
                            <Field label={'Webhook URL'} hint={'Developers → Webhooks → Endpoints → Add endpoint, event "payment.completed", then press Validate.'}>
                                <div className={'nx-bm-coupon'}>
                                    <input className={'esp-input'} readOnly value={s.data.webhooks.tebex} />
                                    <Btn icon={'copy'} onClick={() => copy(s.data!.webhooks.tebex!)} />
                                </div>
                            </Field>
                        )}
                        {secret('bm_tebex_webhook_client_secret', 'Webhook secret', 'Webhook secret', 'Recommended: confirms payments even when the user closes the page right after paying.')}
                        {result('tebex')}
                    </div>
                )}
            </Card>

            <Card>
                <Bar title={<><Fa icon={'flask'} /> Demo checkout</>} sub={'A look-alike card window so visitors can see how paying looks. Nothing is charged or saved.'} />
                <div className={'nx-bm-pad'}>
                    <Switch label={'Show the demo checkout'} hint={'Only while no real payment method is set up. It disappears by itself as soon as Stripe, PayPal, Paddle or Tebex works.'} on={v.bm_demo_payment !== '0'} onChange={tog('bm_demo_payment')} />
                </div>
            </Card>

            <Card>
                <Bar title={'Renewals & unpaid servers'} sub={'Needs the panel cron (php artisan schedule:run every minute).'} />
                <div className={'nx-bm-pad nx-bm-grid4'}>
                    <NumberField label={'Renewal invoice'} unit={'days before'} value={Number(v.bm_invoice_days)} min={1} onChange={(x) => set('bm_invoice_days', String(Math.min(30, x)))} />
                    <NumberField label={'Suspend after'} unit={'days overdue'} value={Number(v.bm_grace_days)} onChange={(x) => set('bm_grace_days', String(Math.min(30, x)))} />
                    <NumberField label={'Delete after'} unit={'days suspended'} value={Number(v.bm_terminate_days)} min={1} onChange={(x) => set('bm_terminate_days', String(Math.min(90, x)))} />
                    <NumberField label={'Cancel unpaid orders'} unit={'hours'} value={Number(v.bm_unpaid_hours)} min={1} onChange={(x) => set('bm_unpaid_hours', String(Math.min(720, x)))} />
                    <NumberField label={'Services per user'} value={Number(v.bm_max_services)} onChange={(x) => set('bm_max_services', String(Math.min(100, x)))} hint={'0 = unlimited'} />
                </div>
            </Card>

            <Card>
                <Bar title={<><Fa icon={'address-card'} /> Customer details</>} sub={'Country and billing address of your customers. Printed on invoices; customers change it in Client Area → Billing details.'} />
                <div className={'nx-bm-pad'}>
                    <div className={'nx-bm-grid4'}>
                        <Field label={'Sign up form asks for the address'}>
                            <select value={v.register_address || 'off'} onChange={(e) => set('register_address', e.target.value)}>
                                <option value={'off'}>Not asked</option>
                                <option value={'optional'}>Optional</option>
                                <option value={'required'}>Required</option>
                            </select>
                        </Field>
                    </div>
                    <Switch label={'Company and VAT ID fields'} hint={'Two optional fields for business customers, on the sign up form and in Billing details.'} on={v.register_company === '1'} onChange={(x) => set('register_company', x ? '1' : '0')} />
                    <Switch label={'Billing address before ordering'} hint={'Customers without a complete address are asked for it in the checkout. The order then continues by itself.'} on={v.bm_require_address === '1'} onChange={(x) => set('bm_require_address', x ? '1' : '0')} />
                </div>
            </Card>

            <Card>
                <Bar title={'Account balance'} sub={'Customers add balance on Billing → Dashboard. It is paid with the payment methods above.'}>
                    <Toggle on={v.bm_topup !== '0'} onChange={tog('bm_topup')} label={'Account balance'} />
                </Bar>
                {v.bm_topup !== '0' && (
                    <div className={'nx-bm-pad nx-bm-grid4'}>
                        <NumberField label={'Smallest top-up'} unit={v.bm_currency || 'EUR'} value={Number(v.bm_topup_min || 1)} min={1} onChange={(x) => set('bm_topup_min', String(Math.min(1000, x)))} />
                        <NumberField label={'Largest top-up'} unit={v.bm_currency || 'EUR'} value={Number(v.bm_topup_max || 1000)} min={1} onChange={(x) => set('bm_topup_max', String(Math.min(10000, x)))} />
                    </div>
                )}
                <div className={'nx-bm-pad'}>
                    <Switch label={'Pay invoices with the balance'} hint={'Orders and renewals can be paid from the balance (top-ups and referral rewards).'} on={v.bm_balance_pay !== '0'} onChange={tog('bm_balance_pay')} />
                </div>
            </Card>

            <Card>
                <Bar title={'Referrals'} sub={'Every customer gets a link (your-panel/r/name). People who sign up with it are linked to them, their payments give the customer a reward on the balance.'}>
                    <Toggle on={on('bm_ref_enabled')} onChange={tog('bm_ref_enabled')} label={'Referrals'} />
                </Bar>
                {on('bm_ref_enabled') && (
                    <div className={'nx-bm-pad'}>
                        <div className={'nx-bm-grid4'}>
                            <Field label={'Reward'}>
                                <select value={v.bm_ref_type || 'percent'} onChange={(e) => set('bm_ref_type', e.target.value)}>
                                    <option value={'percent'}>Percent of every payment</option>
                                    <option value={'fixed'}>Fixed amount, first order</option>
                                </select>
                            </Field>
                            {(v.bm_ref_type || 'percent') === 'percent' ? (
                                <NumberField label={'Reward'} unit={'%'} value={Number(v.bm_ref_percent || 10)} min={1} onChange={(x) => set('bm_ref_percent', String(Math.min(50, Math.max(1, x))))} />
                            ) : (
                                <NumberField label={'Reward'} unit={v.bm_currency || 'EUR'} value={Number(v.bm_ref_fixed || 2)} onChange={(x) => set('bm_ref_fixed', String(Math.min(100, x)))} />
                            )}
                            <Field label={'Rewards for'}>
                                <select value={v.bm_ref_months || '0'} onChange={(e) => set('bm_ref_months', e.target.value)}>
                                    {[['0', 'As long as they pay'], ['1', 'The first month'], ['3', 'The first 3 months'], ['6', 'The first 6 months'], ['12', 'The first year'], ['24', 'The first 2 years']].map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                                </select>
                            </Field>
                            <NumberField label={'Usable after'} unit={'days'} value={Number(v.bm_ref_hold ?? 7)} onChange={(x) => set('bm_ref_hold', String(Math.min(60, x)))} hint={'Refunds can still cancel it.'} />
                            <NumberField label={'New customer discount'} unit={'%'} value={Number(v.bm_ref_discount ?? 10)} onChange={(x) => set('bm_ref_discount', String(Math.min(90, x)))} hint={'First order. 0 = none.'} />
                            <NumberField label={'Link remembered'} unit={'days'} value={Number(v.bm_ref_cookie || 30)} min={1} onChange={(x) => set('bm_ref_cookie', String(Math.min(365, Math.max(1, x))))} />
                            <Field label={'The link opens'}>
                                <select value={v.bm_ref_landing || 'register'} onChange={(e) => set('bm_ref_landing', e.target.value)}>
                                    <option value={'register'}>Sign up</option>
                                    <option value={'home'}>The website (/home)</option>
                                </select>
                            </Field>
                        </div>
                        <Switch label={'Block self-referrals'} hint={'Accounts from an IP address the referrer uses, or a second account from the same address, are not linked.'} on={v.bm_ref_same_ip !== '0'} onChange={tog('bm_ref_same_ip')} />
                    </div>
                )}
            </Card>

            <Card>
                <Bar title={'E-mails'} sub={'Sent with the panel mail settings (Admin → Settings → Mail).'}>
                    <Toggle on={on('bm_emails')} onChange={tog('bm_emails')} label={'E-mails'} />
                </Bar>
                {on('bm_emails') && (
                    <div className={'nx-bm-pad'}>
                        <Switch label={'New invoice and reminder'} on={on('bm_email_invoice')} onChange={tog('bm_email_invoice')} />
                        <Switch label={'Payment received'} on={on('bm_email_paid')} onChange={tog('bm_email_paid')} />
                        <Switch label={'Server created'} on={on('bm_email_ready')} onChange={tog('bm_email_ready')} />
                        <Switch label={'Server suspended'} on={on('bm_email_suspended')} onChange={tog('bm_email_suspended')} />
                        <Switch label={'Server deleted'} on={on('bm_email_terminated')} onChange={tog('bm_email_terminated')} />
                    </div>
                )}
            </Card>

            <div className={'nx-bm-savebar'}>
                <Btn icon={'plug-circle-check'} busy={testing} onClick={() => void test()} disabled={!on('bm_stripe_enabled') && !on('bm_paypal_enabled') && !on('bm_paddle_enabled') && !on('bm_tebex_enabled')}>Save & test connection</Btn>
                <Btn primary icon={'check'} busy={busy} onClick={() => void save()}>Save settings</Btn>
            </div>
        </div>
    );
}

/* ------------------------------------------------------------------ page */

export default function BillingAdmin() {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const p = params();
    const tab = (TABS.some(([t]) => t === p.get('tab')) ? p.get('tab') : 'overview') as Tab;
    const go = (t: Tab) => navigate({ to: '/', search: { billing: 'admin', tab: t } as never });
    const { data, error, refetch } = useAdmin();
    const reload = () => queryClient.invalidateQueries({ queryKey: ['nexora', 'bm'] });

    useEffect(() => {
        document.title = 'Billing Module';
    }, []);

    let body: ReactNode;
    if (error) {
        body = (
            <Card>
                <Empty icon={'triangle-exclamation'} title={'Could not load the Billing Module'} text={errorText(error)}>
                    <Btn onClick={() => void refetch()}>Retry</Btn>
                </Empty>
            </Card>
        );
    } else if (!data) {
        body = <Card><Skeleton rows={5} /></Card>;
    } else if (tab === 'categories') body = <CategoriesTab data={data} reload={reload} />;
    else if (tab === 'plans') body = <PlansTab data={data} reload={reload} />;
    else if (tab === 'coupons') body = <CouponsTab data={data} reload={reload} />;
    else if (tab === 'services') body = <ServicesTab data={data} />;
    else if (tab === 'invoices') body = <InvoicesTab />;
    else if (tab === 'referrals') body = <ReferralsTab go={go} />;
    else if (tab === 'settings') body = <SettingsTab data={data} reload={reload} />;
    else body = <OverviewTab data={data} go={go} />;

    return (
        <div className={'nx-page nx-free nx-bm nx-bm-admin'}>
            <PageHeader
                icon={'cash-register'}
                eyebrow={'Admin'}
                title={'Billing Module'}
                description={'Games, plans, prices, coupons, orders and payments.'}
                actions={<Btn icon={'arrow-up-right-from-square'} onClick={() => navigate({ to: '/', search: { billing: 'games' } as never })}>View store</Btn>}
            />
            <nav className={'nx-bm-nav is-admin'}>
                {TABS.map(([id, icon, label]) => (
                    <button key={id} type={'button'} data-active={tab === id || undefined} onClick={() => go(id)}>
                        <Fa icon={icon} /> {label}
                        {id === 'services' && data && data.stats.failed > 0 && <em>{data.stats.failed}</em>}
                        {id === 'invoices' && data && data.stats.unpaid > 0 && <em className={'is-warn'}>{data.stats.unpaid}</em>}
                    </button>
                ))}
            </nav>
            {data && !data.enabled && (
                <p className={'nx-bm-alert is-warn'}>
                    <Fa icon={'power-off'} /> The Billing Module is turned off: users do not see it yet. Turn it on in Payments & Settings or the Theme Editor.
                </p>
            )}
            {body}
        </div>
    );
}
