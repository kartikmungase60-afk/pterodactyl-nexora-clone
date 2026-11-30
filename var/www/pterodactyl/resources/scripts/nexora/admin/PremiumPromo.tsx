/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. See LICENSE.txt.
 */
import { useState } from 'react';
import Fa from '@/nexora/Fa';
import { getNexoraConfig } from '@/nexora/config';

const KEY = 'nexora:premium-promo-hidden';
const DAYS = 30;

const ITEMS: { id: string; icon: string; name: string; color: string }[] = [
    { id: 'personalize', icon: 'sliders', name: 'Personalize', color: '#06b6d4' },
    { id: 'spotlight', icon: 'magnifying-glass', name: 'Spotlight', color: '#3b82f6' },
    { id: 'branding', icon: 'image', name: 'Server Branding', color: '#f97316' },
    { id: 'broadcast', icon: 'bullhorn', name: 'Broadcast Center', color: '#ef4444' },
    { id: 'widgets', icon: 'signal', name: 'Live Server Widgets', color: '#22c55e' },
    { id: 'restarts', icon: 'clock-rotate-left', name: 'Smart Restarts', color: '#f59e0b' },
    { id: 'deck', icon: 'gamepad', name: 'Command Deck', color: '#8b5cf6' },
    { id: 'looks', icon: 'palette', name: 'Premium Looks Pack', color: '#ec4899' },
];

function hiddenUntil(): number {
    try {
        return Number(localStorage.getItem(KEY) || 0);
    } catch {
        return 0;
    }
}

/**
 * 1.8.41 Admin overview: one quiet line about the premium addons. Hidden for 30 days with the ×, and for good once
 * every premium addon is installed.
 */
export default function PremiumPromo() {
    const [hidden, setHidden] = useState(() => hiddenUntil() > Date.now());
    const owned = new Set((getNexoraConfig().premium ?? []).map((a) => a.id));
    const missing = ITEMS.filter((m) => !owned.has(m.id));
    if (hidden || missing.length === 0) return null;

    const hide = () => {
        try {
            localStorage.setItem(KEY, String(Date.now() + DAYS * 86400000));
        } catch {
            // private mode: hidden for this visit only
        }
        setHidden(true);
    };

    return (
        <aside className={'nx-ppromo'} aria-label={'Nexora Premium Addons'}>
            <span className={'nx-ppromo-mark'} aria-hidden>
                <Fa icon={'gem'} />
            </span>
            <div className={'nx-ppromo-text'}>
                <strong>Nexora Premium Addons</strong>
                <span>
                    {missing.slice(0, 3).map((m) => m.name).join(' · ')}
                    {missing.length > 3 ? ` and ${missing.length - 3} more` : ''} —{' '}
                    {missing.length === ITEMS.length ? (
                        <>
                            all eight for <b>$39.98</b>, lifetime.
                        </>
                    ) : (
                        <>
                            from <b>$9.99</b>, lifetime.
                        </>
                    )}
                </span>
            </div>
            <div className={'nx-ppromo-icons'} aria-hidden>
                {missing.slice(0, 5).map((m) => (
                    <i key={m.name} style={{ ['--c' as string]: m.color }}>
                        <Fa icon={m.icon} />
                    </i>
                ))}
            </div>
            <a className={'nx-ppromo-btn'} href={'/panel/extensions?nexora=premium'}>
                See the addons
            </a>
            <button type={'button'} className={'nx-ppromo-x'} onClick={hide} title={'Hide for 30 days'} aria-label={'Hide for 30 days'}>
                <Fa icon={'xmark'} />
            </button>
        </aside>
    );
}
