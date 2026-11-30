<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:86ac02c3c2
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Throwable;

/**
 * Google AdSense addon (1.62.0): Theme Editor -> Addons -> Google AdSense.
 *
 * The admin picks ad spots (each with the slot number of an AdSense ad unit) and the pages that show ads.
 * The browser gets only what it needs to draw the spots; ads.txt is written to the panel's public folder.
 */
final class Ads
{
    /** Ad spots: key => label. */
    public const array PLACES = [
        'top' => 'Top of the page',
        'bottom' => 'Bottom of the page',
        'sidebar' => 'Sidebar',
        'list' => 'Server list',
        'auth' => 'Sign in page',
    ];

    /** Pages that can show ads: key => label. */
    public const array PAGES = [
        'dashboard' => 'Dashboard',
        'server' => 'Server pages',
        'account' => 'Account',
        'forum' => 'Community Forum',
        'tickets' => 'Support Tickets',
        'billing' => 'Store & Billing',
        'free' => 'Free Servers',
        'notifications' => 'Notifications',
        'vps' => 'VPS pages',
        'auth' => 'Sign in & sign up',
    ];

    /** Ad networks (1.63.0). AdSense uses slot numbers, every other network pastes its ad code into a spot. */
    public const array NETWORKS = [
        'adsense' => 'Google AdSense',
        'adsterra' => 'Adsterra',
        'monetag' => 'Monetag',
        'propeller' => 'PropellerAds',
        'aads' => 'A-ADS',
        'medianet' => 'Media.net',
        'ezoic' => 'Ezoic',
        'custom' => 'Other network',
    ];

    /** Banner sizes a code spot can have (the ad code runs in a box of exactly this size). */
    public const array SIZES = ['728x90', '970x90', '970x250', '468x60', '320x50', '320x100', '300x250', '336x280', '300x600', '160x600', '160x300', 'responsive'];

    /** Default size of each spot. */
    public const array PLACE_SIZE = ['top' => '728x90', 'bottom' => '728x90', 'sidebar' => '300x250', 'list' => '728x90', 'auth' => '300x250'];

    /** Marker in an ads.txt written by the theme: only such a file is ever changed or removed. */
    private const string MARK = '# Written by the Nexora theme (Theme Editor -> Addons -> Google AdSense)';

    /** "ca-pub-1234567890123456" from "ca-pub-…", "pub-…" or the bare number; '' when it is not one. */
    public static function client(string $raw): string
    {
        $raw = trim($raw);

        return preg_match('/^(?:ca-)?pub-(\d{10,20})$/', $raw, $m) || preg_match('/^(\d{10,20})$/', $raw, $m) ? 'ca-pub-' . $m[1] : '';
    }

    /** @return array<string, array{on: bool, slot: string, code: string, size: string}> */
    public static function places(mixed $raw): array
    {
        $list = is_string($raw) ? json_decode($raw, true) : $raw;
        $list = is_array($list) ? $list : [];
        $out = [];
        foreach (array_keys(self::PLACES) as $key) {
            $item = is_array($list[$key] ?? null) ? $list[$key] : [];
            $slot = preg_replace('/\D+/', '', (string) (is_scalar($item['slot'] ?? null) ? $item['slot'] : ''));
            $size = (string) ($item['size'] ?? '');
            $out[$key] = [
                'on' => filter_var($item['on'] ?? false, FILTER_VALIDATE_BOOLEAN),
                'slot' => mb_substr((string) $slot, 0, 20),
                // 1.63.0: the ad code of other networks (Adsterra, Monetag...) and the size of its box.
                'code' => mb_substr(str_replace("\r", '', (string) (is_scalar($item['code'] ?? null) ? $item['code'] : '')), 0, 6000),
                'size' => in_array($size, self::SIZES, true) ? $size : self::PLACE_SIZE[$key],
            ];
        }

        return $out;
    }

    /** @return list<string> */
    public static function pages(mixed $raw): array
    {
        $parts = is_array($raw) ? $raw : explode(',', (string) $raw);

        return array_values(array_intersect(array_keys(self::PAGES), array_map(static fn ($p) => trim((string) $p), $parts)));
    }

