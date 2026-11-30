/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:49a304e847
 */
import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import Fa from '@/nexora/Fa';
import { t, useLang } from '@/nexora/i18n';
import NoticeItem from '@/nexora/notifications/NoticeItem';
import type { Notice } from '@/nexora/notifications/api';
import { listKey, listNotices, markAllRead, markRead, useNoticeCounts, useNoticeRefresh } from '@/nexora/notifications/api';
import { useOpenLink } from '@/nexora/notifications/go';
import { noticeText } from '@/nexora/notifications/text';

/**
 * Bell in the top bar (1.56.0), next to the language and dark / light buttons: unread badge, the latest
 * notifications in a dropdown (All / Unread), "Mark all as read" and a link to the full page.
 * New notifications also pop up as a toast while the panel is open.
 */
export default function NotificationBell() {
    useLang();
    const [open, setOpen] = useState(false);
    const [tab, setTab] = useState<'all' | 'unread'>('all');
    const ref = useRef<HTMLDivElement>(null);
    const openLink = useOpenLink();
    const refresh = useNoticeRefresh();

    const onNew = (items: Notice[]) => {
        items.slice(0, 3).forEach((n) => {
            const { title, body } = noticeText(n);
            toast(title, {
                description: body.length > 140 ? `${body.slice(0, 137)}…` : body,
                icon: <Fa icon={n.icon || 'bell'} />,
                action: n.url ? { label: t('ntf.open'), onClick: () => openNotice(n) } : undefined,
            });
        });
    };
    const counts = useNoticeCounts(onNew);
    const unread = counts.data?.unread ?? 0;

    const list = useQuery({
        queryKey: listKey('bell', tab),
        queryFn: () => listNotices(tab, undefined, 8),
        enabled: open,
        staleTime: 5_000,
    });

    useEffect(() => {
        if (!open) return;
        const close = (e: MouseEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
        };
        const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
        document.addEventListener('mousedown', close);
        document.addEventListener('keydown', esc);
        return () => {
            document.removeEventListener('mousedown', close);
            document.removeEventListener('keydown', esc);
        };
    }, [open]);

    function openNotice(n: Notice) {
        if (!n.read) markRead([n.id]).then(refresh).catch(() => undefined);
        setOpen(false);
        openLink(n.url || '/?notifications=1');
    }

    const toggleRead = (n: Notice) => markRead([n.id], !n.read).then(refresh).catch(() => undefined);
    const readAll = () => markAllRead().then(refresh).catch(() => undefined);
    const items = list.data?.items ?? [];

    return (
        <div className={'nx-ntf'} ref={ref}>
            <button
                type={'button'}
                className={'nx-tb-icon nx-ntf-bell'}
                data-active={open ? '' : undefined}
                data-unread={unread > 0 ? '' : undefined}
                onClick={() => setOpen((v) => !v)}
                aria-haspopup={'dialog'}
                aria-expanded={open}
                title={t('ntf.title')}
                aria-label={unread > 0 ? `${t('ntf.title')} (${t('ntf.unreadCount', { n: unread })})` : t('ntf.title')}
            >
                <Fa icon={'bell'} />
                {unread > 0 && <span className={'nx-ntf-badge'}>{unread > 99 ? '99+' : unread}</span>}
            </button>

            {open && (
                <div className={'nx-ntf-pop'} role={'dialog'} aria-label={t('ntf.title')}>
                    <div className={'nx-ntf-head'}>
                        <div>
                            <strong>{t('ntf.title')}</strong>
                            {unread > 0 && <span className={'nx-ntf-count'}>{t('ntf.unreadCount', { n: unread })}</span>}
                        </div>
                        <button type={'button'} className={'nx-ntf-readall'} onClick={readAll} disabled={unread === 0}>
                            <Fa icon={'check-double'} /> {t('ntf.markAll')}
                        </button>
                    </div>
                    <div className={'nx-ntf-tabs'} role={'tablist'}>
                        {(['all', 'unread'] as const).map((k) => (
                            <button key={k} type={'button'} role={'tab'} aria-selected={tab === k} onClick={() => setTab(k)}>
                                {t(k === 'all' ? 'ntf.all' : 'ntf.unread')}
                                {k === 'unread' && unread > 0 && <span>{unread}</span>}
                            </button>
                        ))}
                    </div>
                    <div className={'nx-ntf-scroll'}>
                        {list.isLoading ? (
                            <div className={'nx-ntf-empty'}>
                                <Fa icon={'circle-notch'} className={'fa-spin'} />
                            </div>
                        ) : list.isError ? (
                            <div className={'nx-ntf-empty'}>
                                <p>{t('ntf.error')}</p>
                                <button type={'button'} className={'nx-btn'} onClick={() => list.refetch()}>
                                    {t('ntf.retry')}
                                </button>
                            </div>
                        ) : items.length === 0 ? (
                            <div className={'nx-ntf-empty'}>
                                <span className={'nx-ntf-empty-icon'}>
                                    <Fa icon={'bell-slash'} />
                                </span>
                                <strong>{t('ntf.empty')}</strong>
                                <p>{t('ntf.emptyText')}</p>
                            </div>
                        ) : (
                            <ul className={'nx-ntf-list'}>
                                {items.map((n) => (
                                    <NoticeItem key={n.id} notice={n} onOpen={openNotice} onToggleRead={toggleRead} />
                                ))}
                            </ul>
                        )}
                    </div>
                    <a
                        href={'/?notifications=1'}
                        className={'nx-ntf-foot'}
                        onClick={(e) => {
                            if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                            e.preventDefault();
                            setOpen(false);
                            openLink('/?notifications=1');
                        }}
                    >
                        {t('ntf.viewAll')} <Fa icon={'arrow-right'} />
                    </a>
                </div>
            )}
        </div>
    );
}
