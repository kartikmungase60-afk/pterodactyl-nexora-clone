/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:fb7be29d22
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { askConfirm } from '@/nexora/dialog';
import { Toggle } from '@/nexora/server/ui';
import { getMails, previewMail, resetTemplate, saveBrand, saveTemplate, testMail, uploadMailLogo } from '@/nexora/mails/api';
import type { MailBrand, MailPreset, MailsData, MailTemplateDef, MailTemplateValue } from '@/nexora/mails/api';

/*
 * Admin → Mail Templates (/?mails=admin): the look of every e-mail (preset, logo, colours, footer) and the
 * text of each e-mail, with a live preview and test sending. The preview is rendered by the panel itself,
 * so it is exactly the e-mail that goes out.
 */

type Tab = 'templates' | 'brand';

const GROUP_ICONS: Record<string, string> = { Account: 'user', Servers: 'server', System: 'gear', 'Billing Module': 'credit-card', 'Free Servers': 'gift' };

function Field({ label, hint, children, wide }: { label: string; hint?: ReactNode; children: ReactNode; wide?: boolean }) {
    return (
        <div className={'nx-mt-field' + (wide ? ' is-wide' : '')}>
            <span className={'nx-mt-label'}>{label}</span>
            {children}
            {hint && <small>{hint}</small>}
        </div>
    );
}

/** Small drawing of a preset (header style and colours) for the gallery. */
function PresetThumb({ p, accent, accent2 }: { p: MailPreset; accent: string; accent2: string }) {
    const grad = `linear-gradient(135deg, ${accent}, ${accent2})`;
    return (
        <span className={'nx-mt-thumb'} style={{ background: p.bg }}>
            {(p.header === 'center' || p.header === 'plain') && (
                <span className={'nx-mt-thumb-logo'} style={{ justifyContent: p.header === 'center' ? 'center' : 'flex-start' }}>
                    <i style={{ background: accent }} />
                    <b style={{ background: p.title }} />
                </span>
            )}
            <span className={'nx-mt-thumb-card'} style={{ background: p.card, borderColor: p.header === 'plain' ? p.card : p.border }}>
                {p.header === 'banner' && <span className={'nx-mt-thumb-banner'} style={{ background: grad }} />}
                {p.header === 'band' && <span className={'nx-mt-thumb-banner is-band'} style={{ background: accent }} />}
                {(p.header === 'bar' || p.header === 'center') && <span className={'nx-mt-thumb-bar'} style={{ background: p.header === 'bar' ? grad : accent }} />}
                <span className={'nx-mt-thumb-lines'}>
                    <b style={{ background: p.title }} />
                    <i style={{ background: p.text }} />
                    <i style={{ background: p.text, width: '70%' }} />
                    <em style={{ background: accent }} />
                </span>
            </span>
        </span>
    );
}

