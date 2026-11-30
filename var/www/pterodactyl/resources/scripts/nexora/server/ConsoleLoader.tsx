/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:f055f41051
 */
import type { CSSProperties } from 'react';
import { EggLogo } from '@/nexora/eggs';
import { getNexoraConfig } from '@/nexora/config';

/**
 * Small loader shown in the console while it connects to the node and until the first lines
 * arrive. Look: Theme Editor → Server Pages → Console Loader (animation, text, size, colour, logo).
 */
export default function ConsoleLoader({ server, sub }: { server?: Parameters<typeof EggLogo>[0]['server']; sub?: string }) {
    const loader = getNexoraConfig().console?.loader;
    if (!loader) return null;

    const style = { '--nx-loader-size': `${loader.size}px`, ...(loader.color ? { '--nx-loader-color': loader.color } : {}) } as CSSProperties;
    const anim =
        loader.style === 'dots' ? (
            <span className={'nx-ld-dots'}><i /><i /><i /></span>
        ) : loader.style === 'bars' ? (
            <span className={'nx-ld-bars'}><i /><i /><i /><i /><i /></span>
        ) : loader.style === 'pulse' ? (
            <span className={'nx-ld-pulse'}><i /><i /></span>
        ) : loader.style === 'orbit' ? (
            <span className={'nx-ld-orbit'}><i /><i /><i /></span>
        ) : loader.style === 'terminal' ? (
            <span className={'nx-ld-term'}>&gt;_</span>
        ) : (
            <span className={'nx-ld-ring'} />
        );

    return (
        <div className={'nx-loader'} style={style} role={'status'} aria-live={'polite'}>
            {loader.logo && server ? (
                <span className={'nx-ld-logo'}>
                    <EggLogo server={server} fallback={'cube'} />
                </span>
            ) : null}
            {anim}
            {loader.text ? <strong>{loader.text}</strong> : null}
            {sub ? <small>{sub}</small> : null}
        </div>
    );
}
