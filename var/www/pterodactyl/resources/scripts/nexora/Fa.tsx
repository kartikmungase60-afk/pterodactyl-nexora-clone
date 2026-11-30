/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:bda1b5a0cd
 */
import type { CSSProperties } from 'react';

interface Props {
    /** Font Awesome icon name without the "fa-" prefix, e.g. "terminal". */
    icon: string;
    brand?: boolean;
    className?: string;
    style?: CSSProperties;
    title?: string;
}

/** Font Awesome Free icon (bundled in public/nexora/fontawesome, loaded by the theme head). */
export default function Fa({ icon, brand, className, style, title }: Props) {
    return (
        <i
            className={`${brand ? 'fa-brands' : 'fa-solid'} fa-${icon} nx-fa${className ? ` ${className}` : ''}`}
            style={style}
            title={title}
            aria-hidden={title ? undefined : true}
        />
    );
}
