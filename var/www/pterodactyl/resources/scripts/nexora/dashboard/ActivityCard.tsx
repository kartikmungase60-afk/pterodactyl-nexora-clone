/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:a3bf23f0aa
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import Fa from '@/nexora/Fa';
import { request } from '@/nexora/dashboard/api';
import { CATEGORY } from '@/nexora/activity/ActivityPage';
import type { ActivityEntry } from '@/nexora/activity/ActivityPage';
import { t, useLang } from '@/nexora/i18n';

/** Recent activity box next to the server list (Theme Editor → Dashboard → Recent Activity). */

function relative(ts: string, lang: string): string {
    const seconds = Math.round((Date.parse(ts) - Date.now()) / 1000);
    const abs = Math.abs(seconds);
    const units: [Intl.RelativeTimeFormatUnit, number][] = [
        ['day', 86_400],
        ['hour', 3600],
        ['minute', 60],
    ];
    try {
        const rtf = new Intl.RelativeTimeFormat(lang || undefined, { numeric: 'auto' });
        for (const [unit, size] of units) {
            if (abs >= size) return rtf.format(Math.round(seconds / size), unit);
        }
        return rtf.format(0, 'second');
    } catch {
        return new Date(ts).toLocaleString();
    }
}

export default function ActivityCard({ count }: { count: number }) {
    const lang = useLang();
    const navigate = useNavigate();
    const [page, setPage] = useState(0);
    const { data, isLoading, isError } = useQuery({
        queryKey: ['nexora', 'dash-activity'],
        queryFn: () => request<{ items: ActivityEntry[] }>('GET', '/nexora/api/activity?page=1'),
        staleTime: 30_000,
        refetchInterval: 60_000,
        retry: 1,
    });

    const items = data?.items ?? [];
    const pages = Math.max(1, Math.ceil(items.length / count));
    const current = Math.min(page, pages - 1);
    const visible = items.slice(current * count, current * count + count);

    return (
        <section className={'nx-actbox'} aria-label={t('dash.activity')}>
            <header className={'nx-actbox-head'}>
                <div>
                    <h3>{t('dash.activity')}</h3>
                    {items.length > 0 && <p>{t('dash.activityCount', { n: items.length })}</p>}
                </div>
                <a
                    href={'/account/activity'}
                    className={'nx-actbox-all'}
                    title={t('dash.activityAll')}
                    onClick={(e) => {
                        if (e.button !== 0 || e.metaKey || e.ctrlKey) return;
                        e.preventDefault();
                        navigate({ to: '/account/activity' as never });
                    }}
                >
                    <Fa icon={'arrow-up-right-from-square'} />
                </a>
            </header>

            {isLoading && (
                <ul className={'nx-actbox-list'}>
                    {Array.from({ length: count }).map((_, i) => (
                        <li key={i} className={'nx-actbox-row'}>
                            <span className={'nx-actbox-dot'} />
                            <span className={'nx-skel'} style={{ width: '70%' }} />
                        </li>
                    ))}
                </ul>
            )}
            {isError && <p className={'nx-actbox-empty'}>{t('dash.activityError')}</p>}
            {data && items.length === 0 && <p className={'nx-actbox-empty'}>{t('dash.activityNone')}</p>}

            {visible.length > 0 && (
                <ul className={'nx-actbox-list'}>
                    {visible.map((item) => {
                        const cat = CATEGORY[item.category] ?? CATEGORY.other;
                        const failed = /fail|blocked/.test(item.event);
                        return (
                            <li key={item.id} className={'nx-actbox-row'} style={{ ['--tone' as string]: failed ? '#ef4444' : cat.tone }}>
                                <span className={'nx-actbox-dot'} aria-hidden />
                                <div className={'nx-actbox-main'}>
                                    <strong title={item.text}>{item.text}</strong>
                                    <small>
                                        {cat.label}
                                        {item.ip && (
                                            <>
                                                {' · '}
                                                <span className={'nx-ip'}>{item.ip}</span>
                                            </>
                                        )}
                                    </small>
                                </div>
                                <time dateTime={item.timestamp} title={new Date(item.timestamp).toLocaleString()}>
                                    {relative(item.timestamp, lang)}
                                </time>
                            </li>
                        );
                    })}
                </ul>
            )}

            {pages > 1 && (
                <footer className={'nx-actbox-foot'}>
                    <span>{t('dash.activityPage', { a: current + 1, b: pages })}</span>
                    <div>
                        <button type={'button'} disabled={current === 0} onClick={() => setPage(current - 1)} title={t('dash.activityPrev')} aria-label={t('dash.activityPrev')}>
                            <Fa icon={'chevron-left'} />
                        </button>
                        <button type={'button'} disabled={current >= pages - 1} onClick={() => setPage(current + 1)} title={t('dash.activityNext')} aria-label={t('dash.activityNext')}>
                            <Fa icon={'chevron-right'} />
                        </button>
                    </div>
                </footer>
            )}
        </section>
    );
}
