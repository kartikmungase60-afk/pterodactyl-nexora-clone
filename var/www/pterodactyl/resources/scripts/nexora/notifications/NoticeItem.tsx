/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:931519e7aa
 */
import type { MouseEvent } from 'react';
import Fa from '@/nexora/Fa';
import { t } from '@/nexora/i18n';
import type { Notice } from '@/nexora/notifications/api';
import { noticeText, timeAgo } from '@/nexora/notifications/text';

interface Props {
    notice: Notice;
    onOpen: (n: Notice) => void;
    onToggleRead: (n: Notice) => void;
    onDelete?: (n: Notice) => void;
    /** Page view: full text and a delete button. */
    full?: boolean;
}

/** One notification: coloured icon, title, text, time, unread dot and quick actions. */
export default function NoticeItem({ notice, onOpen, onToggleRead, onDelete, full }: Props) {
    const { title, body } = noticeText(notice);
    const act = (fn: () => void) => (e: MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        fn();
    };

    return (
        <li className={'nx-ntf-item'} data-unread={notice.read ? undefined : ''} data-tone={notice.tone} data-full={full ? '' : undefined}>
            <button type={'button'} className={'nx-ntf-main'} onClick={() => onOpen(notice)}>
                <span className={'nx-ntf-icon'} aria-hidden>
                    <Fa icon={notice.icon || 'bell'} />
                </span>
                <span className={'nx-ntf-text'}>
                    <span className={'nx-ntf-title'}>{title}</span>
                    {body && <span className={'nx-ntf-body'}>{body}</span>}
                    <span className={'nx-ntf-time'}>
                        <time dateTime={notice.created_at} title={new Date(notice.created_at).toLocaleString()}>
                            {timeAgo(notice.created_at)}
                        </time>
                        {notice.url && full && (
                            <span className={'nx-ntf-link'}>
                                {t('ntf.open')} <Fa icon={'arrow-right'} />
                            </span>
                        )}
                    </span>
                </span>
            </button>
            <span className={'nx-ntf-actions'}>
                <button
                    type={'button'}
                    className={'nx-ntf-act'}
                    onClick={act(() => onToggleRead(notice))}
                    title={notice.read ? t('ntf.markUnread') : t('ntf.markRead')}
                    aria-label={notice.read ? t('ntf.markUnread') : t('ntf.markRead')}
                >
                    <Fa icon={notice.read ? 'envelope' : 'check'} />
                </button>
                {onDelete && (
                    <button type={'button'} className={'nx-ntf-act is-danger'} onClick={act(() => onDelete(notice))} title={t('ntf.delete')} aria-label={t('ntf.delete')}>
                        <Fa icon={'trash-can'} />
                    </button>
                )}
            </span>
            {!notice.read && <span className={'nx-ntf-dot'} aria-hidden />}
        </li>
    );
}
