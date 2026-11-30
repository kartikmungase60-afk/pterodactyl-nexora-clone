/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. See LICENSE.txt.
 */
/**
 * 1.8.42 Admin → Extensions → Premium Addons (/panel/extensions?nexora=premium).
 * 1.8.50: one list of the addons with the state and the next step of each, the licence, upload and orders beside it.
 * nx-wm: nexora/premium-admin
 *
 * The premium addon store as a full admin page: the addons and the bundle with PayPal checkout, the orders of this
 * panel and the installed addons. 1.8.43: "Upload Addon" installs the sealed package from the Pteromarket ticket in
 * one step; no license key is asked, the addons run while the panel's Nexora license is active.
 */
import { useEffect, useRef, useState } from 'react';
import type { DragEvent, RefObject } from 'react';
import http from '@/api/http';
import { useNavigate } from '@tanstack/react-router';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { request } from '@/nexora/dashboard/api';
import { useCopy } from '@/nexora/clipboard';
import { Btn, Card, Empty, ErrorRow, Modal, Skeleton, Toggle, errorText } from '@/nexora/server/ui';
import { askConfirm } from '@/nexora/dialog';

interface CatalogItem {
    name: string;
    price: string;
    icon: string;
    accent: string;
    tagline: string;
    features: string[];
}
type AddonState = 'active' | 'off' | 'theme_version' | 'unsealed' | 'other_panel' | 'other_license' | 'theme_license' | 'not_owned' | 'missing';
interface Installed {
    id: string;
    name: string;
    version: string;
    requires: string;
    theme_ok: boolean;
    enabled: boolean;
    active: boolean;
    state: AddonState;
    message: string;
    seal: { panel: string; licensee: string; order: string; issued: number; bound: boolean } | null;
    pages: { id: string; label: string; icon: string }[];
}
interface Order {
    ref: string;
    item: string;
    name: string;
    price: string;
    currency: string;
    status: 'started' | 'paid';
    created: number;
    paid: number | null;
}
interface Payload {
    catalog: Record<string, CatalogItem>;
    bundle: { name: string; price: string; worth: string; tagline: string };
    currency: string;
    installed: Installed[];
    orders: Order[];
    ticket: string;
    store: string;
    folder: string;
    panel: string;
    theme_license: boolean;
    zip: boolean;
    max_upload: number;
    installed_now?: { id: string; name: string; version: string; updated: boolean }[];
}

const API = '/nexora/api/admin/premium';
const ICONS: Record<string, string> = {
    widgets: 'tower-broadcast',
    restarts: 'clock-rotate-left',
    deck: 'gamepad',
    looks: 'palette',
    personalize: 'sliders',
    spotlight: 'magnifying-glass',
    branding: 'image',
    broadcast: 'bullhorn',
};
const STATE: Record<AddonState, [string, string]> = {
    active: ['Active', 'ok'],
    off: ['Switched off', ''],
    theme_version: ['Theme update needed', 'bad'],
    unsealed: ['Not a Pteromarket package', 'bad'],
    other_panel: ['Made for another panel', 'bad'],
    other_license: ['Other license', 'bad'],
    theme_license: ['Nexora license inactive', 'bad'],
    not_owned: ['Not on your license', 'warn'],
    missing: ['Missing', 'bad'],
};
const money = (v: string | number) => `$${Number(v).toFixed(2)}`;
const date = (t: number | null) => (t ? new Date(t * 1000).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '—');
const unscramble = (v: string) => {
    if (!v.startsWith('nx:')) return v;
    try {
        return atob(v.slice(3).split('').reverse().join(''));
    } catch {
        return '';
    }
};

