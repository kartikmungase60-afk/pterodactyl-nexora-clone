/* nxw:NXW-DF8D8908298B */
/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:f47ac83de9
 */
/* The Proxmox "X" (two chevrons) as a small inline icon, coloured with currentColor. */
export function ProxmoxMark({ size = 22 }: { size?: number }) {
    return (
        <svg viewBox={'0 0 24 24'} width={size} height={size} fill={'none'} aria-hidden={'true'} className={'nx-px-mark'}>
            <path d={'M3 4.5 9.2 12 3 19.5'} stroke={'currentColor'} strokeWidth={2.6} strokeLinecap={'round'} strokeLinejoin={'round'} />
            <path d={'M21 4.5 14.8 12 21 19.5'} stroke={'currentColor'} strokeWidth={2.6} strokeLinecap={'round'} strokeLinejoin={'round'} />
            <circle cx={12} cy={12} r={1.7} fill={'currentColor'} />
        </svg>
    );
}
