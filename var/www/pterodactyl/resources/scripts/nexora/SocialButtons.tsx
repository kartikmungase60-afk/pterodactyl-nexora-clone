/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:ae19efc073
 */
import { getNexoraConfig } from '@/nexora/config';
import { t, useLang } from '@/nexora/i18n';
import Fa from '@/nexora/Fa';

const GoogleIcon = () => (
    <svg viewBox={'0 0 48 48'} width={18} height={18} aria-hidden>
        <path fill={'#EA4335'} d={'M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.5 17.7 9.5 24 9.5z'} />
        <path fill={'#4285F4'} d={'M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z'} />
        <path fill={'#FBBC05'} d={'M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z'} />
        <path fill={'#34A853'} d={'M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z'} />
    </svg>
);

const DiscordIcon = () => (
    <svg viewBox={'0 0 24 24'} width={19} height={19} fill={'#5865F2'} aria-hidden>
        <path d={'M20.32 4.37A19.8 19.8 0 0 0 15.39 2.8a13.8 13.8 0 0 0-.63 1.29 18.4 18.4 0 0 0-5.52 0 13.8 13.8 0 0 0-.64-1.29 19.7 19.7 0 0 0-4.93 1.53C.53 9.05-.32 13.62.1 18.13a19.9 19.9 0 0 0 6.04 3.05c.49-.66.92-1.36 1.29-2.1a12.9 12.9 0 0 1-2.03-.97l.5-.39a14.2 14.2 0 0 0 12.2 0l.5.39c-.65.39-1.33.71-2.04.98.37.73.8 1.43 1.29 2.09a19.8 19.8 0 0 0 6.04-3.05c.5-5.23-.84-9.76-3.57-13.76zM8.02 15.33c-1.18 0-2.16-1.09-2.16-2.42 0-1.33.95-2.42 2.16-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.33-.95 2.42-2.16 2.42zm7.96 0c-1.18 0-2.15-1.09-2.15-2.42 0-1.33.95-2.42 2.15-2.42 1.22 0 2.18 1.1 2.16 2.42 0 1.33-.94 2.42-2.16 2.42z'} />
    </svg>
);

const GithubIcon = () => (
    <svg viewBox={'0 0 24 24'} width={18} height={18} fill={'currentColor'} aria-hidden>
        <path d={'M12 .5a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2.1c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1.1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1.1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.3-5.5-5.9 0-1.3.5-2.4 1.2-3.2-.1-.3-.5-1.5.1-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0C17.3 4.7 18.3 5 18.3 5c.7 1.7.3 2.9.1 3.2.8.8 1.2 1.9 1.2 3.2 0 4.6-2.8 5.6-5.5 5.9.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .5z'} />
    </svg>
);

const WhmcsIcon = () => (
    <svg viewBox={'0 0 24 24'} width={18} height={18} fill={'none'} stroke={'#7fb03f'} strokeWidth={2.4} strokeLinecap={'round'} strokeLinejoin={'round'} aria-hidden>
        <path d={'M3 6l3.2 12L12 7l5.8 11L21 6'} />
    </svg>
);

// 1.8.6: real logos. Apple, GitLab and Facebook from the bundled Font Awesome brands, Microsoft's four squares.
const AppleIcon = () => <Fa icon={'apple'} brand style={{ fontSize: 18, lineHeight: 1 }} />;
const MicrosoftIcon = () => (
    <svg viewBox={'0 0 23 23'} width={17} height={17} aria-hidden>
        <path fill={'#F25022'} d={'M1 1h10v10H1z'} />
        <path fill={'#7FBA00'} d={'M12 1h10v10H12z'} />
        <path fill={'#00A4EF'} d={'M1 12h10v10H1z'} />
        <path fill={'#FFB900'} d={'M12 12h10v10H12z'} />
    </svg>
);
const GitlabIcon = () => <Fa icon={'gitlab'} brand style={{ fontSize: 18, lineHeight: 1, color: '#FC6D26' }} />;
const FacebookIcon = () => <Fa icon={'facebook'} brand style={{ fontSize: 18, lineHeight: 1, color: '#0866FF' }} />;

/**
 * "Continue with Google / Apple / Microsoft / Discord / GitHub / GitLab / Facebook / WHMCS" (only the providers enabled in the Theme Editor).
 * `place` is where this copy is rendered; it shows only when it matches the editor setting.
 */
export default function SocialButtons({ place = 'bottom' }: { place?: 'top' | 'bottom' }) {
    const { auth } = getNexoraConfig();
    useLang();

    if ((!auth.google && !auth.apple && !auth.microsoft && !auth.discord && !auth.github && !auth.gitlab && !auth.facebook && !auth.whmcs) || (auth.socialPosition ?? 'top') !== place) {
        return null;
    }

    // 1.8.6: with more than three providers the buttons sit two per row and show only the provider's name.
    const count = [auth.google, auth.apple, auth.microsoft, auth.discord, auth.github, auth.gitlab, auth.facebook, auth.whmcs].filter(Boolean).length;
    const compact = count > 3;
    const label = (name: string, key: string) => (compact ? name : key === 'auth.google' ? t('auth.google').replace(/Google(\w*)/, name) : t(key as never));

    const divider = (
        <div className={'nx-auth-or'}>
            <span>{t('auth.or')}</span>
        </div>
    );

    return (
        <div className={'nx-social'} data-place={place} data-compact={compact ? '' : undefined}>
            {place === 'bottom' && divider}
            {auth.google && (
                <a href={'/auth/social/google/redirect'} className={'nx-social-btn'} data-provider={'google'}>
                    <GoogleIcon /> <span>{label('Google', 'auth.google')}</span>
                </a>
            )}
            {auth.apple && (
                <a href={'/auth/social/apple/redirect'} className={'nx-social-btn'} data-provider={'apple'}>
                    <AppleIcon /> <span>{label('Apple', 'auth.google')}</span>
                </a>
            )}
            {auth.microsoft && (
                <a href={'/auth/social/microsoft/redirect'} className={'nx-social-btn'} data-provider={'microsoft'}>
                    <MicrosoftIcon /> <span>{label('Microsoft', 'auth.google')}</span>
                </a>
            )}
            {auth.discord && (
                <a href={'/auth/social/discord/redirect'} className={'nx-social-btn'} data-provider={'discord'}>
                    <DiscordIcon /> <span>{label('Discord', 'auth.discord')}</span>
                </a>
            )}
            {auth.github && (
                <a href={'/auth/social/github/redirect'} className={'nx-social-btn'} data-provider={'github'}>
                    <GithubIcon /> <span>{label('GitHub', 'auth.github')}</span>
                </a>
            )}
            {auth.gitlab && (
                <a href={'/auth/social/gitlab/redirect'} className={'nx-social-btn'} data-provider={'gitlab'}>
                    <GitlabIcon /> <span>{label('GitLab', 'auth.google')}</span>
                </a>
            )}
            {auth.facebook && (
                <a href={'/auth/social/facebook/redirect'} className={'nx-social-btn'} data-provider={'facebook'}>
                    <FacebookIcon /> <span>{label('Facebook', 'auth.google')}</span>
                </a>
            )}
            {auth.whmcs && (
                <a href={'/auth/social/whmcs/redirect'} className={'nx-social-btn'} data-provider={'whmcs'}>
                    <WhmcsIcon /> <span>{label(String(auth.whmcs), 'auth.google')}</span>
                </a>
            )}
            {place === 'top' && divider}
        </div>
    );
}
