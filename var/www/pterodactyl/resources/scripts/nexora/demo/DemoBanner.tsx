/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:f3a2ac2893
 */
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useLogout } from '@/api/auth/queries';
import Fa from '@/nexora/Fa';
import { getNexoraConfig } from '@/nexora/config';
import { request } from '@/nexora/dashboard/api';
import { t, useLang } from '@/nexora/i18n';
import { queueNotice } from '@/nexora/notice';
import { routeHref } from '@/nexora/routes/history';

const DONE_KEY = 'nexora:demo-reset';

const clock = (ms: number) => {
    const total = Math.max(0, Math.ceil(ms / 1000));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
};

/**
 * Bar at the top of the panel while the demo account is used (Admin → Users → Demo Account):
 * a countdown to the next reset and an "Exit demo" button. When the countdown ends the
 * reset runs and the page reloads, so the visitor sees the fresh state.
 */
export default function DemoBanner() {
    const demo = getNexoraConfig().demo;
    const [resetAt, setResetAt] = useState(demo?.resetAt ?? 0);
    const [now, setNow] = useState(Date.now());
    const [resetting, setResetting] = useState(false);
    const busy = useRef(false);
    const logout = useLogout();
    useLang();

    useEffect(() => {
        if (!demo?.active) return;
        document.documentElement.setAttribute('data-nx-demo', '');
        try {
            if (sessionStorage.getItem(DONE_KEY)) {
                sessionStorage.removeItem(DONE_KEY);
                toast.success(t('demo.done'));
            }
        } catch {
            // storage blocked
        }
        const id = window.setInterval(() => setNow(Date.now()), 1000);
        return () => {
            window.clearInterval(id);
            document.documentElement.removeAttribute('data-nx-demo');
        };
    }, [demo?.active]);

    useEffect(() => {
        if (!demo?.active || !resetAt || now < resetAt || busy.current) return;
        busy.current = true;
        setResetting(true);
        // Give the server a moment, then ask it to reset (only one request actually resets).
        window.setTimeout(() => {
            request<{ reset: boolean; resetAt: number }>('GET', '/nexora/api/demo/status')
                .then(() => {
                    try {
                        sessionStorage.setItem(DONE_KEY, '1');
                    } catch {
                        // storage blocked
                    }
                    window.location.reload();
                })
                .catch(() => {
                    // Signed out (demo switched off) or offline: back to the sign in page.
                    window.location.assign(routeHref('login'));
                })
                .finally(() => {
                    setResetAt(Date.now() + 15_000);
                    busy.current = false;
                });
        }, 1200);
    }, [demo?.active, now, resetAt]);

    if (!demo?.active) return null;

    const left = resetAt - now;
    const total = Math.max(1, (demo.interval ?? 5) * 60_000);
    const progress = Math.min(100, Math.max(0, (left / total) * 100));

    return (
        <div className={'nx-demo-bar'} role={'status'} data-resetting={resetting ? '' : undefined}>
            <span className={'nx-demo-pill'}>
                <Fa icon={'flask'} /> {t('demo.badge')}
            </span>
            <span className={'nx-demo-msg'}>
                <strong>{t('demo.title')}</strong>
                <span className={'nx-demo-hint'}>{t('demo.locked')}</span>
            </span>
            <span className={'nx-demo-timer'} title={t('demo.resets', { time: clock(left) })}>
                <Fa icon={resetting ? 'rotate' : 'clock-rotate-left'} className={resetting ? 'fa-spin' : undefined} />
                <span>{resetting ? t('demo.resetting') : t('demo.resets', { time: clock(left) })}</span>
                <i style={{ width: `${resetting ? 0 : progress}%` }} aria-hidden />
            </span>
            {demo.editor && (
                <a className={'nx-demo-editor'} href={'/nexora/editor'} title={demo.editor.sandbox ? 'Only you see your changes. They are gone at the next reset.' : 'Your changes are reset with the demo.'}>
                    <Fa icon={'palette'} /> Theme Editor
                </a>
            )}
            <button
                type={'button'}
                className={'nx-demo-exit'}
                disabled={logout.isPending}
                onClick={() => {
                    queueNotice('logout');
                    logout.mutate({});
                }}
            >
                <Fa icon={'right-from-bracket'} /> {t('demo.exit')}
            </button>
        </div>
    );
}
