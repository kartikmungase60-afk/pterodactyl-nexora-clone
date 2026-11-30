<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:170ca31386
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

/**
 * The "Continue with ..." sign in providers (Theme Editor -> Addons), in one place: the order of the buttons,
 * their names, and whether each one is set up. Used by the sign in flow, Account -> Overview, the Theme Editor
 * and the routes.
 *
 * 1.8.6: Apple, Microsoft, GitLab and Facebook added.
 */
final class SocialProviders
{
    /** Order of the buttons on the sign in page and on Account -> Overview. */
    public const array ALL = ['google', 'apple', 'microsoft', 'discord', 'github', 'gitlab', 'facebook', 'whmcs'];

    /** For Route::where(). */
    public const string PATTERN = 'google|apple|microsoft|discord|github|gitlab|facebook|whmcs';

    private const array NAMES = [
        'google' => 'Google', 'apple' => 'Apple', 'microsoft' => 'Microsoft', 'discord' => 'Discord',
        'github' => 'GitHub', 'gitlab' => 'GitLab', 'facebook' => 'Facebook', 'whmcs' => 'WHMCS',
    ];

    public static function label(string $provider, NexoraSettings $settings): string
    {
        if ($provider === 'whmcs') {
            $name = trim($settings->get('whmcs_name'));

            return $name !== '' ? mb_substr($name, 0, 40) : 'WHMCS';
        }

        return self::NAMES[$provider] ?? ucfirst($provider);
    }

    /** Switched on and every key filled in. */
    public static function ready(string $provider, NexoraSettings $settings): bool
    {
        return self::readyIn($provider, $settings->all());
    }

    /**
     * The same check on a plain list of settings (also the unsaved values of the Theme Editor preview).
     *
     * @param array<string, mixed> $s
     */
    public static function readyIn(string $provider, array $s): bool
    {
        if (! in_array($provider, self::ALL, true)) {
            return false;
        }
        $v = static fn (string $k): string => trim((string) ($s[$k] ?? ''));
        if ($v($provider . '_enabled') !== '1' || $v($provider . '_client_id') === '' || $v($provider . '_client_secret') === '') {
            return false;
        }

        return match ($provider) {
            'whmcs' => (bool) preg_match('#^https?://#i', $v('whmcs_url')),
            'apple' => (bool) preg_match('/^[A-Z0-9]{10}$/', strtoupper($v('apple_team_id')))
                && (bool) preg_match('/^[A-Z0-9]{10}$/', strtoupper($v('apple_key_id'))),
            'gitlab' => $v('gitlab_url') === '' || (bool) preg_match('#^https://[^\s"\'<>]+$#i', $v('gitlab_url')),
            default => true,
        };
    }
}
