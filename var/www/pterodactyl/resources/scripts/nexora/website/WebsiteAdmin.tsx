/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:2591a971c6
 */
import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import PageHeader from '@/nexora/PageHeader';
import { request } from '@/nexora/dashboard/api';
import { askConfirm } from '@/nexora/dialog';
import { Bar, Btn, Card, Empty, Field, Kebab, Modal, Skeleton, Toggle, errorText } from '@/nexora/server/ui';
import { params } from '@/nexora/billing/BillingPage';
import { ImageField, Section, Switch } from '@/nexora/billing/BillingAdmin';
import { LANGUAGES } from '@/nexora/i18n';
import WebsitePreview from '@/nexora/website/WebsitePreview';

/*
 * Admin → Manage Website (/?website=admin&tab=...): the All-in-One Website addon (/home).
 * Hero, sections, features, FAQ, reviews, pages (Terms, Privacy, redirects...), navbar and footer.
 */

type Link = { label: string; url: string; new_tab?: boolean };
/** 1.65.0: Game Slider hero. */
interface Slider {
    games: number[]; autoplay: boolean; interval: number; title: string; price_text: string; button_label: string; second_label: string; second_url: string;
    note: string; note_icon: string; flags: boolean; style: 'bold' | 'clean'; align: 'left' | 'center'; height: 'medium' | 'tall' | 'full'; overlay: number;
    effect: 'fade' | 'slide' | 'zoom'; overrides: { id: number; title: string; image: string; subtitle: string }[];
}
type Category = { id: number; name: string; image: string; icon: string; visible: boolean };
interface Config {
    brand: { name: string; tagline: string };
    hero: {
        badge: string; title: string; highlight: string; subtitle: string; image: string; overlay: number; layout: 'split' | 'center' | 'slider' | 'deploy'; mockup: boolean;
        slider: Slider;
        cta1_label: string; cta1_url: string; cta2_label: string; cta2_url: string; live_stats: boolean; stats: { value: string; label: string }[];
        trustpilot: { on: boolean; label: string; score: string; count: string; url: string };
    };
    sections: { id: string; on: boolean }[];
    features: { title: string; subtitle: string; items: { icon: string; title: string; text: string }[] };
    games: { title: string; subtitle: string; eggs: number[]; max: number };
    plans: { title: string; subtitle: string };
    news: { title: string; subtitle: string; items: { title: string; text: string; date: string; image: string; url: string }[] };
    discord: { title: string; text: string; button_label: string; url: string };
    announce: { on: boolean; text: string; button_label: string; url: string };
    locations: { title: string; subtitle: string };
    reviews: { title: string; subtitle: string; submit: boolean };
    faq: { title: string; subtitle: string; items: { q: string; a: string }[] };
    cta: { title: string; text: string; button_label: string; button_url: string };
    navbar: { links: Link[]; mode_toggle: boolean; style: NavStyle; auto_hide: boolean };
    footer: { about: string; columns: { title: string; links: Link[] }[]; socials: { icon: string; url: string }[]; email: string; copyright: string; address: string };
    seo: { title: string; description: string };
    i18n: { source: string; auto: boolean; custom: Translation[] };
}
/** 1.66.0 */
type NavStyle = 'solid' | 'transparent' | 'floating';
type Translation = { lang: string; from: string; to: string };
interface Page { id?: number; slug: string; title: string; type: 'page' | 'redirect'; content: string; url: string; new_tab: boolean; place: 'none' | 'navbar' | 'footer' | 'both'; sort: number; visible: boolean }
interface Review { id?: number; user_id?: number | null; name: string; subtitle: string; avatar: string; rating: number; text: string; approved: boolean; sort: number; created_at?: string | null }
interface Data {
    enabled: boolean; billing: boolean; guest_redirect: boolean; site_name: string;
    config: Config; defaults: Config; pages: Page[]; reviews: Review[]; eggs: { id: number; name: string }[]; socials: string[]; categories?: Category[];
}

const API = '/nexora/api/admin/website';
const KEY = ['nexora', 'website', 'admin'] as const;

type Tab = 'general' | 'sections' | 'features' | 'faq' | 'reviews' | 'pages' | 'footer' | 'languages';
const TABS: [Tab, string, string][] = [
    ['general', 'wand-magic-sparkles', 'Hero & General'],
    ['sections', 'layer-group', 'Sections'],
    ['features', 'star', 'Features'],
    ['faq', 'circle-question', 'FAQ'],
    ['reviews', 'comments', 'Reviews'],
    ['pages', 'file-lines', 'Pages & Redirects'],
    ['footer', 'bars', 'Navbar & Footer'],
    ['languages', 'language', 'Languages'],
];
const SECTION_INFO: Record<string, [string, string]> = {
    features: ['star', 'Features – why customers pick you'],
    games: ['gamepad', 'Games – the eggs you host'],
    plans: ['tags', 'Plans – categories and plans of the Billing Module'],
    locations: ['earth-europe', 'Locations – the locations of your nodes'],
    news: ['newspaper', 'News – posts you write'],
    discord: ['comment-dots', 'Discord – invite banner'],
    reviews: ['comments', 'Reviews – customer reviews'],
    faq: ['circle-question', 'FAQ – questions and answers'],
    cta: ['bullhorn', 'Call to action – the band above the footer'],
};

/* ------------------------------------------------------------------ small inputs */

function T({ label, value, onChange, hint, max, placeholder, area }: { label: ReactNode; value: string; onChange: (v: string) => void; hint?: ReactNode; max?: number; placeholder?: string; area?: boolean }) {
    return (
        <Field label={label} hint={hint}>
            {area ? (
                <textarea value={value} maxLength={max} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
            ) : (
                <input className={'esp-input'} value={value} maxLength={max} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
            )}
        </Field>
    );
}

function move<X>(list: X[], i: number, d: number): X[] {
    const j = i + d;
    if (j < 0 || j >= list.length) return list;
    const out = [...list];
    [out[i], out[j]] = [out[j], out[i]];
    return out;
}

/** Rows that can be added, removed and moved up / down. */
function ListEditor<X>({ items, onChange, render, make, max, addLabel, title }: {
    items: X[]; onChange: (v: X[]) => void; render: (item: X, set: (v: X) => void, i: number) => ReactNode; make: () => X; max: number; addLabel: string; title?: (item: X, i: number) => ReactNode;
}) {
    return (
        <div className={'nx-ws-list'}>
            {items.map((item, i) => (
                <div key={i} className={'nx-ws-row'}>
                    <div className={'nx-ws-row-head'}>
                        <b>{title ? title(item, i) : `#${i + 1}`}</b>
                        <div>
                            <button type={'button'} className={'esp-kebab-btn'} disabled={i === 0} onClick={() => onChange(move(items, i, -1))} aria-label={'Up'}><Fa icon={'arrow-up'} /></button>
                            <button type={'button'} className={'esp-kebab-btn'} disabled={i === items.length - 1} onClick={() => onChange(move(items, i, 1))} aria-label={'Down'}><Fa icon={'arrow-down'} /></button>
                            <button type={'button'} className={'esp-kebab-btn nx-ws-del'} onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label={'Remove'}><Fa icon={'trash'} /></button>
                        </div>
                    </div>
                    {render(item, (v) => onChange(items.map((x, j) => (j === i ? v : x))), i)}
                </div>
            ))}
            {items.length < max && <Btn icon={'plus'} onClick={() => onChange([...items, make()])}>{addLabel}</Btn>}
        </div>
    );
}

function LinkRows({ links, onChange, max, tab }: { links: Link[]; onChange: (v: Link[]) => void; max: number; tab?: boolean }) {
    return (
        <ListEditor
            items={links}
            onChange={onChange}
            max={max}
            addLabel={'Add link'}
            make={() => ({ label: '', url: '', new_tab: false })}
            title={(l) => l.label || 'New link'}
            render={(l, set) => (
                <div className={'nx-ws-grid3'}>
                    <T label={'Label'} value={l.label} max={40} onChange={(v) => set({ ...l, label: v })} />
                    <T label={'Link'} value={l.url} max={500} placeholder={'#plans, /home/terms, https://…'} onChange={(v) => set({ ...l, url: v })} />
                    {tab && (
                        <div className={'nx-ws-inline'}>
                            <Toggle on={Boolean(l.new_tab)} onChange={(v) => set({ ...l, new_tab: v })} label={'New tab'} /> <span>New tab</span>
                        </div>
                    )}
                </div>
            )}
        />
    );
}

/* ------------------------------------------------------------------ config tabs */

