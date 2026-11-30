/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:a194cf6768
 */
import { useState } from 'react';
import Fa from '@/nexora/Fa';
import { t, useLang } from '@/nexora/i18n';
import { VpsCard, useVpsList, vpsTitle } from '@/nexora/proxmox/VpsCards';

/* /?vps=list: every VPS / dedicated server of the user (administrators can switch to all). */
export default function VpsListPage() {
    useLang();
    const [type, setType] = useState<'mine' | 'all'>('mine');
    const [q, setQ] = useState('');
    const { data, isLoading, isError, error, refetch } = useVpsList(type);
    const term = q.trim().toLowerCase();
    const list = (data?.servers ?? []).filter((v) => !term || [v.name, v.hostname, v.ip, v.osLabel, v.owner?.username ?? ''].some((x) => x.toLowerCase().includes(term)));

    return (
        <div className={'nx-dash nx-px-list'}>
            <div className={'nx-main'}>
                <div className={'nx-welcome'}>
                    <div>
                        <h1>{vpsTitle()}</h1>
                        <p>{t('vps.subtitle')}</p>
                    </div>
                </div>
                <div className={'nx-toolbar'}>
                    <label className={'nx-search'}>
                        <Fa icon={'magnifying-glass'} />
                        <input type={'search'} placeholder={t('top.search')} value={q} onChange={(e) => setQ(e.target.value)} />
                    </label>
                    {data?.admin && (
                        <div className={'nx-segment'} role={'tablist'}>
                            <button type={'button'} data-active={type === 'mine'} onClick={() => setType('mine')}>
                                {t('vps.mine')}
                            </button>
                            <button type={'button'} data-active={type === 'all'} onClick={() => setType('all')}>
                                {t('vps.everyone')}
                            </button>
                        </div>
                    )}
                </div>
                {isLoading && (
                    <div className={'nx-px-vgrid'}>
                        {[0, 1, 2].map((i) => (
                            <div key={i} className={'nx-px-vcard is-skeleton'}>
                                <span className={'nx-skel'} />
                            </div>
                        ))}
                    </div>
                )}
                {isError && (
                    <div className={'nx-empty'}>
                        <p>{(error as Error).message}</p>
                        <button type={'button'} className={'nx-btn'} onClick={() => refetch()}>
                            {t('dash.retry')}
                        </button>
                    </div>
                )}
                {data && list.length === 0 && (
                    <div className={'nx-empty'}>
                        <Fa icon={'cloud'} />
                        <p>{term ? t('dash.noMatch', { q }) : t('vps.none')}</p>
                    </div>
                )}
                {list.length > 0 && (
                    <div className={'nx-px-vgrid'}>
                        {list.map((v) => (
                            <VpsCard key={v.id} v={v} />
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
