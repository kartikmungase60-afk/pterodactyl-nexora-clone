/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:d581a0729a
 */
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { getNexoraConfig } from '@/nexora/config';
import { getLang, useMode } from '@/nexora/i18n';
import NexoraCaptchaBox, { nexoraCaptchaEnabled } from '@/nexora/auth/NexoraCaptchaBox';

interface TurnstileApi {
    render: (el: HTMLElement, options: Record<string, unknown>) => string;
    reset: (id: string) => void;
    remove: (id: string) => void;
}

const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let loading: Promise<TurnstileApi> | null = null;

function api(): TurnstileApi | undefined {
    return (window as unknown as { turnstile?: TurnstileApi }).turnstile;
}

function load(): Promise<TurnstileApi> {
    const ready = api();
    if (ready) return Promise.resolve(ready);
    if (!loading) {
        loading = new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = SCRIPT;
            s.async = true;
            s.defer = true;
            s.onload = () => (api() ? resolve(api() as TurnstileApi) : reject(new Error('Turnstile did not load')));
            s.onerror = () => {
                loading = null;
                reject(new Error('Turnstile could not be loaded'));
            };
            document.head.appendChild(s);
        });
    }
    return loading;
}

export interface TurnstileHandle {
    reset: () => void;
}

/** True when Turnstile is configured in the Theme Editor (both keys set). */
export const turnstileEnabled = () => Boolean(getNexoraConfig().auth.turnstile?.siteKey);

/** Cloudflare Turnstile widget. Calls onToken with the token ('' when it expires or fails). */
const Turnstile = forwardRef<TurnstileHandle, { onToken: (token: string) => void }>(({ onToken }, ref) => {
    const config = getNexoraConfig().auth.turnstile;
    const mode = useMode();
    const el = useRef<HTMLDivElement>(null);
    const id = useRef<string | null>(null);
    const callback = useRef(onToken);
    callback.current = onToken;

    useImperativeHandle(ref, () => ({
        reset() {
            const ts = api();
            if (id.current && ts) ts.reset(id.current);
            callback.current('');
        },
    }));

    const theme = config ? (config.theme === 'auto' ? mode : config.theme) : 'dark';

    useEffect(() => {
        if (!config?.siteKey) return;
        let cancelled = false;
        load()
            .then((ts) => {
                if (cancelled || !el.current) return;
                id.current = ts.render(el.current, {
                    sitekey: config.siteKey,
                    theme,
                    // 1.8.14: the normal widget is 300px wide; on small phones it stuck out of the form.
                    size: config.size === 'normal' || !config.size ? (el.current.clientWidth > 0 && el.current.clientWidth < 300 ? 'compact' : 'normal') : config.size,
                    language: getLang(),
                    callback: (token: string) => callback.current(token),
                    'expired-callback': () => callback.current(''),
                    'error-callback': () => callback.current(''),
                });
            })
            .catch(() => callback.current(''));
        return () => {
            cancelled = true;
            const ts = api();
            if (id.current && ts) ts.remove(id.current);
            id.current = null;
        };
    }, [config?.siteKey, config?.size, theme]);

    if (!config?.siteKey) return null;
    return <div className={'nx-turnstile'} ref={el} />;
});

Turnstile.displayName = 'Turnstile';
export default Turnstile;

/*
 * 1.8.27: the human check of the Sign In / Sign Up form: the Nexora "I am not a robot" box (Addons -> Sign In
 * Captcha, on by default) or, while that is off, Cloudflare Turnstile. Same handle and callback as Turnstile.
 */
export const humanCheckEnabled = () => nexoraCaptchaEnabled() || turnstileEnabled();

export const HumanCheck = forwardRef<TurnstileHandle, { onToken: (token: string) => void }>(({ onToken }, ref) =>
    nexoraCaptchaEnabled() ? <NexoraCaptchaBox ref={ref} onToken={onToken} /> : <Turnstile ref={ref} onToken={onToken} />,
);
HumanCheck.displayName = 'HumanCheck';
