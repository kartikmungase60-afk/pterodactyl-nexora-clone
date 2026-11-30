<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:5eb00f42ad
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Throwable;

/**
 * Nexora Theme App (Theme Editor -> Addons): the icons of the installable app.
 *
 * Chrome and Edge only offer "Install" (the icon in the address bar) when the manifest has real, square PNG icons of
 * 192 and 512 pixels. An uploaded logo is rarely exactly that (any size, JPG / WebP, not square), so the icons are
 * drawn here from the admin's picture: App Icon, else the Logo (Dark Mode), else the Nexora logo. A picture GD can not
 * read (SVG) becomes a tile with the initials of the App Name. Kept in public/nexora/app/, made again only when the
 * picture, the colours or the name change.
 *
 *   any       192, 512   the logo on a rounded tile (address bar, start menu, dock, window title)
 *   maskable  192, 512   full square with the logo inside the safe zone (Android cuts it into its own shape)
 *   apple     180        full square for iPhone / iPad "Add to Home Screen"
 */
final class AppIcons
{
    private const int VERSION = 1;
    private const string DIR = 'nexora/app';

    /** @param array<string, string> $s all theme settings */
    public static function name(array $s): string
    {
        $name = trim((string) ($s['app_name'] ?? ''));
        if ($name === '') {
            $name = trim((string) ($s['site_name'] ?? ''));
        }

        return mb_substr($name !== '' ? $name : 'Nexora', 0, 60);
    }

    /** @param array<string, string> $s */
    public static function shortName(array $s): string
    {
        $short = trim((string) ($s['app_short'] ?? ''));

        return mb_substr($short !== '' ? $short : self::name($s), 0, 12);
    }

    /** @param array<string, string> $s */
    public static function color(array $s): string
    {
        return self::hex((string) ($s['app_color'] ?? ''), '#4f7cff');
    }

    /** @param array<string, string> $s */
    public static function background(array $s): string
    {
        return self::hex((string) ($s['color_background'] ?? ''), '#0b1120');
    }

    /**
     * Public URLs of the icons, keyed "any-192", "any-512", "maskable-192", "maskable-512", "apple-180".
     * Falls back to the bundled Nexora icons when GD is missing or the files can not be written.
     *
     * @param array<string, string> $s
     * @return array<string, string>
     */
    public static function urls(array $s): array
    {
        $fallback = [
            'any-192' => '/nexora/app-192.png', 'any-512' => '/nexora/app-512.png',
            'maskable-192' => '/nexora/app-192.png', 'maskable-512' => '/nexora/app-512.png', 'apple-180' => '/nexora/app-192.png',
        ];
        if (! function_exists('imagecreatetruecolor') || ! function_exists('imagepng')) {
            return $fallback;
        }

        try {
            $source = self::source($s);
            $style = in_array($s['app_icon_bg'] ?? 'theme', ['theme', 'color', 'transparent'], true) ? (string) ($s['app_icon_bg'] ?? 'theme') : 'theme';
            $hash = substr(md5(json_encode([
                self::VERSION, $source, $source !== '' ? @filemtime(public_path(ltrim($source, '/'))) : 0,
                $style, self::color($s), self::background($s), self::name($s),
            ])), 0, 10);

            $dir = public_path(self::DIR);
            $out = [];
            $missing = false;
            foreach (array_keys($fallback) as $key) {
                $rel = self::DIR . '/icon-' . $hash . '-' . $key . '.png';
                $out[$key] = '/' . $rel;
                $missing = $missing || ! is_file(public_path($rel));
            }
            if (! $missing) {
                return $out;
            }

            if (! is_dir($dir) && ! @mkdir($dir, 0755, true) && ! is_dir($dir)) {
                return $fallback;
            }
            foreach (glob($dir . '/icon-*.png') ?: [] as $old) {
                if (! str_contains($old, '/icon-' . $hash . '-')) {
                    @unlink($old);
                }
            }

            $logo = $source !== '' ? self::load($source) : null;
            foreach (array_keys($fallback) as $key) {
                [$kind, $size] = explode('-', $key);
                $png = self::draw($kind, (int) $size, $logo, $style, $s);
                if ($png === null || @file_put_contents(public_path(ltrim($out[$key], '/')), $png) === false) {
                    return $fallback;
                }
            }
            if ($logo !== null) {
                imagedestroy($logo);
            }

            return $out;
        } catch (Throwable) {
            return $fallback;
        }
    }