/** Tabs above Admin → Extensions: the panel's extensions and the Nexora premium addons. */
export function ExtensionsTabs({ premium }: { premium: boolean }) {
    const navigate = useNavigate();
    return (
        <nav className={'nx-pa-tabs'} aria-label={'Extensions'}>
            <button type={'button'} aria-current={!premium ? 'page' : undefined} className={!premium ? 'is-on' : ''} onClick={() => navigate({ to: '/panel/extensions' as never })}>
                <Fa icon={'puzzle-piece'} /> Panel extensions
            </button>
            <button type={'button'} aria-current={premium ? 'page' : undefined} className={premium ? 'is-on' : ''} onClick={() => navigate({ to: '/panel/extensions' as never, search: { nexora: 'premium' } as never })}>
                <Fa icon={'gem'} /> Nexora Premium
            </button>
        </nav>
    );
}

/** Where one addon stands, and what the administrator does next. */
type Stage = 'active' | 'off' | 'problem' | 'paid' | 'pending' | 'shop';
type Filter = 'all' | 'active' | 'attention' | 'shop';

interface Row {
    id: string;
    item: CatalogItem | null;
    inst: Installed | null;
    stage: Stage;
}

const STAGE: Record<Stage, { label: string; tone: string }> = {
    active: { label: 'Active', tone: 'ok' },
    off: { label: 'Switched off', tone: '' },
    problem: { label: 'Needs attention', tone: 'bad' },
    paid: { label: 'Paid · not installed', tone: 'info' },
    pending: { label: 'Payment not finished', tone: 'warn' },
    shop: { label: 'Not owned', tone: '' },
};