export default function MailTemplatesAdmin() {
    const [data, setData] = useState<MailsData | null>(null);
    const [error, setError] = useState('');
    const [tab, setTab] = useState<Tab>('templates');
    const [brand, setBrand] = useState<MailBrand | null>(null);
    const [brandDirty, setBrandDirty] = useState(false);
    const [key, setKey] = useState('account_created');
    const [drafts, setDrafts] = useState<Record<string, MailTemplateValue>>({});
    const [dirty, setDirty] = useState<Record<string, boolean>>({});
    const [preview, setPreview] = useState<{ subject: string; html: string } | null>(null);
    const [previewBusy, setPreviewBusy] = useState(false);
    const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
    const [testTo, setTestTo] = useState('');
    const [busy, setBusy] = useState<string | null>(null);
    const [filter, setFilter] = useState('');
    const bodyRef = useRef<HTMLTextAreaElement>(null);
    const fileRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        getMails()
            .then((d) => {
                setData(d);
                setBrand(d.brand);
                setTestTo(d.admin);
                setDrafts(Object.fromEntries(d.templates.map((t) => [t.key, t.value])));
            })
            .catch((e: Error) => setError(e.message));
    }, []);

    const def = data?.templates.find((t) => t.key === key) ?? null;
    const draft = drafts[key];

    // Live preview: rendered by the panel with the unsaved values (debounced).
    useEffect(() => {
        if (!brand || !draft) return;
        setPreviewBusy(true);
        const timer = window.setTimeout(() => {
            previewMail(key, draft, brand)
                .then((p) => setPreview(p))
                .catch(() => undefined)
                .finally(() => setPreviewBusy(false));
        }, 350);
        return () => window.clearTimeout(timer);
    }, [key, draft, brand]);

    const groups = useMemo(() => {
        const out: Record<string, MailTemplateDef[]> = {};
        const q = filter.trim().toLowerCase();
        (data?.templates ?? [])
            .filter((t) => !q || `${t.name} ${t.group} ${t.description}`.toLowerCase().includes(q))
            .forEach((t) => (out[t.group] ??= []).push(t));
        return out;
    }, [data, filter]);

    if (error) {
        return (
            <div className={'nx-page'}>
                <div className={'nx-px-alert'} data-tone={'bad'}>
                    <Fa icon={'triangle-exclamation'} />
                    <div>
                        <strong>Mail Templates could not be loaded</strong>
                        <p>{error}</p>
                    </div>
                </div>
            </div>
        );
    }
    if (!data || !brand || !def || !draft) {
        return (
            <div className={'nx-page'}>
                <div className={'nx-mt-loading'}>
                    <Fa icon={'circle-notch'} className={'fa-spin'} /> Loading Mail Templates…
                </div>
            </div>
        );
    }

    const presets = data.presets;
    const accent = brand.accent || '#4f7cff';
    const accent2 = brand.accent2 || brand.accent || '#22d3ee';
    const setT = (patch: Partial<MailTemplateValue>) => {
        setDrafts((d) => ({ ...d, [key]: { ...d[key], ...patch } }));
        setDirty((d) => ({ ...d, [key]: true }));
    };
    const setB = (patch: Partial<MailBrand>) => {
        setBrand((b) => (b ? { ...b, ...patch } : b));
        setBrandDirty(true);
    };

    const insertVar = (name: string) => {
        const el = bodyRef.current;
        const token = `{${name}}`;
        if (!el) return setT({ body: draft.body + token });
        const start = el.selectionStart ?? draft.body.length;
        const end = el.selectionEnd ?? start;
        const next = draft.body.slice(0, start) + token + draft.body.slice(end);
        setT({ body: next });
        window.requestAnimationFrame(() => {
            el.focus();
            el.setSelectionRange(start + token.length, start + token.length);
        });
    };

    const wrapBold = () => {
        const el = bodyRef.current;
        if (!el) return;
        const start = el.selectionStart ?? 0;
        const end = el.selectionEnd ?? 0;
        const sel = draft.body.slice(start, end) || 'text';
        setT({ body: draft.body.slice(0, start) + `**${sel}**` + draft.body.slice(end) });
    };

    const doSaveTemplate = async () => {
        setBusy('save');
        try {
            const r = await saveTemplate(key, draft);
            setDrafts((d) => ({ ...d, [key]: r.value }));
            setDirty((d) => ({ ...d, [key]: false }));
            setData((x) => (x ? { ...x, templates: x.templates.map((t) => (t.key === key ? { ...t, value: r.value } : t)) } : x));
            toast.success(`“${def.name}” saved`);
        } catch (e) {
            toast.error((e as Error).message);
        } finally {
            setBusy(null);
        }
    };

    const doReset = async () => {
        if (!(await askConfirm({ title: `Reset “${def.name}”?`, text: 'The subject, heading, text and button go back to the built-in version.', tone: 'warn', confirm: 'Reset' }))) return;
        setBusy('reset');
        try {
            const r = await resetTemplate(key);
            setDrafts((d) => ({ ...d, [key]: r.value }));
            setDirty((d) => ({ ...d, [key]: false }));
            toast.success('Back to the built-in text');
        } catch (e) {
            toast.error((e as Error).message);
        } finally {
            setBusy(null);
        }
    };

    const doSaveBrand = async (next: MailBrand = brand) => {
        setBusy('brand');
        try {
            const r = await saveBrand(next);
            setBrand(r.brand);
            setData((x) => (x ? { ...x, brand: r.brand, brandName: r.brandName } : x));
            setBrandDirty(false);
            toast.success('E-mail design saved');
        } catch (e) {
            toast.error((e as Error).message);
        } finally {
            setBusy(null);
        }
    };

    const doTest = async () => {
        setBusy('test');
        try {
            const r = await testMail(key, draft, brand, testTo.trim());
            toast.success(r.message);
        } catch (e) {
            toast.error((e as Error).message);
        } finally {
            setBusy(null);
        }
    };

    const onLogo = async (file: File) => {
        setBusy('logo');
        try {
            const url = await uploadMailLogo(file);
            setB({ logo: url });
            toast.success('Logo uploaded – save the design to use it');
        } catch (e) {
            toast.error((e as Error).message);
        } finally {
            setBusy(null);
        }
    };

    const master = brand.enabled === '1';

    const previewPane = (
        <aside className={'nx-mt-preview'}>
            <div className={'nx-mt-preview-head'}>
                <div className={'nx-mt-envelope'}>
                    <span className={'nx-mt-avatar'} style={{ background: `linear-gradient(135deg, ${accent}, ${accent2})` }}>
                        {(brand.from_name || data.brandName).slice(0, 1).toUpperCase()}
                    </span>
                    <div>
                        <strong>{brand.from_name || data.brandName}</strong>
                        <small>{data.from || 'noreply@your-panel'}</small>
                    </div>
                    {previewBusy && <Fa icon={'circle-notch'} className={'fa-spin nx-mt-spin'} />}
                </div>
                <div className={'nx-mt-subject'}>
                    <Fa icon={'envelope-open-text'} /> {preview?.subject ?? '…'}
                </div>
                <div className={'nx-segment'} role={'tablist'}>
                    <button type={'button'} data-active={device === 'desktop'} onClick={() => setDevice('desktop')}>
                        <Fa icon={'desktop'} /> Desktop
                    </button>
                    <button type={'button'} data-active={device === 'mobile'} onClick={() => setDevice('mobile')}>
                        <Fa icon={'mobile-screen'} /> Phone
                    </button>
                </div>
            </div>
            <div className={'nx-mt-frame'} data-device={device}>
                {preview ? <iframe title={'E-mail preview'} srcDoc={preview.html} sandbox={''} /> : <div className={'nx-mt-loading'}><Fa icon={'circle-notch'} className={'fa-spin'} /></div>}
            </div>
            <div className={'nx-mt-test'}>
                <label>
                    <Fa icon={'paper-plane'} />
                    <input type={'email'} value={testTo} placeholder={'you@example.com'} onChange={(e) => setTestTo(e.target.value)} />
                </label>
                <button type={'button'} className={'esp-btn is-primary'} disabled={busy !== null || !/\S+@\S+\.\S+/.test(testTo)} onClick={doTest}>
                    <Fa icon={busy === 'test' ? 'circle-notch' : 'paper-plane'} className={busy === 'test' ? 'fa-spin' : undefined} />
                    <span>Send test</span>
                </button>
            </div>
            <p className={'nx-mt-note'}>
                The test uses sample values and the <b>unsaved</b> text and design. Mailer: <code>{data.mailer || '—'}</code>
                {data.from ? (
                    <>
                        {' '}
                        · From: <code>{data.from}</code>
                    </>
                ) : null}
            </p>
        </aside>
    );

    return (
        <div className={'nx-page nx-mt'}>
            <header className={'nx-mt-head'}>
                <span className={'nx-mt-head-icon'} style={{ background: `linear-gradient(135deg, ${accent}, ${accent2})` } as CSSProperties}>
                    <Fa icon={'envelope'} />
                </span>
                <div>
                    <h1>Mail Templates</h1>
                    <p>Design every e-mail of your panel: account, password, servers, billing and free servers. Live preview, test sending, your logo and colours.</p>
                </div>
                <label className={'nx-mt-master'} data-on={master ? '' : undefined}>
                    <span>
                        <strong>{master ? 'Branded e-mails on' : 'Branded e-mails off'}</strong>
                        <small>{master ? 'All e-mails use these templates' : 'The panel sends its plain default e-mails'}</small>
                    </span>
                    <Toggle on={master} label={'Use Mail Templates'} onChange={(on) => doSaveBrand({ ...brand, enabled: on ? '1' : '0' })} />
                </label>
            </header>

            <nav className={'nx-px-tabs'} role={'tablist'}>
                <button type={'button'} role={'tab'} aria-selected={tab === 'templates'} className={tab === 'templates' ? 'is-active' : ''} onClick={() => setTab('templates')}>
                    <Fa icon={'envelopes-bulk'} />
                    <span>Templates</span>
                </button>
                <button type={'button'} role={'tab'} aria-selected={tab === 'brand'} className={tab === 'brand' ? 'is-active' : ''} onClick={() => setTab('brand')}>
                    <Fa icon={'swatchbook'} />
                    <span>Design & Brand</span>
                    {brandDirty && <i className={'nx-mt-dot'} />}
                </button>
            </nav>

            {tab === 'templates' ? (
                <div className={'nx-mt-grid'}>
                    <aside className={'nx-mt-list'}>
                        <label className={'nx-mt-search'}>
                            <Fa icon={'magnifying-glass'} />
                            <input type={'search'} value={filter} placeholder={'Search e-mails'} onChange={(e) => setFilter(e.target.value)} />
                        </label>
                        {Object.entries(groups).map(([group, items]) => (
                            <div key={group} className={'nx-mt-group'}>
                                <p>
                                    <Fa icon={GROUP_ICONS[group] ?? 'envelope'} /> {group}
                                </p>
                                {items.map((t) => {
                                    const on = (drafts[t.key] ?? t.value).enabled === '1';
                                    return (
                                        <button key={t.key} type={'button'} className={'nx-mt-item' + (t.key === key ? ' is-active' : '')} onClick={() => setKey(t.key)}>
                                            <span className={'nx-mt-item-icon'}>
                                                <Fa icon={t.icon} />
                                            </span>
                                            <span className={'nx-mt-item-text'}>
                                                <strong>{t.name}</strong>
                                                <small>{(drafts[t.key] ?? t.value).subject}</small>
                                            </span>
                                            {dirty[t.key] ? <i className={'nx-mt-dot'} title={'Unsaved changes'} /> : <i className={'nx-mt-state'} data-on={on ? '' : undefined} title={on ? 'Sent' : 'Not sent'} />}
                                        </button>
                                    );
                                })}
                            </div>
                        ))}
                    </aside>

                    <section className={'nx-mt-editor'}>
                        <div className={'nx-mt-editor-head'}>
                            <span className={'nx-mt-item-icon is-big'}>
                                <Fa icon={def.icon} />
                            </span>
                            <div>
                                <h2>
                                    {def.name}
                                    {def.addon && <i className={'nx-px-tag'}>{def.addon === 'billing' ? 'Billing Module' : def.addon === 'forum' ? 'Forum' : 'Free Servers'}</i>}
                                </h2>
                                <p>{def.description}</p>
                            </div>
                            <label className={'nx-mt-send'} title={def.required ? 'This e-mail is always sent.' : undefined}>
                                <span>{draft.enabled === '1' ? 'Sent' : 'Not sent'}</span>
                                <Toggle on={draft.enabled === '1'} disabled={def.required} label={'Send this e-mail'} onChange={(on) => setT({ enabled: on ? '1' : '0' })} />
                            </label>
                        </div>

                        {!master && (
                            <p className={'nx-px-warn'}>
                                <Fa icon={'circle-info'} /> Branded e-mails are off: the panel sends its default e-mails. Turn them on at the top right.
                            </p>
                        )}

                        <Field label={'Subject'}>
                            <input className={'esp-input'} value={draft.subject} maxLength={200} onChange={(e) => setT({ subject: e.target.value })} />
                        </Field>
                        <Field label={'Preview text'} hint={'The grey line next to the subject in the inbox.'}>
                            <input className={'esp-input'} value={draft.preheader} maxLength={200} onChange={(e) => setT({ preheader: e.target.value })} />
                        </Field>
                        <Field label={'Heading'}>
                            <input className={'esp-input'} value={draft.heading} maxLength={200} onChange={(e) => setT({ heading: e.target.value })} />
                        </Field>
                        <Field
                            label={'Message'}
                            hint={
                                <>
                                    <b>**bold**</b> · empty line = new paragraph · lines starting with <b>- </b> become a list · <b>{'{variables}'}</b> are filled in for each user.
                                </>
                            }
                        >
                            <div className={'nx-mt-toolbar'}>
                                <button type={'button'} onClick={wrapBold} title={'Bold'}>
                                    <Fa icon={'bold'} />
                                </button>
                                <span className={'nx-mt-vars'}>
                                    {def.vars.map((v) => (
                                        <button key={v} type={'button'} onClick={() => insertVar(v)} title={`Insert {${v}}`}>
                                            {`{${v}}`}
                                        </button>
                                    ))}
                                </span>
                            </div>
                            <textarea ref={bodyRef} className={'esp-input nx-mt-body'} rows={9} value={draft.body} maxLength={6000} onChange={(e) => setT({ body: e.target.value })} />
                        </Field>
                        <div className={'nx-mt-row'}>
                            <Field label={'Button text'}>
                                <input className={'esp-input'} value={draft.button} maxLength={60} disabled={draft.button_on !== '1'} onChange={(e) => setT({ button: e.target.value })} />
                            </Field>
                            <label className={'nx-mt-check'}>
                                <Toggle on={draft.button_on === '1'} label={'Show the button'} onChange={(on) => setT({ button_on: on ? '1' : '0' })} />
                                <span>Show the button</span>
                            </label>
                        </div>

                        <div className={'nx-mt-actions'}>
                            <button type={'button'} className={'esp-btn'} onClick={doReset} disabled={busy !== null}>
                                <Fa icon={'rotate-left'} />
                                <span>Reset to default</span>
                            </button>
                            <button type={'button'} className={'esp-btn is-primary'} onClick={doSaveTemplate} disabled={busy !== null || !dirty[key]}>
                                <Fa icon={busy === 'save' ? 'circle-notch' : 'floppy-disk'} className={busy === 'save' ? 'fa-spin' : undefined} />
                                <span>{dirty[key] ? 'Save e-mail' : 'Saved'}</span>
                            </button>
                        </div>
                    </section>

                    {previewPane}
                </div>
            ) : (
                <div className={'nx-mt-grid is-brand'}>
                    <section className={'nx-mt-editor'}>
                        <h3 className={'nx-mt-h3'}>
                            <Fa icon={'wand-magic-sparkles'} /> Preset
                        </h3>
                        <div className={'nx-mt-presets'}>
                            {Object.entries(presets).map(([id, p]) => (
                                <button key={id} type={'button'} className={'nx-mt-preset' + (brand.preset === id ? ' is-active' : '')} onClick={() => setB({ preset: id })}>
                                    <PresetThumb p={p} accent={accent} accent2={accent2} />
                                    <span>
                                        {p.label}
                                        {brand.preset === id && <Fa icon={'circle-check'} />}
                                    </span>
                                </button>
                            ))}
                        </div>

                        <h3 className={'nx-mt-h3'}>
                            <Fa icon={'image'} /> Logo & name
                        </h3>
                        <div className={'nx-mt-logo'}>
                            <span className={'nx-mt-logo-box'} style={{ background: (presets[brand.preset] ?? presets.midnight).card }}>
                                {brand.logo ? <img src={brand.logo} alt={''} style={{ height: Number(brand.logo_height) }} /> : <small>Theme logo</small>}
                            </span>
                            <div>
                                <input ref={fileRef} type={'file'} hidden accept={'image/png,image/jpeg,image/webp,image/gif'} onChange={(e) => (e.target.files?.[0] && onLogo(e.target.files[0]), (e.target.value = ''))} />
                                <button type={'button'} className={'esp-btn'} onClick={() => fileRef.current?.click()} disabled={busy !== null}>
                                    <Fa icon={busy === 'logo' ? 'circle-notch' : 'upload'} className={busy === 'logo' ? 'fa-spin' : undefined} />
                                    <span>Upload logo</span>
                                </button>
                                {brand.logo && (
                                    <button type={'button'} className={'esp-btn'} onClick={() => setB({ logo: '' })}>
                                        <Fa icon={'xmark'} />
                                        <span>Use theme logo</span>
                                    </button>
                                )}
                                <small>PNG with a transparent background works best (also on dark presets). Up to 2 MB.</small>
                            </div>
                        </div>
                        <div className={'nx-mt-row'}>
                            <Field label={'Logo height'} hint={`${brand.logo_height} px`}>
                                <input type={'range'} min={20} max={80} step={2} value={brand.logo_height} onChange={(e) => setB({ logo_height: e.target.value })} />
                            </Field>
                            <Field label={'Brand name'} hint={`Empty: ${data.brandName}`}>
                                <input className={'esp-input'} value={brand.name} maxLength={60} placeholder={data.brandName} onChange={(e) => setB({ name: e.target.value })} />
                            </Field>
                        </div>

                        <h3 className={'nx-mt-h3'}>
                            <Fa icon={'palette'} /> Colours & shape
                        </h3>
                        <div className={'nx-mt-row'}>
                            <Field label={'Accent colour'} hint={brand.accent ? brand.accent : 'Theme colour'}>
                                <span className={'nx-mt-color'}>
                                    <input type={'color'} value={accent} onChange={(e) => setB({ accent: e.target.value })} />
                                    {brand.accent && (
                                        <button type={'button'} onClick={() => setB({ accent: '' })}>
                                            Theme
                                        </button>
                                    )}
                                </span>
                            </Field>
                            <Field label={'Second colour (gradients)'} hint={brand.accent2 ? brand.accent2 : 'Theme accent'}>
                                <span className={'nx-mt-color'}>
                                    <input type={'color'} value={accent2} onChange={(e) => setB({ accent2: e.target.value })} />
                                    {brand.accent2 && (
                                        <button type={'button'} onClick={() => setB({ accent2: '' })}>
                                            Theme
                                        </button>
                                    )}
                                </span>
                            </Field>
                        </div>
                        <div className={'nx-mt-row'}>
                            <Field label={'Button style'}>
                                <div className={'nx-segment'}>
                                    {(['filled', 'pill', 'outline'] as const).map((b) => (
                                        <button key={b} type={'button'} data-active={brand.button === b} onClick={() => setB({ button: b })}>
                                            {b[0].toUpperCase() + b.slice(1)}
                                        </button>
                                    ))}
                                </div>
                            </Field>
                            <Field label={'Corner roundness'} hint={`${brand.radius} px`}>
                                <input type={'range'} min={0} max={28} step={2} value={brand.radius} onChange={(e) => setB({ radius: e.target.value })} />
                            </Field>
                        </div>

                        <h3 className={'nx-mt-h3'}>
                            <Fa icon={'shoe-prints'} /> Footer & sender
                        </h3>
                        <Field label={'Footer text'} hint={'{brand} is replaced with the brand name.'} wide>
                            <input className={'esp-input'} value={brand.footer} maxLength={300} onChange={(e) => setB({ footer: e.target.value })} />
                        </Field>
                        <div className={'nx-mt-row'}>
                            <Field label={'Company address (optional)'}>
                                <input className={'esp-input'} value={brand.address} maxLength={200} placeholder={'Nexora Hosting LLC, Main Street 1, Belgrade'} onChange={(e) => setB({ address: e.target.value })} />
                            </Field>
                            <Field label={'Sender name (optional)'} hint={`The address stays ${data.from || 'the one of the panel'}.`}>
                                <input className={'esp-input'} value={brand.from_name} maxLength={60} placeholder={data.brandName} onChange={(e) => setB({ from_name: e.target.value })} />
                            </Field>
                        </div>
                        <div className={'nx-mt-row is-3'}>
                            <Field label={'Website'}>
                                <input className={'esp-input'} value={brand.website} placeholder={'https://'} onChange={(e) => setB({ website: e.target.value })} />
                            </Field>
                            <Field label={'Discord'}>
                                <input className={'esp-input'} value={brand.discord} placeholder={'https://discord.gg/…'} onChange={(e) => setB({ discord: e.target.value })} />
                            </Field>
                            <Field label={'Support (e-mail or link)'}>
                                <input className={'esp-input'} value={brand.support} placeholder={'support@…'} onChange={(e) => setB({ support: e.target.value })} />
                            </Field>
                        </div>

                        <div className={'nx-mt-actions'}>
                            <span className={'nx-mt-hint'}>The design is used by every e-mail. Pick an e-mail on the Templates tab to preview it here.</span>
                            <button type={'button'} className={'esp-btn is-primary'} onClick={() => doSaveBrand()} disabled={busy !== null || !brandDirty}>
                                <Fa icon={busy === 'brand' ? 'circle-notch' : 'floppy-disk'} className={busy === 'brand' ? 'fa-spin' : undefined} />
                                <span>{brandDirty ? 'Save design' : 'Saved'}</span>
                            </button>
                        </div>
                    </section>
                    {previewPane}
                </div>
            )}
        </div>
    );
}
