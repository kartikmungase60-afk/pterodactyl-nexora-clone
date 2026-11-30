/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:905c4ec62a
 */
import { useState } from 'react';
import Fa from '@/nexora/Fa';
import { getNexoraConfig } from '@/nexora/config';

/**
 * 1.77.0 The real logo of a game (Theme Editor -> Eggs -> Game Logos): uploaded, included (Minecraft, FiveM) or the
 * official Steam logo (Rust, DayZ). Without one, or when it can not be loaded, a plain icon in the theme colours is
 * shown - never a made-up logo.
 */
export type Game = 'minecraft' | 'fivem' | 'rust' | 'dayz' | 'hytale';

export const GAMES: Game[] = ['minecraft', 'fivem', 'rust', 'dayz', 'hytale'];

export function gameLogoOf(game: Game): { src: string; wide: boolean } | null {
    const logo = getNexoraConfig().gameLogos?.[game];
    return logo && logo.src ? logo : null;
}

export default function GameLogo({ game, fallback = 'gamepad', className, wrap }: { game: Game; fallback?: string; className?: string; wrap?: string }) {
    const [failed, setFailed] = useState(false);
    const logo = gameLogoOf(game);
    const ok = Boolean(logo) && !failed;
    const inner = ok ? (
        <img
            src={(logo as { src: string }).src}
            alt={''}
            className={'nx-glogo' + (logo?.wide ? ' is-wide' : '') + (className ? ` ${className}` : '')}
            draggable={false}
            loading={'lazy'}
            onError={() => setFailed(true)}
        />
    ) : (
        <Fa icon={fallback} className={className} />
    );
    // wrap: the tile around the logo knows whether a logo is shown (its look changes with it).
    if (!wrap) return inner;
    return (
        <span className={wrap + (ok ? ' is-logo' : '')} data-wide={(ok && logo?.wide) || undefined} data-game={game} aria-hidden>
            {inner}
        </span>
    );
}