    /** Version of the icons + name, so the manifest URL changes (and browsers read it again) after an edit. */
    public static function stamp(array $s): string
    {
        $icons = self::urls($s);

        return substr(md5(json_encode([$icons['any-512'], self::name($s), self::shortName($s), self::color($s), self::background($s)])), 0, 10);
    }

    /** The picture the icons are made of: App Icon, else Logo (Dark Mode), else the Nexora logo. Only files of this panel. */
    private static function source(array $s): string
    {
        foreach ([(string) ($s['app_icon'] ?? ''), (string) ($s['logo_dark'] ?? ''), '/nexora/logo.png'] as $path) {
            $path = trim((string) preg_replace('/[?#].*$/', '', $path));
            if ($path !== '' && str_starts_with($path, '/nexora/') && ! str_contains($path, '..') && is_file(public_path(ltrim($path, '/')))) {
                return $path;
            }
        }

        return '';
    }

    private static function load(string $path): mixed
    {
        $file = public_path(ltrim($path, '/'));
        if (! is_file($file) || filesize($file) > 15 * 1048576 || str_ends_with(strtolower($file), '.svg')) {
            return null;
        }
        $data = @file_get_contents($file);
        $im = $data === false ? false : @imagecreatefromstring($data);
        if ($im === false) {
            return null;
        }
        if (! imageistruecolor($im)) {
            imagepalettetotruecolor($im);
        }
        imagealphablending($im, true);
        imagesavealpha($im, true);

        return self::trim($im);
    }

    /** Cuts away empty transparent borders, so a logo with lots of padding is not drawn tiny. */
    private static function trim(mixed $im): mixed
    {
        $w = imagesx($im);
        $h = imagesy($im);
        $step = max(1, (int) floor(max($w, $h) / 400));
        $minX = $w;
        $minY = $h;
        $maxX = -1;
        $maxY = -1;
        for ($y = 0; $y < $h; $y += $step) {
            for ($x = 0; $x < $w; $x += $step) {
                if (((imagecolorat($im, $x, $y) >> 24) & 0x7F) < 120) {
                    $minX = min($minX, $x);
                    $minY = min($minY, $y);
                    $maxX = max($maxX, $x);
                    $maxY = max($maxY, $y);
                }
            }
        }
        if ($maxX < 0) {
            return $im; // fully transparent or nothing found: keep as it is
        }
        $minX = max(0, $minX - $step);
        $minY = max(0, $minY - $step);
        $maxX = min($w - 1, $maxX + $step);
        $maxY = min($h - 1, $maxY + $step);
        $cw = $maxX - $minX + 1;
        $ch = $maxY - $minY + 1;
        if ($cw >= $w * 0.97 && $ch >= $h * 0.97) {
            return $im;
        }
        $cut = imagecrop($im, ['x' => $minX, 'y' => $minY, 'width' => $cw, 'height' => $ch]);
        if ($cut === false) {
            return $im;
        }
        imagealphablending($cut, true);
        imagesavealpha($cut, true);
        imagedestroy($im);

        return $cut;
    }

