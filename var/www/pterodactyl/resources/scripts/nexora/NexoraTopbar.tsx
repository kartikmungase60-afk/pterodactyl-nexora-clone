/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:619e3fd87f
 */
import { queueNotice } from '@/nexora/notice';
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, MouseEvent as ReactMouseEvent } from 'react';
import { useLocation, useNavigate } from '@tanstack/react-router';
import { useCurrentUser } from '@/api/account/queries';
import { useLogout } from '@/api/auth/queries';
import Avatar, { useMe } from '@/components/Avatar';
import Fa from '@/nexora/Fa';
import { getNexoraConfig, isPanelStaff, staffHome } from '@/nexora/config';
import { t, useLang } from '@/nexora/i18n';
import { LanguageMenu, ModeToggle } from '@/nexora/Switchers';
import { useSearch } from '@/nexora/search';
import AppInstall from '@/nexora/AppInstall';
import NotificationBell from '@/nexora/notifications/NotificationBell';
import { PremiumSlot, premiumClaims } from '@/nexora/premium/runtime';
import { useGo } from '@/nexora/sidebar/link';
import { useServerId } from '@/nexora/useServer';
import { ServerList, listKeys, pickList, serverHref, useMyServers } from '@/nexora/ServerPicker';

/** "Good morning / afternoon / evening, {name}" by the time of day. */
function greetingKey(): 'top.morning' | 'top.afternoon' | 'top.evening' {
    const h = new Date().getHours();
    return h >= 5 && h < 12 ? 'top.morning' : h >= 12 && h < 18 ? 'top.afternoon' : 'top.evening';
}

/** Closes a popup on a click outside or Escape. */
function useOutside(open: boolean, close: () => void) {
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!open) return;
        const away = (e: MouseEvent | TouchEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) close();
        };
        const esc = (e: KeyboardEvent) => e.key === 'Escape' && close();
        document.addEventListener('mousedown', away);
        document.addEventListener('touchstart', away, { passive: true });
        document.addEventListener('keydown', esc);
        return () => {
            document.removeEventListener('mousedown', away);
            document.removeEventListener('touchstart', away);
            document.removeEventListener('keydown', esc);
        };
    }, [open]);
    return ref;
}

