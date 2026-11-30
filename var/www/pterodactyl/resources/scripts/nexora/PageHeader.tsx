/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:2351c4ecf8
 */
import type { ReactNode } from 'react';
import Fa from '@/nexora/Fa';
import GameLogo from '@/nexora/GameLogo';
import type { Game } from '@/nexora/GameLogo';

/**
 * Section header used by the Nexora pages: icon tile, title, description and actions.
 * game (1.77.0): the tile shows the real logo of that game (addon pages), the icon when there is none.
 */
export default function PageHeader({
    icon,
    title,
    description,
    actions,
    eyebrow,
    game,
}: {
    icon: string;
    title: ReactNode;
    description?: ReactNode;
    actions?: ReactNode;
    eyebrow?: ReactNode;
    game?: Game;
}) {
    return (
        <header className={'nx-ph'}>
            {game ? (
                <GameLogo game={game} fallback={icon} wrap={'nx-ph-icon'} />
            ) : (
                <span className={'nx-ph-icon'} aria-hidden>
                    <Fa icon={icon} />
                </span>
            )}
            <div className={'nx-ph-text'}>
                {eyebrow && <span className={'nx-ph-eyebrow'}>{eyebrow}</span>}
                <h1>{title}</h1>
                {description && <p>{description}</p>}
            </div>
            {actions && <div className={'nx-ph-actions'}>{actions}</div>}
        </header>
    );
}
