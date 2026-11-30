/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:5d91e15eb7
 */
/*
 * 1.8.45 Dashboard → Welcome Header → Style "Hero": a large greeting card in the brand colour with a live clock,
 * a "Jump to anything" button (Ctrl+K) and, next to it, a "What's new" card with the announcements meant for the
 * dashboard (Theme Editor → Announcements). The classic header stays the default.
 */
import { useEffect, useState } from 'react';
import Fa from '@/nexora/Fa';
import { getNexoraConfig } from '@/nexora/config';
import type { Announcement } from '@/nexora/config';
import { getLang, t, useLang } from '@/nexora/i18n';
import { premiumClaims } from '@/nexora/premium/runtime';
import { AnnouncementCard, dashboardNews, useDismissed } from '@/nexora/Announcements';

const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

function greetingKey(): 'top.morning' | 'top.afternoon' | 'top.evening' {
    const h = new Date().getHours();
    return h >= 5 && h < 12 ? 'top.morning' : h >= 12 && h < 18 ? 'top.afternoon' : 'top.evening';
}

/** The time, refreshed at the start of every minute. */
function useNow(): Date {
    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        let timer = 0;
        const tick = () => {
            setNow(new Date());
            timer = window.setTimeout(tick, 60_000 - (Date.now() % 60_000) + 50);
        };
        timer = window.setTimeout(tick, 60_000 - (Date.now() % 60_000) + 50);
        return () => window.clearTimeout(timer);
    }, []);
    return now;
}

function Clock({ format }: { format: '12' | '24' | 'auto' }) {
    useLang();
    const now = useNow();
    const locale = getLang();
    const time = now.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', ...(format === 'auto' ? {} : { hour12: format === '12' }) });
    const date = now.toLocaleDateString(locale, { weekday: 'long', month: 'long', day: 'numeric' });
    return (
        <div className={'nx-wh-clock'} aria-label={`${time}, ${date}`}>
            <time dateTime={now.toISOString()}>{time}</time>
            <span>{date}</span>
        </div>
    );
}

/** "Good afternoon, {name}" with the name in its own colour. */
function Greeting({ title, name }: { title: string; name: string }) {
    const parts = title.split('{name}');
    return (
        <h1>
            {parts.map((p, i) => (
                <span key={i}>
                    {p}
                    {i < parts.length - 1 && <em>{name}</em>}
                </span>
            ))}
        </h1>
    );
}

/** Opens Spotlight (premium) or the top bar search; without either, focuses the dashboard search. */
function jump(topbar: boolean) {
    if (topbar || premiumClaims('mod+k')) {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', code: 'KeyK', ctrlKey: !mac, metaKey: mac, bubbles: true }));
        return;
    }
    const input = document.querySelector<HTMLInputElement>('.nx-dash .nx-search input');
    input?.focus();
    input?.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

export interface HeroOptions {
    label: string;
    clock: boolean;
    clockFormat: '12' | '24' | 'auto';
    jump: boolean;
    news: boolean;
    newsTitle: string;
    shapes: boolean;
}

export default function WelcomeHero({
    title,
    subtitle,
    name,
    options,
    topbar,
    admin,
}: {
    title: string;
    subtitle: string;
    name: string;
    options: HeroOptions;
    topbar: boolean;
    admin?: { on: boolean; toggle: () => void } | null;
}) {
    useLang();
    const config = getNexoraConfig();
    // The default title becomes a greeting for the time of day; a custom title is kept as written.
    const heading = title === 'Welcome back, {name}' || title === t('dash.welcome', { name: '{name}' }) ? t(greetingKey(), { name: '{name}' }) : title;
    const label = options.label || config.name || 'Pterodactyl';
    const [dismissed, dismiss] = useDismissed();
    const news: Announcement[] = options.news ? dashboardNews().filter((a) => !dismissed.includes(a.key)) : [];

    return (
        <div className={'nx-wh-row'} data-news={options.news ? '' : undefined}>
            <section className={'nx-wh'} data-shapes={options.shapes ? '' : undefined}>
                {options.shapes && (
                    <svg className={'nx-wh-shapes'} viewBox={'0 0 800 260'} preserveAspectRatio={'xMaxYMid slice'} aria-hidden>
                        <path d={'M520 -40 C 640 -60 760 -10 820 60 L 820 230 C 760 250 690 236 640 196 C 590 156 520 150 486 104 C 452 58 440 -28 520 -40 Z'} />
                        <circle cx={'520'} cy={'300'} r={'120'} />
                    </svg>
                )}
                <div className={'nx-wh-main'}>
                    <small className={'nx-wh-label'}>{label}</small>
                    <Greeting title={heading} name={name} />
                    {subtitle && <p>{subtitle}</p>}
                    {options.jump && (
                        <button type={'button'} className={'nx-wh-jump'} onClick={() => jump(topbar)}>
                            <Fa icon={'magnifying-glass'} />
                            <span>{t('dash.jump')}</span>
                            <kbd>{mac ? '⌘K' : 'Ctrl+K'}</kbd>
                        </button>
                    )}
                </div>
                <div className={'nx-wh-side'}>
                    {options.clock && <Clock format={options.clockFormat} />}
                    {admin && (
                        <label className={'nx-wh-switch'}>
                            <span>{t('dash.othersShort')}</span>
                            <button type={'button'} className={'nx-switch'} role={'switch'} aria-checked={admin.on} onClick={admin.toggle}>
                                <span />
                            </button>
                        </label>
                    )}
                </div>
            </section>
            {options.news && (
                <section className={'nx-wh-news'}>
                    <header>
                        <span className={'nx-wh-news-ico'}>
                            <Fa icon={'wand-magic-sparkles'} />
                        </span>
                        <h2>{options.newsTitle || t('dash.news')}</h2>
                    </header>
                    {news.length === 0 ? (
                        <p className={'nx-wh-news-empty'}>{t('dash.newsEmpty')}</p>
                    ) : (
                        <div className={'nx-wh-news-list'}>
                            {news.map((a) => (
                                <AnnouncementCard key={a.key} a={{ ...a, style: 'minimal' }} onClose={() => dismiss(a.key)} />
                            ))}
                        </div>
                    )}
                </section>
            )}
        </div>
    );
}