/** 1.75.0: the user's picture (and name) with the account menu (Theme Editor -> Sidebar -> Top Bar Style -> Profile). */
function ProfileMenu({ withName, onLogout }: { withName: boolean; onLogout: () => void }) {
    useLang();
    const user = useCurrentUser();
    const me = useMe();
    const { pathname } = useLocation();
    const config = getNexoraConfig();
    const [open, setOpen] = useState(false);
    const ref = useOutside(open, () => setOpen(false));
    useEffect(() => setOpen(false), [pathname]);

    const fullName = [me?.first, me?.last].map((v) => (v || '').trim()).filter(Boolean).join(' ');
    const name = fullName || user.username;
    // Router first, the menu closes after (1.76.0 fix: links like Billing opened only after a refresh).
    const goTo = useGo();
    const go = (href: string) => (e: ReactMouseEvent<HTMLAnchorElement>) => {
        if (goTo(href, e)) window.setTimeout(() => setOpen(false), 0);
    };
    const links: { to: string; icon: string; label: string; search?: Record<string, string>; show?: boolean }[] = [
        { to: '/account', icon: 'circle-user', label: t('nav.overview') },
        { to: '/account/api', icon: 'key', label: t('nav.api') },
        { to: '/account/ssh', icon: 'terminal', label: t('nav.ssh') },
        { to: '/account/activity', icon: 'clock-rotate-left', label: t('nav.activity') },
        { to: '/', icon: 'life-ring', label: 'Tickets', search: { tickets: '1' }, show: Boolean(config.tickets) },
        { to: '/', icon: 'file-invoice-dollar', label: config.billingModule?.title || 'Billing', search: { billing: 'dashboard' }, show: Boolean(config.billingModule) },
    ];

    return (
        <div className={'nx-tb-profile'} ref={ref}>
            <button
                type={'button'}
                className={'nx-tb-me'}
                data-name={withName || undefined}
                aria-haspopup={'menu'}
                aria-expanded={open}
                title={t('top.profile')}
                onClick={() => setOpen((v) => !v)}
            >
                <Avatar.User size={30} />
                {withName && (
                    <span className={'nx-tb-me-text'}>
                        <strong>{name}</strong>
                        <small>{user.rootAdmin ? 'Administrator' : getNexoraConfig().role?.system === null && getNexoraConfig().role?.name ? getNexoraConfig().role?.name : `@${user.username}`}</small>
                    </span>
                )}
                <Fa icon={'chevron-down'} className={'nx-tb-caret'} />
            </button>
            {open && (
                <div className={'nx-tb-menu nx-tb-promenu'} role={'menu'}>
                    <div className={'nx-tb-promenu-head'}>
                        <Avatar.User size={42} />
                        <span>
                            <small>{t('top.signedIn')}</small>
                            <strong>{name}</strong>
                            <em>{user.email}</em>
                        </span>
                    </div>
                    {links
                        .filter((l) => l.show !== false)
                        .map((l) => (
                            <a key={l.label} href={l.search ? `/?${new URLSearchParams(l.search)}` : l.to} role={'menuitem'} onClick={go(l.search ? `/?${new URLSearchParams(l.search)}` : l.to)}>
                                <Fa icon={l.icon} />
                                <span>{l.label}</span>
                            </a>
                        ))}
                    {!user.rootAdmin && isPanelStaff() && (
                        <>
                            <hr />
                            <a href={staffHome()} role={'menuitem'} onClick={go(staffHome())}>
                                <Fa icon={'shield-halved'} />
                                <span>Staff Area</span>
                            </a>
                        </>
                    )}
                    {user.rootAdmin && (
                        <>
                            <hr />
                            <a href={'/nexora/editor'} role={'menuitem'}>
                                <Fa icon={'paintbrush'} />
                                <span>{t('top.editor')}</span>
                            </a>
                            <a href={'/panel'} role={'menuitem'}>
                                <Fa icon={'gear'} />
                                <span>{t('top.admin')}</span>
                            </a>
                        </>
                    )}
                    <hr />
                    <button type={'button'} role={'menuitem'} className={'is-danger'} onClick={onLogout}>
                        <Fa icon={'right-from-bracket'} />
                        <span>{t('nav.logout')}</span>
                    </button>
                </div>
            )}
        </div>
    );
}

/**
 * 1.76.0 The search of the top bar (Theme Editor -> Sidebar -> Search Bar): clicking it shows the user's servers
 * right away, typing filters them (and the dashboard cards), arrows + Enter open one, Ctrl / Cmd + K focuses it.
 */