    /**
     * What the browser gets (window.NexoraConfig.ads), or null when the addon is off or not set up.
     *
     * @param  array<string, string>  $s
     * @return array<string, mixed>|null
     */
    public static function publicConfig(array $s): ?array
    {
        if (($s['ads_enabled'] ?? '0') !== '1') {
            return null;
        }
        $network = self::network($s);
        $client = self::client((string) ($s['ads_client'] ?? ''));
        if ($network === 'adsense' && $client === '') {
            return null;
        }
        $places = [];
        foreach (self::places($s['ads_places'] ?? '') as $key => $place) {
            if (! $place['on']) {
                continue;
            }
            if ($network === 'adsense') {
                $places[$key] = ['slot' => $place['slot']];
            } else {
                [$w, $h] = $place['size'] === 'responsive' ? [0, 0] : array_map('intval', explode('x', $place['size']));
                $places[$key] = ['code' => trim($place['code']), 'w' => $w, 'h' => $h];
            }
        }

        return [
            'network' => $network,
            'client' => $network === 'adsense' ? $client : '',
            'places' => (object) $places,
            'pages' => self::pages($s['ads_pages'] ?? ''),
            'hideAdmins' => ($s['ads_hide_admins'] ?? '1') === '1',
            'mobile' => ($s['ads_mobile'] ?? '1') === '1',
            'auto' => $network === 'adsense' && ($s['ads_auto'] ?? '0') === '1',
            'label' => mb_substr(trim(strip_tags((string) ($s['ads_label'] ?? ''))), 0, 40),
        ];
    }

    /** The chosen ad network. */
    public static function network(array $s): string
    {
        $n = (string) ($s['ads_network'] ?? 'adsense');

        return array_key_exists($n, self::NETWORKS) ? $n : 'adsense';
    }

    /**
     * Site-wide code of the network (Social Bar, Popunder, Monetag tag, verification meta...), put into
     * <head> of the panel pages. Only an administrator can set it, in the Theme Editor.
     */
    public static function headCode(array $s): string
    {
        if (($s['ads_enabled'] ?? '0') !== '1') {
            return '';
        }

        return trim((string) ($s['ads_head'] ?? ''));
    }

    /** Writes, updates or removes public/ads.txt. A file the admin made by hand is never touched. */
    public static function writeAdsTxt(array $s): void
    {
        try {
            $path = public_path('ads.txt');
            $current = is_file($path) ? (string) @file_get_contents($path) : '';
            if ($current !== '' && ! str_contains($current, self::MARK)) {
                return;
            }
            $client = self::network($s) === 'adsense' ? self::client((string) ($s['ads_client'] ?? '')) : '';
            // 1.63.0: plus the lines other networks give you (Adsterra, Monetag, Ezoic...).
            $extra = [];
            foreach (preg_split('/\r?\n/', (string) ($s['ads_txt_lines'] ?? '')) ?: [] as $line) {
                $line = trim(strip_tags($line));
                if ($line !== '' && mb_strlen($line) <= 300 && ! str_contains($line, self::MARK)) {
                    $extra[] = $line;
                }
            }
            $extra = array_slice(array_values(array_unique($extra)), 0, 100);
            $want = ($s['ads_enabled'] ?? '0') === '1' && ($s['ads_txt'] ?? '1') === '1' && ($client !== '' || $extra !== []);
            if (! $want) {
                if ($current !== '') {
                    @unlink($path);
                }

                return;
            }
            $content = self::MARK . "\n" . ($client !== '' ? 'google.com, ' . substr($client, 3) . ", DIRECT, f08c47fec0942fa0\n" : '') . ($extra !== [] ? implode("\n", $extra) . "\n" : '');
            if ($content !== $current) {
                @file_put_contents($path, $content);
            }
        } catch (Throwable) {
            // not writable: the admin can still upload ads.txt by hand
        }
    }
}
