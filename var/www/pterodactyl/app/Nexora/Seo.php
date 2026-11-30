<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:2034a7f1e4
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Throwable;

/**
 * SEO for the panel (Theme Editor → SEO): page title, robots (allow / block indexing),
 * description, keywords, canonical URL, Open Graph / Twitter cards, favicon and robots.txt.
 * When no social image is uploaded, a 1200×630 image with the logo, name and description
 * is generated once (GD) and kept in public/nexora/og/.
 */
final class Seo
{
    private static ?array $s = null;

    /** @return array<string, string> */
    private static function settings(): array
    {
        if (self::$s === null) {
            try {
                self::$s = app(NexoraSettings::class)->all();
            } catch (Throwable) {
                self::$s = NexoraSchema::defaults();
            }
        }

        return self::$s;
    }

    private static function get(string $key): string
    {
        return trim((string) (self::settings()[$key] ?? ''));
    }

    public static function title(): string
    {
        $title = self::get('seo_title');
        if ($title === '') {
            $title = self::get('site_name');
        }

        return $title !== '' ? $title : (string) config('app.name', 'Pterodactyl');
    }

    public static function indexable(): bool
    {
        return self::get('seo_index') === '1';
    }

    public static function robots(): string
    {
        $content = self::indexable() ? 'index, follow, max-image-preview:large' : 'noindex, nofollow';

        return '<meta name="robots" content="' . $content . '">';
    }

    public static function hasFavicon(): bool
    {
        return self::get('seo_favicon') !== '';
    }

    private static function base(): string
    {
        $canonical = self::get('seo_canonical');
        if (preg_match('#^https?://[^\s"<>]+$#i', $canonical)) {
            return rtrim($canonical, '/');
        }
        try {
            return rtrim(request()->getSchemeAndHttpHost(), '/');
        } catch (Throwable) {
            return rtrim((string) config('app.url'), '/');
        }
    }

    private static function absolute(string $path): string
    {
        return preg_match('#^https?://#i', $path) ? $path : self::base() . '/' . ltrim($path, '/');
    }