function TopSearch({ compact }: { compact: boolean }) {
    useLang();
    const tb = getNexoraConfig().topbar;
    const showServers = tb?.searchServers !== false;
    const [search, setSearch] = useSearch();
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const goTo = useGo();
    const serverId = useServerId();
    const [expanded, setExpanded] = useState(false);
    const [open, setOpen] = useState(false);
    const [cursor, setCursor] = useState(0);
    const inputRef = useRef<HTMLInputElement>(null);
    const onDashboard = (pathname.replace(/\/+$/, '') || '/') === '/';
    const close = () => {
        setOpen(false);
        if (compact && !search) setExpanded(false);
    };
    const ref = useOutside(open || (compact && expanded && !search), close);
    const { data, isLoading, isError } = useMyServers(open && showServers);
    const list = pickList(data?.servers, search, serverId);

    useEffect(() => setCursor(0), [search]);
    useEffect(() => setOpen(false), [pathname]);
    useEffect(() => {
        if (tb?.searchShortcut === false) return;
        const on = (e: KeyboardEvent) => {
            // 1.8.43: a premium addon (Spotlight) may take Ctrl+K over.
            if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k' && !premiumClaims('mod+k')) {
                e.preventDefault();
                setExpanded(true);
                setOpen(showServers);
                window.setTimeout(() => inputRef.current?.focus(), 0);
            }
        };
        window.addEventListener('keydown', on);
        return () => window.removeEventListener('keydown', on);
    }, [showServers, tb?.searchShortcut]);

    const pick = (id: string, e?: ReactMouseEvent<HTMLElement>) => {
        if (!goTo(serverHref(id), e)) return;
        setOpen(false);
        setExpanded(false);
        setSearch('');
        inputRef.current?.blur();
    };
    const toDashboard = () => {
        setOpen(false);
        if (!onDashboard) goTo('/');
    };
    const placeholder = tb?.searchPlaceholder || t('top.search');
    const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

    if (compact && !expanded && !search) {
        return (
            <button
                type={'button'}
                className={'nx-tb-icon nx-tb-searchbtn'}
                onClick={() => {
                    setExpanded(true);
                    setOpen(showServers);
                    window.setTimeout(() => inputRef.current?.focus(), 0);
                }}
                title={placeholder}
                aria-label={placeholder}
            >
                <Fa icon={'magnifying-glass'} />
                <span className={'nx-tb-searchbtn-text'}>{placeholder}</span>
            </button>
        );
    }

    return (
        <div className={'nx-tb-searchwrap'} ref={ref} data-open={(open && showServers) || undefined}>
            <label className={'nx-tb-search'}>
                <Fa icon={'magnifying-glass'} />
                <input
                    ref={inputRef}
                    type={'search'}
                    placeholder={placeholder}
                    value={search}
                    autoFocus={compact}
                    role={showServers ? 'combobox' : undefined}
                    aria-expanded={showServers ? open : undefined}
                    aria-autocomplete={showServers ? 'list' : undefined}
                    onFocus={() => showServers && setOpen(true)}
                    onClick={() => showServers && setOpen(true)}
                    onChange={(e) => {
                        setSearch(e.target.value);
                        if (showServers) setOpen(true);
                        // Without the server list the dashboard cards are the results.
                        else if (!onDashboard) navigate({ to: '/' as never });
                    }}
                    onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                            setOpen(false);
                            inputRef.current?.blur();
                            if (compact && !search) setExpanded(false);
                            return;
                        }
                        if (!showServers || !open) return;
                        listKeys(e, list.length, cursor, setCursor, () => list[cursor] && pick(list[cursor].id));
                    }}
                />
                {search ? (
                    <button type={'button'} className={'nx-tb-clear'} onClick={() => setSearch('')} aria-label={'Clear'}>
                        <Fa icon={'xmark'} />
                    </button>
                ) : (
                    tb?.searchShortcut !== false && <kbd className={'nx-tb-kbd'}>{mac ? '⌘' : 'Ctrl'} K</kbd>
                )}
            </label>
            {open && showServers && (
                <div className={'nx-tb-results'}>
                    <div className={'nx-tb-results-head'}>
                        <span>{search ? t('top.results') : t('top.yourServers')}</span>
                        {!isLoading && <b>{list.length}</b>}
                    </div>
                    <ServerList
                        servers={list}
                        loading={isLoading}
                        error={isError}
                        cursor={cursor}
                        setCursor={setCursor}
                        current={serverId}
                        empty={search ? t('top.noServers', { q: search }) : undefined}
                        onPick={(sv, e) => pick(sv.id, e)}
                    />
                    <div className={'nx-tb-results-foot'}>
                        <span className={'nx-tb-results-keys'}>
                            <kbd>↑</kbd>
                            <kbd>↓</kbd> {t('top.keyMove')} <kbd>↵</kbd> {t('top.keyOpen')} <kbd>Esc</kbd>
                        </span>
                        {!onDashboard && (
                            <button type={'button'} onClick={toDashboard}>
                                {t('top.allResults')} <Fa icon={'arrow-right'} />
                            </button>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

/**
 * Top bar (sidebar layout): server search, language, dark / light mode, notifications,
 * Theme Editor + Admin (admins), the account. 1.75.0: Classic (transparent), Floating banner or Solid bar
 * (Theme Editor -> Sidebar -> Top Bar Style).
 */
export default function NexoraTopbar() {
    const config = getNexoraConfig();
    const tb = config.topbar;
    const user = useCurrentUser();
    const logout = useLogout();
    const me = useMe();
    const goStaff = useGo();
    useLang();
    if (!tb?.enabled) return null;

    const style = tb.style ?? 'classic';
    const profile = tb.profile ?? 'off';
    const searchMode = tb.search ?? 'full';
    const doLogout = () => {
        queueNotice('logout');
        logout.mutate({});
    };
    const vars = {
        '--tb-h': `${tb.height ?? 64}px`,
        '--tb-r': `${tb.radius ?? 18}px`,
        '--tb-gap': `${tb.gap ?? 14}px`,
        '--tb-shadow': `${(tb.shadow ?? 45) / 100}`,
        '--tb-search-h': `${tb.searchSize === 'small' ? 36 : tb.searchSize === 'large' ? 50 : 42}px`,
        '--tb-search-w': `${tb.searchWidth ?? 380}px`,
        '--tb-search-r': (tb.searchRadius ?? 14) >= 26 ? '999px' : `${tb.searchRadius ?? 14}px`,
    } as CSSProperties;
    const firstName = (me?.first || '').trim() || user.username;

    return (
        <header
            className={'nx-tb'}
            data-style={style}
            data-bg={style === 'classic' ? undefined : tb.bg ?? 'glass'}
            data-buttons={tb.buttons ?? 'boxed'}
            data-line={(style !== 'classic' && tb.line) || undefined}
            data-static={tb.sticky === false || undefined}
            data-search={searchMode}
            data-search-style={tb.searchStyle ?? 'soft'}
            style={vars}
        >
            <div className={'nx-tb-inner'}>
                {tb.greeting && (
                    <div className={'nx-tb-hello'}>
                        <strong>{t(greetingKey(), { name: firstName })}</strong>
                    </div>
                )}
                {searchMode !== 'off' && <TopSearch compact={searchMode === 'compact'} />}
                <span className={'nx-tb-spacer'} aria-hidden />

                <div className={'nx-tb-actions'}>
                    <AppInstall />
                    {tb.languages && <LanguageMenu />}
                    {tb.modes && <ModeToggle />}
                    {/* 1.8.43: buttons of premium addons (Personalize, Spotlight...). */}
                    <PremiumSlot name={'topbar.actions'} />
                    {/* 1.56.0: always on, next to the language and dark / light buttons. */}
                    <NotificationBell />

                    {!user.rootAdmin && isPanelStaff() && profile === 'off' && (
                        <a className={'nx-tb-icon'} href={staffHome()} onClick={(e) => goStaff(staffHome(), e)} title={'Staff Area'} aria-label={'Staff Area'}>
                            <Fa icon={'shield-halved'} />
                        </a>
                    )}
                    {user.rootAdmin && (
                        <>
                            <a className={'nx-tb-icon is-accent'} href={'/nexora/editor'} title={t('top.editor')} aria-label={t('top.editor')}>
                                <Fa icon={'paintbrush'} />
                            </a>
                            {profile === 'off' && (
                                <a className={'nx-tb-icon'} href={'/panel'} title={t('top.admin')} aria-label={t('top.admin')}>
                                    <Fa icon={'gear'} />
                                </a>
                            )}
                        </>
                    )}

                    {profile === 'off' ? (
                        <button type={'button'} className={'nx-tb-icon is-danger'} onClick={doLogout} title={t('nav.logout')} aria-label={t('nav.logout')}>
                            <Fa icon={'right-from-bracket'} />
                        </button>
                    ) : (
                        <ProfileMenu withName={profile === 'full'} onLogout={doLogout} />
                    )}
                </div>
            </div>
        </header>
    );
}