/* ------------------------------------------------------------------ hero layouts (1.65.0: Game Slider) */

const LAYOUTS: ['split' | 'center' | 'slider' | 'deploy', string, string][] = [
    ['deploy', 'Deploy', 'Text left, a server configurator with your Billing Module plans right'],
    ['slider', 'Game Slider', 'One slide per game for sale: its background, flags, price, Order now'],
    ['split', 'Split', 'Text left, panel preview right'],
    ['center', 'Centered', 'Text only, in the middle'],
];

const NAV_STYLES: [NavStyle, string, string][] = [
    ['solid', 'Normal', 'A solid bar above the page'],
    ['transparent', 'Transparent', 'On top of the hero, solid after scrolling'],
    ['floating', 'Floating', 'A rounded glass bar with space around it'],
];

/** Small picture of a navbar style: the bar on top of a hero. */
function navArt(id: NavStyle, hide = false): string {
    const r = (x: number, y: number, w: number, h: number, f: string, rx = 2, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}"${extra}/>`;
    let o = '<defs><linearGradient id="wnh" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1d3b6e"/><stop offset="1" stop-color="#3b1d5e"/></linearGradient></defs>';
    o += r(0, 0, 120, 70, '#0b0d18', 0);
    const top = id === 'solid' ? 14 : 0;
    o += r(0, top, 120, 70 - top, 'url(#wnh)', 0) + r(30, top + 22, 60, 5, '#fff', 1.5) + r(40, top + 31, 40, 2.5, '#cbd5e1', 1, ' opacity=".8"') + r(48, top + 38, 24, 6, '#6d7dff', 2);
    const bar = (x: number, y: number, w: number, h: number, fill: string, rx: number, extra = '') => {
        let b = r(x, y, w, h, fill, rx, extra);
        b += r(x + 5, y + h / 2 - 2, 10, 4, '#fff', 1) + r(x + w / 2 - 14, y + h / 2 - 1, 7, 2, '#fff', 1, ' opacity=".7"') + r(x + w / 2 - 4, y + h / 2 - 1, 7, 2, '#fff', 1, ' opacity=".7"') + r(x + w / 2 + 6, y + h / 2 - 1, 7, 2, '#fff', 1, ' opacity=".7"') + r(x + w - 17, y + h / 2 - 2.5, 12, 5, '#6d7dff', 1.5);
        return b;
    };
    if (id === 'solid') o += bar(0, 0, 120, 14, '#121626', 0, ' stroke="#262c45"');
    else if (id === 'transparent') o += r(0, 0, 120, 16, '#000', 0, ' opacity=".18"') + bar(0, 0, 120, 14, 'none', 0);
    else o += bar(8, 4, 104, 12, '#0f1322', 4, ' opacity=".9" stroke="#3a4266"');
    if (hide) o += '<path d="M104 52 v10 m-4 -4 l4 4 l4 -4" stroke="#fff" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity=".85"/>';
    return `<svg viewBox="0 0 120 70" aria-hidden="true">${o}</svg>`;
}

/** Small picture of a hero layout. */
function layoutArt(id: string): string {
    const r = (x: number, y: number, w: number, h: number, f: string, rx = 2, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}"${extra}/>`;
    let o = r(0, 0, 120, 70, '#0b0d18', 0);
    if (id === 'slider') {
        o += '<defs><linearGradient id="wsl" x1="0" x2="1"><stop offset="0" stop-color="#05060c"/><stop offset=".6" stop-color="#05060c" stop-opacity=".6"/><stop offset="1" stop-color="#05060c" stop-opacity=".2"/></linearGradient></defs>';
        o += r(0, 0, 120, 70, '#2d6a1f', 0, ' opacity=".55"') + r(60, 6, 50, 60, '#4ade80', 8, ' opacity=".18"') + r(0, 0, 120, 70, 'url(#wsl)', 0);
        o += r(16, 16, 46, 6, '#fff', 1, ' transform="skewX(-10)"') + r(16, 25, 30, 6, '#fff', 1, ' transform="skewX(-10)"');
        for (let i = 0; i < 6; i++) o += `<circle cx="${19 + i * 6}" cy="39" r="2.3" fill="${['#e11d48', '#3b82f6', '#f59e0b', '#22c55e', '#ef4444', '#fff'][i]}"/>`;
        o += r(16, 45, 34, 2.4, '#cbd5e1', 1) + r(16, 51, 16, 6, '#3b82f6', 1.5) + r(16, 60, 22, 2, '#22c55e', 1);
        o += '<circle cx="6" cy="35" r="3.5" fill="none" stroke="#fff" stroke-opacity=".6"/><circle cx="114" cy="35" r="3.5" fill="none" stroke="#fff" stroke-opacity=".6"/>';
        o += r(46, 64, 8, 2, '#3b82f6', 1) + r(56, 64, 8, 2, '#fff', 1, ' opacity=".35"') + r(66, 64, 8, 2, '#fff', 1, ' opacity=".35"');
    } else if (id === 'deploy') {
        o += r(8, 16, 44, 6, '#fff', 1.5) + r(8, 25, 30, 6, '#6d7dff', 1.5) + r(8, 36, 38, 2.5, '#94a3b8', 1) + r(8, 44, 20, 7, '#6d7dff', 2) + r(8, 56, 10, 3, '#94a3b8', 1) + r(21, 56, 10, 3, '#94a3b8', 1) + r(34, 56, 10, 3, '#94a3b8', 1);
        o += r(60, 8, 52, 54, '#151a2c', 4, ' stroke="#2a3150"') + r(64, 12, 13, 9, '#6d7dff', 2, ' opacity=".55"') + r(79, 12, 13, 9, '#1e2440', 2) + r(94, 12, 13, 9, '#1e2440', 2);
        o += r(64, 25, 44, 8, 'none', 2, ' stroke="#6d7dff"') + r(64, 36, 44, 8, 'none', 2, ' stroke="#2a3150"') + r(64, 50, 44, 8, '#6d7dff', 2);
    } else if (id === 'split') {
        o += r(10, 18, 44, 6, '#fff', 1.5) + r(10, 27, 34, 6, '#6d7dff', 1.5) + r(10, 38, 40, 2.5, '#94a3b8', 1) + r(10, 47, 18, 7, '#6d7dff', 2) + r(31, 47, 18, 7, '#1e2235', 2);
        o += r(64, 12, 48, 46, '#151a2c', 4, ' stroke="#2a3150"') + r(68, 18, 8, 34, '#1e2440', 2) + r(80, 18, 28, 7, '#1e2440', 2) + r(80, 29, 28, 7, '#1e2440', 2) + r(80, 40, 28, 7, '#1e2440', 2);
    } else {
        o += r(30, 16, 60, 6, '#fff', 1.5) + r(38, 25, 44, 6, '#6d7dff', 1.5) + r(32, 36, 56, 2.5, '#94a3b8', 1) + r(40, 46, 18, 7, '#6d7dff', 2) + r(62, 46, 18, 7, '#1e2235', 2);
    }
    return `<svg viewBox="0 0 120 70" aria-hidden="true">${o}</svg>`;
}