export default function PremiumAdmin() {
    const [data, setData] = useState<Payload | null>(null);
    const [error, setError] = useState<unknown>(null);
    const [filter, setFilter] = useState<Filter>('all');
    const [open, setOpen] = useState<string | null>(null);
    const [buy, setBuy] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const upload = useRef<HTMLInputElement>(null);

    const load = () => {
        setError(null);
        request<Payload>('GET', API)
            .then(setData)
            .catch(setError);
    };
    useEffect(load, []);

    if (error) {
        return (
            <div className={'nx-pa'}>
                <Card>
                    <ErrorRow error={error} retry={load} />
                </Card>
            </div>
        );
    }
    if (!data) {
        return (
            <div className={'nx-pa'}>
                <Card>
                    <Skeleton rows={6} />
                </Card>
            </div>
        );
    }

    const paidFor = (id: string) => data.orders.some((o) => o.status === 'paid' && (o.item === id || o.item === 'bundle'));
    const startedFor = (id: string) => data.orders.some((o) => o.status === 'started' && o.item === id);
    const ids = [...Object.keys(data.catalog), ...data.installed.map((a) => a.id).filter((id) => !data.catalog[id])];
    const rows: Row[] = ids.map((id) => {
        const inst = data.installed.find((a) => a.id === id) ?? null;
        const stage: Stage = inst ? (inst.active ? 'active' : inst.state === 'off' ? 'off' : 'problem') : paidFor(id) ? 'paid' : startedFor(id) ? 'pending' : 'shop';
        return { id, item: data.catalog[id] ?? null, inst, stage };
    });
    const count = {
        all: rows.length,
        active: rows.filter((r) => r.stage === 'active').length,
        attention: rows.filter((r) => r.stage === 'problem' || r.stage === 'paid' || r.stage === 'pending').length,
        shop: rows.filter((r) => r.stage === 'shop').length,
    };
    const shown = rows.filter((r) =>
        filter === 'all' ? true : filter === 'active' ? r.stage === 'active' || r.stage === 'off' : filter === 'attention' ? r.stage === 'problem' || r.stage === 'paid' || r.stage === 'pending' : r.stage === 'shop',
    );
    const missingWorth = rows.filter((r) => r.stage === 'shop').reduce((n, r) => n + Number(r.item?.price ?? 0), 0);

    const checkout = (item: string) => {
        setBusy(true);
        request<{ ref: string; action: string; fields: Record<string, string> }>('POST', `${API}/checkout`, { item })
            .then((x) => {
                const form = document.createElement('form');
                form.method = 'post';
                form.action = x.action;
                form.style.display = 'none';
                Object.entries(x.fields).forEach(([k, v]) => {
                    const input = document.createElement('input');
                    input.type = 'hidden';
                    input.name = k;
                    input.value = k === 'business' ? unscramble(v) : v;
                    form.appendChild(input);
                });
                document.body.appendChild(form);
                form.submit();
            })
            .catch((e) => {
                toast.error(errorText(e));
                setBusy(false);
            });
    };
    const buyName = buy === 'bundle' ? data.bundle.name : buy ? data.catalog[buy]?.name : '';
    const buyPrice = buy === 'bundle' ? data.bundle.price : buy ? data.catalog[buy]?.price : '0';

    return (
        <div className={'nx-pa'}>
            <header className={'nx-pa-head'}>
                <div className={'nx-pa-head-text'}>
                    <h1>Nexora Premium</h1>
                    <p>Addons for this panel. Each one runs while the Nexora license of {data.panel} is active, no keys to manage.</p>
                </div>
                <div className={'nx-pa-kpis'}>
                    <div>
                        <b>{count.active}</b>
                        <span>active</span>
                    </div>
                    <div data-tone={count.attention ? 'warn' : undefined}>
                        <b>{count.attention}</b>
                        <span>to do</span>
                    </div>
                    <div>
                        <b>
                            {rows.length - count.shop}/{rows.length}
                        </b>
                        <span>owned</span>
                    </div>
                </div>
            </header>

            <div className={'nx-pa-layout'}>
                <section className={'nx-pa-main'} aria-label={'Addons'}>
                    <div className={'nx-pa-filter'} role={'tablist'}>
                        {(
                            [
                                ['all', 'All'],
                                ['active', 'Installed'],
                                ['attention', 'To do'],
                                ['shop', 'Not owned'],
                            ] as const
                        ).map(([k, l]) => (
                            <button key={k} type={'button'} role={'tab'} aria-selected={filter === k} onClick={() => setFilter(k)}>
                                {l}
                                <small>{k === 'active' ? count.active + rows.filter((r) => r.stage === 'off').length : count[k]}</small>
                            </button>
                        ))}
                    </div>

                    <div className={'nx-pa-list'}>
                        {shown.map((r) => (
                            <AddonRow
                                key={r.id}
                                row={r}
                                open={open === r.id}
                                onOpen={() => setOpen(open === r.id ? null : r.id)}
                                onBuy={() => setBuy(r.id)}
                                onUpload={() => upload.current?.click()}
                                onData={setData}
                            />
                        ))}
                        {shown.length === 0 && <Empty icon={'filter'} title={'Nothing here'} text={'No addon matches this filter.'} />}
                    </div>
                </section>

                <aside className={'nx-pa-side'}>
                    <div className={'nx-pa-box nx-pa-license'} data-ok={data.theme_license || undefined}>
                        <span className={'nx-pa-box-label'}>License</span>
                        <div className={'nx-pa-license-row'}>
                            <span className={'nx-pa-dot'} />
                            <div>
                                <strong>{data.theme_license ? 'Nexora license active' : 'Nexora license inactive'}</strong>
                                <small>{data.panel}</small>
                            </div>
                        </div>
                        <p>{data.theme_license ? 'Every installed addon is covered.' : 'Installed addons stay off until the license of this panel is active again.'}</p>
                        <Btn
                            icon={'rotate'}
                            onClick={() =>
                                request<Payload>('POST', `${API}/recheck`, {})
                                    .then((d) => {
                                        setData(d);
                                        toast.success('Checked with Pteromarket.');
                                    })
                                    .catch((e) => toast.error(errorText(e)))
                            }
                        >
                            Check again
                        </Btn>
                    </div>

                    <Uploader data={data} onData={setData} input={upload} />

                    {count.shop > 0 && (
                        <div className={'nx-pa-box nx-pa-bundle'}>
                            <span className={'nx-pa-box-label'}>Bundle</span>
                            <strong>Every addon, one payment</strong>
                            <div className={'nx-pa-price'}>
                                <b>{money(data.bundle.price)}</b>
                                <s>{money(data.bundle.worth)}</s>
                            </div>
                            <p>
                                {count.shop} addon{count.shop === 1 ? '' : 's'} you don&apos;t own yet ({money(missingWorth)} one by one). Lifetime for this panel, source code included.
                            </p>
                            <Btn icon={'credit-card'} primary onClick={() => setBuy('bundle')}>
                                Buy the bundle
                            </Btn>
                        </div>
                    )}

                    <div className={'nx-pa-box'}>
                        <span className={'nx-pa-box-label'}>Orders</span>
                        {data.orders.length === 0 ? (
                            <p>No orders from this panel yet.</p>
                        ) : (
                            <ul className={'nx-pa-orders'}>
                                {data.orders.slice(0, 6).map((o) => (
                                    <OrderLine key={o.ref} o={o} />
                                ))}
                            </ul>
                        )}
                        <a className={'nx-pa-link'} href={data.ticket} target={'_blank'} rel={'noopener'}>
                            <Fa icon={'life-ring'} /> Open a ticket on Pteromarket
                        </a>
                    </div>

                    <div className={'nx-pa-box'}>
                        <span className={'nx-pa-box-label'}>How you get an addon</span>
                        <ol className={'nx-pa-how'}>
                            <li>Pay with PayPal, you get an order number.</li>
                            <li>Open a ticket on Pteromarket with it.</li>
                            <li>You get a zip made for this panel.</li>
                            <li>Upload it here, it runs right away.</li>
                        </ol>
                    </div>
                </aside>
            </div>

            {buy && (
                <Modal
                    title={`${buyName} · ${money(buyPrice ?? 0)}`}
                    text={'One payment, lifetime for this panel. No license key to manage.'}
                    onClose={() => !busy && setBuy(null)}
                    busy={busy}
                    footer={
                        <>
                            <Btn onClick={() => setBuy(null)} disabled={busy}>
                                Cancel
                            </Btn>
                            <Btn icon={'credit-card'} primary busy={busy} onClick={() => checkout(buy)}>
                                Continue to PayPal
                            </Btn>
                        </>
                    }
                >
                    <ol className={'nx-pa-steps'}>
                        <li>
                            <b>Pay with PayPal.</b> You come back here when the payment is done and get an order number.
                        </li>
                        <li>
                            <b>Open a ticket on Pteromarket</b> with your order number. We check the payment and activate your purchase.
                        </li>
                        <li>
                            <b>Get your addon package:</b> a zip made for this panel, with the full source and a README.
                        </li>
                        <li>
                            <b>Upload it</b> on this page: it is installed in seconds and runs as long as your Nexora license is active.
                        </li>
                    </ol>
                </Modal>
            )}
        </div>
    );
}

