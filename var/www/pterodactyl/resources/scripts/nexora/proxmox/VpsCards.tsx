/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:24104d3939
 */
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import Fa from '@/nexora/Fa';
import { useCopy } from '@/nexora/clipboard';
import { getNexoraConfig } from '@/nexora/config';
import { t, useLang } from '@/nexora/i18n';
import { bytes } from '@/nexora/dashboard/format';
import OsLogo from '@/nexora/proxmox/OsLogo';
import { getVpsList, vpsListKey } from '@/nexora/proxmox/api';
import type { Vps } from '@/nexora/proxmox/api';
import { STATE_DOT, diskText, memText, pct, uptimeText } from '@/nexora/proxmox/format';

/* VPS cards: the dashboard section and the /?vps=list page. */

export function vpsTitle(): string {
    const title = getNexoraConfig().proxmox?.title?.trim();
    return !title || title === 'Virtual Servers' ? t('vps.title') : title;
}

/** poll = false: read once (sidebar menu item); the dashboard and the list page keep it fresh. */
export function useVpsList(type: 'mine' | 'all' = 'mine', poll = true) {
    return useQuery({
        queryKey: vpsListKey(type),
        queryFn: () => getVpsList(type),
        enabled: Boolean(getNexoraConfig().proxmox),
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        refetchInterval: poll ? (q) => (q.state.data?.servers.some((s) => s.status === 'provisioning') ? 8000 : 60_000) : false,
        retry: 0,
    });
}

function stateOf(v: Vps): string {
    if (v.status !== 'active') return v.status;
    return v.live?.state ?? 'unavailable';
}

export function VpsCard({ v }: { v: Vps }) {
    const navigate = useNavigate();
    const { copied, copy } = useCopy();
    const state = stateOf(v);
    const live = v.live;
    const running = state === 'running';
    const cpu = running && live ? live.cpu : 0;
    const mem = running && live ? pct(live.memory, live.memoryMax || v.memory * 1048576) : 0;
    const open = () => navigate({ to: '/' as never, search: { vps: v.id } as never });

    return (
        <article className={'nx-px-vcard'} data-state={state} onClick={open}>
            <div className={'nx-px-vcard-top'}>
                <OsLogo os={v.os} size={44} />
                <div className={'nx-px-vcard-title'}>
                    <strong>{v.name}</strong>
                    <small>
                        {v.kind === 'dedicated' ? t('vps.kind.dedicated') : t('vps.kind.vps')} · {v.osLabel || v.os}
                    </small>
                </div>
                <span className={'nx-state'} data-state={STATE_DOT[state] ?? 'offline'}>
                    <span className={'nx-dot'} /> {v.status === 'provisioning' ? `${v.progress}%` : t(`vps.state.${state}` as 'vps.state.running')}
                </span>
            </div>
            {v.status === 'provisioning' ? (
                <div className={'nx-px-progress is-card'}>
                    <span style={{ width: `${v.progress}%` }} />
                </div>
            ) : (
                <div className={'nx-px-vcard-meters'}>
                    <div>
                        <span>
                            CPU <b>{cpu.toFixed(0)}%</b>
                        </span>
                        <span className={'nx-px-bar'}>
                            <span style={{ width: `${cpu}%` }} data-level={cpu >= 90 ? 'high' : cpu >= 70 ? 'mid' : 'low'} />
                        </span>
                    </div>
                    <div>
                        <span>
                            RAM <b>{running && live ? bytes(live.memory) : '0 B'}</b>
                        </span>
                        <span className={'nx-px-bar'}>
                            <span style={{ width: `${mem}%` }} data-level={mem >= 90 ? 'high' : mem >= 70 ? 'mid' : 'low'} />
                        </span>
                    </div>
                </div>
            )}
            <div className={'nx-px-vcard-foot'}>
                <span className={'nx-px-chips'}>
                    <i>
                        <Fa icon={'microchip'} /> {v.cores}
                    </i>
                    <i>
                        <Fa icon={'memory'} /> {memText(v.memory)}
                    </i>
                    <i>
                        <Fa icon={'hard-drive'} /> {diskText(v.disk)}
                    </i>
                    {running && live && live.uptime > 0 && (
                        <i>
                            <Fa icon={'clock'} /> {uptimeText(live.uptime)}
                        </i>
                    )}
                </span>
                {v.ip && v.ip !== 'dhcp' && (
                    <button
                        type={'button'}
                        className={'nx-px-ipchip'}
                        onClick={(e) => {
                            e.stopPropagation();
                            copy(`ip-${v.id}`, v.ip);
                        }}
                        title={t('vps.copy')}
                    >
                        {v.ip} <Fa icon={copied === `ip-${v.id}` ? 'check' : 'copy'} />
                    </button>
                )}
                <button
                    type={'button'}
                    className={'nx-btn nx-btn-primary nx-px-manage'}
                    onClick={(e) => {
                        e.stopPropagation();
                        open();
                    }}
                >
                    {t('vps.manage')} <Fa icon={'arrow-right'} />
                </button>
            </div>
            {v.owner && <span className={'nx-px-vcard-owner'}><Fa icon={'user'} /> {v.owner.name || v.owner.username}</span>}
        </article>
    );
}

/** Dashboard: the user's VPS under the game servers (nothing when the user has none). */
export function VpsSection({ type = 'mine' }: { type?: 'mine' | 'all' }) {
    useLang();
    const { data } = useVpsList(type);
    const navigate = useNavigate();
    const servers = data?.servers ?? [];
    if (!getNexoraConfig().proxmox || servers.length === 0) return null;
    return (
        <section className={'nx-px-section'}>
            <header className={'nx-px-section-head'}>
                <span className={'nx-px-section-icon'}>
                    <Fa icon={'cloud'} />
                </span>
                <h2>{vpsTitle()}</h2>
                <span className={'nx-px-count'}>{servers.length}</span>
                <button type={'button'} className={'nx-px-link'} onClick={() => navigate({ to: '/' as never, search: { vps: 'list' } as never })}>
                    {t('vps.all')} <Fa icon={'arrow-right'} />
                </button>
            </header>
            <div className={'nx-px-vgrid'}>
                {servers.slice(0, 6).map((v) => (
                    <VpsCard key={v.id} v={v} />
                ))}
            </div>
        </section>
    );
}