/** Settings of the Game Slider. */
function SliderSettings({ sl, set, categories }: { sl: Slider; set: (p: Partial<Slider>) => void; categories: Category[] }) {
    const picked = sl.games.length ? sl.games.map((id) => categories.find((c) => c.id === id)).filter((c): c is Category => Boolean(c)) : categories.filter((c) => c.visible);
    const override = (id: number) => sl.overrides.find((o) => o.id === id) ?? { id, title: '', image: '', subtitle: '' };
    const setOverride = (id: number, p: Partial<Slider['overrides'][number]>) => {
        const next = { ...override(id), ...p };
        const rest = sl.overrides.filter((o) => o.id !== id);
        set({ overrides: next.title || next.image || next.subtitle ? [...rest, next] : rest });
    };
    const toggle = (id: number) => {
        const base = sl.games.length ? sl.games : categories.filter((c) => c.visible).map((c) => c.id);
        set({ games: base.includes(id) ? base.filter((x) => x !== id) : [...base, id] });
    };
    const move = (id: number, d: number) => {
        const list = picked.map((c) => c.id);
        const i = list.indexOf(id), j = i + d;
        if (i < 0 || j < 0 || j >= list.length) return;
        [list[i], list[j]] = [list[j], list[i]];
        set({ games: list });
    };
    return (
        <Card>
            <Bar title={'Game Slider'} sub={'One slide per game you sell (Admin → Billing Module → categories with plans). The background is the category image, else the image of its first plan or egg. Flags: the locations its plans can be ordered in. Price: the lowest per month.'} />
            <div className={'nx-bm-pad'}>
                <Section title={'Games in the slider'} text={categories.length ? 'Click to add or remove, arrows to change the order. Nothing picked: every visible game, in the order of the Billing Module.' : 'No categories yet: create them in Admin → Billing Module.'}>
                    <div className={'nx-ws-games'}>
                        {categories.map((c) => {
                            const on = picked.some((p) => p.id === c.id);
                            return (
                                <button key={c.id} type={'button'} className={'nx-ws-game' + (on ? ' is-on' : '')} onClick={() => toggle(c.id)} style={c.image ? { backgroundImage: `url("${c.image.replace(/"/g, '%22')}")` } : undefined}>
                                    <span>{on && <Fa icon={'check'} />} {c.name}</span>
                                    {!c.visible && <small>hidden</small>}
                                </button>
                            );
                        })}
                    </div>
                </Section>
                {picked.length > 0 && (
                    <Section title={'Per game (optional)'} text={'Your own title, short text or background for one game. Empty: "' + sl.title + '" and the category image.'}>
                        <div className={'nx-ws-list'}>
                            {picked.map((c, i) => {
                                const o = override(c.id);
                                return (
                                    <div key={c.id} className={'nx-ws-row'}>
                                        <div className={'nx-ws-row-head'}>
                                            <b>{i + 1}. {c.name}</b>
                                            <div>
                                                <button type={'button'} className={'esp-kebab-btn'} disabled={i === 0} onClick={() => move(c.id, -1)} aria-label={'Up'}><Fa icon={'arrow-up'} /></button>
                                                <button type={'button'} className={'esp-kebab-btn'} disabled={i === picked.length - 1} onClick={() => move(c.id, 1)} aria-label={'Down'}><Fa icon={'arrow-down'} /></button>
                                            </div>
                                        </div>
                                        <div className={'nx-ws-grid2'}>
                                            <T label={'Title'} value={o.title} max={80} placeholder={sl.title.replace('{game}', c.name)} onChange={(v) => setOverride(c.id, { title: v })} />
                                            <T label={'Short text'} value={o.subtitle} max={120} placeholder={'Optional'} onChange={(v) => setOverride(c.id, { subtitle: v })} />
                                        </div>
                                        <ImageField label={'Background'} value={o.image} onChange={(v) => setOverride(c.id, { image: v })} hint={'Empty: the category image.'} />
                                    </div>
                                );
                            })}
                        </div>
                    </Section>
                )}
                <Section title={'Texts'}>
                    <div className={'nx-ws-grid2'}>
                        <T label={'Title'} value={sl.title} max={80} onChange={(v) => set({ title: v })} hint={'{game} = the name of the game, e.g. "{game} Hosting".'} />
                        <T label={'Price line'} value={sl.price_text} max={120} onChange={(v) => set({ price_text: v })} hint={'{price} = the lowest price per month. Empty: hidden.'} />
                        <T label={'Button'} value={sl.button_label} max={30} onChange={(v) => set({ button_label: v })} placeholder={'Order now'} />
                        <T label={'Line under the button'} value={sl.note} max={80} onChange={(v) => set({ note: v })} placeholder={'DDoS protection included'} hint={'Empty: hidden.'} />
                        <T label={'Its icon'} value={sl.note_icon} max={40} onChange={(v) => set({ note_icon: v.toLowerCase() })} placeholder={'shield-halved'} hint={'A Font Awesome icon name.'} />
                        <div />
                        <T label={'Second button'} value={sl.second_label} max={30} onChange={(v) => set({ second_label: v })} placeholder={'Optional, e.g. Free trial'} />
                        <T label={'Second button link'} value={sl.second_url} max={500} onChange={(v) => set({ second_url: v })} placeholder={'/?free=new'} />
                    </div>
                </Section>
                <Section title={'Look'}>
                    <div className={'nx-ws-grid2'}>
                        <Field label={'Title style'}>
                            <select value={sl.style} onChange={(e) => set({ style: e.target.value as Slider['style'] })}>
                                <option value={'bold'}>BOLD ITALIC CAPITALS</option>
                                <option value={'clean'}>Clean – normal letters</option>
                            </select>
                        </Field>
                        <Field label={'Text position'}>
                            <select value={sl.align} onChange={(e) => set({ align: e.target.value as Slider['align'] })}>
                                <option value={'left'}>Left – image shows on the right</option>
                                <option value={'center'}>Centered</option>
                            </select>
                        </Field>
                        <Field label={'Height'}>
                            <select value={sl.height} onChange={(e) => set({ height: e.target.value as Slider['height'] })}>
                                <option value={'medium'}>Medium</option>
                                <option value={'tall'}>Tall</option>
                                <option value={'full'}>Full screen</option>
                            </select>
                        </Field>
                        <Field label={'Change effect'}>
                            <select value={sl.effect} onChange={(e) => set({ effect: e.target.value as Slider['effect'] })}>
                                <option value={'fade'}>Fade</option>
                                <option value={'slide'}>Slide</option>
                                <option value={'zoom'}>Fade and zoom</option>
                            </select>
                        </Field>
                    </div>
                    <Field label={`Image darkness: ${sl.overlay}%`} hint={'Darker keeps the text readable on bright images.'}>
                        <input type={'range'} min={0} max={95} step={5} value={sl.overlay} onChange={(e) => set({ overlay: Number(e.target.value) })} />
                    </Field>
                    <Switch label={'Location flags'} hint={'Round flags of the countries the game can be ordered in.'} on={sl.flags} onChange={(v) => set({ flags: v })} />
                    <Switch label={'Change slides automatically'} hint={'Stops while the mouse is over the slider.'} on={sl.autoplay} onChange={(v) => set({ autoplay: v })} />
                    {sl.autoplay && (
                        <Field label={`Next game after: ${sl.interval} seconds`}>
                            <input type={'range'} min={3} max={30} value={sl.interval} onChange={(e) => set({ interval: Number(e.target.value) })} />
                        </Field>
                    )}
                </Section>
            </div>
        </Card>
    );
}

