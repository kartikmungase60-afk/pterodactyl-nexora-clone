/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:9276310070
 */
import { queueNotice } from '@/nexora/notice';
import { routeHref } from '@/nexora/routes/history';
import { useEffect, useRef, useState } from 'react';
import { useStore } from '@tanstack/react-form';
import { Link } from '@tanstack/react-router';
import { toast } from 'sonner';
import LoginFormContainer from '@/components/auth/LoginFormContainer';
import { useAppForm } from '@/components/form';
import type { InvisibleRecaptchaHandle } from '@/components/elements/InvisibleRecaptcha';
import InvisibleRecaptcha from '@/components/elements/InvisibleRecaptcha';
import { useSiteSettings } from '@/api/settings/queries';
import { authGetCsrfCookie } from '@/api/generated/sdk.gen';
import http from '@/api/http';
import { notifyHttpError } from '@/plugins/notifications';
import SocialButtons from '@/nexora/SocialButtons';
import Fa from '@/nexora/Fa';
import AuthInput from '@/nexora/auth/AuthInput';
import { HumanCheck, humanCheckEnabled } from '@/nexora/auth/Turnstile';
import type { TurnstileHandle } from '@/nexora/auth/Turnstile';
import { authText } from '@/nexora/auth/text';
import { getNexoraConfig } from '@/nexora/config';
import { asLang, setLang, t, useLang } from '@/nexora/i18n';
import CountrySelect from '@/nexora/auth/CountrySelect';
import PasswordMeter, { STRENGTH_KEYS } from '@/nexora/auth/PasswordMeter';
import { passwordScore } from '@/nexora/auth/passwordStrength';
import { guessCountry } from '@/nexora/auth/countries';