    /** @param array<string, string> $s */
    private static function draw(string $kind, int $size, mixed $logo, string $style, array $s): ?string
    {
        // Drawn 3x larger and scaled down: smooth rounded corners without anti-aliasing support in GD.
        $k = 3;
        $S = $size * $k;
        $img = imagecreatetruecolor($S, $S);
        imagealphablending($img, false);
        imagesavealpha($img, true);
        imagefill($img, 0, 0, imagecolorallocatealpha($img, 0, 0, 0, 127));
        imagealphablending($img, true);

        $bgHex = $style === 'color' ? self::color($s) : self::background($s);
        $transparent = $style === 'transparent' && $kind === 'any' && $logo !== null;
        [$r, $g, $b] = self::rgb($bgHex);
        $bg = imagecolorallocate($img, $r, $g, $b);

        if (! $transparent) {
            if ($kind === 'any') {
                self::roundedRect($img, 0, 0, $S - 1, (int) round($S * 0.22), $bg);
            } else {
                imagefilledrectangle($img, 0, 0, $S - 1, $S - 1, $bg);
            }
        }

        // Share of the icon the logo may use: the maskable safe zone is the inner 80 % circle.
        $box = (int) round($S * match ($kind) {
            'maskable' => 0.56,
            'apple' => 0.66,
            default => $transparent ? 0.96 : 0.68,
        });

        if ($logo !== null) {
            $lw = imagesx($logo);
            $lh = imagesy($logo);
            $scale = min($box / $lw, $box / $lh);
            $dw = max(1, (int) round($lw * $scale));
            $dh = max(1, (int) round($lh * $scale));
            imagecopyresampled($img, $logo, (int) (($S - $dw) / 2), (int) (($S - $dh) / 2), 0, 0, $dw, $dh, $lw, $lh);
        } else {
            self::initials($img, $S, $box, self::name($s));
        }

        $out = imagecreatetruecolor($size, $size);
        imagealphablending($out, false);
        imagesavealpha($out, true);
        imagefill($out, 0, 0, imagecolorallocatealpha($out, 0, 0, 0, 127));
        imagecopyresampled($out, $img, 0, 0, 0, 0, $size, $size, $S, $S);
        imagedestroy($img);

        ob_start();
        imagepng($out, null, 9);
        imagedestroy($out);
        $png = (string) ob_get_clean();

        return $png !== '' ? $png : null;
    }

    /** No picture GD can read: the first letters of the App Name, in white. */
    private static function initials(mixed $img, int $S, int $box, string $name): void
    {
        $words = preg_split('/[\s_-]+/u', trim($name)) ?: [];
        $letters = '';
        foreach ($words as $w) {
            if ($w !== '') {
                $letters .= mb_strtoupper(mb_substr($w, 0, 1));
            }
            if (mb_strlen($letters) >= 2) {
                break;
            }
        }
        $letters = $letters !== '' ? $letters : 'N';
        $white = imagecolorallocate($img, 255, 255, 255);
        $font = resource_path('nexora-fonts/jakarta-extrabold.ttf');
        if (! function_exists('imagettftext') || ! is_file($font)) {
            return;
        }
        $size = $box * 0.5;
        $bb = imagettfbbox($size, 0, $font, $letters);
        if ($bb === false) {
            return;
        }
        $tw = $bb[2] - $bb[0];
        $th = $bb[1] - $bb[7];
        imagettftext($img, $size, 0, (int) (($S - $tw) / 2 - $bb[0]), (int) (($S + $th) / 2 - $bb[1]), $white, $font, $letters);
    }

    private static function roundedRect(mixed $img, int $x1, int $y1, int $x2, int $r, int $color): void
    {
        $y2 = $x2;
        imagefilledrectangle($img, $x1 + $r, $y1, $x2 - $r, $y2, $color);
        imagefilledrectangle($img, $x1, $y1 + $r, $x2, $y2 - $r, $color);
        $d = $r * 2;
        imagefilledellipse($img, $x1 + $r, $y1 + $r, $d, $d, $color);
        imagefilledellipse($img, $x2 - $r, $y1 + $r, $d, $d, $color);
        imagefilledellipse($img, $x1 + $r, $y2 - $r, $d, $d, $color);
        imagefilledellipse($img, $x2 - $r, $y2 - $r, $d, $d, $color);
    }

    private static function hex(string $v, string $fallback): string
    {
        return preg_match('/^#[0-9a-fA-F]{6}$/', trim($v)) ? strtolower(trim($v)) : $fallback;
    }

    /** @return array{0: int, 1: int, 2: int} */
    private static function rgb(string $hex): array
    {
        return [hexdec(substr($hex, 1, 2)), hexdec(substr($hex, 3, 2)), hexdec(substr($hex, 5, 2))];
    }
}
