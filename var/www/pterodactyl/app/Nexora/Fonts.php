<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:43a8d76c3f
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

/**
 * The fonts of the theme (Theme Editor → Colours → Fonts, Console → Text). Every font is bundled in
 * public/nexora/fonts (OFL / UFL licences next to the files), subset to Latin, Latin Extended and
 * Cyrillic, so the panel never asks Google or another server for a font. Only the fonts that are
 * picked are loaded by the browser.
 *
 *   key => [label, CSS family, group, short description, [[weight, file], ...], fallback]
 *
 * Groups: sans (modern UI), gaming (gaming & tech), display (headings only), mono (console & code).
 */
final class Fonts
{
    public const array GROUPS = [
        'sans' => 'Modern',
        'gaming' => 'Gaming & Tech',
        'display' => 'Display (headings)',
        'mono' => 'Monospace',
        'system' => 'Built in',
    ];

    private const array CATALOG = [
        'jakarta' => ['Plus Jakarta Sans', 'Plus Jakarta Sans', 'sans', 'Modern, the Nexora default', [['100 900', 'plus-jakarta-sans.woff']], 'sans-serif'],
        'inter' => ['Inter', 'Inter', 'sans', 'The UI classic', [['100 900', 'inter.woff']], 'sans-serif'],
        'outfit' => ['Outfit', 'Outfit', 'sans', 'Geometric', [['100 900', 'outfit.woff']], 'sans-serif'],
        'manrope' => ['Manrope', 'Manrope', 'sans', 'Calm and technical', [['100 900', 'manrope.woff']], 'sans-serif'],
        'lexend' => ['Lexend', 'Lexend', 'sans', 'Wide, easy to read', [['100 900', 'lexend.woff']], 'sans-serif'],
        'sora' => ['Sora', 'Sora', 'sans', 'Clean and modern', [['100 900', 'sora.woff']], 'sans-serif'],
        'spacegrotesk' => ['Space Grotesk', 'Space Grotesk', 'gaming', 'Techy grotesk', [['100 900', 'spacegrotesk.woff']], 'sans-serif'],
        'dmsans' => ['DM Sans', 'DM Sans', 'sans', 'Friendly, very readable', [['100 900', 'dmsans.woff']], 'sans-serif'],
        'figtree' => ['Figtree', 'Figtree', 'sans', 'Light and friendly', [['100 900', 'figtree.woff']], 'sans-serif'],
        'onest' => ['Onest', 'Onest', 'sans', 'Neutral, great Cyrillic', [['100 900', 'onest.woff']], 'sans-serif'],
        'geist' => ['Geist', 'Geist', 'sans', 'Sharp, Vercel style', [['100 900', 'geist.woff']], 'sans-serif'],
        'rubik' => ['Rubik', 'Rubik', 'sans', 'Rounded corners', [['100 900', 'rubik.woff']], 'sans-serif'],
        'nunito' => ['Nunito', 'Nunito', 'sans', 'Soft and rounded', [['100 900', 'nunito.woff']], 'sans-serif'],
        'montserrat' => ['Montserrat', 'Montserrat', 'sans', 'Bold and wide', [['100 900', 'montserrat.woff']], 'sans-serif'],
        'urbanist' => ['Urbanist', 'Urbanist', 'sans', 'Geometric, minimal', [['100 900', 'urbanist.woff']], 'sans-serif'],
        'redhat' => ['Red Hat Display', 'Red Hat Display', 'sans', 'Corporate, crisp', [['100 900', 'redhat.woff']], 'sans-serif'],
        'quicksand' => ['Quicksand', 'Quicksand', 'sans', 'Round and light', [['100 900', 'quicksand.woff']], 'sans-serif'],
        'exo2' => ['Exo 2', 'Exo 2', 'gaming', 'Futuristic', [['100 900', 'exo2.woff']], 'sans-serif'],
        'saira' => ['Saira', 'Saira', 'gaming', 'Racing / esports', [['100 900', 'saira.woff']], 'sans-serif'],
        'oxanium' => ['Oxanium', 'Oxanium', 'gaming', 'Sci-fi squared', [['100 900', 'oxanium.woff']], 'sans-serif'],
        'orbitron' => ['Orbitron', 'Orbitron', 'display', 'Space age, wide', [['100 900', 'orbitron.woff']], 'sans-serif'],
        'teko' => ['Teko', 'Teko', 'display', 'Tall, condensed', [['100 900', 'teko.woff']], 'sans-serif'],
        'poppins' => ['Poppins', 'Poppins', 'sans', 'Popular geometric', [['400', 'poppins-400.woff'], ['500', 'poppins-500.woff'], ['600', 'poppins-600.woff'], ['700', 'poppins-700.woff']], 'sans-serif'],
        'barlow' => ['Barlow', 'Barlow', 'gaming', 'Slightly condensed', [['400', 'barlow-400.woff'], ['500', 'barlow-500.woff'], ['600', 'barlow-600.woff'], ['700', 'barlow-700.woff']], 'sans-serif'],
        'titillium' => ['Titillium Web', 'Titillium Web', 'gaming', 'Esports classic', [['400', 'titillium-400.woff'], ['600', 'titillium-600.woff'], ['700', 'titillium-700.woff']], 'sans-serif'],
        'rajdhani' => ['Rajdhani', 'Rajdhani', 'gaming', 'Squared, condensed', [['400', 'rajdhani-400.woff'], ['500', 'rajdhani-500.woff'], ['600', 'rajdhani-600.woff'], ['700', 'rajdhani-700.woff']], 'sans-serif'],
        'chakra' => ['Chakra Petch', 'Chakra Petch', 'gaming', 'Cut corners, techno', [['400', 'chakra-400.woff'], ['500', 'chakra-500.woff'], ['600', 'chakra-600.woff'], ['700', 'chakra-700.woff']], 'sans-serif'],
        'russo' => ['Russo One', 'Russo One', 'display', 'Heavy, gaming logo', [['400', 'russo-400.woff']], 'sans-serif'],
        'bebas' => ['Bebas Neue', 'Bebas Neue', 'display', 'All caps, tall', [['400', 'bebas-400.woff']], 'sans-serif'],
        'audiowide' => ['Audiowide', 'Audiowide', 'display', 'Retro racing', [['400', 'audiowide-400.woff']], 'sans-serif'],
        'jetbrains' => ['JetBrains Mono', 'JetBrains Mono', 'mono', 'Made for code', [['100 900', 'jetbrains.woff']], 'monospace'],
        'firacode' => ['Fira Code', 'Fira Code', 'mono', 'With ligatures', [['100 900', 'firacode.woff']], 'monospace'],
        'sourcecode' => ['Source Code Pro', 'Source Code Pro', 'mono', 'Adobe classic', [['100 900', 'sourcecode.woff']], 'monospace'],
        'robotomono' => ['Roboto Mono', 'Roboto Mono', 'mono', 'Google mono', [['100 900', 'robotomono.woff']], 'monospace'],
        'geistmono' => ['Geist Mono', 'Geist Mono', 'mono', 'Sharp mono', [['100 900', 'geistmono.woff']], 'monospace'],
        'plexmono' => ['IBM Plex Mono', 'IBM Plex Mono', 'mono', 'Typewriter feel', [['400', 'plexmono-400.woff'], ['500', 'plexmono-500.woff'], ['700', 'plexmono-700.woff']], 'monospace'],
        'spacemono' => ['Space Mono', 'Space Mono', 'mono', 'Retro mono', [['400', 'spacemono-400.woff'], ['700', 'spacemono-700.woff']], 'monospace'],
        'ubuntumono' => ['Ubuntu Mono', 'Ubuntu Mono', 'mono', 'Linux terminal', [['400', 'ubuntumono-400.woff'], ['700', 'ubuntumono-700.woff']], 'monospace'],

        'default' => ['IBM Plex Sans', 'IBM Plex Sans', 'system', 'The panel font', [], 'system-ui, sans-serif'],
        'system' => ['System UI', 'system-ui', 'system', 'The font of the device', [], "-apple-system, 'Segoe UI', Roboto, sans-serif"],
        'mono' => ['System Mono', 'ui-monospace', 'system', 'Monospace of the device', [], "'SFMono-Regular', Menlo, Consolas, monospace"],
    ];

