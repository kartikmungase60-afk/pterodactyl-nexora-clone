/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:fc6989916a
 */
import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation } from '@tanstack/react-router';
import { toast } from 'sonner';
import { ConfigureTwoFactorForm, UpdateEmailAddressForm, UpdatePasswordForm } from '@/nexora/account/forms';
import Slot from '@/extensions/Slot';
import { useCurrentUser } from '@/api/account/queries';
import Fa from '@/nexora/Fa';
import { initialsOf } from '@/components/Avatar';
import { getProfile, publishMe, removeAvatar, removeBanner, saveProfile, setBannerPosition, uploadAvatar, uploadBanner } from '@/nexora/account/api';
import type { Profile } from '@/nexora/account/api';
import { t, useLang } from '@/nexora/i18n';
import ConnectedAccounts from '@/nexora/account/ConnectedAccounts';
import ActiveSessions from '@/nexora/account/ActiveSessions';
import BalanceCard from '@/nexora/account/BalanceCard';
import DiscordBotCard from '@/nexora/account/DiscordBotCard';

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

function Card({ icon, title, description, children, tone }: { icon: string; title: string; description?: string; children: ReactNode; tone?: string }) {
    return (
        <section className={'nx-acc-card'} data-tone={tone}>
            <header className={'nx-acc-card-head'}>
                <span className={'nx-acc-card-icon'} aria-hidden>
                    <Fa icon={icon} />
                </span>
                <div>
                    <h2>{title}</h2>
                    {description && <p>{description}</p>}
                </div>
            </header>
            <div className={'nx-acc-card-body nx-panel-form'}>{children}</div>
        </section>
    );
}