function GeneralTab({ c, set, data }: { c: Config; set: (c: Config) => void; data: Data }) {
    const h = c.hero;
    const hero = (p: Partial<Config['hero']>) => set({ ...c, hero: { ...h, ...p } });
    const slider = (p: Partial<Slider>) => hero({ slider: { ...h.slider, ...p } });
    return (
        <>
            <Card>
                <Bar title={'Hero'} sub={'The big first screen of /home. The highlighted words get the gradient of the theme colours.'} />
                <div className={'nx-bm-pad'}>
                    <T label={'Badge'} value={h.badge} max={60} onChange={(v) => hero({ badge: v })} hint={'The small pill above the title. Empty: hidden.'} />
                    <T label={'Title'} value={h.title} max={120} onChange={(v) => hero({ title: v })} />
                    <T label={'Highlighted words'} value={h.highlight} max={60} onChange={(v) => hero({ highlight: v })} hint={'A part of the title shown with a gradient, e.g. "Game Panel".'} />
                    <T label={'Text'} value={h.subtitle} max={400} area onChange={(v) => hero({ subtitle: v })} />
                    <ImageField label={'Hero image'} value={h.image} onChange={(v) => hero({ image: v })} hint={'Wide image, at least 1920×1080. Empty: the built-in Nexora hero image.'} />
                    <Field label={`Image darkness: ${h.overlay}%`} hint={'Darker keeps the text readable on bright images.'}>
                        <input type={'range'} min={0} max={95} step={5} value={h.overlay} onChange={(e) => hero({ overlay: Number(e.target.value) })} />
                    </Field>
                    <Field label={'Layout'}>
                        <div className={'nx-ws-layouts'}>
                            {LAYOUTS.map(([id, name, text]) => (
                                <button key={id} type={'button'} className={'nx-ws-layout' + (h.layout === id ? ' is-on' : '')} aria-pressed={h.layout === id} onClick={() => hero({ layout: id })}>
                                    <span className={'nx-ws-layout-art'} dangerouslySetInnerHTML={{ __html: layoutArt(id) }} />
                                    <b>{name}</b>
                                    <small>{text}</small>
                                </button>
                            ))}
                        </div>
                    </Field>
                    {h.layout === 'slider' && (
                        <p className={'nx-ws-note'}><Fa icon={'circle-info'} /> The Game Slider settings are in the next card. The title, text, image and buttons above are only used while no game is for sale yet.</p>
                    )}
                    {h.layout === 'split' && (
                        <div className={'nx-ws-inline is-field'}>
                            <Toggle on={h.mockup} onChange={(v) => hero({ mockup: v })} label={'Panel preview'} /> <span>Animated panel preview</span>
                        </div>
                    )}
                    <div className={'nx-ws-grid2'}>
                        <T label={'Main button'} value={h.cta1_label} max={30} onChange={(v) => hero({ cta1_label: v })} />
                        <T label={'Main button link'} value={h.cta1_url} max={500} onChange={(v) => hero({ cta1_url: v })} placeholder={'#plans'} />
                        <T label={'Second button'} value={h.cta2_label} max={30} onChange={(v) => hero({ cta2_label: v })} />
                        <T label={'Second button link'} value={h.cta2_url} max={500} onChange={(v) => hero({ cta2_url: v })} placeholder={'/'} />
                    </div>
                    <Section title={'Numbers under the buttons'}>
                        <Switch label={'Show live numbers'} hint={'Plans, Active Servers and Registered Users of this panel (updated every few minutes). Turn off to write your own numbers.'} on={h.live_stats} onChange={(v) => hero({ live_stats: v })} />
                        {!h.live_stats && <ListEditor
                            items={h.stats}
                            onChange={(v) => hero({ stats: v })}
                            max={4}
                            addLabel={'Add number'}
                            make={() => ({ value: '', label: '' })}
                            title={(s) => s.value || 'New'}
                            render={(s, setS) => (
                                <div className={'nx-ws-grid2'}>
                                    <T label={'Value'} value={s.value} max={20} onChange={(v) => setS({ ...s, value: v })} placeholder={'99.9%'} />
                                    <T label={'Label'} value={s.label} max={40} onChange={(v) => setS({ ...s, label: v })} placeholder={'Uptime'} />
                                </div>
                            )}
                        />}
                    </Section>
                </div>
            </Card>
            {h.layout === 'slider' && h.slider && <SliderSettings sl={h.slider} set={slider} categories={data.categories ?? []} />}
            <Card>
                <Bar title={'Trustpilot badge'} sub={'Shown right under the hero title so visitors see how happy your customers are. Use the real numbers from your Trustpilot page.'} />
                <div className={'nx-bm-pad'}>
                    <Switch label={'Show the Trustpilot badge'} on={h.trustpilot.on} onChange={(v) => hero({ trustpilot: { ...h.trustpilot, on: v } })} />
                    <div className={'nx-ws-grid2'}>
                        <T label={'Rating word'} value={h.trustpilot.label} max={30} onChange={(v) => hero({ trustpilot: { ...h.trustpilot, label: v } })} placeholder={'Excellent'} />
                        <T label={'Score (0 – 5)'} value={h.trustpilot.score} max={4} onChange={(v) => hero({ trustpilot: { ...h.trustpilot, score: v.replace(/[^0-9.]/g, '') } })} placeholder={'4.8'} />
                        <T label={'Number of reviews'} value={h.trustpilot.count} max={20} onChange={(v) => hero({ trustpilot: { ...h.trustpilot, count: v } })} placeholder={'1,000+'} />
                        <T label={'Trustpilot page link'} value={h.trustpilot.url} max={500} onChange={(v) => hero({ trustpilot: { ...h.trustpilot, url: v } })} placeholder={'https://www.trustpilot.com/review/your-site.com'} />
                    </div>
                </div>
            </Card>
            <Card>
                <Bar title={'Announcement bar'} sub={'A thin coloured bar above the navbar, e.g. a Discord invite or a sale. Visitors can close it.'} />
                <div className={'nx-bm-pad'}>
                    <Switch label={'Show the announcement bar'} on={c.announce.on} onChange={(v) => set({ ...c, announce: { ...c.announce, on: v } })} />
                    <T label={'Text'} value={c.announce.text} max={160} onChange={(v) => set({ ...c, announce: { ...c.announce, text: v } })} />
                    <div className={'nx-ws-grid2'}>
                        <T label={'Button'} value={c.announce.button_label} max={30} onChange={(v) => set({ ...c, announce: { ...c.announce, button_label: v } })} placeholder={'Join Now'} />
                        <T label={'Button link'} value={c.announce.url} max={500} onChange={(v) => set({ ...c, announce: { ...c.announce, url: v } })} placeholder={'https://discord.gg/…'} />
                    </div>
                </div>
            </Card>
            <Card>
                <Bar title={'Brand & SEO'} sub={`Logo, colours and fonts come from the Theme Editor. Name empty: "${data.site_name}".`} />
                <div className={'nx-bm-pad'}>
                    <div className={'nx-ws-grid2'}>
                        <T label={'Website name'} value={c.brand.name} max={40} onChange={(v) => set({ ...c, brand: { ...c.brand, name: v } })} placeholder={data.site_name} />
                        <T label={'Tagline'} value={c.brand.tagline} max={160} onChange={(v) => set({ ...c, brand: { ...c.brand, tagline: v } })} />
                    </div>
                    <T label={'Browser title'} value={c.seo.title} max={80} onChange={(v) => set({ ...c, seo: { ...c.seo, title: v } })} placeholder={`${data.site_name} · ${c.brand.tagline}`} />
                    <T label={'Search engine description'} value={c.seo.description} max={300} area onChange={(v) => set({ ...c, seo: { ...c.seo, description: v } })} placeholder={c.hero.subtitle} />
                </div>
            </Card>
        </>
    );
}

