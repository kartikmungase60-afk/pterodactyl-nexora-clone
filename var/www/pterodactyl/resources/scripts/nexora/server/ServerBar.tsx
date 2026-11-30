/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:56c64c32ef
 */
import type { CSSProperties } from 'react';
import { PremiumSlot, premiumFilter, usePremiumVersion } from '@/nexora/premium/runtime';
import Fa from '@/nexora/Fa';
import { EggArt, EggLogo, hasArt } from '@/nexora/eggs';
import { useCopy } from '@/nexora/clipboard';
import { getNexoraConfig } from '@/nexora/config';
import { can } from '@/nexora/dashboard/api';
import type { PowerSignal } from '@/nexora/dashboard/api';
import { duration } from '@/nexora/dashboard/format';
import { t, useLang } from '@/nexora/i18n';
import { serverState, useServerDetails, useServerStats } from '@/nexora/useServer';
import { useLiveStats } from '@/nexora/server/liveStats';
import usePower from '@/nexora/server/usePower';
import { FreeRenewControl } from '@/nexora/free/FreeTimer';
import { BannerTabs } from '@/nexora/server/ServerTabs';
import ServerSwitcher from '@/nexora/server/ServerSwitcher';

/**
 * Server bar above the server pages (Files, Backups, Network...): image, name, status,
 * node / IP / port / uptime and Start / Restart / Stop / Kill (Theme Editor → Layout).
 */
export default function ServerBar({ id }: { id: string }) {
    useLang();
    const { server: settings } = getNexoraConfig();
    const { data: server } = useServerDetails(id);
    const { data: polled, isError } = useServerStats(id, 30_000);
    const live = useLiveStats(id);
    const stats = live.updated ? { state: live.state || polled?.state || '', uptime: live.uptime } : polled;
    const { pending, power } = usePower(id);
    const { copied, copy } = useCopy();

    const p = server?.permissions;
    const { state, label } = serverState(server?.status, live.state || stats?.state, isError && !live.state);
    const running = state === 'running' || state === 'starting';
    const blocked = server?.status === 'suspended' || server?.status === 'installing' || server?.status === 'install_failed';

    const address = server?.address ?? '';
    const colon = address.lastIndexOf(':');
    const host = colon > 0 ? address.slice(0, colon) : address;
    const port = colon > 0 ? address.slice(colon + 1) : '';

    // 1.8.40 Storage Hosting: storage boxes need no power buttons (SFTP works while the box is offline).
    const noPower = Boolean(server?.storage_page) && getNexoraConfig().storage?.hide !== false;
    const buttons: { signal: PowerSignal; icon: string; label: string; tone: string; show: boolean; disabled: boolean }[] = (noPower ? [] : [
        { signal: 'start', icon: 'play', label: t('power.start'), tone: 'ok', show: can(p, 'control.start'), disabled: running || state === 'stopping' },
        { signal: 'restart', icon: 'rotate-right', label: t('power.restart'), tone: 'warn', show: can(p, 'control.restart'), disabled: state === 'offline' },
        { signal: 'stop', icon: 'stop', label: t('power.stop'), tone: 'bad', show: can(p, 'control.stop'), disabled: state === 'offline' || state === 'stopping' },
        { signal: 'kill', icon: 'skull', label: t('power.kill'), tone: 'kill', show: can(p, 'control.stop'), disabled: state === 'offline' },
    ]);

    // 1.8.43 Premium Addons (Server Branding): the server's own banner, icon, colour and tagline.
    usePremiumVersion();
    const image = premiumFilter('server.image', server?.id ?? id, server?.image ?? null) ?? null;
    const icon = premiumFilter('server.icon', server?.id ?? id, null) ?? null;
    const accent = premiumFilter('server.accent', server?.id ?? id, null) ?? null;
    const tagline = premiumFilter('server.tagline', server?.id ?? id, null) ?? null;

    return (
        <div className={'nx-sbar-wrap'}>
            <BannerTabs id={id}>
            <header
                className={'nx-con-head nx-sbar' + (image ? ' has-image' : hasArt(server) ? ' has-art' : '')}
                data-brand={accent ? '' : undefined}
                style={accent ? ({ ['--nx-brand' as string]: accent } as CSSProperties) : undefined}
            >
                {image && <span className={'nx-con-head-bg'} style={{ backgroundImage: `url("${image}")` }} />}
                {!image && hasArt(server) && <EggArt kind={server?.kind} className={'nx-con-head-art'} />}
                <div className={'nx-con-avatar'}>{icon ? <img className={'nx-con-brandicon'} src={icon} alt={''} /> : <EggLogo server={server} fallback={'cube'} />}</div>
                <div className={'nx-con-title'}>
                    <div className={'nx-con-name'}>
                        <h1>{server?.name ?? <span className={'nx-skel'} style={{ width: 180 }} />}</h1>
                        {tagline && <span className={'nx-con-tagline'}>{tagline}</span>}
                        {label && (
                            <span className={'nx-state'} data-state={state}>
                                <span className={'nx-dot'} /> {label}
                            </span>
                        )}
                        {/* 1.76.0: jump to another server, same page (Theme Editor -> Sidebar -> Server Switcher). */}
                        <ServerSwitcher id={id} />
                    </div>
                    <div className={'nx-con-chips'}>
                        {server?.node && (
                            <span className={'nx-chip'}>
                                <Fa icon={'server'} /> {server.node}
                            </span>
                        )}
                        {host && (
                            <span className={'nx-chip'}>
                                <b>IP</b> <code className={'nx-ip'}>{host}</code>
                            </span>
                        )}
                        {port && (
                            <span className={'nx-chip'}>
                                <b>Port</b> <code>{port}</code>
                            </span>
                        )}
                        {address && (
                            <button type={'button'} className={'nx-chip is-button'} onClick={() => copy('bar', address)} title={t('card.copy')}>
                                <Fa icon={copied === 'bar' ? 'check' : 'copy'} />
                            </button>
                        )}
                        {stats && stats.uptime > 0 && state === 'running' && (
                            <span className={'nx-chip'}>
                                <Fa icon={'clock'} /> {duration(stats.uptime)}
                            </span>
                        )}
                    </div>
                </div>
                {settings.barPower !== false && (
                    <div className={'nx-con-power'}>
                        {buttons
                            .filter((b) => b.show && (b.signal !== 'kill' || settings.barKill !== false))
                            .map((b) => (
                                <button
                                    key={b.signal}
                                    type={'button'}
                                    className={'nx-pbtn'}
                                    data-tone={b.tone}
                                    disabled={blocked || pending !== null || b.disabled}
                                    onClick={() => power(b.signal)}
                                >
                                    <Fa icon={pending === b.signal ? 'circle-notch' : b.icon} className={pending === b.signal ? 'fa-spin' : undefined} />
                                    <span>{b.label}</span>
                                </button>
                            ))}
                        <FreeRenewControl id={id} />
                    </div>
                )}
                {settings.barPower === false && <FreeRenewControl id={id} />}
            </header>
            </BannerTabs>
            <PremiumSlot name={'server.top'} serverId={id} />
        </div>
    );
}

