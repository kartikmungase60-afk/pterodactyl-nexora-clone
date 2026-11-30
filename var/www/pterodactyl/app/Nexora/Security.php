<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. See LICENSE.txt.
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Pterodactyl\Models\User;
use Throwable;

/**
 * Small security helpers (1.66.1).
 */
final class Security
{
    /**
     * Accounts made by the theme (sign up, Google / Discord sign in) must never keep a password in plain text.
     * Panels whose User model hashes the password on its own are left as they are; otherwise the password is
     * hashed here (straight in the table, so a model mutator can never hash it twice).
     */
    public static function ensureHashedPassword(User $user): void
    {
        try {
            $stored = (string) DB::table('users')->where('id', $user->id)->value('password');
            if ($stored === '' || (Hash::info($stored)['algoName'] ?? 'unknown') !== 'unknown') {
                return;
            }
            DB::table('users')->where('id', $user->id)->update(['password' => Hash::make($stored)]);
            $user->setRawAttributes(['password' => (string) DB::table('users')->where('id', $user->id)->value('password')] + $user->getAttributes(), true);
        } catch (Throwable $e) {
            report($e);
        }
    }

    /** "/path" on this site only (no "//host", no scheme, no backslash or control characters). */
    public static function localPath(string $url, string $fallback = '/'): string
    {
        $url = trim($url);

        return preg_match('~^/(?![/\\\\])[^\s\\\\\x00-\x1f\x7f]*$~', $url) ? $url : $fallback;
    }

}