function SectionsTab({ c, set, data }: { c: Config; set: (c: Config) => void; data: Data }) {
    const head = (k: 'games' | 'plans' | 'locations' | 'reviews' | 'cta' | 'features' | 'faq' | 'news') => (
        <div className={'nx-ws-grid2'}>
            <T label={'Title'} value={(c[k] as { title: string }).title} max={100} onChange={(v) => set({ ...c, [k]: { ...c[k], title: v } } as Config)} />
            {k !== 'cta' && <T label={'Text under the title'} value={(c[k] as { subtitle: string }).subtitle} max={300} onChange={(v) => set({ ...c, [k]: { ...c[k], subtitle: v } } as Config)} />}
        </div>
    );
    return (
        <>
            <Card>
                <Bar title={'Sections and their order'} sub={'Turn sections on or off and move them. The hero is always first.'} />
                <div className={'nx-bm-pad nx-ws-sections'}>
                    {c.sections.map((s, i) => (
                        <div key={s.id} className={'nx-ws-sec'} data-off={!s.on || undefined}>
                            <Fa icon={SECTION_INFO[s.id]?.[0] ?? 'square'} />
                            <span>{SECTION_INFO[s.id]?.[1] ?? s.id}</span>
                            <button type={'button'} className={'esp-kebab-btn'} disabled={i === 0} onClick={() => set({ ...c, sections: move(c.sections, i, -1) })} aria-label={'Up'}><Fa icon={'arrow-up'} /></button>
                            <button type={'button'} className={'esp-kebab-btn'} disabled={i === c.sections.length - 1} onClick={() => set({ ...c, sections: move(c.sections, i, 1) })} aria-label={'Down'}><Fa icon={'arrow-down'} /></button>
                            <Toggle on={s.on} onChange={(v) => set({ ...c, sections: c.sections.map((x) => (x.id === s.id ? { ...x, on: v } : x)) })} label={s.id} />
                        </div>
                    ))}
                </div>
            </Card>
            <Card>
                <Bar title={'Games'} sub={'Shows the eggs with their logos and images (Theme Editor → Eggs). None picked: the eggs of your plans.'} />
                <div className={'nx-bm-pad'}>
                    {head('games')}
                    <Field label={'Eggs to show'} hint={`${c.games.eggs.length || 'Automatic'}${c.games.eggs.length ? ' picked' : ''}`}>
                        <div className={'nx-bm-chips'}>
                            {data.eggs.map((e) => {
                                const on = c.games.eggs.includes(e.id);
                                return (
                                    <button key={e.id} type={'button'} className={'nx-bm-chip' + (on ? ' is-on' : '')}
                                        onClick={() => set({ ...c, games: { ...c.games, eggs: on ? c.games.eggs.filter((x) => x !== e.id) : [...c.games.eggs, e.id] } })}>
                                        {on && <Fa icon={'check'} />} {e.name}
                                    </button>
                                );
                            })}
                        </div>
                    </Field>
                    <Field label={`Most games shown: ${c.games.max}`}>
                        <input type={'range'} min={4} max={60} value={c.games.max} onChange={(e) => set({ ...c, games: { ...c.games, max: Number(e.target.value) } })} />
                    </Field>
                </div>
            </Card>
            <Card>
                <Bar title={'Plans'} sub={'Categories and plans come from Admin → Billing Module.'} />
                <div className={'nx-bm-pad'}>{head('plans')}</div>
            </Card>
            <Card>
                <Bar title={'News'} sub={'Posts shown as cards on /home. Add, edit and order them here.'} />
                <div className={'nx-bm-pad'}>
                    {head('news')}
                    <ListEditor
                        items={c.news.items}
                        onChange={(v) => set({ ...c, news: { ...c.news, items: v } })}
                        max={12}
                        addLabel={'Add post'}
                        make={() => ({ title: '', text: '', date: new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }), image: '', url: '' })}
                        title={(n) => n.title || 'New post'}
                        render={(n, setN) => (
                            <>
                                <div className={'nx-ws-grid2'}>
                                    <T label={'Title'} value={n.title} max={100} onChange={(v) => setN({ ...n, title: v })} />
                                    <T label={'Date'} value={n.date} max={40} onChange={(v) => setN({ ...n, date: v })} placeholder={'Oct 18, 2026'} />
                                </div>
                                <T label={'Text'} value={n.text} max={1000} area onChange={(v) => setN({ ...n, text: v })} />
                                <ImageField label={'Image'} value={n.image} onChange={(v) => setN({ ...n, image: v })} hint={'Optional, wide image.'} />
                                <T label={'Link'} value={n.url} max={500} onChange={(v) => setN({ ...n, url: v })} placeholder={'Optional: https://… or /home/news-post'} />
                            </>
                        )}
                    />
                </div>
            </Card>
            <Card>
                <Bar title={'Discord'} sub={'A banner with your invite. It is hidden while the invite link is empty.'} />
                <div className={'nx-bm-pad'}>
                    <T label={'Title'} value={c.discord.title} max={80} onChange={(v) => set({ ...c, discord: { ...c.discord, title: v } })} />
                    <T label={'Text'} value={c.discord.text} max={300} onChange={(v) => set({ ...c, discord: { ...c.discord, text: v } })} />
                    <div className={'nx-ws-grid2'}>
                        <T label={'Button'} value={c.discord.button_label} max={30} onChange={(v) => set({ ...c, discord: { ...c.discord, button_label: v } })} />
                        <T label={'Invite link'} value={c.discord.url} max={500} onChange={(v) => set({ ...c, discord: { ...c.discord, url: v } })} placeholder={'https://discord.gg/…'} />
                    </div>
                </div>
            </Card>
            <Card>
                <Bar title={'Locations'} sub={'Every location that has nodes, with its flag (from the short code, e.g. "de.fra").'} />
                <div className={'nx-bm-pad'}>{head('locations')}</div>
            </Card>
            <Card>
                <Bar title={'Reviews'} />
                <div className={'nx-bm-pad'}>
                    {head('reviews')}
                    <Switch label={'Customers can write reviews'} hint={'Signed in users send a review from /home; it is shown after you approve it (Reviews tab).'} on={c.reviews.submit} onChange={(v) => set({ ...c, reviews: { ...c.reviews, submit: v } })} />
                </div>
            </Card>
            <Card>
                <Bar title={'Call to action'} />
                <div className={'nx-bm-pad'}>
                    {head('cta')}
                    <T label={'Text'} value={c.cta.text} max={300} onChange={(v) => set({ ...c, cta: { ...c.cta, text: v } })} />
                    <div className={'nx-ws-grid2'}>
                        <T label={'Button'} value={c.cta.button_label} max={30} onChange={(v) => set({ ...c, cta: { ...c.cta, button_label: v } })} />
                        <T label={'Button link'} value={c.cta.button_url} max={500} onChange={(v) => set({ ...c, cta: { ...c.cta, button_url: v } })} />
                    </div>
                </div>
            </Card>
        </>
    );
}

function FeaturesTab({ c, set }: { c: Config; set: (c: Config) => void }) {
    return (
        <Card>
            <Bar title={'Features'} sub={'Cards with an icon (Font Awesome name, e.g. bolt, shield-halved, headset).'} />
            <div className={'nx-bm-pad'}>
                <div className={'nx-ws-grid2'}>
                    <T label={'Title'} value={c.features.title} max={80} onChange={(v) => set({ ...c, features: { ...c.features, title: v } })} />
                    <T label={'Text under the title'} value={c.features.subtitle} max={300} onChange={(v) => set({ ...c, features: { ...c.features, subtitle: v } })} />
                </div>
                <ListEditor
                    items={c.features.items}
                    onChange={(v) => set({ ...c, features: { ...c.features, items: v } })}
                    max={12}
                    addLabel={'Add feature'}
                    make={() => ({ icon: 'star', title: '', text: '' })}
                    title={(f) => <><Fa icon={f.icon || 'star'} /> {f.title || 'New feature'}</>}
                    render={(f, setF) => (
                        <>
                            <div className={'nx-ws-grid2'}>
                                <T label={'Icon'} value={f.icon} max={40} onChange={(v) => setF({ ...f, icon: v.toLowerCase().replace(/[^a-z0-9-]/g, '') })} />
                                <T label={'Title'} value={f.title} max={60} onChange={(v) => setF({ ...f, title: v })} />
                            </div>
                            <T label={'Text'} value={f.text} max={300} area onChange={(v) => setF({ ...f, text: v })} />
                        </>
                    )}
                />
            </div>
        </Card>
    );
}

function FaqTab({ c, set }: { c: Config; set: (c: Config) => void }) {
    return (
        <Card>
            <Bar title={'Frequently asked questions'} />
            <div className={'nx-bm-pad'}>
                <div className={'nx-ws-grid2'}>
                    <T label={'Title'} value={c.faq.title} max={80} onChange={(v) => set({ ...c, faq: { ...c.faq, title: v } })} />
                    <T label={'Text under the title'} value={c.faq.subtitle} max={300} onChange={(v) => set({ ...c, faq: { ...c.faq, subtitle: v } })} />
                </div>
                <ListEditor
                    items={c.faq.items}
                    onChange={(v) => set({ ...c, faq: { ...c.faq, items: v } })}
                    max={40}
                    addLabel={'Add question'}
                    make={() => ({ q: '', a: '' })}
                    title={(q) => q.q || 'New question'}
                    render={(q, setQ) => (
                        <>
                            <T label={'Question'} value={q.q} max={200} onChange={(v) => setQ({ ...q, q: v })} />
                            <T label={'Answer'} value={q.a} max={2000} area onChange={(v) => setQ({ ...q, a: v })} />
                        </>
                    )}
                />
            </div>
        </Card>
    );
}