/** Compact Start / Restart / Stop (Stop turns into Kill while stopping) for the sidebar. */
export function SidebarPower({ id }: { id: string }) {
    useLang();
    const { data: server } = useServerDetails(id);
    const { data: polled, isError } = useServerStats(id, 30_000);
    const live = useLiveStats(id);
    const stats = live.updated ? { state: live.state || polled?.state || '', uptime: live.uptime } : polled;
    const { pending, power } = usePower(id);
    const p = server?.permissions;
    const { state } = serverState(server?.status, live.state || stats?.state, isError && !live.state);
    const running = state === 'running' || state === 'starting';
    const blocked = server?.status === 'suspended' || server?.status === 'installing' || server?.status === 'install_failed';
    const stopping = state === 'stopping';

    const pw = getNexoraConfig().server.power;
    const ptext = (signal: PowerSignal, fallback: string) => pw?.text?.[signal] || fallback;
    const stopItems: { signal: PowerSignal; icon: string; label: string; tone: string; show: boolean; disabled: boolean }[] = pw?.kill
        ? [
              { signal: 'stop', icon: 'stop', label: ptext('stop', t('power.stop')), tone: 'bad', show: can(p, 'control.stop'), disabled: state === 'offline' },
              { signal: 'kill', icon: 'skull', label: ptext('kill', t('power.kill')), tone: 'kill', show: can(p, 'control.stop'), disabled: state === 'offline' },
          ]
        : [
              stopping
                  ? { signal: 'kill', icon: 'skull', label: ptext('kill', t('power.kill')), tone: 'kill', show: can(p, 'control.stop'), disabled: false }
                  : { signal: 'stop', icon: 'stop', label: ptext('stop', t('power.stop')), tone: 'bad', show: can(p, 'control.stop'), disabled: state === 'offline' },
          ];
    const items: { signal: PowerSignal; icon: string; label: string; tone: string; show: boolean; disabled: boolean }[] = [
        { signal: 'start', icon: 'play', label: ptext('start', t('power.start')), tone: 'ok', show: can(p, 'control.start'), disabled: running || stopping },
        { signal: 'restart', icon: 'rotate-right', label: ptext('restart', t('power.restart')), tone: 'warn', show: can(p, 'control.restart'), disabled: state === 'offline' },
        ...stopItems,
    ];

    const shown = server?.storage_page && getNexoraConfig().storage?.hide !== false ? [] : items.filter((i) => i.show);
    if (!shown.length) return null;

    return (
        <div
            className={'nx-sb-power'}
            data-style={getNexoraConfig().server.sidebarPowerStyle ?? 'compact'}
            data-labels={pw?.labels ? '' : undefined}
            data-count={shown.length}
            role={'group'}
            aria-label={'Power'}
        >
            {shown.map((b) => (
                <button
                    key={b.signal}
                    type={'button'}
                    className={'nx-sb-pbtn'}
                    data-tone={b.tone}
                    data-signal={b.signal}
                    title={b.label}
                    aria-label={b.label}
                    disabled={blocked || pending !== null || b.disabled}
                    onClick={() => power(b.signal)}
                >
                    <Fa icon={pending === b.signal ? 'circle-notch' : b.icon} className={pending === b.signal ? 'fa-spin' : undefined} />
                    <span>{b.label}</span>
                </button>
            ))}
        </div>
    );
}