    /**
     * Select options: the fonts of the given groups, then the built-in ones asked for.
     *
     * @param  list<string>  $groups
     * @param  list<string>  $builtIn  e.g. ['default', 'system', 'mono']
     * @return array<string, string>
     */
    public static function options(array $groups, array $builtIn = []): array
    {
        $out = [];
        foreach (self::CATALOG as $key => $font) {
            if ($font[2] !== 'system' && in_array($font[2], $groups, true)) {
                $out[$key] = $font[0] . ' – ' . $font[3];
            }
        }
        foreach ($builtIn as $key) {
            if (isset(self::CATALOG[$key])) {
                $out[$key] = self::CATALOG[$key][0] . ' – ' . self::CATALOG[$key][3];
            }
        }

        return $out;
    }

    public static function exists(string $key): bool
    {
        return isset(self::CATALOG[$key]);
    }

    /** CSS font-family stack, or null for an unknown key. */
    public static function stack(string $key): ?string
    {
        $font = self::CATALOG[$key] ?? null;
        if ($font === null) {
            return null;
        }
        if ($key === 'system' || $key === 'mono') {
            return $font[1] . ', ' . $font[5];
        }

        return "'" . $font[1] . "', " . $font[5];
    }

    /** @font-face rules of a font (empty for system fonts). */
    public static function face(string $key): string
    {
        $font = self::CATALOG[$key] ?? null;
        if ($font === null) {
            return '';
        }
        $css = '';
        foreach ($font[4] as [$weight, $file]) {
            $css .= "@font-face{font-family:'{$font[1]}';src:url('/nexora/fonts/{$file}') format('woff');font-weight:{$weight};font-style:normal;font-display:swap}\n";
        }

        return $css;
    }

    /**
     * For the Theme Editor (font gallery with live samples).
     *
     * @return array<string, array{label: string, family: string, group: string, text: string, files: list<array{0: string, 1: string}>, fallback: string}>
     */
    public static function catalog(): array
    {
        $out = [];
        foreach (self::CATALOG as $key => $font) {
            $out[$key] = ['label' => $font[0], 'family' => $font[1], 'group' => $font[2], 'text' => $font[3], 'files' => $font[4], 'fallback' => $font[5]];
        }

        return $out;
    }
}