    /** All meta / link tags for the <head>. */
    public static function tags(): string
    {
        $e = static fn (string $v): string => htmlspecialchars($v, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        $title = self::title();
        $description = mb_substr(self::get('seo_description'), 0, 300);
        $keywords = mb_substr(self::get('seo_keywords'), 0, 300);
        $image = self::absolute(self::image());
        $path = '/';
        try {
            $path = '/' . ltrim(request()->path(), '/');
        } catch (Throwable) {
        }
        $url = self::base() . ($path === '/' ? '/' : $path);

        $out = [];
        if ($description !== '') {
            $out[] = '<meta name="description" content="' . $e($description) . '">';
        }
        if ($keywords !== '') {
            $out[] = '<meta name="keywords" content="' . $e($keywords) . '">';
        }
        if (self::indexable()) {
            $out[] = '<link rel="canonical" href="' . $e($url) . '">';
        }
        $out[] = '<meta property="og:type" content="website">';
        $out[] = '<meta property="og:site_name" content="' . $e(self::get('site_name') ?: $title) . '">';
        $out[] = '<meta property="og:title" content="' . $e($title) . '">';
        if ($description !== '') {
            $out[] = '<meta property="og:description" content="' . $e($description) . '">';
        }
        $out[] = '<meta property="og:url" content="' . $e($url) . '">';
        $out[] = '<meta property="og:image" content="' . $e($image) . '">';
        $out[] = '<meta property="og:image:alt" content="' . $e($title) . '">';
        if (self::get('seo_image') === '') {
            $out[] = '<meta property="og:image:width" content="1200">';
            $out[] = '<meta property="og:image:height" content="630">';
        }
        $card = self::get('seo_twitter_card') === 'summary' ? 'summary' : 'summary_large_image';
        $out[] = '<meta name="twitter:card" content="' . $card . '">';
        $out[] = '<meta name="twitter:title" content="' . $e($title) . '">';
        if ($description !== '') {
            $out[] = '<meta name="twitter:description" content="' . $e($description) . '">';
        }
        $out[] = '<meta name="twitter:image" content="' . $e($image) . '">';
        $handle = self::get('seo_twitter_site');
        if (preg_match('/^@?[A-Za-z0-9_]{1,15}$/', $handle)) {
            $out[] = '<meta name="twitter:site" content="@' . $e(ltrim($handle, '@')) . '">';
        }
        $color = self::get('seo_theme_color');
        if (preg_match('/^#[0-9a-fA-F]{6}$/', $color) && self::get('seo_theme_color_on') === '1') {
            $out[] = '<meta name="msapplication-TileColor" content="' . $e($color) . '">';
        }
        if (self::hasFavicon()) {
            $icon = $e(self::get('seo_favicon'));
            $out[] = '<link rel="icon" href="' . $icon . '">';
            $out[] = '<link rel="shortcut icon" href="' . $icon . '">';
            $out[] = '<link rel="apple-touch-icon" href="' . $icon . '">';
        }
        if (self::indexable()) {
            $schema = ['@context' => 'https://schema.org', '@type' => 'WebSite', 'name' => self::get('site_name') ?: $title, 'url' => self::base() . '/'];
            if ($description !== '') {
                $schema['description'] = $description;
            }
            $out[] = '<script type="application/ld+json">' . json_encode($schema, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_HEX_TAG) . '</script>';
        }

        return implode("\n", $out);
    }

    /** Social image: the uploaded one, else the generated one, else the sign in background. */
    public static function image(): string
    {
        $uploaded = self::get('seo_image');
        if ($uploaded !== '') {
            return $uploaded;
        }

        return self::generated() ?? (self::get('login_image') ?: '/nexora/auth-bg.webp');
    }

    /** Path of the generated image (created when missing); null when GD is not available. */
    public static function generated(): ?string
    {
        $s = self::settings();
        $hash = substr(md5(json_encode([
            $s['site_name'] ?? '', $s['seo_title'] ?? '', $s['seo_description'] ?? '', $s['logo_dark'] ?? '', $s['color_primary'] ?? '',
            $s['color_background'] ?? '', $s['seo_auto_bg'] ?? '', $s['login_image'] ?? '', $s['seo_auto_tagline'] ?? '', 3,
        ])), 0, 12);
        $rel = 'nexora/og/og-' . $hash . '.png';
        $file = public_path($rel);
        if (is_file($file)) {
            return '/' . $rel;
        }
        if (! function_exists('imagecreatetruecolor') || ! function_exists('imagettftext')) {
            return null;
        }
        try {
            $png = self::render($s);
            if ($png === null) {
                return null;
            }
            $dir = dirname($file);
            if (! is_dir($dir) && ! @mkdir($dir, 0755, true) && ! is_dir($dir)) {
                return null;
            }
            foreach (glob($dir . '/og-*.png') ?: [] as $old) {
                @unlink($old);
            }
            if (@file_put_contents($file, $png) === false) {
                return null;
            }

            return '/' . $rel;
        } catch (Throwable) {
            return null;
        }
    }

    /** @param array<string, string> $s */
    private static function render(array $s): ?string
    {
        $W = 1200;
        $H = 630;
        $bold = resource_path('nexora-fonts/jakarta-extrabold.ttf');
        $medium = resource_path('nexora-fonts/jakarta-medium.ttf');
        if (! is_file($bold) || ! is_file($medium)) {
            return null;
        }
        $hex = static function (string $c, string $fallback): array {
            $c = preg_match('/^#[0-9a-fA-F]{6}$/', $c) ? $c : $fallback;

            return [hexdec(substr($c, 1, 2)), hexdec(substr($c, 3, 2)), hexdec(substr($c, 5, 2))];
        };
        [$br, $bg, $bb] = $hex($s['color_background'] ?? '', '#000000');
        [$pr, $pg, $pb] = $hex($s['color_primary'] ?? '', '#4a63ff');

        $img = imagecreatetruecolor($W, $H);
        imagealphablending($img, true);
        imagefill($img, 0, 0, imagecolorallocate($img, $br, $bg, $bb));

        // Background: the sign in image (darkened) or a glow in the primary colour.
        $usedPhoto = false;
        if (($s['seo_auto_bg'] ?? 'theme') === 'login') {
            $photo = self::load(($s['login_image'] ?? '') !== '' ? $s['login_image'] : '/nexora/auth-bg.webp');
            if ($photo !== null) {
                $pw = imagesx($photo);
                $ph = imagesy($photo);
                $scale = max($W / $pw, $H / $ph);
                $cw = (int) ($W / $scale);
                $ch = (int) ($H / $scale);
                imagecopyresampled($img, $photo, 0, 0, (int) (($pw - $cw) / 2), (int) (($ph - $ch) / 2), $W, $H, $cw, $ch);
                imagedestroy($photo);
                $usedPhoto = true;
                // left-to-right dark gradient for readable text
                for ($x = 0; $x < $W; $x += 4) {
                    $dark = max(0.35, min(0.96, 1.25 - ($x / $W) * 1.05));
                    $a = (int) round(127 * (1 - $dark));
                    imagefilledrectangle($img, $x, 0, $x + 3, $H, imagecolorallocatealpha($img, $br, $bg, $bb, $a));
                }
            }
        }
        if (! $usedPhoto) {
            for ($r = 700; $r > 0; $r -= 6) {
                $alpha = (int) (127 - 30 * (1 - $r / 700) ** 2);
                imagefilledellipse($img, 1060, 80, $r * 2, (int) ($r * 1.6), imagecolorallocatealpha($img, $pr, $pg, $pb, max(0, min(127, $alpha))));
            }
            // subtle grid
            $grid = imagecolorallocatealpha($img, 255, 255, 255, 122);
            for ($x = 0; $x < $W; $x += 60) {
                imageline($img, $x, 0, $x, $H, $grid);
            }
            for ($y = 0; $y < $H; $y += 60) {
                imageline($img, 0, $y, $W, $y, $grid);
            }
        }

        // accent bar
        imagefilledrectangle($img, 80, 470, 160, 476, imagecolorallocate($img, $pr, $pg, $pb));

        // logo
        $logo = self::load(($s['logo_dark'] ?? '') !== '' ? $s['logo_dark'] : '/nexora/logo.png');
        $y = 120;
        if ($logo !== null) {
            $lh = 96;
            $lw = (int) min(420, imagesx($logo) * ($lh / max(1, imagesy($logo))));
            $lh = (int) ($lw * imagesy($logo) / max(1, imagesx($logo)));
            imagecopyresampled($img, $logo, 80, $y, 0, 0, $lw, $lh, imagesx($logo), imagesy($logo));
            imagedestroy($logo);
            $y += $lh + 40;
        }

        $white = imagecolorallocate($img, 255, 255, 255);
        $muted = imagecolorallocatealpha($img, 255, 255, 255, 40);
        $name = trim(($s['seo_title'] ?? '') !== '' ? $s['seo_title'] : ($s['site_name'] ?? 'Game Panel'));
        $size = 64;
        while ($size > 36 && self::width($bold, $size, $name) > 1040) {
            $size -= 4;
        }
        imagettftext($img, $size, 0, 80, $y + $size, $white, $bold, $name);
        $y += $size + 30;

        $text = trim(($s['seo_auto_tagline'] ?? '') !== '' ? $s['seo_auto_tagline'] : ($s['seo_description'] ?? ''));
        if ($text === '') {
            $text = 'Manage your game servers in one place.';
        }
        foreach (array_slice(self::wrap($medium, 28, $text, 1000), 0, 2) as $line) {
            imagettftext($img, 28, 0, 80, $y + 28, $muted, $medium, $line);
            $y += 44;
        }

        // host at the bottom
        $host = parse_url(self::base(), PHP_URL_HOST) ?: '';
        if ($host !== '') {
            imagettftext($img, 22, 0, 180, 482, $muted, $medium, $host);
        }

        ob_start();
        imagepng($img, null, 8);
        imagedestroy($img);

        return (string) ob_get_clean();
    }

    private static function load(string $path): mixed
    {
        if ($path === '' || str_contains($path, '..') || ! str_starts_with($path, '/nexora/')) {
            return null;
        }
        $file = public_path(ltrim($path, '/'));
        if (! is_file($file) || filesize($file) > 15 * 1048576) {
            return null;
        }
        $data = @file_get_contents($file);
        $im = $data === false ? false : @imagecreatefromstring($data);

        return $im === false ? null : $im;
    }

    private static function width(string $font, int $size, string $text): int
    {
        $box = imagettfbbox($size, 0, $font, $text);

        return $box === false ? 0 : (int) abs($box[2] - $box[0]);
    }

    /** @return list<string> */
    private static function wrap(string $font, int $size, string $text, int $max): array
    {
        $lines = [];
        $line = '';
        foreach (preg_split('/\s+/u', $text) ?: [] as $word) {
            $try = $line === '' ? $word : $line . ' ' . $word;
            if ($line !== '' && self::width($font, $size, $try) > $max) {
                $lines[] = $line;
                $line = $word;
            } else {
                $line = $try;
            }
        }
        if ($line !== '') {
            $lines[] = $line;
        }
        if (count($lines) > 2) {
            $lines = array_slice($lines, 0, 2);
            $lines[1] = rtrim(mb_substr($lines[1], 0, max(0, mb_strlen($lines[1]) - 2))) . '…';
        }

        return $lines;
    }

    /** Rewrites public/robots.txt to match "Allow Search Engines". */
    public static function writeRobots(bool $index): void
    {
        // 1.8.34: /dmca, /control and the license pages are kept out of search engines whatever the SEO setting.
        $hidden = "Disallow: /dmca\nDisallow: /control\nDisallow: /check-licence\nDisallow: /check-license\n";
        $content = $index
            ? "User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /admin\nDisallow: /server/\nDisallow: /account\nDisallow: /nexora/\n" . $hidden . "Allow: /nexora/og/\nAllow: /nexora/uploads/\n"
            : "User-agent: *\nDisallow: /\n";
        try {
            @file_put_contents(public_path('robots.txt'), $content);
        } catch (Throwable) {
            // not writable: the robots meta tag still applies
        }
    }

    public static function reset(): void
    {
        self::$s = null;
    }
}
