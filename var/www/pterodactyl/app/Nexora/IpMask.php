<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:e94902f4a4
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

/**
 * 1.8.33: hides IP addresses (Admin → Users → Demo Account → Hide IP addresses).
 *
 * IPv4 (also with a port, in log lines like "/1.2.3.4:51234" and in "::ffff:1.2.3.4") and IPv6 addresses become
 * "•••.•••.•••.•••" / "••••:••••::••••". Version numbers (1.20.4, 1.8.8) are not addresses and stay.
 */
final class IpMask
{
    public const string V4 = '•••.•••.•••.•••';
    public const string V6 = '••••:••••::••••';

    private const string OCTET = '(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)';

    public static function mask(string $text): string
    {
        if ($text === '' || (! str_contains($text, '.') && ! str_contains($text, ':'))) {
            return $text;
        }
        $o = self::OCTET;
        $out = preg_replace('/(?<![\w.])' . $o . '\.' . $o . '\.' . $o . '\.' . $o . '(?![\w]|\.\d)/', self::V4, $text);
        if (! is_string($out)) {
            return $text;
        }
        if (substr_count($out, ':') >= 2) {
            $v6 = preg_replace_callback('/(?<![\w:.])(?:[0-9A-Fa-f]{0,4}:){2,7}[0-9A-Fa-f]{0,4}(?:%[\w.]+)?(?![\w:])/', static function (array $m): string {
                $candidate = preg_replace('/%[\w.]+$/', '', $m[0]) ?? $m[0];
                if (! preg_match('/[0-9A-Fa-f]/', $candidate) || filter_var($candidate, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6) === false) {
                    return $m[0];
                }

                return self::V6;
            }, $out);
            if (is_string($v6)) {
                $out = $v6;
            }
            // "::ffff:•••.•••.•••.•••" (IPv4 mapped): one address.
            $out = str_replace(['::ffff:' . self::V4, '::FFFF:' . self::V4], self::V4, $out);
        }

        return $out;
    }

    /** Every string in an array (keys stay). */
    public static function maskData(mixed $data): mixed
    {
        if (is_string($data)) {
            return self::mask($data);
        }
        if (is_array($data)) {
            foreach ($data as $k => $v) {
                $data[$k] = self::maskData($v);
            }
        }

        return $data;
    }
}
