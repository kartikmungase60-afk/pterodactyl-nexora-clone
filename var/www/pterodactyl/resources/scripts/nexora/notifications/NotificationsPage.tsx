/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:7390bfac89
 */
import { Component, useEffect, useMemo } from 'react';
import type { ReactNode } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import Fa from '@/nexora/Fa';
import PageHeader from '@/nexora/PageHeader';
import { t, useLang } from '@/nexora/i18n';
import NoticeItem from '@/nexora/notifications/NoticeItem';
import type { Filter, Notice } from '@/nexora/notifications/api';
import { clearRead, deleteNotices, listKey, listNotices, markAllRead, markRead, useNoticeCounts, useNoticeRefresh } from '@/nexora/notifications/api';
import { useOpenLink } from '@/nexora/notifications/go';
import { dayLabel } from '@/nexora/notifications/text';
import { useLocation } from '@tanstack/react-router';
import { queryParams } from '@/nexora/query';

const FILTERS: { key: Filter; icon: string; label: 'ntf.all' | 'ntf.unread' | 'ntf.servers' | 'ntf.billing' | 'ntf.support' | 'ntf.account' }[] = [
    { key: 'all', icon: 'inbox', label: 'ntf.all' },
    { key: 'unread', icon: 'circle-dot', label: 'ntf.unread' },
    { key: 'servers', icon: 'server', label: 'ntf.servers' },
    { key: 'billing', icon: 'file-invoice-dollar', label: 'ntf.billing' },
    { key: 'support', icon: 'life-ring', label: 'ntf.support' },
    { key: 'account', icon: 'user', label: 'ntf.account' },
];

/** A broken notification must not leave an empty page: the error is shown with a way back. */
class Guard extends Component<{ children: ReactNode }, { error: string | null }> {
    state = { error: null as string | null };

    static getDerivedStateFromError(e: unknown) {
        return { error: e instanceof Error ? e.message : String(e) };
    }

    render() {
        if (this.state.error === null) return this.props.children;
        return (
            <div className={'nx-page nx-ntf-page'}>
                <div className={'nx-ntf-panel nx-ntf-empty is-big'}>
                    <span className={'nx-ntf-empty-icon'}>
                        <Fa icon={'triangle-exclamation'} />
                    </span>
                    <strong>{t('ntf.error')}</strong>
                    <p>{this.state.error}</p>
                    <button type={'button'} className={'nx-btn'} onClick={() => window.location.reload()}>
                        {t('ntf.retry')}
                    </button>
                </div>
            </div>
        );
    }
}

/** /?notifications=1 (…&f=unread|servers|billing|support|account): every notification, by day. */
export default function NotificationsPage() {
    return (
        <Guard>
            <NotificationsList />
        </Guard>
    );
}

function NotificationsList() {
    useLang();
    // Re-render when only the filter in the address changes.
    useLocation();
    const openLink = useOpenLink();
    const refresh = useNoticeRefresh();
    const counts = useNoticeCounts();
    const param = queryParams().get('f') ?? 'all';
    const filter = (FILTERS.some((f) => f.key === param) ? param : 'all') as Filter;

    useEffect(() => {
        document.title = t('ntf.title');
    }, []);

    const query = useInfiniteQuery({
        queryKey: listKey('page', filter),
        queryFn: ({ pageParam }) => listNotices(filter, pageParam || undefined, 25),
        initialPageParam: 0,
        getNextPageParam: (last) => (last.more && last.items.length ? last.items[last.items.length - 1].id : undefined),
        retry: 1,
    });

    const items = useMemo(() => (query.data?.pages ?? []).flatMap((p) => p.items), [query.data]);
    const groups = useMemo(() => {
        const out: { label: string; items: Notice[] }[] = [];
        items.forEach((n) => {
            const label = dayLabel(n.created_at);
            const last = out[out.length - 1];
            if (last && last.label === label) last.items.push(n);
            else out.push({ label, items: [n] });
        });
        return out;
    }, [items]);

    const unread = counts.data?.unread ?? 0;
    const total = counts.data?.total ?? 0;
    const setFilter = (f: Filter) => openLink(f === 'all' ? '/?notifications=1' : `/?notifications=1&f=${f}`);

    const open = (n: Notice) => {
        if (!n.read) markRead([n.id]).then(refresh).catch(() => undefined);
        if (n.url) openLink(n.url);
    };
    const toggleRead = (n: Notice) => markRead([n.id], !n.read).then(refresh).catch(() => undefined);
    const remove = (n: Notice) => deleteNotices([n.id]).then(refresh).catch(() => undefined);

    return (
        <div className={'nx-page nx-ntf-page'}>
            <PageHeader
                icon={'bell'}
                title={t('ntf.title')}
                description={t('ntf.subtitle')}
                actions={
                    <>
                        <button type={'button'} className={'nx-btn'} onClick={() => clearRead().then(refresh)} disabled={total === unread}>
                            <Fa icon={'broom'} /> {t('ntf.clearRead')}
                        </button>
                        <button type={'button'} className={'nx-btn nx-btn-primary'} onClick={() => markAllRead().then(refresh)} disabled={unread === 0}>
                            <Fa icon={'check-double'} /> {t('ntf.markAll')}
                        </button>
                    </>
                }
            />

            <div className={'nx-ntf-filters'} role={'tablist'}>
                {FILTERS.map((f) => (
                    <button key={f.key} type={'button'} role={'tab'} aria-selected={filter === f.key} onClick={() => setFilter(f.key)}>
                        <Fa icon={f.icon} />
                        {t(f.label)}
                        {f.key === 'unread' && unread > 0 && <span>{unread}</span>}
                    </button>
                ))}
            </div>

            {query.isLoading ? (
                <div className={'nx-ntf-panel'}>
                    {[0, 1, 2, 3].map((i) => (
                        <div key={i} className={'nx-ntf-skel'} />
                    ))}
                </div>
            ) : query.isError ? (
                <div className={'nx-ntf-panel nx-ntf-empty'}>
                    <strong>{t('ntf.error')}</strong>
                    {query.error instanceof Error && <p>{query.error.message}</p>}
                    <button type={'button'} className={'nx-btn'} onClick={() => query.refetch()}>
                        {t('ntf.retry')}
                    </button>
                </div>
            ) : items.length === 0 ? (
                <div className={'nx-ntf-panel nx-ntf-empty is-big'}>
                    <span className={'nx-ntf-empty-icon'}>
                        <Fa icon={'bell-slash'} />
                    </span>
                    <strong>{t('ntf.empty')}</strong>
                    <p>{t('ntf.emptyText')}</p>
                </div>
            ) : (
                <>
                    {groups.map((g) => (
                        <section key={g.label} className={'nx-ntf-day'}>
                            <h2>{g.label}</h2>
                            <ul className={'nx-ntf-panel nx-ntf-list'}>
                                {g.items.map((n) => (
                                    <NoticeItem key={n.id} notice={n} full onOpen={open} onToggleRead={toggleRead} onDelete={remove} />
                                ))}
                            </ul>
                        </section>
                    ))}
                    {query.hasNextPage && (
                        <button type={'button'} className={'nx-btn nx-ntf-more'} onClick={() => query.fetchNextPage()} disabled={query.isFetchingNextPage}>
                            {query.isFetchingNextPage ? <Fa icon={'circle-notch'} className={'fa-spin'} /> : <Fa icon={'chevron-down'} />} {t('ntf.loadMore')}
                        </button>
                    )}
                </>
            )}
        </div>
    );
}
