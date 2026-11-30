<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:656cff0403
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

/**
 * Operating system of a template / VM, guessed from its name ("ubuntu-24.04-cloud" -> ubuntu).
 * The slug picks the logo in the panel (resources/scripts/nexora/proxmox/OsLogo.tsx).
 */
final class ProxmoxOs
{
    private const array MATCH = [
        'ubuntu' => 'ubuntu',
        'debian' => 'debian',
        'rocky' => 'rocky',
        'alma' => 'almalinux',
        'centos' => 'centos',
        'fedora' => 'fedora',
        'rhel' => 'redhat',
        'redhat' => 'redhat',
        'red-hat' => 'redhat',
        'opensuse' => 'opensuse',
        'suse' => 'opensuse',
        'arch' => 'arch',
        'alpine' => 'alpine',
        'freebsd' => 'freebsd',
        'gentoo' => 'gentoo',
        'mint' => 'mint',
        'oracle' => 'oracle',
        'win' => 'windows',
        'proxmox' => 'proxmox',
        'pve' => 'proxmox',
    ];

    public const array LABELS = [
        'ubuntu' => 'Ubuntu', 'debian' => 'Debian', 'rocky' => 'Rocky Linux', 'almalinux' => 'AlmaLinux', 'centos' => 'CentOS',
        'fedora' => 'Fedora', 'redhat' => 'Red Hat', 'opensuse' => 'openSUSE', 'arch' => 'Arch Linux', 'alpine' => 'Alpine',
        'freebsd' => 'FreeBSD', 'gentoo' => 'Gentoo', 'mint' => 'Linux Mint', 'oracle' => 'Oracle Linux', 'windows' => 'Windows',
        'proxmox' => 'Proxmox VE', 'linux' => 'Linux',
    ];

    public static function guess(string $name): string
    {
        $n = strtolower($name);
        foreach (self::MATCH as $needle => $slug) {
            if (str_contains($n, $needle)) {
                return $slug;
            }
        }

        return 'linux';
    }

    public static function valid(string $slug): bool
    {
        return isset(self::LABELS[$slug]);
    }

    /** "ubuntu-24.04-cloud" -> "Ubuntu 24.04" (falls back to the name itself). */
    public static function label(string $name): string
    {
        $slug = self::guess($name);
        if (preg_match('/(\d+(?:\.\d+)?)/', $name, $m) && $slug !== 'linux') {
            return self::LABELS[$slug] . ' ' . $m[1];
        }

        return $slug !== 'linux' ? self::LABELS[$slug] : trim($name);
    }
}
