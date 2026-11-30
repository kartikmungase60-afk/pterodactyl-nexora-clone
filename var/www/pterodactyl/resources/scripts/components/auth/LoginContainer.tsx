/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:e2f183b664
 */
import { queueNotice, useQueuedNotice } from '@/nexora/notice';
import { routeHref } from '@/nexora/routes/history';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import LoginFormContainer from '@/components/auth/LoginFormContainer';
import { useStore } from '@tanstack/react-form';
import { useAppForm } from '@/components/form';
import type { InvisibleRecaptchaHandle } from '@/components/elements/InvisibleRecaptcha';
import InvisibleRecaptcha from '@/components/elements/InvisibleRecaptcha';
import { useSiteSettings } from '@/api/settings/queries';
import { useLogin } from '@/api/auth/queries';
import { toast } from 'sonner';
import Slot from '@/extensions/Slot';
import { useRouteSlotData } from '@/router/routeSlots';
import SocialButtons from '@/nexora/SocialButtons';
import DemoLogin from '@/nexora/demo/DemoLogin';
import Fa from '@/nexora/Fa';
import AuthInput from '@/nexora/auth/AuthInput';
import { HumanCheck, humanCheckEnabled } from '@/nexora/auth/Turnstile';
import type { TurnstileHandle } from '@/nexora/auth/Turnstile';
import { authText } from '@/nexora/auth/text';
import { getNexoraConfig } from '@/nexora/config';
import { t, useLang } from '@/nexora/i18n';
import { queryParams, safeRedirect } from '@/nexora/query';

const LoginContainer = () => {
    const navigate = useNavigate();
    useQueuedNotice('auth');
    const { redirect: rawRedirect } = useSearch({ from: '/auth/login' });
    // 1.66.1: only an address on this panel (no open redirect / javascript: after the sign in).
    const redirect = rawRedirect ? safeRedirect(rawRedirect, '') || undefined : undefined;
    const slotData = useRouteSlotData();
    const recaptchaRef = useRef<InvisibleRecaptchaHandle>(null);
    const turnstileRef = useRef<TurnstileHandle>(null);
    const [turnstileToken, setTurnstileToken] = useState('');
    const tokenRef = useRef('');
    tokenRef.current = turnstileToken;
    const { auth } = getNexoraConfig();
    useLang();

    const loginMutation = useLogin();
    const { enabled: recaptchaEnabled, siteKey } = useSiteSettings().recaptcha;

    // Errors from the Google / Discord sign in flow arrive as ?nexora_error=...
    useEffect(() => {
        const error = queryParams().get('nexora_error');
        if (error) {
            toast.error(error);
            window.history.replaceState(null, '', window.location.pathname);
        }
    }, []);

    // 1.8.7: Remember the Username (Theme Editor -> Sign In Page -> Sign In Helpers). Only this browser, never the password.
    const REMEMBER_KEY = 'nexora:auth:user';
    const remembered = (() => {
        if (auth.remember === false) return '';
        try {
            return (localStorage.getItem(REMEMBER_KEY) || '').slice(0, 191);
        } catch {
            return '';
        }
    })();

    const form = useAppForm({
        defaultValues: { username: remembered, password: '' },
        onSubmit: async ({ value }) => {
            if (humanCheckEnabled() && !tokenRef.current) {
                toast.error(t('auth.captcha'));
                return;
            }

            let token = '';
            if (recaptchaEnabled) {
                token = (await recaptchaRef.current?.execute()) ?? '';
                if (!token) {
                    toast.error('Captcha verification failed, please try again.');
                    return;
                }
            }

            try {
                const response = await loginMutation.mutateAsync({
                    body: {
                        user: value.username,
                        password: value.password,
                        'g-recaptcha-response': token,
                        'cf-turnstile-response': tokenRef.current,
                    'nx-captcha-token': tokenRef.current,
                    } as never,
                });
                queueNotice('login');
                try {
                    if (auth.remember === false) localStorage.removeItem(REMEMBER_KEY);
                    else localStorage.setItem(REMEMBER_KEY, value.username.trim().slice(0, 191));
                } catch {
                    // storage blocked: nothing is remembered
                }
                if (response.data.complete) {
                    window.location.assign(redirect || safeRedirect(response.data.intended, routeHref('dashboard')));
                    return;
                }

                navigate({
                    to: '/auth/login/checkpoint',
                    search: { redirect },
                    replace: true,
                    state: { token: response.data.confirmation_token },
                });
            } catch {
                // Error toast is handled by the mutation. A Turnstile token works only once.
                turnstileRef.current?.reset();
            }
        },
    });

    const isSubmitting = useStore(form.store, (state) => state.isSubmitting) || loginMutation.isPending;

    return (
        <LoginFormContainer
            form={form}
            title={authText(auth.loginTitle, 'Sign in', 'auth.loginTitle')}
            subtitle={authText(auth.loginSubtitle, 'Access your servers, consoles and files.', 'auth.loginSubtitle')}
        >
            <SocialButtons place={'top'} />

            <form.AppField
                name={'username'}
                validators={{ onChange: ({ value }) => (value.length >= 1 ? undefined : t('auth.needUser')) }}
            >
                {(field) => (
                    <AuthInput
                        field={field}
                        label={t('auth.userOrEmail')}
                        icon={'at'}
                        autoComplete={'username'}
                        disabled={isSubmitting}
                        autoFocus={!remembered}
                    />
                )}
            </form.AppField>

            <form.AppField
                name={'password'}
                validators={{ onChange: ({ value }) => (value.length >= 1 ? undefined : t('auth.needPassword')) }}
            >
                {(field) => (
                    <AuthInput
                        field={field}
                        label={t('auth.password')}
                        icon={'key'}
                        type={'password'}
                        autoComplete={'current-password'}
                        disabled={isSubmitting}
                        autoFocus={Boolean(remembered)}
                    />
                )}
            </form.AppField>

            <HumanCheck ref={turnstileRef} onToken={setTurnstileToken} />

            <button type={'submit'} className={'nx-auth-submit'} disabled={isSubmitting}>
                {isSubmitting && <Fa icon={'circle-notch'} className={'fa-spin'} />}
                {t('auth.signIn')}
            </button>

            <SocialButtons place={'bottom'} />
            <DemoLogin disabled={isSubmitting} />
            <Slot name={'auth.login.form.after'} data={slotData} />
            {recaptchaEnabled && <InvisibleRecaptcha ref={recaptchaRef} siteKey={siteKey || ''} />}

            <div className={'nx-auth-links'}>
                <Link to={'/auth/password'}>{t('auth.forgot')}</Link>
                {auth.register && (
                    <p>
                        {t('auth.newHere')} <Link to={'/auth/register' as never}>{t('auth.createLink')}</Link>
                    </p>
                )}
            </div>
        </LoginFormContainer>
    );
};

export default LoginContainer;
