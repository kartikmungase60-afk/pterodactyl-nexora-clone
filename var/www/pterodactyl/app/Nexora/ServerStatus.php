<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:0fe8269f8c
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

/**
 * A server's status as plain text ('' = installed and normal, 'suspended', 'installing'...).
 *
 * Newer panel versions keep the status as an enum instead of a string. Compared directly
 * (in_array($server->status, ['suspended', ...], true)) an enum never matches, so a suspended or
 * installing server would slip past the checks of the addons. Every check goes through this.
 */
final class ServerStatus
{
    public static function of(mixed $server): string
    {
        $status = is_object($server) && ! $server instanceof \UnitEnum ? ($server->status ?? null) : $server;
        if ($status instanceof \BackedEnum) {
            return (string) $status->value;
        }
        if ($status instanceof \UnitEnum) {
            return strtolower($status->name);
        }

        return is_scalar($status) ? (string) $status : '';
    }

    /** Suspended, installing, failed install or restoring a backup: addons must not touch it. */
    public static function busy(mixed $server): bool
    {
        return in_array(self::of($server), ['suspended', 'installing', 'install_failed', 'reinstall_failed', 'restoring_backup'], true);
    }
}