export default function AccountOverview() {
    useLang();
    const user = useCurrentUser();
    const queryClient = useQueryClient();
    const state = useLocation().state as { twoFactorRedirect?: boolean } | null;
    const { data: profile } = useQuery({ queryKey: ['nexora', 'profile'], queryFn: getProfile, staleTime: 60_000 });
    const fileRef = useRef<HTMLInputElement>(null);
    const [busy, setBusy] = useState<'upload' | 'remove' | 'name' | 'cover' | null>(null);
    const coverRef = useRef<HTMLInputElement>(null);
    const coverBox = useRef<HTMLDivElement>(null);
    // Reposition mode: the cover image is dragged up / down, saved as a percentage.
    const [moving, setMoving] = useState<number | null>(null);
    const drag = useRef<{ y: number; pos: number } | null>(null);
    const [first, setFirst] = useState('');
    const [last, setLast] = useState('');

    useEffect(() => {
        if (profile) {
            setFirst(profile.name_first);
            setLast(profile.name_last);
        }
    }, [profile?.name_first, profile?.name_last]);

    const apply = (p: Profile) => {
        queryClient.setQueryData(['nexora', 'profile'], p);
        publishMe(p);
    };

    const onFile = (file?: File) => {
        if (!file) return;
        if (file.size > 2 * 1024 * 1024) {
            toast.error(t('acc.tooBig'));
            return;
        }
        setBusy('upload');
        uploadAvatar(file)
            .then((p) => {
                apply(p);
                toast.success(t('acc.photoSaved'));
            })
            .catch((e) => toast.error(errorText(e)))
            .finally(() => {
                setBusy(null);
                if (fileRef.current) fileRef.current.value = '';
            });
    };

    const onCover = (file?: File) => {
        if (!file) return;
        if (file.size > 5 * 1024 * 1024) {
            toast.error(t('acc.coverTooBig'));
            return;
        }
        setBusy('cover');
        uploadBanner(file)
            .then((p) => {
                apply(p);
                toast.success(t('acc.coverSaved'));
                setMoving(50);
            })
            .catch((e) => toast.error(errorText(e)))
            .finally(() => {
                setBusy(null);
                if (coverRef.current) coverRef.current.value = '';
            });
    };

    const onCoverRemove = () => {
        setBusy('cover');
        removeBanner()
            .then((p) => {
                apply(p);
                setMoving(null);
                toast.success(t('acc.coverRemoved'));
            })
            .catch((e) => toast.error(errorText(e)))
            .finally(() => setBusy(null));
    };

    const onCoverSave = () => {
        if (moving === null) return;
        setBusy('cover');
        setBannerPosition(Math.round(moving))
            .then((p) => {
                apply(p);
                setMoving(null);
            })
            .catch((e) => toast.error(errorText(e)))
            .finally(() => setBusy(null));
    };

    const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
        if (moving === null) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { y: e.clientY, pos: moving };
    };
    const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
        if (moving === null || !drag.current) return;
        const h = coverBox.current?.offsetHeight || 160;
        setMoving(Math.max(0, Math.min(100, drag.current.pos - ((e.clientY - drag.current.y) / h) * 60)));
    };
    const onUp = () => {
        drag.current = null;
    };

    const onRemove = () => {
        setBusy('remove');
        removeAvatar()
            .then((p) => {
                apply(p);
                toast.success(t('acc.photoRemoved'));
            })
            .catch((e) => toast.error(errorText(e)))
            .finally(() => setBusy(null));
    };

    const onName = (e: FormEvent) => {
        e.preventDefault();
        if (!first.trim()) return;
        setBusy('name');
        saveProfile(first.trim(), last.trim())
            .then((p) => {
                apply(p);
                toast.success(t('acc.nameSaved'));
            })
            .catch((err) => toast.error(errorText(err)))
            .finally(() => setBusy(null));
    };

    const name = [profile?.name_first, profile?.name_last].filter(Boolean).join(' ') || user.username;
    const initials = initialsOf(profile?.name_first, profile?.name_last, user.username);
    const since = profile?.created_at ? new Date(profile.created_at) : null;
    const twoFactor = profile?.two_factor ?? user.useTotp;

    return (
        <div className={'nx-page nx-acc'}>
            {state?.twoFactorRedirect && (
                <div className={'nx-plg-banner'}>
                    <Fa icon={'shield-halved'} />
                    <span>{t('acc.need2fa')}</span>
                </div>
            )}

            <section className={'nx-acc-hero'}>
                <div
                    ref={coverBox}
                    className={'nx-acc-cover'}
                    data-image={profile?.banner?.url ? '' : undefined}
                    data-moving={moving !== null || undefined}
                    style={profile?.banner?.url ? { backgroundImage: `url("${profile.banner.url}")`, backgroundPosition: `50% ${moving ?? profile.banner.position}%` } : undefined}
                    onPointerDown={onDown}
                    onPointerMove={onMove}
                    onPointerUp={onUp}
                    onPointerCancel={onUp}
                >
                    {moving !== null && (
                        <span className={'nx-acc-cover-hint'}>
                            <Fa icon={'arrows-up-down'} /> {t('acc.coverDrag')}
                        </span>
                    )}
                    <div className={'nx-acc-cover-actions'} onPointerDown={(e) => e.stopPropagation()}>
                        {moving !== null ? (
                            <>
                                <button type={'button'} className={'nx-acc-cover-btn'} onClick={() => setMoving(null)} disabled={busy !== null}>
                                    {t('acc.coverCancel')}
                                </button>
                                <button type={'button'} className={'nx-acc-cover-btn is-primary'} onClick={onCoverSave} disabled={busy !== null}>
                                    <Fa icon={busy === 'cover' ? 'circle-notch' : 'check'} className={busy === 'cover' ? 'fa-spin' : undefined} /> {t('acc.coverSave')}
                                </button>
                            </>
                        ) : (
                            <>
                                {profile?.banner?.url && (
                                    <>
                                        <button type={'button'} className={'nx-acc-cover-btn'} onClick={() => setMoving(profile.banner?.position ?? 50)} disabled={busy !== null} title={t('acc.coverMove')}>
                                            <Fa icon={'arrows-up-down'} /> <span>{t('acc.coverMove')}</span>
                                        </button>
                                        <button type={'button'} className={'nx-acc-cover-btn'} onClick={onCoverRemove} disabled={busy !== null} title={t('acc.coverRemove')} aria-label={t('acc.coverRemove')}>
                                            <Fa icon={'trash-can'} />
                                        </button>
                                    </>
                                )}
                                <button type={'button'} className={'nx-acc-cover-btn'} onClick={() => coverRef.current?.click()} disabled={busy !== null}>
                                    <Fa icon={busy === 'cover' ? 'circle-notch' : 'image'} className={busy === 'cover' ? 'fa-spin' : undefined} />{' '}
                                    <span>{profile?.banner?.url ? t('acc.coverChange') : t('acc.coverAdd')}</span>
                                </button>
                            </>
                        )}
                    </div>
                    <input ref={coverRef} type={'file'} accept={'image/png,image/jpeg,image/webp,image/gif'} hidden onChange={(e) => onCover(e.target.files?.[0])} />
                </div>
                <div className={'nx-acc-hero-body'}>
                    <div className={'nx-acc-avatar'}>
                        {profile?.avatar ? <img src={profile.avatar} alt={''} /> : <span>{initials}</span>}
                        <button
                            type={'button'}
                            className={'nx-acc-avatar-edit'}
                            onClick={() => fileRef.current?.click()}
                            title={t('acc.upload')}
                            aria-label={t('acc.upload')}
                            disabled={busy !== null}
                        >
                            <Fa icon={busy === 'upload' ? 'circle-notch' : 'camera'} className={busy === 'upload' ? 'fa-spin' : undefined} />
                        </button>
                        <input
                            ref={fileRef}
                            type={'file'}
                            accept={'image/png,image/jpeg,image/webp,image/gif'}
                            hidden
                            onChange={(e) => onFile(e.target.files?.[0])}
                        />
                    </div>
                    <div className={'nx-acc-id'}>
                        <h1>{name}</h1>
                        <p>
                            <span>@{user.username}</span>
                            <span className={'nx-credits-dot'}>·</span>
                            <span>{profile?.email ?? user.email}</span>
                        </p>
                        <div className={'nx-acc-badges'}>
                            {user.rootAdmin && (
                                <span className={'nx-badge is-accent'}>
                                    <Fa icon={'user-shield'} /> {t('acc.admin')}
                                </span>
                            )}
                            <span className={'nx-badge ' + (twoFactor ? 'is-ok' : 'is-warn')}>
                                <Fa icon={twoFactor ? 'shield-halved' : 'triangle-exclamation'} /> {twoFactor ? t('acc.2faOn') : t('acc.2faOff')}
                            </span>
                            {since && (
                                <span className={'nx-badge'}>
                                    <Fa icon={'calendar'} /> {t('acc.since', { date: since.toLocaleDateString() })}
                                </span>
                            )}
                        </div>
                    </div>
                    <div className={'nx-acc-hero-actions'}>
                        <button type={'button'} className={'nx-btn nx-btn-primary'} onClick={() => fileRef.current?.click()} disabled={busy !== null}>
                            <Fa icon={'upload'} /> {t('acc.upload')}
                        </button>
                        {profile?.avatar && (
                            <button type={'button'} className={'nx-btn'} onClick={onRemove} disabled={busy !== null}>
                                {busy === 'remove' ? <Fa icon={'circle-notch'} className={'fa-spin'} /> : <Fa icon={'trash-can'} />} {t('acc.remove')}
                            </button>
                        )}
                    </div>
                </div>
            </section>

            <Slot name={'account.overview.before'} />

            <BalanceCard />

            <div className={'nx-acc-grid'}>
                <Card icon={'id-card'} title={t('acc.profile')} description={t('acc.profileText')}>
                    <form className={'nx-acc-name'} onSubmit={onName}>
                        <label className={'nx-field'}>
                            <span>{t('acc.first')}</span>
                            <input value={first} onChange={(e) => setFirst(e.target.value)} maxLength={191} required />
                        </label>
                        <label className={'nx-field'}>
                            <span>{t('acc.last')}</span>
                            <input value={last} onChange={(e) => setLast(e.target.value)} maxLength={191} />
                        </label>
                        <button type={'submit'} className={'nx-btn nx-btn-primary'} disabled={busy !== null || !first.trim()}>
                            {busy === 'name' && <Fa icon={'circle-notch'} className={'fa-spin'} />} {t('acc.save')}
                        </button>
                    </form>
                </Card>

                <Card icon={'envelope'} title={t('acc.email')} description={t('acc.emailText')}>
                    <UpdateEmailAddressForm />
                </Card>

                <Card icon={'key'} title={t('acc.password')} description={t('acc.passwordText')}>
                    <UpdatePasswordForm />
                </Card>

                <Card icon={'shield-halved'} title={t('acc.2fa')} description={t('acc.2faText')} tone={twoFactor ? 'ok' : 'warn'}>
                    <ConfigureTwoFactorForm />
                </Card>
            </div>

            <ConnectedAccounts />

            <DiscordBotCard />

            <ActiveSessions />

            <Slot name={'account.overview.after'} />
        </div>
    );
}