function FooterTab({ c, set, data }: { c: Config; set: (c: Config) => void; data: Data }) {
    const f = c.footer;
    const foot = (p: Partial<Config['footer']>) => set({ ...c, footer: { ...f, ...p } });
    return (
        <>
            <Card>
                <Bar title={'Navbar'} sub={'Links in the middle of the navbar. Pages set to "Navbar" are added after them. Sign In / Sign Up or the profile picture and name are on the right.'} />
                <div className={'nx-bm-pad'}>
                    <Field label={'Navbar style'} hint={'Transparent and Floating sit on top of the hero of the home page; on the other pages Transparent is a normal bar.'}>
                        <div className={'nx-ws-layouts'}>
                            {NAV_STYLES.map(([id, name, text]) => (
                                <button key={id} type={'button'} className={'nx-ws-layout' + ((c.navbar.style ?? 'solid') === id ? ' is-on' : '')} aria-pressed={(c.navbar.style ?? 'solid') === id} onClick={() => set({ ...c, navbar: { ...c.navbar, style: id } })}>
                                    <span className={'nx-ws-layout-art'} dangerouslySetInnerHTML={{ __html: navArt(id) }} />
                                    <b>{name}</b>
                                    <small>{text}</small>
                                </button>
                            ))}
                        </div>
                    </Field>
                    <Switch label={'Hide while scrolling down'} hint={'The navbar slides away while the visitor scrolls down and comes back as soon as they scroll up.'} on={Boolean(c.navbar.auto_hide)} onChange={(v) => set({ ...c, navbar: { ...c.navbar, auto_hide: v } })} />
                    <LinkRows links={c.navbar.links} max={8} tab onChange={(v) => set({ ...c, navbar: { ...c.navbar, links: v } })} />
                    <Switch label={'Dark / light mode button'} on={c.navbar.mode_toggle} onChange={(v) => set({ ...c, navbar: { ...c.navbar, mode_toggle: v } })} />
                </div>
            </Card>
            <Card>
                <Bar title={'Footer'} sub={'Pages set to "Footer" are listed in the Legal column.'} />
                <div className={'nx-bm-pad'}>
                    <T label={'About text'} value={f.about} max={400} area onChange={(v) => foot({ about: v })} />
                    <div className={'nx-ws-grid2'}>
                        <T label={'Contact e-mail'} value={f.email} max={120} onChange={(v) => foot({ email: v.trim() })} placeholder={'support@example.com'} />
                        <T label={'Copyright line'} value={f.copyright} max={120} onChange={(v) => foot({ copyright: v })} placeholder={`© ${new Date().getFullYear()} ${data.site_name}. All rights reserved.`} />
                    </div>
                    <T label={'Company address'} value={f.address} max={200} area onChange={(v) => foot({ address: v })} placeholder={'Company Ltd.\n123 Main Street\n10001 New York, USA'} />
                    <Section title={'Link columns'}>
                        <ListEditor
                            items={f.columns}
                            onChange={(v) => foot({ columns: v })}
                            max={4}
                            addLabel={'Add column'}
                            make={() => ({ title: '', links: [] })}
                            title={(col) => col.title || 'New column'}
                            render={(col, setCol) => (
                                <>
                                    <T label={'Column title'} value={col.title} max={40} onChange={(v) => setCol({ ...col, title: v })} />
                                    <LinkRows links={col.links} max={10} onChange={(v) => setCol({ ...col, links: v })} />
                                </>
                            )}
                        />
                    </Section>
                    <Section title={'Social links'}>
                        <ListEditor
                            items={f.socials}
                            onChange={(v) => foot({ socials: v })}
                            max={10}
                            addLabel={'Add social link'}
                            make={() => ({ icon: 'discord', url: 'https://' })}
                            title={(s) => s.icon}
                            render={(s, setS) => (
                                <div className={'nx-ws-grid2'}>
                                    <Field label={'Network'}>
                                        <select value={s.icon} onChange={(e) => setS({ ...s, icon: e.target.value })}>
                                            {data.socials.map((x) => <option key={x} value={x}>{x}</option>)}
                                        </select>
                                    </Field>
                                    <T label={'Link'} value={s.url} max={500} onChange={(v) => setS({ ...s, url: v })} />
                                </div>
                            )}
                        />
                    </Section>
                </div>
            </Card>
        </>
    );
}

/* ------------------------------------------------------------------ languages (1.66.0) */