const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
/** Same rule as RegisterController::NAME: letters of any alphabet, spaces, dots, apostrophes and dashes. */
const isName = (value: string) => /^[\p{L}\p{M}][\p{L}\p{M}' .\-]*$/u.test(value.trim());

/** 1.8.27: the token of a "Confirm the E-mail First" link (/auth/register?verify=...). */
function verifyToken(): string {
    try {
        const v = new URLSearchParams(window.location.search).get('verify') ?? '';
        return /^[A-Za-z0-9]{48}$/.test(v) ? v : '';
    } catch {
        return '';
    }
}

/**
 * 1.8.27: the page an e-mail link opens: choose and confirm the password; the account is created and signed in.
 */
function ChoosePassword({ token }: { token: string }) {
    const { auth } = getNexoraConfig();
    const signup = auth.signup ?? { names: 'required', country: true, countryLang: true, strength: 3 };
    const minimum = Math.min(4, Math.max(0, Number(signup.strength) || 0));
    const [who, setWho] = useState<{ email: string; username: string; name: string } | null>(null);
    const [gone, setGone] = useState('');
    useLang();

    useEffect(() => {
        authGetCsrfCookie()
            .catch(() => undefined)
            .then(() => http.post('/auth/register/verify', { token }))
            .then((r) => setWho(r.data))
            .catch((e: { response?: { data?: { message?: string } } }) => setGone(e.response?.data?.message || 'This link has expired or was already used. Please sign up again.'));
    }, [token]);

    const form = useAppForm({
        defaultValues: { password: '', password_confirmation: '' },
        onSubmit: async ({ value }) => {
            try {
                await authGetCsrfCookie();
                const response = await http.post('/auth/register/complete', { token, ...value });
                const startLang = asLang(response.data?.nexora?.language);
                if (startLang) setLang(startLang, { save: false });
                queueNotice('register');
                window.location.assign(response.data?.data?.intended || routeHref('dashboard'));
            } catch (error) {
                const status = (error as { response?: { status?: number; data?: { message?: string } } }).response;
                if (status?.status === 410 || status?.status === 409) {
                    setGone(status.data?.message || 'This link has expired. Please sign up again.');
                    return;
                }
                notifyHttpError(error, 'Unable to create your account');
            }
        },
    });
    const isSubmitting = useStore(form.store, (state) => state.isSubmitting);
    const values = useStore(form.store, (state) => state.values);
    const hints = [who?.username ?? '', who?.email.split('@')[0] ?? '', who?.name ?? ''];

    if (gone) {
        return (
            <LoginFormContainer form={form} title={'Link expired'} subtitle={gone}>
                <div className={'nx-auth-verify-state'} data-tone={'bad'}>
                    <Fa icon={'link-slash'} />
                </div>
                <div className={'nx-auth-links'}>
                    <p>
                        <Link to={'/auth/register'}>Sign up again</Link> · <Link to={'/auth/login'}>{t('auth.signInLink')}</Link>
                    </p>
                </div>
            </LoginFormContainer>
        );
    }

    return (
        <LoginFormContainer
            form={form}
            title={'Choose your password'}
            subtitle={who ? `Your e-mail ${who.email} is confirmed. Choose a password for ${who.username} to finish your account.` : 'Checking your link…'}
        >
            <div className={'nx-auth-pw'}>
                <div className={'nx-auth-row'}>
                    <form.AppField
                        name={'password'}
                        validators={{
                            onChange: ({ value }) => {
                                if ([...value].length < 8) return t('auth.shortPassword');
                                return passwordScore(value, hints) >= minimum ? undefined : t('auth.pwWeak', { level: t(STRENGTH_KEYS[minimum] ?? 'auth.pw3') });
                            },
                        }}
                    >
                        {(field) => <AuthInput field={field} label={t('auth.password')} icon={'key'} type={'password'} autoComplete={'new-password'} disabled={isSubmitting || !who} autoFocus />}
                    </form.AppField>
                    <form.AppField
                        name={'password_confirmation'}
                        validators={{
                            onChangeListenTo: ['password'],
                            onChange: ({ value, fieldApi }) => (value === fieldApi.form.getFieldValue('password') ? undefined : t('auth.mismatch')),
                        }}
                    >
                        {(field) => <AuthInput field={field} label={t('auth.confirm')} icon={'lock'} type={'password'} autoComplete={'new-password'} disabled={isSubmitting || !who} />}
                    </form.AppField>
                </div>
                <PasswordMeter password={values.password} hints={hints} minimum={minimum} />
            </div>

            <button type={'submit'} className={'nx-auth-submit'} disabled={isSubmitting || !who}>
                {isSubmitting && <Fa icon={'circle-notch'} className={'fa-spin'} />}
                Create my account
            </button>

            <div className={'nx-auth-links'}>
                <p>
                    {t('auth.haveAccount')} <Link to={'/auth/login'}>{t('auth.signInLink')}</Link>
                </p>
            </div>
        </LoginFormContainer>
    );
}

/** Sign up. Turn it on with "Enable Sign Up" in the Theme Editor. */
export default function RegisterContainer() {
    const [linkToken] = useState(verifyToken);
    if (linkToken) return <ChoosePassword token={linkToken} />;

    return <RegisterForm />;
}

function RegisterForm() {
    const recaptchaRef = useRef<InvisibleRecaptchaHandle>(null);
    const turnstileRef = useRef<TurnstileHandle>(null);
    const [turnstileToken, setTurnstileToken] = useState('');
    const tokenRef = useRef('');
    tokenRef.current = turnstileToken;
    const { auth } = getNexoraConfig();
    const { enabled: recaptchaEnabled, siteKey } = useSiteSettings().recaptcha;
    useLang();

    // Sign up options (Theme Editor -> Sign In Page -> Sign Up), 1.55.0.
    const signup = auth.signup ?? { names: 'required', country: true, countryLang: true, strength: 3 };
    const askNames = signup.names !== 'off';
    const namesRequired = signup.names === 'required';
    const minimum = Math.min(4, Math.max(0, Number(signup.strength) || 0));
    // 1.8.47: billing address on the sign up form (off / optional / required); an address always comes with a country.
    const addressMode = signup.address ?? 'off';
    const askAddress = addressMode !== 'off';
    const addressRequired = addressMode === 'required';
    const askCompany = askAddress && Boolean(signup.company);
    const askCountry = Boolean(signup.country) || askAddress;
    const [suggested] = useState(() => (askCountry ? guessCountry() : ''));
    // 1.8.27: "Confirm the E-mail First": no password here; after sending, the "check your e-mail" screen.
    const verify = Boolean(signup.verify);
    const [sentTo, setSentTo] = useState('');

    const form = useAppForm({
        defaultValues: {
            name_first: '',
            name_last: '',
            username: '',
            email: '',
            country: suggested,
            company: '',
            vat: '',
            line1: '',
            line2: '',
            city: '',
            postal: '',
            region: '',
            password: '',
            password_confirmation: '',
        },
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
                await authGetCsrfCookie();
                const response = await http.post('/auth/register', {
                    ...value,
                    name_first: askNames ? value.name_first.trim() : '',
                    name_last: askNames ? value.name_last.trim() : '',
                    country: askCountry ? value.country : '',
                    address: askAddress
                        ? { company: value.company, vat: value.vat, line1: value.line1, line2: value.line2, city: value.city, postal: value.postal, region: value.region }
                        : undefined,
                    'g-recaptcha-response': token,
                    'cf-turnstile-response': tokenRef.current,
                    'nx-captcha-token': tokenRef.current,
                    ...(verify ? { password: '', password_confirmation: '' } : {}),
                });
                if (response.data?.pending) {
                    setSentTo(String(response.data.email || value.email));
                    return;
                }
                // The account starts in the language of its country; the language button changes it later.
                const startLang = asLang(response.data?.nexora?.language);
                if (startLang) setLang(startLang, { save: false });
                queueNotice('register');
                window.location.assign(response.data?.data?.intended || routeHref('dashboard'));
            } catch (error) {
                turnstileRef.current?.reset();
                notifyHttpError(error, 'Unable to create your account');
            }
        },
    });

    const isSubmitting = useStore(form.store, (state) => state.isSubmitting);
    const values = useStore(form.store, (state) => state.values);
    const title = authText(auth.registerTitle, 'Create account', 'auth.registerTitle');

    if (sentTo) {
        return (
            <LoginFormContainer form={form} title={'Check your e-mail'} subtitle={`We sent a link to ${sentTo}. Open it to confirm your address and choose your password. The link is valid for 24 hours.`}>
                <div className={'nx-auth-verify-state'}>
                    <Fa icon={'envelope-circle-check'} />
                </div>
                <p className={'nx-auth-verify-hint'}>Nothing there? Look in the spam folder, or sign up again to get a new link.</p>
                <div className={'nx-auth-links'}>
                    <p>
                        <button type={'button'} className={'nx-auth-linkbtn'} onClick={() => setSentTo('')}>
                            Use another e-mail
                        </button>{' '}
                        · <Link to={'/auth/login'}>{t('auth.signInLink')}</Link>
                    </p>
                </div>
            </LoginFormContainer>
        );
    }

    if (!auth.register) {
        return (
            <LoginFormContainer form={form} title={title} subtitle={t('auth.disabled')}>
                <div className={'nx-auth-links'}>
                    <Link to={'/auth/login'}>{t('auth.back')}</Link>
                </div>
            </LoginFormContainer>
        );
    }

    return (
        <LoginFormContainer
            form={form}
            title={title}
            subtitle={authText(auth.registerSubtitle, 'Get your first server online in minutes.', 'auth.registerSubtitle')}
        >
            <SocialButtons place={'top'} />

            {askNames && (
                <div className={'nx-auth-row'}>
                    <form.AppField
                        name={'name_first'}
                        validators={{
                            onChange: ({ value }) =>
                                !value.trim() ? (namesRequired ? t('auth.needFirst') : undefined) : isName(value) ? undefined : t('auth.badName'),
                        }}
                    >
                        {(field) => (
                            <AuthInput
                                field={field}
                                label={namesRequired ? t('auth.firstName') : `${t('auth.firstName')} (${t('auth.optional')})`}
                                icon={'id-card'}
                                autoComplete={'given-name'}
                                disabled={isSubmitting}
                                autoFocus
                            />
                        )}
                    </form.AppField>
                    <form.AppField
                        name={'name_last'}
                        validators={{
                            onChange: ({ value }) =>
                                !value.trim() ? (namesRequired ? t('auth.needLast') : undefined) : isName(value) ? undefined : t('auth.badName'),
                        }}
                    >
                        {(field) => (
                            <AuthInput
                                field={field}
                                label={namesRequired ? t('auth.lastName') : `${t('auth.lastName')} (${t('auth.optional')})`}
                                icon={'id-card'}
                                autoComplete={'family-name'}
                                disabled={isSubmitting}
                            />
                        )}
                    </form.AppField>
                </div>
            )}

            <form.AppField
                name={'username'}
                validators={{
                    onChange: ({ value }) =>
                        /^[a-z0-9]([\w.-]*[a-z0-9])?$/i.test(value) && value.length >= 3 ? undefined : t('auth.badUsername'),
                }}
            >
                {(field) => (
                    <AuthInput
                        field={field}
                        label={t('auth.username')}
                        icon={'user'}
                        autoComplete={'username'}
                        disabled={isSubmitting}
                        autoFocus={!askNames}
                    />
                )}
            </form.AppField>

            <form.AppField
                name={'email'}
                validators={{ onChange: ({ value }) => (isEmail(value) ? undefined : t('auth.badEmail')) }}
            >
                {(field) => (
                    <AuthInput field={field} label={t('auth.email')} icon={'envelope'} type={'email'} autoComplete={'email'} disabled={isSubmitting} />
                )}
            </form.AppField>

            {askCountry && (
                <form.AppField name={'country'} validators={{ onChange: ({ value }) => (value ? undefined : t('auth.needCountry')) }}>
                    {(field) => (
                        <CountrySelect
                            value={field.state.value}
                            onChange={(code) => field.handleChange(code)}
                            onBlur={field.handleBlur}
                            error={field.state.meta.isTouched ? (field.state.meta.errors.find(Boolean) as string | undefined) : undefined}
                            disabled={isSubmitting}
                            showLanguage={signup.countryLang}
                        />
                    )}
                </form.AppField>
            )}

            {askAddress && (
                <fieldset className={'nx-auth-address'}>
                    <legend>
                        {t('auth.billingAddress')}
                        {!addressRequired && <small> ({t('auth.optional')})</small>}
                    </legend>
                    {askCompany && (
                        <div className={'nx-auth-row'}>
                            <form.AppField name={'company'}>
                                {(field) => <AuthInput field={field} label={`${t('auth.company')} (${t('auth.optional')})`} icon={'building'} autoComplete={'organization'} disabled={isSubmitting} />}
                            </form.AppField>
                            <form.AppField name={'vat'} validators={{ onChange: ({ value }) => (/^[A-Za-z0-9 .-]*$/.test(value) ? undefined : t('auth.badVat')) }}>
                                {(field) => <AuthInput field={field} label={`${t('auth.vat')} (${t('auth.optional')})`} icon={'receipt'} autoComplete={'off'} disabled={isSubmitting} />}
                            </form.AppField>
                        </div>
                    )}
                    <form.AppField name={'line1'} validators={{ onChange: ({ value }) => (addressRequired && !value.trim() ? t('auth.needStreet') : undefined) }}>
                        {(field) => <AuthInput field={field} label={t('auth.street')} icon={'location-dot'} autoComplete={'address-line1'} disabled={isSubmitting} />}
                    </form.AppField>
                    <form.AppField name={'line2'}>
                        {(field) => <AuthInput field={field} label={`${t('auth.street2')} (${t('auth.optional')})`} icon={'building-user'} autoComplete={'address-line2'} disabled={isSubmitting} />}
                    </form.AppField>
                    <div className={'nx-auth-row nx-auth-row-city'}>
                        <form.AppField
                            name={'postal'}
                            validators={{
                                onChange: ({ value }) =>
                                    addressRequired && !value.trim() ? t('auth.needPostal') : /^[A-Za-z0-9 -]*$/.test(value) ? undefined : t('auth.badPostal'),
                            }}
                        >
                            {(field) => <AuthInput field={field} label={t('auth.postal')} icon={'hashtag'} autoComplete={'postal-code'} disabled={isSubmitting} />}
                        </form.AppField>
                        <form.AppField name={'city'} validators={{ onChange: ({ value }) => (addressRequired && !value.trim() ? t('auth.needCity') : undefined) }}>
                            {(field) => <AuthInput field={field} label={t('auth.city')} icon={'city'} autoComplete={'address-level2'} disabled={isSubmitting} />}
                        </form.AppField>
                    </div>
                    <form.AppField name={'region'}>
                        {(field) => <AuthInput field={field} label={`${t('auth.region')} (${t('auth.optional')})`} icon={'map'} autoComplete={'address-level1'} disabled={isSubmitting} />}
                    </form.AppField>
                </fieldset>
            )}

            {!verify && (
            <div className={'nx-auth-pw'}>
                <div className={'nx-auth-row'}>
                    <form.AppField
                        name={'password'}
                        validators={{
                            onChangeListenTo: ['username', 'email', 'name_first', 'name_last'],
                            onChange: ({ value, fieldApi }) => {
                                if ([...value].length < 8) return t('auth.shortPassword');
                                const f = fieldApi.form;
                                const hints = [
                                    f.getFieldValue('username'),
                                    f.getFieldValue('email').split('@')[0] ?? '',
                                    f.getFieldValue('name_first'),
                                    f.getFieldValue('name_last'),
                                ];
                                return passwordScore(value, hints) >= minimum
                                    ? undefined
                                    : t('auth.pwWeak', { level: t(STRENGTH_KEYS[minimum] ?? 'auth.pw3') });
                            },
                        }}
                    >
                        {(field) => (
                            <AuthInput field={field} label={t('auth.password')} icon={'key'} type={'password'} autoComplete={'new-password'} disabled={isSubmitting} />
                        )}
                    </form.AppField>

                    <form.AppField
                        name={'password_confirmation'}
                        validators={{
                            onChangeListenTo: ['password'],
                            onChange: ({ value, fieldApi }) =>
                                value === fieldApi.form.getFieldValue('password') ? undefined : t('auth.mismatch'),
                        }}
                    >
                        {(field) => (
                            <AuthInput field={field} label={t('auth.confirm')} icon={'lock'} type={'password'} autoComplete={'new-password'} disabled={isSubmitting} />
                        )}
                    </form.AppField>
                </div>

                <PasswordMeter
                    password={values.password}
                    hints={[values.username, values.email.split('@')[0] ?? '', values.name_first, values.name_last]}
                    minimum={minimum}
                />
            </div>
            )}
            {verify && (
                <p className={'nx-auth-verify-hint'}>
                    <Fa icon={'envelope'} /> We will e-mail you a link to confirm your address. You choose your password on the page it opens.
                </p>
            )}

            <HumanCheck ref={turnstileRef} onToken={setTurnstileToken} />

            <button type={'submit'} className={'nx-auth-submit'} disabled={isSubmitting}>
                {isSubmitting && <Fa icon={'circle-notch'} className={'fa-spin'} />}
                {verify ? 'Send the confirmation link' : t('auth.create')}
            </button>

            <SocialButtons place={'bottom'} />
            {recaptchaEnabled && <InvisibleRecaptcha ref={recaptchaRef} siteKey={siteKey || ''} />}

            <div className={'nx-auth-links'}>
                <p>
                    {t('auth.haveAccount')} <Link to={'/auth/login'}>{t('auth.signInLink')}</Link>
                </p>
            </div>
        </LoginFormContainer>
    );
}
