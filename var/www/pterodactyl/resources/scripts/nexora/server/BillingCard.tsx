/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:2e171a89c1
 */
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { request } from '@/nexora/dashboard/api';
import { getNexoraConfig } from '@/nexora/config';

interface Invoice {
    id: string;
    number: string;
    status: string;
    total: number | null;
    currency: string;
    due: string;
    url: string;
}

interface Service {
    provider: string;
    service_id: string;
    plan: string;
    group: string;
    status: string;
    price: number | null;
    currency: string;
    cycle: string;
    next_due: string;
    created: string;
    manage_url: string;
    upgrade_url: string;
    pay_url: string;
    invoices: Invoice[];
    unpaid: number;
}

interface BillingResponse {
    enabled: boolean;
    admin: boolean;
    provider: string;
    name: string;
    connected: boolean;
    reason?: 'setup' | 'not_linked' | 'not_found' | 'error' | 'mismatch';
    message?: string;
    external_id?: string;
    linked_by?: 'admin' | 'external_id';
    service?: Service;
}

const STATUS: Record<string, { label: string; tone: string; icon: string }> = {
    active: { label: 'Active', tone: 'ok', icon: 'circle-check' },
    pending: { label: 'Pending', tone: 'warn', icon: 'hourglass-half' },
    suspended: { label: 'Suspended', tone: 'bad', icon: 'circle-pause' },
    cancelled: { label: 'Cancelled', tone: 'off', icon: 'ban' },
    terminated: { label: 'Terminated', tone: 'off', icon: 'circle-xmark' },
    unpaid: { label: 'Unpaid', tone: 'warn', icon: 'file-invoice-dollar' },
    overdue: { label: 'Overdue', tone: 'bad', icon: 'triangle-exclamation' },
    paid: { label: 'Paid', tone: 'ok', icon: 'circle-check' },
};

function money(value: number | null, currency: string): string {
    if (value === null || !Number.isFinite(value)) return '';
    try {
        return new Intl.NumberFormat(undefined, { style: 'currency', currency: currency || 'EUR', maximumFractionDigits: 2 }).format(value);
    } catch {
        return `${value.toFixed(2)} ${currency}`.trim();
    }
}

/** Links of the Billing Module are pages of the panel: open them in the same tab. */
const linkProps = (url: string) => (url.startsWith('/') ? {} : { target: '_blank', rel: 'noopener noreferrer' });

