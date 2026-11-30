<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:ada87e218d
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

/**
 * Colour themes of the Nexora console (Theme Editor → Console).
 *
 *   key => [label, background, text, muted, prompt / accent, selection, light?, [8 ANSI colours]]
 *
 * The 8 ANSI colours are black, red, green, yellow, blue, magenta, cyan and white. The bright
 * variants are mixed from them. "nexora" follows the colours of the panel theme.
 */
final class ConsoleThemes
{
    public const array THEMES = [
        'nexora' => ['Nexora', '', '', '', '', '', false, ['#3f3f46', '#f87171', '#4ade80', '#facc15', '#60a5fa', '#c084fc', '#22d3ee', '#d4d4d8']],
        'github' => ['GitHub Dark', '#0d1117', '#c9d1d9', '#6e7681', '#58a6ff', '#264f78', false, ['#484f58', '#ff7b72', '#3fb950', '#d29922', '#58a6ff', '#bc8cff', '#39c5cf', '#b1bac4']],
        'onedark' => ['One Dark', '#21252b', '#abb2bf', '#5c6370', '#61afef', '#3e4451', false, ['#282c34', '#e06c75', '#98c379', '#e5c07b', '#61afef', '#c678dd', '#56b6c2', '#dcdfe4']],
        'dracula' => ['Dracula', '#282a36', '#f8f8f2', '#6272a4', '#bd93f9', '#44475a', false, ['#21222c', '#ff5555', '#50fa7b', '#f1fa8c', '#bd93f9', '#ff79c6', '#8be9fd', '#f8f8f2']],
        'tokyonight' => ['Tokyo Night', '#1a1b26', '#c0caf5', '#565f89', '#7aa2f7', '#283457', false, ['#15161e', '#f7768e', '#9ece6a', '#e0af68', '#7aa2f7', '#bb9af7', '#7dcfff', '#a9b1d6']],
        'catppuccin' => ['Catppuccin', '#1e1e2e', '#cdd6f4', '#6c7086', '#cba6f7', '#45475a', false, ['#45475a', '#f38ba8', '#a6e3a1', '#f9e2af', '#89b4fa', '#f5c2e7', '#94e2d5', '#bac2de']],
        'nord' => ['Nord', '#2e3440', '#d8dee9', '#616e88', '#88c0d0', '#434c5e', false, ['#3b4252', '#bf616a', '#a3be8c', '#ebcb8b', '#81a1c1', '#b48ead', '#88c0d0', '#e5e9f0']],
        'monokai' => ['Monokai', '#272822', '#f8f8f2', '#75715e', '#a6e22e', '#49483e', false, ['#272822', '#f92672', '#a6e22e', '#f4bf75', '#66d9ef', '#ae81ff', '#a1efe4', '#f8f8f2']],
        'gruvbox' => ['Gruvbox', '#282828', '#ebdbb2', '#928374', '#fabd2f', '#504945', false, ['#282828', '#fb4934', '#b8bb26', '#fabd2f', '#83a598', '#d3869b', '#8ec07c', '#ebdbb2']],
        'solarized' => ['Solarized', '#002b36', '#93a1a1', '#586e75', '#268bd2', '#073642', false, ['#073642', '#dc322f', '#859900', '#b58900', '#268bd2', '#d33682', '#2aa198', '#eee8d5']],
        'minecraft' => ['Minecraft', '#1b1b1b', '#e0e0e0', '#7a7a7a', '#55ff55', '#3a3a3a', false, ['#000000', '#ff5555', '#55ff55', '#ffff55', '#5555ff', '#ff55ff', '#55ffff', '#aaaaaa']],
        'rust' => ['Rust', '#16110e', '#e8ddd3', '#7d6a5c', '#ce422b', '#3a2a20', false, ['#2a201a', '#ce422b', '#a3be4c', '#e8a33d', '#5a8dc4', '#c071a8', '#5fb3b3', '#e8ddd3']],
        'cyberpunk' => ['Cyberpunk', '#0d0221', '#e0e0ff', '#6b5b95', '#ff2a6d', '#2b1055', false, ['#1a0b3d', '#ff2a6d', '#05d9e8', '#f9f871', '#7b61ff', '#ff6ec7', '#01c5c4', '#e0e0ff']],
        'matrix' => ['Matrix', '#020a04', '#39ff7a', '#1f7a3d', '#7dffa8', '#0f3d1f', false, ['#031a0a', '#ff5f5f', '#39ff7a', '#d4ff5f', '#3dd68c', '#8cff9e', '#5fffd7', '#c8ffd8']],
        'amber' => ['Amber CRT', '#110a02', '#ffb347', '#8a5a1c', '#ffcc80', '#3a2608', false, ['#1a1004', '#ff7043', '#ffb347', '#ffd180', '#ffab40', '#ffcc80', '#ffe0b2', '#ffe9c7']],
        'paper' => ['Paper (light)', '#fbfaf7', '#24292f', '#8c959f', '#0969da', '#d7e3f4', true, ['#24292f', '#cf222e', '#116329', '#9a6700', '#0550ae', '#8250df', '#1b7c83', '#6e7781']],
    ];