/** Every text of the website, for the "original text" suggestions. */
function siteTexts(c: Config): string[] {
    const out = new Set<string>();
    const skip = /^(https?:|\/|#|mailto:)/;
    const walk = (v: unknown, key = '') => {
        if (typeof v === 'string') {
            const t = v.trim();
            if (t.length > 1 && !skip.test(t) && !/^(url|image|icon|avatar|date|email)$/.test(key)) out.add(t);
        } else if (Array.isArray(v)) v.forEach((x) => walk(x, key));
        else if (v && typeof v === 'object') Object.entries(v).forEach(([k, x]) => k !== 'i18n' && k !== 'sections' && walk(x, k));
    };
    walk(c);
    return [...out];
}

function LanguagesTab({ c, set }: { c: Config; set: (c: Config) => void }) {
    const i = c.i18n ?? { source: 'en', auto: true, custom: [] };
    const tr = (p: Partial<Config['i18n']>) => set({ ...c, i18n: { ...i, ...p } });
    const others = LANGUAGES.filter((l) => l.code !== i.source);
    const [lang, setLang] = useState<string>(others[0]?.code ?? 'sr');
    const rows = i.custom.filter((r) => r.lang === lang);
    const texts = siteTexts(c);
    const name = (code: string) => LANGUAGES.find((l) => l.code === code)?.label ?? code;
    return (
        <>
            <Card>
                <Bar title={'Languages'} sub={'The language switcher in the navbar really translates the website: the texts, the buttons, the prices and the cookie banner. The languages in the list are the ones turned on in Theme Editor → Dashboard → Languages.'} />
                <div className={'nx-bm-pad'}>
                    <div className={'nx-ws-grid2'}>
                        <Field label={'Your texts are written in'} hint={'Visitors who pick this language see your texts exactly as you wrote them.'}>
                            <select value={i.source} onChange={(e) => tr({ source: e.target.value })}>
                                {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
                            </select>
                        </Field>
                        <div className={'nx-ws-inline is-field'}>
                            <Toggle on={i.auto} onChange={(v) => tr({ auto: v })} label={'Built-in translations'} /> <span>Built-in translations</span>
                        </div>
                    </div>
                    <p className={'nx-ws-note'}>
                        <Fa icon={'circle-info'} /> Built-in: the buttons, labels, prices, the cookie banner and every default text of the website, in 16 languages (Srpski, Hrvatski, Deutsch, Español, Français, Русский, Italiano, Português, Polski, Türkçe, Nederlands, Română, Български, Українська, Čeština, Magyar); the buttons and the cookie banner in the other languages too. Texts you changed yourself: add them below.
                    </p>
                </div>
            </Card>
            <Card>
                <Bar title={'Your translations'} sub={'Your own texts (titles, features, FAQ, slides...) in other languages. They also replace a built-in translation of the same text.'} />
                <div className={'nx-bm-pad'}>
                    <Field label={'Language'}>
                        <select value={lang} onChange={(e) => setLang(e.target.value)}>
                            {others.map((l) => {
                                const n = i.custom.filter((r) => r.lang === l.code).length;
                                return <option key={l.code} value={l.code}>{l.label}{n ? ` (${n})` : ''}</option>;
                            })}
                        </select>
                    </Field>
                    <datalist id={'nx-ws-texts'}>
                        {texts.map((t) => <option key={t} value={t} />)}
                    </datalist>
                    <ListEditor
                        items={rows}
                        onChange={(v) => tr({ custom: [...i.custom.filter((r) => r.lang !== lang), ...v.map((r) => ({ ...r, lang }))] })}
                        max={Math.max(0, 600 - (i.custom.length - rows.length))}
                        addLabel={`Add a ${name(lang)} translation`}
                        make={() => ({ lang, from: '', to: '' })}
                        title={(r) => (r.from ? (r.from.length > 60 ? r.from.slice(0, 60) + '…' : r.from) : 'New translation')}
                        render={(r, setR) => (
                            <div className={'nx-ws-grid2'}>
                                <Field label={'Original text'} hint={'Exactly as on the website. Start typing to pick one of your texts.'}>
                                    <input className={'esp-input'} list={'nx-ws-texts'} value={r.from} maxLength={600} onChange={(e) => setR({ ...r, from: e.target.value })} />
                                </Field>
                                <T label={`In ${name(lang)}`} value={r.to} max={600} area onChange={(v) => setR({ ...r, to: v })} />
                            </div>
                        )}
                    />
                </div>
            </Card>
        </>
    );
}

/* ------------------------------------------------------------------ pages */

function PageModal({ initial, onClose, onSaved }: { initial: Partial<Page>; onClose: () => void; onSaved: () => void }) {
    const [p, setP] = useState<Page>({ slug: '', title: '', type: 'page', content: '', url: '', new_tab: false, place: 'footer', sort: 0, visible: true, ...initial } as Page);
    const [busy, setBusy] = useState(false);
    const save = async () => {
        setBusy(true);
        try {
            await request('POST', `${API}/pages`, p);
            toast.success('Page saved.');
            onSaved();
            onClose();
        } catch (e) {
            toast.error(errorText(e));
            setBusy(false);
        }
    };
    const slug = (p.slug || p.title).toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-');
    return (
        <Modal
            wide
            title={p.id ? `Edit ${initial.title}` : 'New page'}
            text={'A text page (Terms, Privacy, About…) or a redirect (e.g. /home/discord → your Discord invite).'}
            onClose={onClose}
            busy={busy}
            footer={<><Btn onClick={onClose} disabled={busy}>Cancel</Btn><Btn primary icon={'check'} busy={busy} disabled={!p.title.trim()} onClick={() => void save()}>Save</Btn></>}
        >
            <div className={'nx-segment nx-bm-seg'}>
                <button type={'button'} data-active={p.type === 'page'} onClick={() => setP({ ...p, type: 'page' })}><Fa icon={'file-lines'} /> Page</button>
                <button type={'button'} data-active={p.type === 'redirect'} onClick={() => setP({ ...p, type: 'redirect' })}><Fa icon={'diamond-turn-right'} /> Redirect</button>
            </div>
            <div className={'nx-ws-grid2'}>
                <T label={'Title'} value={p.title} max={120} onChange={(v) => setP({ ...p, title: v })} placeholder={'Terms of Service'} />
                <T label={'Address'} value={p.slug} max={80} onChange={(v) => setP({ ...p, slug: v })} placeholder={slug || 'terms'} hint={<>/home/<b>{slug || '…'}</b></>} />
            </div>
            {p.type === 'page' ? (
                <Field label={'Content'} hint={'Markdown: ## Heading, **bold**, *italic*, - list, [link](https://…). HTML is removed.'}>
                    <textarea className={'nx-ws-md'} value={p.content} onChange={(e) => setP({ ...p, content: e.target.value })} placeholder={'## 1. Introduction\nThese terms apply to…'} />
                </Field>
            ) : (
                <>
                    <T label={'Redirect to'} value={p.url} max={500} onChange={(v) => setP({ ...p, url: v })} placeholder={'https://discord.gg/… or /?billing=games'} />
                    <Switch label={'Open in a new tab'} hint={'For links in the navbar and footer.'} on={p.new_tab} onChange={(v) => setP({ ...p, new_tab: v })} />
                </>
            )}
            <div className={'nx-ws-grid2'}>
                <Field label={'Show the link in'}>
                    <select value={p.place} onChange={(e) => setP({ ...p, place: e.target.value as Page['place'] })}>
                        <option value={'footer'}>Footer (Legal)</option>
                        <option value={'navbar'}>Navbar</option>
                        <option value={'both'}>Navbar and footer</option>
                        <option value={'none'}>Nowhere – only by its address</option>
                    </select>
                </Field>
                <Field label={'Order'} hint={'Lower numbers come first.'}>
                    <input className={'esp-input'} type={'number'} min={0} value={p.sort} onChange={(e) => setP({ ...p, sort: Math.max(0, Number(e.target.value) || 0) })} />
                </Field>
            </div>
            <Switch label={'Published'} hint={'Unpublished pages give a 404.'} on={p.visible} onChange={(v) => setP({ ...p, visible: v })} />
        </Modal>
    );
}

function PagesTab({ data, reload }: { data: Data; reload: () => void }) {
    const [editing, setEditing] = useState<Partial<Page> | null>(null);
    const remove = async (p: Page) => {
        if (!(await askConfirm({ title: `Delete ${p.title}?`, text: `/home/${p.slug} will give a 404.`, tone: 'danger', icon: 'trash', confirm: 'Delete' }))) return;
        try {
            await request('POST', `${API}/pages/${p.id}/delete`);
            reload();
        } catch (e) {
            toast.error(errorText(e));
        }
    };
    return (
        <>
            <div className={'nx-bm-admin-head'}>
                <p>Text pages and redirects on /home/&lt;address&gt;.</p>
                <Btn primary icon={'plus'} onClick={() => setEditing({})}>New page</Btn>
            </div>
            <Card>
                {data.pages.length === 0 ? (
                    <Empty icon={'file-lines'} title={'No pages yet'} text={'Add Terms of Service, Privacy Policy or a redirect to your Discord.'} />
                ) : (
                    <div className={'nx-bm-table'}>
                        {data.pages.map((p) => (
                            <div key={p.id} className={'esp-tr nx-ws-page-row'} data-hidden={!p.visible || undefined}>
                                <span className={'nx-bm-plan-cell'}>
                                    <span className={'nx-bm-thumb'}><Fa icon={p.type === 'redirect' ? 'diamond-turn-right' : 'file-lines'} /></span>
                                    <span>
                                        <b>{p.title} {!p.visible && <em className={'esp-tag'}>Draft</em>}</b>
                                        <small>/home/{p.slug}{p.type === 'redirect' ? ` → ${p.url}` : ''}</small>
                                    </span>
                                </span>
                                <span className={'esp-tag'}>{p.type === 'redirect' ? 'Redirect' : 'Page'}</span>
                                <span className={'esp-tag'}>{{ none: 'Hidden link', navbar: 'Navbar', footer: 'Footer', both: 'Navbar + footer' }[p.place]}</span>
                                <Kebab items={[
                                    { label: 'Edit', icon: 'pen', onClick: () => setEditing(p) },
                                    { label: 'Open', icon: 'arrow-up-right-from-square', onClick: () => window.open(`/home/${p.slug}`, '_blank') },
                                    { label: 'Delete', icon: 'trash', danger: true, onClick: () => void remove(p) },
                                ]} />
                            </div>
                        ))}
                    </div>
                )}
            </Card>
            {editing && <PageModal initial={editing} onClose={() => setEditing(null)} onSaved={reload} />}
        </>
    );
}

/* ------------------------------------------------------------------ reviews */

function ReviewModal({ initial, onClose, onSaved }: { initial: Partial<Review>; onClose: () => void; onSaved: () => void }) {
    const [r, setR] = useState<Review>({ name: '', subtitle: '', avatar: '', rating: 5, text: '', approved: true, sort: 0, ...initial } as Review);
    const [busy, setBusy] = useState(false);
    const save = async () => {
        setBusy(true);
        try {
            await request('POST', `${API}/reviews`, r);
            toast.success('Review saved.');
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
            title={r.id ? 'Edit review' : 'Add a review'}
            text={'Add reviews your real customers gave you (e.g. on Discord or Trustpilot), with their permission.'}
            onClose={onClose}
            busy={busy}
            footer={<><Btn onClick={onClose} disabled={busy}>Cancel</Btn><Btn primary icon={'check'} busy={busy} disabled={!r.name.trim() || !r.text.trim()} onClick={() => void save()}>Save</Btn></>}
        >
            <div className={'nx-ws-grid2'}>
                <T label={'Name'} value={r.name} max={60} onChange={(v) => setR({ ...r, name: v })} />
                <T label={'Subtitle'} value={r.subtitle} max={80} onChange={(v) => setR({ ...r, subtitle: v })} placeholder={'Minecraft network owner'} />
            </div>
            <Field label={'Rating'}>
                <div className={'nx-ws-stars'}>
                    {[1, 2, 3, 4, 5].map((n) => (
                        <button key={n} type={'button'} data-on={n <= r.rating || undefined} onClick={() => setR({ ...r, rating: n })} aria-label={`${n} stars`}><Fa icon={'star'} /></button>
                    ))}
                </div>
            </Field>
            <T label={'Review'} value={r.text} max={600} area onChange={(v) => setR({ ...r, text: v })} />
            <ImageField label={'Picture'} value={r.avatar} onChange={(v) => setR({ ...r, avatar: v })} hint={'Optional. Empty: the first letter of the name, or the profile picture of the user.'} />
            <Switch label={'Shown on the website'} on={r.approved} onChange={(v) => setR({ ...r, approved: v })} />
        </Modal>
    );
}

function ReviewsTab({ data, reload }: { data: Data; reload: () => void }) {
    const [editing, setEditing] = useState<Partial<Review> | null>(null);
    const save = async (r: Review, patch: Partial<Review>) => {
        try {
            await request('POST', `${API}/reviews`, { ...r, ...patch });
            reload();
        } catch (e) {
            toast.error(errorText(e));
        }
    };
    const remove = async (r: Review) => {
        if (!(await askConfirm({ title: 'Delete this review?', tone: 'danger', icon: 'trash', confirm: 'Delete' }))) return;
        try {
            await request('POST', `${API}/reviews/${r.id}/delete`);
            reload();
        } catch (e) {
            toast.error(errorText(e));
        }
    };
    const waiting = data.reviews.filter((r) => !r.approved).length;
    return (
        <>
            <div className={'nx-bm-admin-head'}>
                <p>{waiting > 0 ? `${waiting} review${waiting === 1 ? '' : 's'} waiting for approval.` : 'Reviews shown on /home. Customers can send their own (Sections → Reviews).'}</p>
                <Btn primary icon={'plus'} onClick={() => setEditing({})}>Add review</Btn>
            </div>
            {data.reviews.length === 0 ? (
                <Card><Empty icon={'comments'} title={'No reviews yet'} text={'The Reviews section stays hidden until there is a review (or customers are allowed to write one).'} /></Card>
            ) : (
                <div className={'nx-ws-reviews'}>
                    {data.reviews.map((r) => (
                        <article key={r.id} className={'nx-ws-review'} data-waiting={!r.approved || undefined}>
                            <div className={'nx-ws-review-head'}>
                                <span className={'nx-ws-stars is-small'}>{[1, 2, 3, 4, 5].map((n) => <span key={n} data-on={n <= r.rating || undefined}><Fa icon={'star'} /></span>)}</span>
                                {!r.approved ? <span className={'esp-tag is-warn'}>Waiting</span> : <span className={'esp-tag is-ok'}>Shown</span>}
                                {r.user_id && <span className={'esp-tag'}>From a customer</span>}
                                <span className={'nx-toolbar-spacer'} />
                                <Kebab items={[
                                    { label: 'Approve', icon: 'check', hidden: r.approved, onClick: () => void save(r, { approved: true }) },
                                    { label: 'Hide', icon: 'eye-slash', hidden: !r.approved, onClick: () => void save(r, { approved: false }) },
                                    { label: 'Edit', icon: 'pen', onClick: () => setEditing(r) },
                                    { label: 'Delete', icon: 'trash', danger: true, onClick: () => void remove(r) },
                                ]} />
                            </div>
                            <p>{r.text}</p>
                            <b>{r.name}</b>
                            {r.subtitle && <small>{r.subtitle}</small>}
                            {!r.approved && <Btn primary icon={'check'} onClick={() => void save(r, { approved: true })}>Approve</Btn>}
                        </article>
                    ))}
                </div>
            )}
            {editing && <ReviewModal initial={editing} onClose={() => setEditing(null)} onSaved={reload} />}
        </>
    );
}

/* ------------------------------------------------------------------ page */

export default function WebsiteAdmin() {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const p = params();
    const tab = (TABS.some(([t]) => t === p.get('tab')) ? p.get('tab') : 'general') as Tab;
    const go = (t: Tab) => navigate({ to: '/', search: { website: 'admin', tab: t } as never });
    const { data, error, refetch } = useQuery({ queryKey: KEY, queryFn: () => request<Data>('GET', `${API}/`) });
    const [c, setC] = useState<Config | null>(null);
    const [dirty, setDirty] = useState(false);
    const [busy, setBusy] = useState(false);
    const reload = () => queryClient.invalidateQueries({ queryKey: KEY });

    /* 1.68.2: live preview next to the settings (open by default on wide screens, the choice is remembered). */
    const [preview, setPreview] = useState<boolean>(() => {
        try {
            const v = window.localStorage.getItem('nexora:ws-preview');
            if (v !== null) return v === '1';
        } catch {
            /* storage blocked */
        }
        return typeof window.matchMedia === 'function' && window.matchMedia('(min-width: 1200px)').matches;
    });
    const showPreview = (on: boolean) => {
        setPreview(on);
        try {
            window.localStorage.setItem('nexora:ws-preview', on ? '1' : '0');
        } catch {
            /* storage blocked */
        }
    };
    /** Reviews and pages are saved straight away: when they change the preview loads again. */
    const previewKey = useMemo(
        () => (data
            ? data.reviews.map((r) => `${r.id}:${r.approved ? 1 : 0}:${r.rating}:${r.sort}:${r.name}:${r.text.length}`).join('|') + '#'
                + data.pages.map((x) => `${x.id}:${x.visible ? 1 : 0}:${x.place}:${x.sort}:${x.title}:${x.url}`).join('|')
            : ''),
        [data]
    );

    useEffect(() => {
        if (data && !c) setC(data.config);
    }, [data, c]);
    useEffect(() => {
        document.title = 'Manage Website';
    }, []);
    useEffect(() => {
        if (!dirty) return;
        const warn = (e: BeforeUnloadEvent) => e.preventDefault();
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [dirty]);

    const set = (next: Config) => {
        setC(next);
        setDirty(true);
    };
    const save = async () => {
        if (!c) return;
        setBusy(true);
        try {
            const r = await request<{ config: Config }>('POST', `${API}/config`, { config: c });
            setC(r.config);
            setDirty(false);
            toast.success('Website saved.');
            reload();
        } catch (e) {
            toast.error(errorText(e));
        } finally {
            setBusy(false);
        }
    };
    const toggle = async (patch: { enabled?: boolean; guest_redirect?: boolean }) => {
        try {
            await request('POST', `${API}/toggle`, patch);
            toast.success('Saved. Reload the page to update the sidebar.');
            reload();
        } catch (e) {
            toast.error(errorText(e));
        }
    };
    const reset = async () => {
        if (!data || !(await askConfirm({ title: 'Reset the texts?', text: 'Hero, sections, features, FAQ, navbar and footer go back to the defaults (after you save). Pages and reviews stay.', tone: 'warn', icon: 'rotate-left', confirm: 'Reset' }))) return;
        set(data.defaults);
    };

    let body: ReactNode;
    if (error) {
        body = <Card><Empty icon={'triangle-exclamation'} title={'Could not load the website'} text={errorText(error)}><Btn onClick={() => void refetch()}>Retry</Btn></Empty></Card>;
    } else if (!data || !c) {
        body = <Card><Skeleton rows={6} /></Card>;
    } else if (tab === 'pages') body = <PagesTab data={data} reload={reload} />;
    else if (tab === 'reviews') body = <ReviewsTab data={data} reload={reload} />;
    else if (tab === 'sections') body = <SectionsTab c={c} set={set} data={data} />;
    else if (tab === 'features') body = <FeaturesTab c={c} set={set} />;
    else if (tab === 'faq') body = <FaqTab c={c} set={set} />;
    else if (tab === 'footer') body = <FooterTab c={c} set={set} data={data} />;
    else if (tab === 'languages') body = <LanguagesTab c={c} set={set} />;
    else body = <GeneralTab c={c} set={set} data={data} />;

    const configTab = tab !== 'pages' && tab !== 'reviews';
    const waiting = data ? data.reviews.filter((r) => !r.approved).length : 0;

    return (
        <div className={'nx-page nx-free nx-bm nx-bm-admin nx-ws'} data-wsp={preview && c ? '1' : undefined}>
            <PageHeader
                icon={'globe'}
                eyebrow={'Admin · All-in-One Website'}
                title={'Manage Website'}
                description={'Your public website on /home: website, billing and game panel in one place.'}
                actions={(
                    <>
                        <button type={'button'} className={'esp-btn'} data-active={preview || undefined} onClick={() => showPreview(!preview)}>
                            <Fa icon={'eye'} /> <span>{preview ? 'Hide preview' : 'Live preview'}</span>
                        </button>
                        <a className={'esp-btn'} href={'/home'} target={'_blank'} rel={'noopener noreferrer'}><Fa icon={'arrow-up-right-from-square'} /> <span>Open website</span></a>
                    </>
                )}
            />
            {data && (
                <div className={'nx-ws-status'}>
                    <div>
                        <Toggle on={data.enabled} onChange={(v) => void toggle({ enabled: v })} label={'Website'} />
                        <span><b>Website {data.enabled ? 'on' : 'off'}</b><small>{data.enabled ? 'Visitors see /home.' : 'Turn on to publish /home.'}</small></span>
                    </div>
                    <div>
                        <Toggle on={data.guest_redirect} onChange={(v) => void toggle({ guest_redirect: v })} label={'Guests to /home'} />
                        <span><b>Send guests to /home</b><small>Not signed in + "/" → /home</small></span>
                    </div>
                    {!data.billing && (
                        <p className={'nx-bm-alert is-bad'}>
                            <Fa icon={'triangle-exclamation'} /> The Billing Module is off. The website needs it (plans and checkout): turn it on in Admin → Billing Module → Payments & Settings.
                        </p>
                    )}
                </div>
            )}
            <div className={'nx-ws-split'}>
                <div className={'nx-ws-main'}>
                    <nav className={'nx-bm-nav is-admin'}>
                        {TABS.map(([id, icon, label]) => (
                            <button key={id} type={'button'} data-active={tab === id || undefined} onClick={() => go(id)}>
                                <Fa icon={icon} /> {label}
                                {id === 'reviews' && waiting > 0 && <em className={'is-warn'}>{waiting}</em>}
                            </button>
                        ))}
                    </nav>
                    {body}
                    {configTab && c && (
                        <div className={'nx-bm-savebar'} data-dirty={dirty || undefined}>
                            <span className={'nx-ws-dirty'}>{dirty ? <><Fa icon={'circle'} /> Unsaved changes</> : 'All changes saved'}</span>
                            <Btn icon={'rotate-left'} onClick={() => void reset()}>Defaults</Btn>
                            <Btn primary icon={'check'} busy={busy} disabled={!dirty} onClick={() => void save()}>Save website</Btn>
                        </div>
                    )}
                </div>
                {preview && c && (
                    <WebsitePreview config={c} tab={tab} refreshKey={previewKey} websiteOn={data?.enabled ?? false} onClose={() => showPreview(false)} />
                )}
            </div>
        </div>
    );
}
