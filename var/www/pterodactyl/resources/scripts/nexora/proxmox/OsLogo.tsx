/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:9223563fb0
 */
import type { CSSProperties } from 'react';
import Fa from '@/nexora/Fa';

/* Operating system tile: the distribution's brand icon (Font Awesome brands) on its own colour. */

const OS: Record<string, { icon: string; brand: boolean; color: string; label: string }> = {
    ubuntu: { icon: 'ubuntu', brand: true, color: '#e95420', label: 'Ubuntu' },
    debian: { icon: 'debian', brand: true, color: '#d70a53', label: 'Debian' },
    centos: { icon: 'centos', brand: true, color: '#9c3a8e', label: 'CentOS' },
    fedora: { icon: 'fedora', brand: true, color: '#51a2da', label: 'Fedora' },
    redhat: { icon: 'redhat', brand: true, color: '#ee0000', label: 'Red Hat' },
    opensuse: { icon: 'suse', brand: true, color: '#73ba25', label: 'openSUSE' },
    windows: { icon: 'windows', brand: true, color: '#0078d4', label: 'Windows' },
    freebsd: { icon: 'freebsd', brand: true, color: '#ab2b28', label: 'FreeBSD' },
    rocky: { icon: 'linux', brand: true, color: '#10b981', label: 'Rocky Linux' },
    almalinux: { icon: 'linux', brand: true, color: '#3b82f6', label: 'AlmaLinux' },
    arch: { icon: 'linux', brand: true, color: '#1793d1', label: 'Arch Linux' },
    alpine: { icon: 'mountain', brand: false, color: '#0d597f', label: 'Alpine' },
    gentoo: { icon: 'linux', brand: true, color: '#7a6fb0', label: 'Gentoo' },
    mint: { icon: 'leaf', brand: false, color: '#87cf3e', label: 'Linux Mint' },
    oracle: { icon: 'linux', brand: true, color: '#c74634', label: 'Oracle Linux' },
    proxmox: { icon: 'server', brand: false, color: '#e57000', label: 'Proxmox VE' },
    linux: { icon: 'linux', brand: true, color: '#f5b942', label: 'Linux' },
};

export const osLabel = (os: string) => (OS[os] ?? OS.linux).label;
export const osColor = (os: string) => (OS[os] ?? OS.linux).color;

export default function OsLogo({ os, size = 40, className }: { os: string; size?: number; className?: string }) {
    const o = OS[os] ?? OS.linux;
    return (
        <span
            className={'nx-os' + (className ? ` ${className}` : '')}
            style={{ '--nx-os': o.color, width: size, height: size, fontSize: Math.round(size * 0.5) } as CSSProperties}
            title={o.label}
        >
            <Fa icon={o.icon} brand={o.brand} />
        </span>
    );
}