function OrderLine({ o }: { o: Order }) {
    const { copied, copy } = useCopy();
    return (
        <li>
            <button type={'button'} className={'nx-pa-ref'} onClick={() => copy(o.ref, o.ref)} title={'Copy the order number'}>
                {o.ref} <Fa icon={copied === o.ref ? 'check' : 'copy'} />
            </button>
            <span className={'nx-pa-orders-name'}>{o.name}</span>
            <span className={'nx-pa-orders-meta'}>
                {money(o.price)} · {o.status === 'paid' ? 'paid' : 'not paid'} · {date(o.paid ?? o.created)}
            </span>
        </li>
    );
}

function AddonRow({ row, open, onOpen, onBuy, onUpload, onData }: { row: Row; open: boolean; onOpen: () => void; onBuy: () => void; onUpload: () => void; onData: (d: Payload) => void }) {
    const navigate = useNavigate();
    const [busy, setBusy] = useState(false);
    const { id, item, inst, stage } = row;
    const name = item?.name ?? inst?.name ?? id;
    const st = STAGE[stage];
    const detail = inst && stage === 'problem' ? (STATE[inst.state]?.[0] ?? 'Not running') + (inst.message ? ` · ${inst.message}` : '') : null;

    const post = (path: string, body: object, ok?: () => void) => {
        setBusy(true);
        request<Payload>('POST', `${API}${path}`, body)
            .then((d) => {
                onData(d);
                ok?.();
            })
            .catch((e) => toast.error(errorText(e)))
            .finally(() => setBusy(false));
    };
    const remove = () => {
        askConfirm({
            title: `Uninstall ${name}?`,
            text: 'The addon folder is removed (a backup is kept in storage/nexora/premium/backup). Its saved data stays, so uploading it again brings everything back.',
            confirm: 'Uninstall',
            tone: 'danger',
        }).then((ok) => ok && post('/uninstall', { id }, () => toast.success(`${name} uninstalled. Reload the panel.`)));
    };

    return (
        <article className={'nx-pa-row' + (open ? ' is-open' : '')} data-stage={stage} style={{ ['--c' as string]: item?.accent ?? '#7c5cff' }}>
            <div className={'nx-pa-row-main'}>
                <button type={'button'} className={'nx-pa-row-hit'} onClick={onOpen} aria-expanded={open} aria-label={`${name} details`} />
                <span className={'nx-pa-ico'}>
                    <Fa icon={ICONS[id] ?? 'puzzle-piece'} />
                </span>
                <div className={'nx-pa-row-text'}>
                    <strong>
                        {name}
                        {inst && <small>v{inst.version}</small>}
                    </strong>
                    <span className={detail ? 'is-bad' : undefined}>{detail ?? item?.tagline ?? ''}</span>
                </div>
                <span className={'nx-pa-state'} data-tone={st.tone || undefined}>
                    <i />
                    {stage === 'shop' && item ? `${money(item.price)} · lifetime` : st.label}
                </span>
                <div className={'nx-pa-row-act'}>
                    {stage === 'shop' && (
                        <Btn icon={'credit-card'} onClick={onBuy}>
                            Buy
                        </Btn>
                    )}
                    {stage === 'pending' && (
                        <Btn icon={'credit-card'} onClick={onBuy}>
                            Pay again
                        </Btn>
                    )}
                    {stage === 'paid' && (
                        <Btn icon={'upload'} primary onClick={onUpload}>
                            Upload zip
                        </Btn>
                    )}
                    {inst && (
                        <Toggle on={inst.enabled} disabled={busy} label={inst.enabled ? 'On' : 'Off'} onChange={(v) => post('/toggle', { id, enabled: v }, () => toast.success('Saved. Reload the panel to apply.'))} />
                    )}
                    <span className={'nx-pa-chev'} aria-hidden>
                        <Fa icon={open ? 'chevron-up' : 'chevron-down'} />
                    </span>
                </div>
            </div>
            {open && (
                <div className={'nx-pa-row-more'}>
                    {item && (
                        <ul className={'nx-pa-feat'}>
                            {item.features.map((f) => (
                                <li key={f}>{f}</li>
                            ))}
                        </ul>
                    )}
                    <dl className={'nx-pa-facts'}>
                        <div>
                            <dt>Price</dt>
                            <dd>{item ? `${money(item.price)}, lifetime` : '—'}</dd>
                        </div>
                        <div>
                            <dt>Version</dt>
                            <dd>{inst ? `${inst.version}${inst.requires ? ` · needs Nexora ${inst.requires}` : ''}` : 'Not installed'}</dd>
                        </div>
                        <div>
                            <dt>Package</dt>
                            <dd>{inst?.seal ? `Made for ${inst.seal.panel}${inst.seal.order ? ` · order ${inst.seal.order}` : ''}` : inst ? 'No seal' : '—'}</dd>
                        </div>
                        <div>
                            <dt>Includes</dt>
                            <dd>Full source code and README</dd>
                        </div>
                    </dl>
                    {inst && (
                        <div className={'nx-pa-row-tools'}>
                            {inst.active &&
                                inst.pages.map((p) => (
                                    <Btn key={p.id} icon={p.icon} onClick={() => navigate({ to: '/' as never, search: { x: p.id } as never })}>
                                        Open {p.label}
                                    </Btn>
                                ))}
                            <Btn icon={'trash'} danger disabled={busy} onClick={remove}>
                                Uninstall
                            </Btn>
                        </div>
                    )}
                </div>
            )}
        </article>
    );
}