function parseDate(s: string): Date | null {
    if (!s) return null;
    const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T00:00:00` : s);
    return Number.isNaN(d.getTime()) ? null : d;
}

function daysUntil(d: Date): number {
    const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    return Math.round((start(d) - start(new Date())) / 86_400_000);
}

const fmtDate = (d: Date) => d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

function AdminLink({ id, current, external, onDone }: { id: string; current: string; external: string; onDone: () => void }) {
    const [value, setValue] = useState(current);
    const [busy, setBusy] = useState(false);
    const save = (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        request('POST', `/nexora/api/servers/${encodeURIComponent(id)}/billing/link`, { service: value.trim() })
            .then(() => {
                toast.success(value.trim() ? 'Server linked to billing.' : 'Manual link removed.');
                onDone();
            })
            .catch((err: Error) => toast.error(err.message))
            .finally(() => setBusy(false));
    };
    return (
        <form className={'nx-bill-admin'} onSubmit={save}>
            <span className={'nx-bill-admin-tag'}>
                <Fa icon={'shield-halved'} /> Admin
            </span>
            <label>
                <span>Service ID</span>
                <input value={value} onChange={(e) => setValue(e.target.value)} placeholder={external || 'e.g. 1042'} maxLength={64} />
            </label>
            <button type={'submit'} className={'nx-btn nx-btn-sm'} disabled={busy}>
                {busy ? <Fa icon={'circle-notch'} className={'fa-spin'} /> : <Fa icon={'link'} />} Link
            </button>
            <small>External ID of this server: {external ? <code>{external}</code> : 'empty'}. Only admins see this.</small>
        </form>
    );
}

export default function BillingCard({ id }: { id: string }) {
    const module = getNexoraConfig().billingModule;
    // The Billing Module (on the panel itself) uses the same card for the servers bought there.
    const cfg = getNexoraConfig().billing ?? (module ? { upgrade: false, store: '', name: module.title || 'Billing' } : null);
    const queryClient = useQueryClient();
    const key = ['nexora', 'billing', id];
    const { data, isLoading, isError, refetch, isFetching } = useQuery({
        queryKey: key,
        queryFn: () => request<BillingResponse>('GET', `/nexora/api/servers/${encodeURIComponent(id)}/billing`),
        enabled: Boolean(cfg),
        staleTime: 60_000,
        retry: 0,
    });
    const [adminOpen, setAdminOpen] = useState(false);

    if (!cfg || isError) return null;

    const name = data?.name || cfg.name || 'Billing';
    const reload = () => queryClient.invalidateQueries({ queryKey: key });

    if (isLoading || !data) {
        return (
            <section className={'nx-bill is-loading'}>
                <span className={'nx-skel'} style={{ width: '30%' }} />
                <span className={'nx-skel'} style={{ width: '60%', marginTop: 14 }} />
            </section>
        );
    }

    if (!data.connected || !data.service) {
        return (
            <section className={'nx-bill is-empty'}>
                <div className={'nx-bill-empty'}>
                    <span className={'nx-bill-icon is-muted'}>
                        <Fa icon={'link-slash'} />
                    </span>
                    <div>
                        <strong>This server is not connected to billing</strong>
                        <p>
                            {data.reason === 'error' || data.reason === 'setup'
                                ? `Billing information from ${name} is not available right now.`
                                : `No ${name} plan is linked to this server, so there is nothing to renew or upgrade here.`}
                        </p>
                        {data.admin && data.message && (
                            <p className={'nx-bill-adminmsg'}>
                                <Fa icon={'circle-info'} /> {data.message}
                            </p>
                        )}
                    </div>
                    <div className={'nx-bill-actions'}>
                        {cfg.store && (
                            <a className={'nx-btn nx-btn-sm nx-btn-primary'} href={cfg.store} target={'_blank'} rel={'noopener noreferrer'}>
                                <Fa icon={'cart-shopping'} /> View plans
                            </a>
                        )}
                        {data.admin && (
                            <button type={'button'} className={'nx-btn nx-btn-sm'} onClick={() => setAdminOpen((v) => !v)}>
                                <Fa icon={'link'} /> Link service
                            </button>
                        )}
                    </div>
                </div>
                {data.admin && adminOpen && <AdminLink id={id} current={''} external={data.external_id ?? ''} onDone={reload} />}
            </section>
        );
    }

    const s = data.service;
    const st = STATUS[s.status] ?? { label: s.status || 'Unknown', tone: 'off', icon: 'circle' };
    const due = parseDate(s.next_due);
    const days = due ? daysUntil(due) : null;
    const dueTone = days === null ? '' : days < 0 ? 'bad' : days <= 3 ? 'warn' : 'ok';
    const created = parseDate(s.created);
    const price = money(s.price, s.currency);
    // Progress through the current period (when the cycle length can be guessed).
    const periodDays = /month/i.test(s.cycle) && !/\d/.test(s.cycle) ? 30 : /quarter/i.test(s.cycle) ? 91 : /semi/i.test(s.cycle) ? 182 : /annual|year/i.test(s.cycle) ? 365 : /bienn/i.test(s.cycle) ? 730 : 30;
    const progress = days === null ? null : Math.max(0, Math.min(100, ((periodDays - days) / periodDays) * 100));

    return (
        <section className={'nx-bill'} data-tone={st.tone}>
            <div className={'nx-bill-main'}>
                <span className={'nx-bill-icon'}>
                    <Fa icon={'receipt'} />
                </span>
                <div className={'nx-bill-plan'}>
                    <small>
                        {name} · Service #{s.service_id}
                        {isFetching && <Fa icon={'circle-notch'} className={'fa-spin'} />}
                    </small>
                    <strong title={s.plan}>{s.plan || 'Service'}</strong>
                    <span className={'nx-bill-badges'}>
                        <span className={'nx-bill-status'} data-tone={st.tone}>
                            <Fa icon={st.icon} /> {st.label}
                        </span>
                        {s.group && s.group !== s.plan && <span className={'nx-bill-group'}>{s.group}</span>}
                        {data.admin && data.linked_by === 'admin' && <span className={'nx-bill-group'}>Linked by admin</span>}
                    </span>
                </div>
                <div className={'nx-bill-price'}>
                    {price && <strong>{price}</strong>}
                    {s.cycle && <small>{s.cycle}</small>}
                </div>
            </div>

            <div className={'nx-bill-grid'}>
                <div className={'nx-bill-cell'} data-tone={dueTone}>
                    <span>Next due</span>
                    <strong>{due ? fmtDate(due) : 'No due date'}</strong>
                    {days !== null && (
                        <small>{days < 0 ? `${Math.abs(days)} day${days === -1 ? '' : 's'} overdue` : days === 0 ? 'Due today' : `in ${days} day${days === 1 ? '' : 's'}`}</small>
                    )}
                    {progress !== null && (
                        <i className={'nx-bill-bar'}>
                            <b style={{ width: `${progress}%` }} />
                        </i>
                    )}
                </div>
                <div className={'nx-bill-cell'} data-tone={s.unpaid > 0 ? 'warn' : 'ok'}>
                    <span>Invoices</span>
                    <strong>{s.unpaid > 0 ? `${s.unpaid} unpaid` : 'All paid'}</strong>
                    <small>{s.unpaid > 0 ? 'Pay to keep the server running' : 'Nothing to pay right now'}</small>
                </div>
                <div className={'nx-bill-cell'}>
                    <span>Customer since</span>
                    <strong>{created ? fmtDate(created) : '—'}</strong>
                    <small>{name}</small>
                </div>
            </div>

            {s.invoices.length > 0 && (
                <ul className={'nx-bill-invoices'}>
                    {s.invoices.slice(0, 3).map((inv) => {
                        const d = parseDate(inv.due);
                        const late = d ? daysUntil(d) < 0 : false;
                        return (
                            <li key={inv.id}>
                                <Fa icon={'file-invoice-dollar'} />
                                <span>
                                    Invoice <b>{inv.number.startsWith('INV-') ? inv.number : `#${inv.number}`}</b>
                                    {d && <small>{late ? ` · overdue since ${fmtDate(d)}` : ` · due ${fmtDate(d)}`}</small>}
                                </span>
                                {inv.total !== null && <strong>{money(inv.total, inv.currency || s.currency)}</strong>}
                                {inv.url && (
                                    <a className={'nx-btn nx-btn-sm' + (late ? ' nx-btn-danger' : ' nx-btn-primary')} href={inv.url} {...linkProps(inv.url)}>
                                        Pay
                                    </a>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}

            <div className={'nx-bill-foot'}>
                {s.manage_url && (
                    <a className={'nx-btn nx-btn-sm'} href={s.manage_url} {...linkProps(s.manage_url)}>
                        <Fa icon={s.manage_url.startsWith('/') ? 'layer-group' : 'arrow-up-right-from-square'} /> {s.manage_url.startsWith('/') ? 'My Plans' : `Manage in ${name}`}
                    </a>
                )}
                {cfg.upgrade && s.upgrade_url && s.status === 'active' && (
                    <a className={'nx-btn nx-btn-sm'} href={s.upgrade_url} {...linkProps(s.upgrade_url)}>
                        <Fa icon={'arrow-up'} /> Upgrade plan
                    </a>
                )}
                {s.unpaid > 0 && s.pay_url && (
                    <a className={'nx-btn nx-btn-sm nx-btn-primary'} href={s.pay_url} {...linkProps(s.pay_url)}>
                        <Fa icon={'credit-card'} /> Pay now
                    </a>
                )}
                <span className={'nx-bill-spacer'} />
                <button type={'button'} className={'nx-icon-btn'} onClick={() => refetch()} title={'Refresh'} aria-label={'Refresh billing'}>
                    <Fa icon={'rotate'} />
                </button>
                {data.admin && data.provider !== 'nexora' && (
                    <button type={'button'} className={'nx-icon-btn'} onClick={() => setAdminOpen((v) => !v)} title={'Change link'} aria-label={'Change billing link'}>
                        <Fa icon={'link'} />
                    </button>
                )}
            </div>
            {data.admin && adminOpen && (
                <AdminLink id={id} current={data.linked_by === 'admin' ? s.service_id : ''} external={data.external_id ?? ''} onDone={reload} />
            )}
        </section>
    );
}
