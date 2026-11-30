/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:c7caee38e4
 */
import { useState } from 'react';
import { toast } from 'sonner';
import http, { httpErrorToHuman } from '@/api/http';
import Fa from '@/nexora/Fa';
import { getNexoraConfig } from '@/nexora/config';
import { t, useLang } from '@/nexora/i18n';
import { queueNotice } from '@/nexora/notice';
import { routeHref } from '@/nexora/routes/history';

/**
 * "Try the demo" on the sign in page (Admin → Users → Demo Account). Signs the visitor in
 * to the shared demo account with one click and opens the preview server.
 */
export default function DemoLogin({ disabled }: { disabled?: boolean }) {
    const demo = getNexoraConfig().demo;
    const [busy, setBusy] = useState(false);
    useLang();

    if (!demo?.login) return null;

    const start = async () => {
        setBusy(true);
        try {
            const { data } = await http.post('/auth/demo');
            queueNotice('login');
            window.location.assign(data?.data?.intended || routeHref('dashboard'));
        } catch (error) {
            toast.error(httpErrorToHuman(error));
            setBusy(false);
        }
    };

    return (
        <div className={'nx-demo-login'}>
            <div className={'nx-auth-or'}>
                <span>{t('auth.or')}</span>
            </div>
            <button type={'button'} className={'nx-demo-try'} onClick={start} disabled={busy || disabled}>
                <span className={'nx-demo-try-icon'}>
                    <Fa icon={busy ? 'circle-notch' : 'wand-magic-sparkles'} className={busy ? 'fa-spin' : undefined} />
                </span>
                <span className={'nx-demo-try-text'}>
                    <strong>{demo.label || t('demo.try')}</strong>
                    <small>{demo.text || t('demo.text')}</small>
                </span>
                <Fa icon={'arrow-right'} className={'nx-demo-try-arrow'} />
            </button>
        </div>
    );
}