function Uploader({ data, onData, input }: { data: Payload; onData: (d: Payload) => void; input: RefObject<HTMLInputElement | null> }) {
    const [drag, setDrag] = useState(false);
    const [progress, setProgress] = useState<number | null>(null);
    const [file, setFile] = useState('');
    const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
    const busy = progress !== null;
    const max = Math.round(data.max_upload / 1024 / 1024);

    const send = (f: File | undefined) => {
        if (!f || busy) return;
        if (!/\.zip$/i.test(f.name)) {
            setResult({ ok: false, text: 'Choose the .zip file you got from Pteromarket.' });
            return;
        }
        if (f.size > data.max_upload) {
            setResult({ ok: false, text: `The file is too big (${max} MB at most).` });
            return;
        }
        const form = new FormData();
        form.append('file', f);
        setFile(f.name);
        setResult(null);
        setProgress(0);
        http.post<Payload>(`${API}/upload`, form, {
            onUploadProgress: (e) => setProgress(e.total ? Math.min(99, Math.round((e.loaded / e.total) * 100)) : 50),
        })
            .then(({ data: d }) => {
                const names = (d.installed_now ?? []).map((a) => `${a.name} ${a.version}${a.updated ? ' (updated)' : ''}`);
                onData(d);
                setResult({ ok: true, text: `${names.join(', ') || 'Addon'} installed. Reload the panel to use it.` });
                toast.success(names.length > 1 ? `${names.length} addons installed.` : `${names[0] ?? 'Addon'} installed.`);
            })
            .catch((e) => setResult({ ok: false, text: errorText(e) }))
            .finally(() => {
                setProgress(null);
                if (input.current) input.current.value = '';
            });
    };
    const drop = (e: DragEvent) => {
        e.preventDefault();
        setDrag(false);
        send(e.dataTransfer.files?.[0]);
    };

    return (
        <section
            className={'nx-pa-box nx-pa-up' + (drag ? ' is-drag' : '') + (busy ? ' is-busy' : '')}
            onDragOver={(e) => {
                e.preventDefault();
                if (!busy) setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={drop}
        >
            <span className={'nx-pa-box-label'}>Upload addon</span>
            <button type={'button'} className={'nx-pa-up-zone'} disabled={busy || !data.zip} onClick={() => input.current?.click()}>
                <Fa icon={busy ? 'circle-notch' : drag ? 'arrow-down' : 'file-zipper'} className={busy ? 'fa-spin' : undefined} />
                <strong>{busy ? file : drag ? 'Let go to install' : 'Drop the .zip here'}</strong>
                <small>{busy ? (progress! < 99 ? `Uploading ${progress}%` : 'Checking and installing') : `or click to choose · a bundle zip installs all · ${max} MB max`}</small>
                {busy && (
                    <span className={'nx-pa-up-bar'}>
                        <i style={{ width: `${progress}%` }} />
                    </span>
                )}
            </button>
            {result && (
                <p className={'nx-pa-up-res' + (result.ok ? ' is-ok' : ' is-bad')}>
                    <Fa icon={result.ok ? 'circle-check' : 'triangle-exclamation'} /> {result.text}
                </p>
            )}
            {!data.zip && (
                <p className={'nx-pa-up-res is-bad'}>
                    <Fa icon={'triangle-exclamation'} /> The PHP zip extension is missing on this panel. Install it (apt install php-zip) and reload.
                </p>
            )}
            <input ref={input} type={'file'} accept={'.zip,application/zip'} hidden onChange={(e) => send(e.target.files?.[0])} />
        </section>
    );
}
