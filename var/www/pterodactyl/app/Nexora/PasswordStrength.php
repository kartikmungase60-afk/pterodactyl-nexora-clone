<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:090cf65eed
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

/**
 * Password strength of the sign up form (1.55.0): 0 very weak, 1 weak, 2 fair, 3 good, 4 strong.
 * Exactly the same rules as resources/scripts/nexora/auth/passwordStrength.ts, so the meter the
 * visitor sees and the check on the server always agree.
 */
final class PasswordStrength
{
    /** Theme Editor -> Sign In Page -> Minimum Password Strength. */
    public const array LEVELS = ['basic' => 0, 'fair' => 2, 'good' => 3, 'strong' => 4];

    private const array COMMON = [
        'password', 'passw0rd', 'qwerty', 'qwertyuiop', 'asdfgh', 'asdfghjkl', 'zxcvbnm', 'letmein', 'welcome', 'admin', 'administrator',
        'iloveyou', 'monkey', 'dragon', 'football', 'baseball', 'master', 'shadow', 'sunshine', 'princess', 'superman', 'batman',
        'trustno1', 'hello', 'freedom', 'whatever', 'starwars', 'minecraft', 'pokemon', 'secret', 'changeme', 'default', 'login',
        'abc123', 'abcdef', 'abcdefgh', '123456', '1234567', '12345678', '123456789', '1234567890', '987654321', '111111', '000000',
        '11111111', '00000000', '123123', '112233', '121212', '654321', 'qazwsx', '1q2w3e4r', '1q2w3e4r5t', 'zaq12wsx', 'lozinka', 'sifra',
        'passwort', 'contrasena', 'motdepasse', 'pterodactyl', 'server', 'gameserver',
    ];

    private const array RUNS = ['abcdefghijklmnopqrstuvwxyz', '01234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

    /** @param list<string> $hints username, email, names: using them makes the password weaker */
    public static function score(string $password, array $hints = []): int
    {
        if ($password === '') {
            return 0;
        }
        $lower = mb_strtolower($password);
        $core = (string) preg_replace('/^[^a-z]+|[^a-z]+$/', '', $lower);
        if (in_array($lower, self::COMMON, true) || ($core !== '' && in_array($core, self::COMMON, true))) {
            return 0;
        }

        $chars = mb_str_split($password);
        $len = count($chars);
        $points = ($len >= 8 ? 1 : 0) + ($len >= 12 ? 1 : 0) + ($len >= 16 ? 1 : 0);

        $classes = (preg_match('/[a-z]/', $password) ? 1 : 0) + (preg_match('/[A-Z]/', $password) ? 1 : 0)
            + (preg_match('/[0-9]/', $password) ? 1 : 0) + (preg_match('/[^a-zA-Z0-9]/', $password) ? 1 : 0);
        $points += ($classes >= 2 ? 1 : 0) + ($classes >= 3 ? 1 : 0) + ($classes >= 4 ? 1 : 0);

        // Few different characters ("aaaaaaaa1!") or the same one three times in a row ("ZZZ").
        if (count(array_unique($chars)) * 3 < $len || preg_match('/(.)\1\1/u', $password)) {
            $points--;
        }
        if (self::hasRun($lower)) {
            $points--;
        }
        foreach ($hints as $hint) {
            $hint = mb_strtolower(trim($hint));
            if (mb_strlen($hint) >= 3 && str_contains($lower, $hint)) {
                $points--;
                break;
            }
        }

        $score = $points <= 1 ? 0 : min(4, $points - 1);

        return $len < 8 ? min($score, 1) : $score;
    }

    /** Four or more characters in a row from the alphabet, the digits or a keyboard row (either way). */
    private static function hasRun(string $lower): bool
    {
        $len = strlen($lower);
        for ($i = 0; $i + 4 <= $len; $i++) {
            $part = substr($lower, $i, 4);
            foreach (self::RUNS as $run) {
                if (str_contains($run, $part) || str_contains(strrev($run), $part)) {
                    return true;
                }
            }
        }

        return false;
    }
}