    /** @return array<string, string> select options */
    public static function options(): array
    {
        $out = [];
        foreach (self::THEMES as $key => $theme) {
            $out[$key] = $theme[0];
        }

        return $out;
    }

    /**
     * For the Theme Editor previews.
     *
     * @return array<string, array<string, mixed>>
     */
    public static function all(): array
    {
        $out = [];
        foreach (self::THEMES as $key => $t) {
            $out[$key] = ['label' => $t[0], 'bg' => $t[1], 'fg' => $t[2], 'muted' => $t[3], 'prompt' => $t[4], 'selection' => $t[5], 'light' => $t[6], 'ansi' => $t[7]];
        }

        return $out;
    }

    /**
     * CSS custom properties for :root (read by nexora.css and the ANSI colours of the console).
     *
     * @param  array<string, string>  $s  settings
     */
    public static function vars(array $s): string
    {
        $theme = self::THEMES[$s['con_theme'] ?? 'nexora'] ?? self::THEMES['nexora'];
        $hex = static fn (?string $v): ?string => is_string($v) && preg_match('/^#[0-9a-fA-F]{6}$/', $v) ? strtolower($v) : null;
        [, $bg, $fg, $muted, $prompt, $sel, $light, $ansi] = $theme;

        if (($s['con_colors_custom'] ?? '0') === '1') {
            $bg = $hex($s['con_bg'] ?? null) ?? $bg;
            $fg = $hex($s['con_fg'] ?? null) ?? $fg;
            $muted = $hex($s['con_muted'] ?? null) ?? $muted;
            $prompt = $hex($s['con_prompt'] ?? null) ?? $prompt;
            $sel = $hex($s['con_selection'] ?? null) ?? $sel;
            foreach (['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white'] as $i => $name) {
                $ansi[$i] = $hex($s['con_ansi_' . $name] ?? null) ?? $ansi[$i];
            }
        }

        $css = '';
        if ($bg !== '') {
            $css .= "--nx-term-bg:{$bg};";
        }
        if ($fg !== '') {
            $css .= "--nx-term-fg:{$fg};";
        }
        if ($muted !== '') {
            $css .= "--nx-term-muted:{$muted};";
        }
        if ($prompt !== '') {
            $css .= "--nx-term-prompt:{$prompt};";
        }
        if ($sel !== '') {
            $css .= "--nx-term-sel:{$sel};";
        }
        $mix = $light ? 'black' : 'white';
        foreach ($ansi as $i => $color) {
            $css .= "--nx-ansi-{$i}:{$color};--nx-ansi-" . ($i + 8) . ":color-mix(in oklab,{$color} 72%,{$mix});";
        }

        return $css;
    }

    public static function isLight(array $s): bool
    {
        $theme = self::THEMES[$s['con_theme'] ?? 'nexora'] ?? self::THEMES['nexora'];
        if (($s['con_colors_custom'] ?? '0') === '1' && preg_match('/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i', (string) ($s['con_bg'] ?? ''), $m)) {
            return (hexdec($m[1]) * 299 + hexdec($m[2]) * 587 + hexdec($m[3]) * 114) / 1000 > 150;
        }

        return $theme[6];
    }
}
