<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:0728759d4e
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

/**
 * Turns Nexora settings into the CSS variable overrides the panel's token system reads
 * (see resources/scripts/assets/tailwind.css). All colours are validated hex values.
 */
final class NexoraCss
{
    /**
     * Background patterns (Theme Editor → Background → Pattern): [width, height, SVG]. Drawn in
     * white and used as a mask, so the colour and strength come from CSS (see nexora.css).
     */
    private const array PATTERNS = [
        'grid' => [40, 40, "<path d='M40 0H0V40' fill='none' stroke='#fff' stroke-width='1'/>"],
        'dots' => [22, 22, "<rect x='9.5' y='9.5' width='3' height='3' fill='#fff'/>"],
        'hex' => [34.64, 60, "<path d='M17.32 0L34.64 10V30L17.32 40L0 30V10ZM17.32 40V60' fill='none' stroke='#fff' stroke-width='1'/>"],
        'diagonal' => [24, 24, "<path d='M-6 6L6-6M0 24L24 0M18 30L30 18' stroke='#fff' stroke-width='1'/>"],
        'circuit' => [80, 80, "<g fill='none' stroke='#fff' stroke-width='1'><path d='M0 40h18l8-8h20l6 6h28M40 32V12h14M26 32v20l-8 8v20M62 38v18h18'/><circle cx='56.5' cy='12' r='2.5'/></g><g fill='#fff'><circle cx='40' cy='12' r='2'/><circle cx='18' cy='60' r='2'/><circle cx='80' cy='56' r='2'/><circle cx='0' cy='56' r='2'/></g>"],
        'stars' => [140, 140, "<g fill='#fff'><circle cx='12' cy='18' r='1.1'/><circle cx='58' cy='8' r='.7'/><circle cx='96' cy='30' r='1.5'/><circle cx='130' cy='12' r='.8'/><circle cx='34' cy='62' r='.9'/><circle cx='78' cy='54' r='1.2'/><circle cx='118' cy='76' r='.7'/><circle cx='8' cy='98' r='1.4'/><circle cx='52' cy='110' r='.8'/><circle cx='90' cy='120' r='1.1'/><circle cx='126' cy='132' r='1.3'/><circle cx='66' cy='86' r='.6'/></g>"],
        'waves' => [80, 24, "<path d='M0 12C10 4 30 4 40 12S70 20 80 12' fill='none' stroke='#fff' stroke-width='1'/>"],
    ];

    /** @return list<string> pattern ids, 'none' first */
    public static function patterns(): array
    {
        return array_merge(['none'], array_keys(self::PATTERNS));
    }

    /**
     * @param  array<string, string>  $s  Nexora settings (merged with defaults)
     */
    /** Text colour that stays readable on a solid colour: near-black on light colours (e.g. a white button), white on dark ones. */
    public static function readable(string $hex): string
    {
        if (! preg_match('/^#([0-9a-fA-F]{6})$/', $hex, $m)) {
            return '#ffffff';
        }
        $lin = static function (int $v): float {
            $v /= 255;

            return $v <= 0.03928 ? $v / 12.92 : (($v + 0.055) / 1.055) ** 2.4;
        };
        $r = $lin((int) hexdec(substr($m[1], 0, 2)));
        $g = $lin((int) hexdec(substr($m[1], 2, 2)));
        $b = $lin((int) hexdec(substr($m[1], 4, 2)));
        $lum = 0.2126 * $r + 0.7152 * $g + 0.0722 * $b;

        return $lum > 0.4 ? '#0a0a0a' : '#ffffff';
    }

    /**
     * Start / Restart / Stop / Kill buttons (Theme Editor → Layout → Power Buttons): look, shape, size and
     * colours for the Overview buttons and for the sidebar buttons when their style is "Same as the Overview".
     * Nothing is printed while every setting is at its default.
     *
     * @param  array<string, string>  $s
     */
    private static function power(array $s): string
    {
        $look = in_array($s['power_look'] ?? 'classic', ['classic', 'solid', 'soft', 'outline', 'glass', 'gradient'], true) ? $s['power_look'] : 'classic';
        $shape = in_array($s['power_shape'] ?? 'rounded', ['rounded', 'pill', 'square', 'circle'], true) ? $s['power_shape'] : 'rounded';
        $size = max(26, min(60, (int) ($s['power_size'] ?? 34)));
        $gap = max(0, min(20, (int) ($s['power_gap'] ?? 6)));
        $custom = ($s['power_custom_colors'] ?? '0') === '1';
        $labels = ($s['power_labels'] ?? '0') === '1';

        // Nothing to print only while every setting is at its default. 1.8.2: "Show Names" and the sidebar's "Same as the
        // Overview buttons" style count too: before, their rules were skipped at the default look, so the Overview
        // buttons with names stayed 34 px wide (text spilling out) until "Own Button Colours" was switched on.
        $sidebarSame = ($s['sidebar_power_style'] ?? '') === 'overview';
        if ($look === 'classic' && $shape === 'rounded' && $size === 34 && $gap === 6 && ! $custom && ! $labels && ! $sidebarSame) {
            return '';
        }

        $defaults = ['start' => '#22c55e', 'restart' => '#f59e0b', 'stop' => '#ef4444', 'kill' => '#f43f5e'];
        $color = static function (string $k) use ($s, $custom, $defaults): string {
            $v = (string) ($s['power_color_' . $k] ?? '');

            return $custom && preg_match('/^#[0-9a-fA-F]{6}$/', $v) ? strtolower($v) : $defaults[$k];
        };
        $radius = match (true) {
            $shape === 'pill', $shape === 'circle' && $labels => '999px',
            $shape === 'square' => '3px',
            $shape === 'circle' => '50%',
            default => '9px',
        };

        $paint = static function (string $sel, string $c) use ($look): string {
            $fg = NexoraCss::readable($c);

            return match ($look) {
                'solid' => "{$sel}{background:{$c};border:1px solid {$c};color:{$fg}}{$sel}:hover:not(:disabled){background:{$c};filter:brightness(1.1)}\n",
                'soft' => "{$sel}{background:color-mix(in oklab,{$c} 16%,transparent);border:1px solid color-mix(in oklab,{$c} 34%,transparent);color:{$c}}{$sel}:hover:not(:disabled){background:color-mix(in oklab,{$c} 28%,transparent)}\n",
                'outline' => "{$sel}{background:transparent;border:1.5px solid {$c};color:{$c}}{$sel}:hover:not(:disabled){background:color-mix(in oklab,{$c} 15%,transparent)}\n",
                'glass' => "{$sel}{background:color-mix(in oklab,{$c} 12%,rgb(255 255 255 / .05));border:1px solid color-mix(in oklab,{$c} 42%,transparent);color:{$c};backdrop-filter:blur(10px);box-shadow:0 0 16px color-mix(in oklab,{$c} 26%,transparent)}{$sel}:hover:not(:disabled){background:color-mix(in oklab,{$c} 20%,rgb(255 255 255 / .05));box-shadow:0 0 22px color-mix(in oklab,{$c} 44%,transparent)}\n",
                'gradient' => "{$sel}{background:linear-gradient(135deg,{$c},color-mix(in oklab,{$c} 55%,#000));border:1px solid transparent;color:{$fg};box-shadow:0 4px 14px color-mix(in oklab,{$c} 30%,transparent)}{$sel}:hover:not(:disabled){background:linear-gradient(135deg,{$c},color-mix(in oklab,{$c} 55%,#000));filter:brightness(1.1)}\n",
                default => '',
            };
        };

        $font = max(12, (int) round($size * 0.38));
        $css = "html .nx-power{gap:{$gap}px}\n";
        $css .= "html .nx-power-btn{height:{$size}px;min-width:{$size}px;width:auto;border-radius:{$radius};font-size:{$font}px;gap:8px}\n";
        $css .= "html .nx-power-btn[data-label]{padding:0 14px;font-size:12.5px;font-weight:700}\n";
        if ($shape === 'circle' && ! $labels) {
            $css .= "html .nx-power-btn{width:{$size}px;padding:0}\n";
        }

        $sbSize = min($size, 44);
        $sb = "html .nx-sb-power[data-style='overview']";
        $css .= "{$sb}{background:transparent;border:0;padding:0;gap:{$gap}px}\n";
        $css .= "{$sb} .nx-sb-pbtn{height:{$sbSize}px;border-radius:{$radius};border:1px solid transparent}\n";
        $css .= "{$sb}:not([data-labels]) .nx-sb-pbtn span{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}\n";

        foreach (['start', 'restart', 'stop', 'kill'] as $k) {
            $c = $color($k);
            $btn = "html .nx-power-btn[data-signal='{$k}']";
            $sbBtn = "{$sb} .nx-sb-pbtn[data-signal='{$k}']";
            if ($look === 'classic') {
                if ($custom) {
                    if ($k === 'stop' || $k === 'kill') {
                        $fg = self::readable($c);
                        $css .= "{$btn}{background:{$c};border-color:{$c};color:{$fg}}{$btn}:hover:not(:disabled){background:{$c};filter:brightness(1.12)}\n";
                    } else {
                        $css .= "{$btn}{color:{$c}}{$btn}:hover:not(:disabled){color:{$c};border-color:{$c}}\n";
                    }
                    $css .= "{$sbBtn}{--tone:{$c}}\n";
                }
            } else {
                $css .= $paint($btn, $c) . $paint($sbBtn, $c);
            }
        }

        return $css;
    }

    /**
     * Console banner + its Start / Restart / Stop / Kill buttons (Theme Editor -> Console). Everything is plain
     * CSS, so the Theme Editor preview changes the moment a slider moves (no page reload).
     *
     * @param  array<string, string>  $s
     */
    private static function consolePower(array $s): string
    {
        $looks = ['classic', 'solid', 'soft', 'outline', 'glass', 'gradient'];
        // 1.8.15: console only looks.
        $conLooks = [...$looks, 'block', 'segmented', 'bordered', 'text'];
        $shapes = ['rounded', 'pill', 'square', 'circle'];
        $root = 'html .nx-con-head';
        // 1.8.17: the buttons also sit in the console toolbar when the header is off.
        $pr = 'html :is(.nx-con-head,.nx-con-tbpower)';

        // ---- banner
        $height = max(84, min(260, (int) ($s['con_head_height'] ?? 132)));
        $blur = max(0, min(24, (int) ($s['con_head_blur'] ?? 0)));
        $fade = max(0, min(100, (int) ($s['con_head_fade'] ?? 72)));
        $dim = max(0, min(80, (int) ($s['con_head_dim'] ?? 0)));
        $css = ":root{--nx-head-h:{$height}px;--nx-head-blur:{$blur}px;--nx-head-fade:" . round($fade / 100, 2) . ';--nx-head-dim:' . round($dim / 100, 2) . "}\n";
        $headStyle = in_array($s['con_head_style'] ?? 'minimal', ['minimal', 'compact', 'banner'], true) ? $s['con_head_style'] : 'minimal';
        if ($headStyle === 'minimal') {
            // Flat slim bar, same calm look as the Overview title bar.
            $css .= "{$root}{min-height:0;padding:12px 16px;gap:14px;border-radius:calc(var(--nx-r) + 4px)}\n";
            $css .= "{$root} .nx-con-avatar{width:38px;height:38px;border-radius:11px;font-size:15px;box-shadow:none;background:color-mix(in oklab,var(--primary) 10%,transparent);border-color:color-mix(in oklab,var(--primary) 20%,var(--nx-line))}\n";
            $css .= "{$root} .nx-con-name h1{font-size:17px;font-weight:700;letter-spacing:-.01em}\n";
            $css .= "{$root} .nx-con-title{gap:5px}\n";
            $css .= "{$root} .nx-con-chips{gap:4px 12px;align-items:center}\n";
            $css .= "{$root} .nx-chip{height:auto;padding:0;border:0;background:transparent;font-size:12px}\n";
            $css .= "{$root} .nx-ipchip{border-radius:8px;border-color:var(--nx-line);background:transparent}\n";
            $css .= "{$root} .nx-ipchip > span{padding:2px 8px;font-size:11.5px}\n";
            $css .= "{$root} .nx-ipchip .nx-ipchip-ico{display:none}\n";
            $css .= "{$root} .nx-ipchip .nx-ipchip-port{background:transparent;color:var(--primary)}\n";
            if (($s['con_head_image'] ?? '0') !== '1') {
                $css .= "{$root} .nx-con-head-bg,{$root} .nx-con-head-art{display:none}\n{$root}.has-image::before{display:none}\n";
            } else {
                $css .= "{$root} .nx-con-head-bg{opacity:.55}\n";
            }
        } elseif ($headStyle === 'compact') {
            $css .= "{$root}{min-height:0;padding:16px 18px;gap:16px;border-radius:calc(var(--nx-r) + 6px)}\n";
            $css .= "{$root} .nx-con-avatar{width:52px;height:52px;border-radius:14px;font-size:20px}\n";
            $css .= "{$root} .nx-con-name h1{font-size:19px}\n";
        }
        if (($s['con_head_avatar'] ?? '1') !== '1') {
            $css .= "{$root} .nx-con-avatar{display:none}\n";
        }
        if (($s['con_head_node'] ?? '1') !== '1') {
            $css .= "{$root} [data-chip='node']{display:none}\n";
        }
        if (($s['con_head_uptime'] ?? '1') !== '1') {
            $css .= "{$root} [data-chip='uptime']{display:none}\n";
        }
        if (($s['con_head_zoom'] ?? '0') === '1') {
            $css .= "{$root}:hover .nx-con-head-bg{transform:scale(1.07)}\n";
        }
        if (($s['con_power_pos'] ?? 'right') === 'bottom') {
            $css .= "{$root}{flex-wrap:wrap}\n{$root} .nx-con-power{order:3;width:100%}\n";
        }

        // ---- power buttons
        $globalLook = in_array($s['power_look'] ?? 'classic', $looks, true) ? $s['power_look'] : 'classic';
        $globalShape = in_array($s['power_shape'] ?? 'rounded', $shapes, true) ? $s['power_shape'] : 'rounded';
        $look = in_array($s['con_power_look'] ?? 'glass', $conLooks, true) ? $s['con_power_look'] : $globalLook;
        $shape = in_array($s['con_power_shape'] ?? 'rounded', $shapes, true) ? $s['con_power_shape'] : $globalShape;
        $size = max(30, min(64, (int) ($s['con_power_size'] ?? 40)));
        $gap = max(0, min(20, (int) ($s['power_gap'] ?? 6)));
        $labels = ($s['con_power_labels'] ?? '1') === '1';
        $glow = max(0, min(100, (int) ($s['con_power_glow'] ?? 35)));
        $own = ($s['con_power_custom'] ?? '0') === '1';
        $globalCustom = ($s['power_custom_colors'] ?? '0') === '1';

        $defaults = ['start' => '#22c55e', 'restart' => '#f59e0b', 'stop' => '#ef4444', 'kill' => '#f43f5e'];
        $radius = match (true) {
            $shape === 'pill', $shape === 'circle' && $labels => '999px',
            $shape === 'square' => '3px',
            $shape === 'circle' => '50%',
            default => '10px',
        };
        $font = max(12, (int) round($size * 0.34));
        $pad = max(12, (int) round($size * 0.4));

        $css .= "{$pr} .nx-power{gap:" . ($look === 'segmented' ? 0 : $gap) . "px}\n";
        if ($look === 'segmented') {
            // One joined bar: only the outer corners are round, thin dividers between the buttons.
            $css .= "{$pr} .nx-power{padding:3px;border:1px solid var(--nx-line);border-radius:calc({$radius} + 3px);background:color-mix(in oklab,var(--card) 70%,transparent)}\n";
            $css .= "{$pr} .nx-power > .nx-power-btn{border-radius:0!important}\n{$pr} .nx-power > .nx-power-btn:first-child{border-radius:{$radius} 0 0 {$radius}!important}\n{$pr} .nx-power > .nx-power-btn:last-of-type{border-radius:0 {$radius} {$radius} 0!important}\n";
            $css .= "{$pr} .nx-power > .nx-power-btn + .nx-power-btn{border-left:1px solid var(--nx-line)!important}\n";
        }
        $css .= "{$pr} .nx-power-btn{height:{$size}px;min-width:{$size}px;width:auto;border-radius:{$radius};font-size:{$font}px;gap:8px}\n";
        $css .= "{$pr} .nx-power-btn[data-label]{padding:0 {$pad}px;font-size:" . max(12, (int) round($size * 0.32)) . "px;font-weight:700}\n";
        if (! $labels) {
            $css .= "{$pr} .nx-power-btn[data-label] span{display:none}\n{$pr} .nx-power-btn[data-label]{padding:0;justify-content:center}\n";
        }
        if ($shape === 'circle' && ! $labels) {
            $css .= "{$pr} .nx-power-btn{width:{$size}px;padding:0}\n";
        }

        foreach (['start', 'restart', 'stop', 'kill'] as $k) {
            $v = $own ? (string) ($s['con_power_c_' . $k] ?? '') : ($globalCustom ? (string) ($s['power_color_' . $k] ?? '') : '');
            $c = preg_match('/^#[0-9a-fA-F]{6}$/', $v) ? strtolower($v) : $defaults[$k];
            $sel = "{$pr} .nx-power-btn[data-signal='{$k}']";
            $fg = self::readable($c);
            // One glow for every style: 0 = none.
            $glowOff = $glow > 0 ? '0 0 ' . (6 + (int) round($glow * 0.26)) . "px color-mix(in oklab,{$c} " . (int) round($glow * 0.7) . '%,transparent)' : 'none';
            $glowOn = $glow > 0 ? '0 0 ' . (10 + (int) round($glow * 0.34)) . "px color-mix(in oklab,{$c} " . min(100, (int) round($glow * 1.1)) . '%,transparent)' : 'none';
            $shadow = "{$sel}{box-shadow:{$glowOff}}{$sel}:hover:not(:disabled){box-shadow:{$glowOn}}{$sel}:disabled{box-shadow:none}\n";
            if (in_array($look, ['block', 'segmented', 'bordered', 'text'], true)) {
                $shadow = $look === 'block' ? '' : "{$sel}{box-shadow:none}\n";
            }

            $paint = match ($look) {
                'solid' => "{$sel}{background:{$c};border:1px solid {$c};color:{$fg}}{$sel}:hover:not(:disabled){background:{$c};filter:brightness(1.1)}\n",
                'soft' => "{$sel}{background:color-mix(in oklab,{$c} 16%,transparent);border:1px solid color-mix(in oklab,{$c} 34%,transparent);color:{$c}}{$sel}:hover:not(:disabled){background:color-mix(in oklab,{$c} 28%,transparent)}\n",
                'outline' => "{$sel}{background:transparent;border:1.5px solid {$c};color:{$c}}{$sel}:hover:not(:disabled){background:color-mix(in oklab,{$c} 15%,transparent)}\n",
                'glass' => "{$sel}{background:color-mix(in oklab,{$c} 14%,rgb(0 0 0 / .35));border:1px solid color-mix(in oklab,{$c} 45%,transparent);color:{$c};backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px)}{$sel}:hover:not(:disabled){background:color-mix(in oklab,{$c} 24%,rgb(0 0 0 / .35))}\n",
                'gradient' => "{$sel}{background:linear-gradient(135deg,{$c},color-mix(in oklab,{$c} 55%,#000));border:1px solid transparent;color:{$fg}}{$sel}:hover:not(:disabled){background:linear-gradient(135deg,{$c},color-mix(in oklab,{$c} 55%,#000));filter:brightness(1.1)}\n",
                'block' => "{$sel}{background:{$c};border:0;color:{$fg};box-shadow:inset 0 -2px 0 rgb(0 0 0 / .22)!important}{$sel}:hover:not(:disabled){background:color-mix(in oklab,{$c} 88%,#fff)}{$sel}:active:not(:disabled){box-shadow:inset 0 2px 0 rgb(0 0 0 / .22)!important}\n",
                'segmented' => "{$sel}{background:transparent;border:0;color:{$c}}{$sel}:hover:not(:disabled){background:color-mix(in oklab,{$c} 16%,transparent)}\n",
                'bordered' => "{$sel}{background:color-mix(in oklab,var(--card) 85%,#000);border:1px solid var(--nx-line);border-left:3px solid {$c};color:var(--foreground)}{$sel} .nx-fa{color:{$c}}{$sel}:hover:not(:disabled){border-color:color-mix(in oklab,{$c} 45%,var(--nx-line));border-left-color:{$c};background:color-mix(in oklab,{$c} 8%,var(--card))}\n",
                'text' => "{$sel}{background:transparent;border:0;color:{$c};padding:0 6px!important}{$sel} span{text-decoration:underline transparent 2px;text-underline-offset:5px;transition:text-decoration-color .15s}{$sel}:hover:not(:disabled) span{text-decoration-color:{$c}}\n",
                default => $own || $globalCustom
                    ? (($k === 'stop' || $k === 'kill')
                        ? "{$sel}{background:{$c};border-color:{$c};color:{$fg}}{$sel}:hover:not(:disabled){background:{$c};filter:brightness(1.12)}\n"
                        : "{$sel}{color:{$c}}{$sel}:hover:not(:disabled){color:{$c};border-color:{$c}}\n")
                    : '',
            };
            $css .= $paint . $shadow;
        }

        // ---- 1.8.15: button details (Theme Editor -> Console -> Button Details)
        $btn = "{$pr} .nx-power-btn";
        $weight = in_array($s['con_power_weight'] ?? '700', ['500', '600', '700', '800'], true) ? $s['con_power_weight'] : '700';
        $css .= "{$btn}[data-label]{font-weight:{$weight}}\n";
        if (($s['con_power_case'] ?? 'normal') === 'upper') {
            $css .= "{$btn} span{text-transform:uppercase;letter-spacing:.06em;font-size:.92em}\n";
        }
        if (($s['con_power_icons'] ?? '1') !== '1' && $labels) {
            $css .= "{$btn} > .nx-fa{display:none}\n";
        }
        $extra = max(0, min(40, (int) ($s['con_power_width'] ?? 0)));
        if ($extra > 0 && $labels) {
            $css .= "{$btn}[data-label]{padding-left:" . ($pad + $extra) . 'px;padding-right:' . ($pad + $extra) . "px}\n";
        }
        $css .= "{$btn}{position:relative;overflow:hidden;transition:transform calc(.18s * var(--nx-anim-k,1)) cubic-bezier(.2,.8,.2,1),background .15s,border-color .15s,box-shadow .2s,filter .15s,opacity .15s}\n";
        $css .= match ($s['con_power_hover'] ?? 'lift') {
            'grow' => "{$btn}:hover:not(:disabled){transform:scale(1.05)}{$btn}:active:not(:disabled){transform:scale(.97)}\n",
            'shine' => "{$btn}::after{content:'';position:absolute;inset:0;pointer-events:none;background:linear-gradient(110deg,transparent 30%,rgb(255 255 255 / .28) 50%,transparent 70%);transform:translateX(-120%)}{$btn}:hover:not(:disabled)::after{transform:translateX(120%);transition:transform calc(.7s * var(--nx-anim-k,1)) ease}{$btn}:active:not(:disabled){transform:translateY(1px)}\n",
            'fill' => "{$btn}::before{content:'';position:absolute;inset:0;z-index:-1;pointer-events:none;background:color-mix(in oklab,currentColor 18%,transparent);transform:scaleX(0);transform-origin:left;transition:transform calc(.25s * var(--nx-anim-k,1)) ease}{$btn}{isolation:isolate}{$btn}:hover:not(:disabled)::before{transform:scaleX(1)}{$btn}:active:not(:disabled){transform:translateY(1px)}\n",
            'press' => "{$btn}:hover:not(:disabled){transform:none}{$btn}:active:not(:disabled){transform:scale(.95)}\n",
            'none' => "{$btn}:hover:not(:disabled),{$btn}:active:not(:disabled){transform:none}\n",
            default => "{$btn}:hover:not(:disabled){transform:translateY(-2px)}{$btn}:active:not(:disabled){transform:translateY(0) scale(.98)}\n",
        };
        if (($s['con_power_icon_anim'] ?? '1') === '1') {
            $css .= "{$btn} > .nx-fa{transition:transform calc(.35s * var(--nx-anim-k,1)) cubic-bezier(.2,.8,.2,1)}\n";
            $css .= "{$btn}[data-signal='restart']:hover:not(:disabled) > .nx-fa{transform:rotate(180deg)}{$btn}[data-signal='start']:hover:not(:disabled) > .nx-fa{transform:translateX(2px) scale(1.12)}{$btn}:is([data-signal='stop'],[data-signal='kill']):hover:not(:disabled) > .nx-fa{transform:scale(.85)}\n";
        }

        // ---- 1.8.15: animations of the console page (Theme Editor -> Console -> Animations)
        if (($s['con_anim'] ?? '1') !== '1') {
            $css .= "html .nx-console-page *{animation:none!important}\nhtml .nx-console-page .nx-power-btn,html .nx-console-page .nx-tile,html .nx-console-page .nx-metric{transition:none!important}\n";

            return $css;
        }
        $speed = max(50, min(200, (int) ($s['con_anim_speed'] ?? 100))) / 100;
        $page = 'html .nx-console-page';
        $css .= "{$page}{--nx-anim-k:{$speed}}\n";
        $css .= "@keyframes nx-ca-rise{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}@keyframes nx-ca-fade{from{opacity:0}to{opacity:1}}@keyframes nx-ca-zoom{from{opacity:0;transform:scale(.96)}to{opacity:1;transform:none}}@keyframes nx-ca-slide{from{opacity:0;transform:translateX(-14px)}to{opacity:1;transform:none}}@keyframes nx-ca-flash{from{background:color-mix(in oklab,var(--primary) 22%,transparent)}to{background:transparent}}@keyframes nx-ca-breathe{50%{opacity:.4}}@keyframes nx-ca-blink{50%{opacity:0}}\n";
        $enter = in_array($s['con_anim_enter'] ?? 'rise', ['rise', 'fade', 'zoom', 'slide', 'none'], true) ? $s['con_anim_enter'] : 'rise';
        $reduce = [];
        if ($enter !== 'none') {
            // Header first, then the tiles one by one, then the cards and the console.
            $parts = ["{$page} > :is(.nx-banner,.nx-con-head,.nx-dock)", "{$page} .nx-hub-tiles > *", "{$page} .nx-con-side > *", "{$page} .nx-con-main"];
            $css .= implode(',', $parts) . "{animation:nx-ca-{$enter} calc(.45s * var(--nx-anim-k,1)) cubic-bezier(.2,.8,.2,1) both}\n";
            for ($n = 1; $n <= 6; $n++) {
                $css .= "{$page} .nx-hub-tiles > :nth-child({$n}),{$page} .nx-con-side > :nth-child({$n}){animation-delay:calc(" . round(0.06 + $n * 0.05, 2) . "s * var(--nx-anim-k,1))}\n";
            }
            $css .= "{$page} .nx-con-main{animation-delay:calc(.16s * var(--nx-anim-k,1))}\n";
            $reduce[] = implode(',', $parts);
        }
        $lines = in_array($s['con_anim_lines'] ?? 'fade', ['fade', 'slide', 'flash', 'none'], true) ? $s['con_anim_lines'] : 'fade';
        if ($lines !== 'none') {
            // Only lines that arrive while the page is open (marked by the console), never the history: no style recalculation of the whole log.
            $sel = "{$page} .nx-term-body > .nx-line[data-fresh]";
            $css .= match ($lines) {
                'slide' => "{$sel}{animation:nx-ca-slide calc(.25s * var(--nx-anim-k,1)) ease-out both}\n",
                'flash' => "{$sel}{animation:nx-ca-flash calc(.9s * var(--nx-anim-k,1)) ease-out both}\n",
                default => "{$sel}{animation:nx-ca-fade calc(.3s * var(--nx-anim-k,1)) ease-out both}\n",
            };
            $reduce[] = $sel;
        }
        if (($s['con_anim_cards'] ?? '1') === '1') {
            $cards = "{$page} :is(.nx-tile,.nx-metric,.nx-hub-info,.nx-con-address:not([data-style='pill']))";
            $css .= "{$cards}{transition:transform calc(.2s * var(--nx-anim-k,1)) cubic-bezier(.2,.8,.2,1),border-color .2s}{$cards}:hover{transform:translateY(-2px);border-color:color-mix(in oklab,var(--primary) 30%,var(--nx-line))}\n";
            $reduce[] = $cards;
        }
        if (($s['con_anim_status'] ?? '1') === '1') {
            $css .= "{$page} .nx-term-live[data-status='connected'] .nx-dot,{$page} .nx-con-name .nx-state:is([data-state='running'],[data-state='starting']) .nx-dot{animation:nx-ca-breathe calc(2s * var(--nx-anim-k,1)) ease-in-out infinite}\n";
            $reduce[] = "{$page} .nx-dot";
        }
        if (($s['con_anim_bars'] ?? '1') === '1') {
            $css .= "{$page} :is(.nx-metric-bar > span,.nx-tile-bar > span,.nx-tile-seg i,.nx-ring circle){transition:width calc(.6s * var(--nx-anim-k,1)) cubic-bezier(.2,.8,.2,1),background-color .3s,stroke-dashoffset calc(.6s * var(--nx-anim-k,1)) ease,stroke .3s}\n";
        } else {
            $css .= "{$page} :is(.nx-metric-bar > span,.nx-tile-bar > span,.nx-tile-seg i,.nx-ring circle){transition:none}\n";
        }
        if (($s['con_anim_caret'] ?? '0') === '1') {
            $css .= "{$page} .nx-term-input:not(:focus-within) .nx-term-caret{animation:nx-ca-blink 1.1s steps(1) infinite}\n";
            $reduce[] = "{$page} .nx-term-caret";
        }
        if ($reduce !== []) {
            $css .= '@media (prefers-reduced-motion: reduce){' . implode(',', $reduce) . "{animation:none!important;transition:none!important;transform:none!important}}\n";
        }

        return $css;
    }

    /** Relative luminance 0..1 of a #rrggbb colour. */
    private static function luminance(string $hex): float
    {
        if (! preg_match('/^#([0-9a-fA-F]{6})$/', $hex, $m)) {
            return 0.0;
        }
        $out = 0.0;
        foreach ([[0, 0.2126], [2, 0.7152], [4, 0.0722]] as [$o, $w]) {
            $v = hexdec(substr($m[1], $o, 2)) / 255;
            $out += $w * ($v <= 0.03928 ? $v / 12.92 : (($v + 0.055) / 1.055) ** 2.4);
        }

        return $out;
    }

    /**
     * Active sidebar item (Theme Editor → Layout → Active Menu Item).
     *
     * @param array<string, string> $s
     */
    private static function sidebarActive(array $s, callable $c): string
    {
        $style = $s['sb_active_style'] ?? 'filled';
        if (! in_array($style, ['filled', 'gradient', 'soft', 'glow', 'outline', 'bar', 'text'], true)) {
            $style = 'filled';
        }
        $own = ($s['sb_active_custom'] ?? '0') === '1';
        $actHex = $own ? $c('sb_active_color') : $c('color_primary');
        $onAct = self::readable($actHex);
        // Not an own colour: follow the primary colour in both dark and light mode.
        $onActCss = $own ? $onAct : 'var(--primary-foreground)';
        $act = $own ? $c('sb_active_color') : 'var(--primary)';
        $act2 = $own ? $c('sb_active_color2') : 'color-mix(in oklab,var(--primary) 55%,#a855f7)';
        $glow = max(0, min(100, (int) ($s['sb_active_glow'] ?? 60)));
        $radius = max(0, min(20, (int) ($s['sb_item_radius'] ?? 10)));
        $mix = static fn (int $p, string $with = 'transparent'): string => "color-mix(in oklab,{$act} {$p}%,{$with})";
        $shadow = $glow > 0 ? '0 6px 18px -8px ' . $mix((int) round($glow * 1.15)) : 'none';

        [$bg, $fg, $sh, $icon] = match ($style) {
            'gradient' => ["linear-gradient(135deg,{$act},{$act2})", $onActCss, $shadow, ''],
            'soft' => [$mix(16), $mix(72, 'var(--foreground)'), 'inset 0 0 0 1px ' . $mix(20), ''],
            'glow' => [$mix(22), 'var(--foreground)', 'inset 0 0 0 1px ' . $mix(55) . ($glow > 0 ? ',0 0 ' . (8 + (int) round($glow / 4)) . 'px -2px ' . $mix($glow) : ''), $act],
            'outline' => ['transparent', $mix(70, 'var(--foreground)'), 'inset 0 0 0 1.5px ' . $act, ''],
            'bar' => ["linear-gradient(90deg,{$mix(20)},transparent 85%)", 'var(--foreground)', 'inset 3px 0 0 ' . $act, $act],
            'text' => ['transparent', $act, 'none', ''],
            default => [$mix(88), $onActCss, $shadow, ''],
        };
        $fg = match ($s['sb_active_text'] ?? 'auto') {
            'white' => '#fff',
            'color' => $act,
            'normal' => 'var(--foreground)',
            default => $fg,
        };

        $sel = 'html .nx-sb-link[data-active]';
        $css = ":root{--nx-act:{$act};--nx-act2:{$act2};--nx-sb-item-r:{$radius}px}\n";
        $css .= "html .nx-sb-link{border-radius:{$radius}px}\n";
        $css .= "{$sel}{background:{$bg};color:{$fg};box-shadow:{$sh};" . ($style === 'text' ? 'font-weight:700;' : '') . "}\n";
        if ($icon !== '') {
            $css .= "{$sel} .nx-sb-icon{color:{$icon}!important}\n";
        }
        $css .= ($s['sb_active_indicator'] ?? '1') === '1'
            ? "{$sel}::before{display:block;background:{$act}}\n"
            : "{$sel}::before{display:none}\n";
        if (($s['sb_active_iconbox'] ?? '0') === '1') {
            $onFill = in_array($style, ['filled', 'gradient'], true);
            $boxBg = $onFill ? ($onAct === '#ffffff' ? 'rgb(255 255 255 / .2)' : 'rgb(0 0 0 / .12)') : $act;
            $boxFg = $onFill ? $onActCss : '#fff';
            $css .= "{$sel} .nx-sb-icon{display:grid;place-items:center;width:26px;height:26px;margin-left:-4px;border-radius:" . max(4, $radius - 2) . "px;background:{$boxBg};color:{$boxFg}!important;font-size:12.5px;box-shadow:inset 0 1px 0 rgb(255 255 255 / .2)}\n";
        }
        // Collapsed (icon) sidebar uses the same look.
        $css .= "html[data-nx-sb-mini] .nx-sb-link[data-active]{background:{$bg};color:{$fg};box-shadow:{$sh}}\n";
        $css .= match ($s['sb_hover'] ?? 'soft') {
            'tint' => "html .nx-sb-link:not([data-active]):hover{background:{$mix(10)};color:var(--foreground)}\n",
            'slide' => "html .nx-sb-link{transition:background .15s,color .15s,transform .15s}html .nx-sb-link:not([data-active]):hover{background:{$mix(10)};color:var(--foreground);transform:translateX(3px)}\n",
            'none' => "html .nx-sb-link:not([data-active]):hover{background:transparent;color:var(--foreground)}\n",
            default => '',
        };

        return $css;
    }

    /**
     * Sidebar Look (Theme Editor -> Layout -> Sidebar Look, 1.60.0): background, edge, menu size, group titles,
     * icons, account box, width and text size. Only what differs from the defaults is written.
     *
     * @param array<string, string> $s
     */
    private static function sidebarLook(array $s): string
    {
        $pick = static fn (string $key, array $allowed, string $default): string => in_array($s[$key] ?? $default, $allowed, true) ? (string) ($s[$key] ?? $default) : $default;
        $sb = 'html .nx-sb';
        $card = 'var(--sidebar,var(--card))';
        $css = '';

        // !important: the "Glass" card style and the floating sidebar set the background with a stronger selector.
        // Clear and Outline only on computers: on phones the sidebar opens over the page and needs its background.
        $css .= match ($pick('sb_bg', ['theme', 'glass', 'gradient', 'deep', 'transparent', 'outline'], 'theme')) {
            'glass' => "{$sb}{background:color-mix(in oklab,{$card} 52%,transparent)!important;-webkit-backdrop-filter:blur(20px) saturate(160%)!important;backdrop-filter:blur(20px) saturate(160%)!important}\n",
            'gradient' => "{$sb}{background:linear-gradient(180deg,color-mix(in oklab,var(--primary) 22%,{$card}) 0%,{$card} 42%,color-mix(in oklab,var(--primary) 6%,{$card}) 100%)!important}\n",
            'deep' => "{$sb}{background:color-mix(in oklab,var(--background) 78%,#000)!important}html[data-nx-mode='light'] .nx-sb{background:color-mix(in oklab,var(--background) 93%,#000)!important}\n",
            'transparent' => "@media (min-width:1024px){{$sb}{background:transparent!important;box-shadow:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}}\n",
            'outline' => "@media (min-width:1024px){{$sb}{background:transparent!important;box-shadow:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;border:1px solid var(--sidebar-border,var(--border))!important}}\n",
            default => '',
        };

        $css .= match ($pick('sb_edge', ['line', 'none', 'glow', 'accent'], 'line')) {
            // Outline keeps its border: it is the whole look.
            'none' => ($s['sb_bg'] ?? '') === 'outline' ? "html .nx-sb-foot{border-top-color:transparent}\n" : "{$sb}{border-color:transparent!important}html .nx-sb-foot{border-top-color:transparent}\n",
            'glow' => "{$sb}{border-color:color-mix(in oklab,var(--primary) 40%,var(--border))!important;box-shadow:0 0 0 1px color-mix(in oklab,var(--primary) 18%,transparent),0 0 34px -8px color-mix(in oklab,var(--primary) 55%,transparent)!important}\n",
            'accent' => "html[data-nx-sidebar='attached'] .nx-sb{border-right:2px solid var(--primary)!important}html[data-nx-sidebar='floating'] .nx-sb{border-color:color-mix(in oklab,var(--primary) 60%,transparent)!important}\n",
            default => '',
        };

        $css .= match ($pick('sb_density', ['compact', 'normal', 'roomy'], 'normal')) {
            'compact' => "html .nx-sb-link{height:32px;gap:10px;margin-bottom:1px}html .nx-sb-group+.nx-sb-group{margin-top:8px}html p.nx-sb-title{padding:6px 12px 4px}\n",
            'roomy' => "html .nx-sb-link{height:44px;gap:13px;margin-bottom:4px;padding:0 14px}html .nx-sb-group+.nx-sb-group{margin-top:16px}html p.nx-sb-title{padding:10px 12px 8px}\n",
            default => '',
        };

        $css .= match ($pick('sb_titles', ['caps', 'plain', 'line', 'pill', 'hidden'], 'caps')) {
            'plain' => "html p.nx-sb-title{text-transform:none;letter-spacing:0;font-size:12px;font-weight:650}\n",
            'line' => "html p.nx-sb-title{display:flex;align-items:center;gap:10px}html p.nx-sb-title::after{content:'';flex:1;height:1px;background:var(--sidebar-border,var(--border))}\n",
            'pill' => "html p.nx-sb-title{display:inline-flex;align-items:center;margin:4px 0 6px 10px;padding:3px 10px;border-radius:99px;background:color-mix(in oklab,var(--primary) 14%,transparent);color:color-mix(in oklab,var(--primary) 75%,var(--foreground));font-size:10px}\n",
            'hidden' => "html:not([data-nx-sb-mini]) p.nx-sb-title{display:none}html .nx-sb-group+.nx-sb-group{margin-top:10px;padding-top:10px;border-top:1px solid var(--sidebar-border,var(--border))}\n",
            default => '',
        };

        $box = 'display:grid;place-items:center;width:28px;height:28px;margin-left:-5px;font-size:12.5px;background:color-mix(in oklab,var(--foreground) 6%,transparent);box-shadow:inset 0 0 0 1px var(--sidebar-border,var(--border))';
        $css .= match ($pick('sb_icons', ['plain', 'boxed', 'circle', 'tinted', 'none'], 'plain')) {
            'boxed' => "html:not([data-nx-sb-mini]) .nx-sb-link:not([data-active]) .nx-sb-icon{{$box};border-radius:8px}\n",
            'circle' => "html:not([data-nx-sb-mini]) .nx-sb-link:not([data-active]) .nx-sb-icon{{$box};border-radius:50%}html:not([data-nx-sb-mini]) .nx-sb-link[data-active] .nx-sb-icon{border-radius:50%}\n",
            'tinted' => "html .nx-sb-link:not([data-active]) .nx-sb-icon{color:var(--primary)}\n",
            'none' => "html:not([data-nx-sb-mini]) .nx-sb-nav .nx-sb-icon{display:none}\n",
            default => '',
        };

        $css .= match ($pick('sb_user', ['flat', 'card', 'accent'], 'flat')) {
            'card' => "html .nx-sb-user{padding:6px;border:1px solid var(--sidebar-border,var(--border));background:color-mix(in oklab,var(--foreground) 4%,transparent)}\n",
            'accent' => "html .nx-sb-user{padding:6px;border:1px solid color-mix(in oklab,var(--primary) 40%,transparent);background:linear-gradient(135deg,color-mix(in oklab,var(--primary) 22%,transparent),color-mix(in oklab,var(--primary) 6%,transparent))}\n",
            default => '',
        };

        $width = max(210, min(320, (int) ($s['sb_width'] ?? 248)));
        if ($width !== 248) {
            $css .= "@media (min-width:1024px){html:not([data-nx-sb-mini]) .nx-sb{width:{$width}px}}\n";
        }
        $size = max(12.0, min(16.0, (float) ($s['sb_font_size'] ?? 13.5)));
        if (abs($size - 13.5) > 0.01) {
            $css .= 'html .nx-sb-link{font-size:' . $size . "px}\n";
        }

        return $css;
    }

    /**
     * 1.74.0: the brand name and the badge shown instead of a logo (Theme Editor -> Brand -> Brand Name Style).
     * .nx-brandname is the Site Name next to the logo (sidebar, phone bar, sign in, website, error pages),
     * .nx-brandmark the initials / icon badge used when no logo is uploaded.
     */
    public static function brand(array $s): string
    {
        $d = NexoraSchema::defaults();
        $g = static fn (string $k): string => (string) ($s[$k] ?? $d[$k] ?? '');
        $hex = static fn (string $k, string $fallback): string => preg_match('/^#[0-9a-fA-F]{6}$/', $g($k)) ? $g($k) : $fallback;
        $css = '';

        $fontKey = $g('brand_font');
        $stack = null;
        if ($fontKey !== '' && $fontKey !== 'same' && Fonts::exists($fontKey)) {
            $stack = Fonts::stack($fontKey);
            $css .= Fonts::face($fontKey);
        }
        $weight = in_array($g('brand_weight'), ['400', '500', '600', '700', '800', '900'], true) ? $g('brand_weight') : '700';
        $size = max(60, min(170, (int) $g('brand_size'))) / 100;
        $spacing = max(-8, min(40, (int) $g('brand_spacing'))) / 100;
        $case = ['upper' => 'uppercase', 'lower' => 'lowercase', 'title' => 'capitalize'][$g('brand_case')] ?? 'none';
        $own = $g('brand_colors') === 'own';
        $c1 = $own ? $hex('brand_color1', '#7c5cff') : 'var(--primary)';
        $c2 = $own ? $hex('brand_color2', '#22d3ee') : 'var(--accent,var(--primary))';

        // --nx-bn is the normal size of the name where it is shown (set by the panel, the website and the error page).
        $name = 'font-weight:' . $weight . ';letter-spacing:' . round($spacing, 2) . 'em;text-transform:' . $case . ';line-height:1.15;'
            . ($size !== 1.0 ? 'font-size:calc(var(--nx-bn,1em)*' . round($size, 2) . ');' : '')
            . ($stack !== null ? 'font-family:' . $stack . ';' : '')
            . ($g('brand_italic') === '1' ? 'font-style:italic;padding-right:.08em;' : '');
        // Untouched (the "Clean" style): the name keeps the look each page already gives it.
        $untouched = $stack === null && $g('brand_weight') === ($d['brand_weight'] ?? '600') && $size === 1.0 && $spacing == 0
            && $case === 'none' && $g('brand_italic') !== '1' && in_array($g('brand_effect'), ['', 'none'], true);
        $clip = '-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;color:transparent;';
        $effect = match ($g('brand_effect')) {
            'color' => "color:{$c1};",
            'gradient' => "background-image:linear-gradient(90deg,{$c1},{$c2});{$clip}",
            'shine' => "background-image:linear-gradient(90deg,{$c1} 0%,{$c2} 35%,color-mix(in oklab,{$c2} 30%,#fff) 50%,{$c2} 65%,{$c1} 100%);background-size:220% 100%;{$clip}animation:nx-brand-shine 5s linear infinite;",
            'glow' => "color:color-mix(in oklab,{$c1} 35%,#fff);text-shadow:0 0 6px color-mix(in oklab,{$c1} 80%,transparent),0 0 18px color-mix(in oklab,{$c1} 55%,transparent);",
            'outline' => "color:transparent;-webkit-text-fill-color:transparent;-webkit-text-stroke:1.2px {$c1};",
            'chrome' => "background-image:linear-gradient(180deg,#fff 0%,#e3e8f2 42%,#8a93a6 50%,#d9dfea 62%,#fff 100%);{$clip}filter:drop-shadow(0 1px 0 rgb(0 0 0/.35));",
            'shadow' => "color:var(--foreground);text-shadow:.06em .06em 0 {$c1},.12em .12em 0 color-mix(in oklab,{$c2} 55%,transparent);",
            default => '',
        };
        if (!$untouched) {
            $css .= "html body .nx-brandname{{$name}{$effect}}\n";
        }
        if ($g('brand_effect') === 'shine') {
            $css .= "@keyframes nx-brand-shine{to{background-position:-220% 0}}@media (prefers-reduced-motion:reduce){html body .nx-brandname{animation:none}}\n";
        }
        if (in_array($g('brand_effect'), ['glow', 'shadow'], true)) {
            // Room for the glow / shadow inside the clipped (truncated) text.
            $css .= "html body .nx-brandname{padding:.12em .2em .12em 0;margin:-.12em 0}\n";
        }
        // Light mode: metal and neon made for dark backgrounds get darker, readable tones on white.
        if (!$untouched && $g('brand_effect') === 'chrome') {
            $css .= "html[data-nx-mode=light] body .nx-brandname{background-image:linear-gradient(180deg,#64748b 0%,#1e293b 48%,#0f172a 52%,#475569 100%);filter:none}\n";
        }
        if (!$untouched && $g('brand_effect') === 'glow') {
            $css .= "html[data-nx-mode=light] body .nx-brandname{color:{$c1};text-shadow:0 0 10px color-mix(in oklab,{$c1} 35%,transparent)}\n";
        }
        if ($g('brand_effect') === 'outline') {
            $css .= "html[data-nx-mode=light] body .nx-brandname{-webkit-text-stroke-width:1px}\n";
        }

        // The badge instead of a logo.
        $radius = ['circle' => '50%', 'square' => '18%', 'hexagon' => '0', 'rounded' => '28%'][$g('brand_mark_shape')] ?? '28%';
        $markFont = $stack ?? 'inherit';
        $mark = "display:inline-grid;place-items:center;flex:none;width:var(--nx-bm,32px);height:var(--nx-bm,32px);border-radius:{$radius};overflow:hidden;"
            . "font-family:{$markFont};font-weight:800;font-size:calc(var(--nx-bm,32px)*.4);line-height:1;letter-spacing:-.02em;text-transform:uppercase;font-style:normal;";
        $mark .= match ($g('brand_mark_style')) {
            'solid' => "background:{$c1};color:#fff;",
            'soft' => "background:color-mix(in oklab,{$c1} 16%,transparent);color:{$c1};box-shadow:inset 0 0 0 1px color-mix(in oklab,{$c1} 35%,transparent);",
            'outline' => "background:transparent;color:{$c1};box-shadow:inset 0 0 0 2px {$c1};",
            'glass' => "background:color-mix(in oklab,var(--foreground) 9%,transparent);color:var(--foreground);box-shadow:inset 0 0 0 1px color-mix(in oklab,var(--foreground) 16%,transparent);backdrop-filter:blur(8px);",
            default => "background:linear-gradient(135deg,{$c1},{$c2});color:#fff;box-shadow:0 6px 18px -8px color-mix(in oklab,{$c1} 70%,transparent);",
        };
        if ($g('brand_mark_shape') === 'hexagon') {
            $mark .= 'clip-path:polygon(25% 4%,75% 4%,100% 50%,75% 96%,25% 96%,0 50%);';
            // The clip would cut a ring off, so a hexagon gets a tinted fill instead of an outline.
            if (in_array($g('brand_mark_style'), ['outline', 'glass'], true)) {
                $mark .= "background:color-mix(in oklab,{$c1} 24%,transparent);color:{$c1};box-shadow:none;";
            }
        }
        $css .= "html body .nx-brandmark{{$mark}}\nhtml body .nx-brandmark .nx-fa,html body .nx-brandmark i{font-size:calc(var(--nx-bm,32px)*.46);line-height:1}\n";
        $css .= "html body .nx-brandmark.is-large{--nx-bm:48px}\n";

        return $css;
    }

    /** @var array<string, string> 1.8.38: CSS already built in this request, by settings hash */
    private static array $memo = [];

    /**
     * 1.8.38: the CSS of the theme settings, cached. build() runs on every page of the panel and the website and the
     * result only depends on the settings, so it is built once per settings change (kept 1 day in the panel's cache,
     * and once per request in memory). The Theme Editor's live preview calls compile() directly (never cached).
     */
    /**
     * 1.8.48 Theme Editor -> Admin Area: page width, density, tables, sticky headers and the admin colour.
     * Every rule hangs on <html data-nx-admin>, so the customer side never changes.
     */
    private static function admin(array $s): string
    {
        $a = 'html[data-nx-admin]';
        $t = "{$a} .nx-content";
        $width = ['normal' => '1480px', 'wide' => '1760px', 'full' => '100%'][$s['admin_width'] ?? 'normal'] ?? '1480px';
        $css = "{$a}{--nx-admin-w:{$width}}\n";

        if (($s['admin_density'] ?? 'comfortable') === 'compact') {
            $css .= "{$t} :where(thead th){padding:9px 12px}{$t} :where(tbody td){padding:8px 12px}"
                . "{$a} .nx-ao,{$a} .nx-ao-row,{$a} .nx-ao-tiles{gap:10px}{$a} .nx-ao-card{padding:14px}{$a} .nx-ao-tile{min-height:112px;padding:14px}"
                . "{$t} :where(input:not([type=checkbox],[type=radio],[type=range],[type=file],[type=color]),select){min-height:34px;padding-block:6px}\n";
        }

        $css .= match ($s['admin_tables'] ?? 'lines') {
            'striped' => "{$t} :where(tbody tr:nth-child(even)){background:color-mix(in oklab,var(--foreground) 3.5%,transparent)}"
                . "{$t} :where(tbody td){border-bottom-color:transparent}\n",
            'boxed' => "{$t} :where(table){border:0;background:transparent;border-spacing:0 6px;overflow:visible}"
                . "{$t} :where(thead th){border:0;background:transparent}"
                . "{$t} :where(tbody td){background:var(--card);border-top:1px solid var(--nx-line);border-bottom:1px solid var(--nx-line)}"
                . "{$t} :where(tbody td:first-child){border-left:1px solid var(--nx-line);border-radius:var(--adm-r) 0 0 var(--adm-r)}"
                . "{$t} :where(tbody td:last-child){border-right:1px solid var(--nx-line);border-radius:0 var(--adm-r) var(--adm-r) 0}"
                . "{$t} :where(tbody tr:last-child td){border-bottom:1px solid var(--nx-line)}\n",
            default => '',
        };

        if (($s['admin_headers'] ?? '1') !== '1') {
            $css .= "{$t} :where(thead th){position:static}\n";
        }

        $color = (string) ($s['admin_accent'] ?? '');
        if (($s['admin_accent_on'] ?? '0') === '1' && preg_match('/^#[0-9a-fA-F]{6}$/', $color)) {
            $on = self::readable($color);
            $css .= "html:root[data-nx-admin][data-nx-admin]{--primary:{$color};--primary-foreground:{$on};--ring:{$color};--sidebar-primary:{$color};--sidebar-primary-foreground:{$on}}\n";
        }

        return $css;
    }

    public static function build(array $s): string
    {
        $key = md5(NexoraSettings::version() . '|' . json_encode($s));
        if (isset(self::$memo[$key])) {
            return self::$memo[$key];
        }
        try {
            $css = \Illuminate\Support\Facades\Cache::remember('nexora:css:' . $key, 86400, static fn (): string => self::compile($s));
        } catch (\Throwable) {
            $css = self::compile($s);
        }
        if (count(self::$memo) > 8) {
            self::$memo = [];
        }

        return self::$memo[$key] = $css;
    }

    /** The CSS of the theme settings, built every time (live preview of the Theme Editor). */
    public static function compile(array $s): string
    {
        $d = NexoraSchema::defaults();
        $c = static function (string $key) use ($s, $d): string {
            $v = $s[$key] ?? '';

            return preg_match('/^#[0-9a-fA-F]{6}$/', $v) ? $v : $d[$key];
        };

        $radius = max(0, min(24, (int) ($s['radius'] ?? 8)));
        $width = max(900, min(1800, (int) ($s['content_width'] ?? 1200)));
        $fontKey = $s['font'] ?? 'jakarta';
        $font = Fonts::stack($fontKey);
        $fontFace = Fonts::face($fontKey);

        $sbRadius = max(0, min(32, (int) ($s['sidebar_radius'] ?? 18)));
        $sbGap = max(0, min(28, (int) ($s['sidebar_gap'] ?? 12)));
        $root = "--radius:{$radius}px;--layout-content-width:{$width}px;--layout-sidebar-width:15rem;--nx-sb-radius:{$sbRadius}px;--nx-sb-gap:{$sbGap}px;";
        if ($font !== null) {
            $root .= "--font-sans:{$font};--font-header:{$font};--nx-font:{$font};";
        }
        $extraFonts = '';
        // Heading font (Theme Editor → Colours → Fonts).
        $headKey = $s['font_heading'] ?? 'same';
        $headWeight = in_array($s['font_heading_weight'] ?? '700', ['500', '600', '700', '800', '900'], true) ? $s['font_heading_weight'] : '700';
        $headCase = $s['font_heading_case'] ?? 'normal';
        $headStack = $headKey !== 'same' && $headKey !== $fontKey ? Fonts::stack($headKey) : null;
        if ($headStack !== null) {
            $fontFace .= Fonts::face($headKey);
            $root .= "--font-header:{$headStack};--nx-font-heading:{$headStack};";
        }
        if ($headStack !== null || $headWeight !== '700' || $headCase !== 'normal') {
            $hs = '#app h1,#app h2,#app .font-header,#app .nx-page-title,#app .nx-card-name,#app .nx-con-name h1,.nx-auth h1';
            $extraFonts .= $hs . '{' . ($headStack !== null ? 'font-family:var(--nx-font-heading);' : '') . "font-weight:{$headWeight}!important;"
                . ($headCase === 'upper' ? 'text-transform:uppercase;letter-spacing:.02em;' : ($headCase === 'wide' ? 'text-transform:uppercase;letter-spacing:.12em;' : '')) . "}\n";
        }
        $scale = max(85, min(115, (int) ($s['font_scale'] ?? 100)));
        if ($scale !== 100) {
            $extraFonts .= 'html{font-size:' . round(16 * $scale / 100, 2) . "px}\n";
        }
        if (($s['font_smoothing'] ?? '1') === '1') {
            $extraFonts .= "body{-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale}\n";
        }

        // Console (Theme Editor → Console).
        $conFont = $s['con_font'] ?? 'jetbrains';
        $conStack = Fonts::stack($conFont) ?? Fonts::stack('mono');
        if ($conFont !== $fontKey && $conFont !== $headKey) {
            $fontFace .= Fonts::face($conFont);
        }
        $root .= ConsoleThemes::vars($s);
        $root .= "--nx-term-font:{$conStack};";
        $root .= '--nx-term-size:' . max(10, min(20, (int) ($s['con_font_size'] ?? 13))) . 'px;';
        $root .= '--nx-term-lh:' . (max(115, min(210, (int) ($s['con_line_height'] ?? 155))) / 100) . ';';
        $root .= '--nx-term-weight:' . (in_array($s['con_font_weight'] ?? '400', ['300', '400', '500', '600'], true) ? $s['con_font_weight'] : '400') . ';';
        $root .= '--nx-term-radius:' . max(0, min(28, (int) ($s['con_radius'] ?? 14))) . 'px;';
        $glow = max(0, min(100, (int) ($s['con_glow'] ?? 0)));
        if ($glow > 0) {
            $root .= '--nx-term-glow:0 0 ' . round(2 + $glow / 12, 1) . 'px color-mix(in oklab,currentColor ' . round(25 + $glow * 0.6) . '%,transparent);';
        }
        $conImage = (string) ($s['con_bg_image'] ?? '');
        if ($conImage !== '' && preg_match('#^/[A-Za-z0-9/_.\-]+$#', $conImage) && ! str_contains($conImage, '..')) {
            $root .= "--nx-term-image:url('{$conImage}');--nx-term-image-dim:" . max(30, min(97, (int) ($s['con_bg_dim'] ?? 82))) . '%;--nx-term-image-blur:' . max(0, min(20, (int) ($s['con_bg_blur'] ?? 0))) . 'px;';
        }
        $conHeight = $s['con_height'] ?? 'fill';
        if (in_array($conHeight, ['420', '560', '720'], true)) {
            $extraFonts .= ".nx-console-page[data-height] .nx-con-grid{height:auto!important}.nx-console-page[data-height] .nx-con-main{height:{$conHeight}px}\n";
        }

        $blur = max(0, min(40, (int) ($s['glass_blur'] ?? 16)));
        $alpha = max(10, min(90, (int) ($s['glass_opacity'] ?? 45)));
        $root .= "--nx-glass-blur:{$blur}px;--nx-glass-alpha:{$alpha}%;";

        // Background: colour glows and wallpaper (Theme Editor → Background).
        $strength = max(10, min(250, (int) ($s['bg_glow_strength'] ?? 100))) / 100;
        $themeGlow = ($s['bg_glow_theme'] ?? '1') !== '0';
        $glowColors = $themeGlow
            ? ['var(--primary)', 'var(--accent,var(--primary))', '#a855f7']
            : [$c('bg_glow_color1'), $c('bg_glow_color2'), $c('bg_glow_color3')];
        foreach ([26, 18, 9] as $i => $base) {
            $pct = round(min(95, $base * $strength), 1);
            $root .= '--nx-glow-' . ($i + 1) . ':color-mix(in oklab,' . $glowColors[$i] . ' ' . $pct . '%,transparent);';
        }
        $image = (string) ($s['bg_image'] ?? '');
        if ($image !== '' && preg_match('#^/[A-Za-z0-9/_.\-]+$#', $image) && ! str_contains($image, '..')) {
            $size = $s['bg_image_size'] ?? 'cover';
            $pos = in_array($s['bg_image_position'] ?? 'center', ['center', 'top', 'bottom', 'left', 'right'], true) ? $s['bg_image_position'] : 'center';
            $root .= "--nx-wall:url('{$image}');"
                . '--nx-wall-dim:' . max(0, min(95, (int) ($s['bg_image_dim'] ?? 70))) . '%;'
                . '--nx-wall-blur:' . max(0, min(30, (int) ($s['bg_image_blur'] ?? 0))) . 'px;'
                . '--nx-wall-size:' . ($size === 'contain' ? 'contain' : ($size === 'tile' ? 'auto' : 'cover')) . ';'
                . '--nx-wall-repeat:' . ($size === 'tile' ? 'repeat' : 'no-repeat') . ';'
                . '--nx-wall-pos:' . $pos . ';'
                . '--nx-wall-attach:' . (($s['bg_image_fixed'] ?? '1') === '0' ? 'absolute' : 'fixed') . ';';
        }

        // Background pattern (Theme Editor → Background → Pattern), drawn by html[data-nx-pattern] #app::before.
        $pattern = (string) ($s['bg_pattern'] ?? 'none');
        if (isset(self::PATTERNS[$pattern])) {
            [$pw, $ph, $svg] = self::PATTERNS[$pattern];
            $scale = max(50, min(300, (int) ($s['bg_pattern_size'] ?? 100))) / 100;
            $uri = 'data:image/svg+xml,' . rawurlencode("<svg xmlns='http://www.w3.org/2000/svg' width='{$pw}' height='{$ph}' viewBox='0 0 {$pw} {$ph}'>{$svg}</svg>");
            $tone = match ($s['bg_pattern_color'] ?? 'primary') {
                'accent' => 'var(--accent,var(--primary))',
                'foreground' => 'var(--foreground)',
                default => 'var(--primary)',
            };
            $root .= '--nx-pat:url("' . $uri . '");--nx-pat-w:' . round($pw * $scale, 2) . 'px;--nx-pat-h:' . round($ph * $scale, 2) . 'px;'
                . '--nx-pat-op:' . (max(2, min(40, (int) ($s['bg_pattern_opacity'] ?? 6))) / 100) . ';--nx-pat-color:' . $tone . ';'
                . '--nx-pat-fade:' . (($s['bg_pattern_fade'] ?? '1') === '1' ? 'radial-gradient(130% 95% at 50% 0%,#000 25%,transparent 88%)' : 'linear-gradient(#000,#000)') . ';';
        }

        // Server card status colours (Theme Editor → Layout → Server Status Colour).
        $root .= '--nx-st-run:' . $c('card_status_running') . ';--nx-st-busy:' . $c('card_status_busy') . ';--nx-st-off:' . $c('card_status_off') . ';--nx-st-sus:' . $c('card_status_suspended') . ';';

        if (($s['chart_custom_colors'] ?? '0') === '1') {
            foreach (['cpu' => 'chart_color_cpu', 'mem' => 'chart_color_memory', 'disk' => 'chart_color_disk', 'rx' => 'chart_color_rx', 'tx' => 'chart_color_tx'] as $var => $key) {
                $root .= "--nx-chart-{$var}:" . $c($key) . ';';
            }
        }

        $extra = self::sidebarActive($s, $c) . self::sidebarLook($s);

        $primary = $c('color_primary');
        $accent = $c('color_accent');
        // Text on solid primary / accent surfaces (buttons): dark on a white or very light colour.
        $onPrimary = self::readable($primary);
        $onAccent = self::readable($accent);
        // Light mode: a white (or very light) primary would disappear on light surfaces, so use a dark one there.
        $primaryLight = self::luminance($primary) > 0.75 ? '#18181b' : $primary;
        $onPrimaryLight = self::readable($primaryLight);
        $dark = implode(';', [
            '--background:' . $c('color_background'),
            '--foreground:' . $c('color_foreground'),
            '--card:' . $c('color_card'),
            '--card-foreground:' . $c('color_foreground'),
            '--popover:' . $c('color_popover'),
            '--popover-foreground:' . $c('color_foreground'),
            '--primary:' . $primary,
            '--primary-foreground:' . $onPrimary,
            '--secondary:' . $c('color_popover'),
            '--secondary-foreground:' . $c('color_foreground'),
            '--muted:' . $c('color_card'),
            '--muted-foreground:' . $c('color_muted'),
            '--accent:' . $c('color_accent'),
            '--accent-foreground:' . $onAccent,
            '--border:' . $c('color_border'),
            '--input:' . $c('color_border'),
            '--ring:' . $primary,
            '--sidebar:' . $c('color_card'),
            '--sidebar-foreground:' . $c('color_foreground'),
            '--sidebar-primary:' . $primary,
            '--sidebar-primary-foreground:' . $onPrimary,
            '--sidebar-accent:' . $c('color_popover'),
            '--sidebar-accent-foreground:' . $c('color_foreground'),
            '--sidebar-border:' . $c('color_border'),
            '--terminal-background:' . $c('color_background'),
            '--theme-color:' . $c('color_background'),
            '--chart-3:' . $primary,
            // File editor (CodeMirror reads these): Nexora palette on the theme surfaces.
            '--editor-background:color-mix(in oklab,' . $c('color_background') . ' 70%,' . $c('color_card') . ')',
            '--editor-foreground:' . $c('color_foreground'),
            '--editor-caret:' . $primary,
            '--editor-selection:color-mix(in oklab,' . $primary . ' 30%,transparent)',
            '--editor-border:' . $c('color_border'),
            '--editor-active-line:color-mix(in oklab,' . $c('color_foreground') . ' 5%,transparent)',
            '--editor-tooltip:' . $c('color_popover'),
            '--editor-tooltip-border:' . $c('color_border'),
            '--editor-search-match:color-mix(in oklab,#f59e0b 30%,transparent)',
            '--editor-search-match-selected:color-mix(in oklab,#f59e0b 55%,transparent)',
            '--editor-syntax-keyword:#c792ea',
            '--editor-syntax-name:#f07178',
            '--editor-syntax-function:#82aaff',
            '--editor-syntax-constant:#f78c6c',
            '--editor-syntax-definition:#89ddff',
            '--editor-syntax-type:#ffcb6b',
            '--editor-syntax-operator:#89ddff',
            '--editor-syntax-string:#c3e88d',
        ]);

        $l = static function (string $key) use ($s, $d): string {
            $v = $s[$key] ?? '';

            return preg_match('/^#[0-9a-fA-F]{6}$/', $v) ? $v : $d[$key];
        };
        $light = implode(';', [
            'color-scheme:light',
            '--background:' . $l('light_background'),
            '--foreground:' . $l('light_foreground'),
            '--card:' . $l('light_card'),
            '--card-foreground:' . $l('light_foreground'),
            '--popover:' . $l('light_popover'),
            '--popover-foreground:' . $l('light_foreground'),
            '--primary:' . $primaryLight,
            '--primary-foreground:' . $onPrimaryLight,
            '--secondary:' . $l('light_popover'),
            '--secondary-foreground:' . $l('light_foreground'),
            '--muted:' . $l('light_popover'),
            '--muted-foreground:' . $l('light_muted'),
            '--accent:' . $c('color_accent'),
            '--accent-foreground:' . $onAccent,
            '--border:' . $l('light_border'),
            '--input:' . $l('light_border'),
            '--ring:' . $primaryLight,
            '--sidebar:' . $l('light_card'),
            '--sidebar-foreground:' . $l('light_foreground'),
            '--sidebar-primary:' . $primaryLight,
            '--sidebar-primary-foreground:' . $onPrimaryLight,
            '--sidebar-accent:' . $l('light_popover'),
            '--sidebar-accent-foreground:' . $l('light_foreground'),
            '--sidebar-border:' . $l('light_border'),
            '--theme-color:' . $l('light_background'),
            '--chart-3:' . $primaryLight,
            '--editor-background:' . $l('light_card'),
            '--editor-foreground:' . $l('light_foreground'),
            '--editor-caret:' . $primaryLight,
            '--editor-selection:color-mix(in oklab,' . $primary . ' 20%,transparent)',
            '--editor-border:' . $l('light_border'),
            '--editor-active-line:color-mix(in oklab,' . $primary . ' 6%,transparent)',
            '--editor-tooltip:' . $l('light_card'),
            '--editor-tooltip-border:' . $l('light_border'),
            '--editor-selected-foreground:' . $l('light_foreground'),
            '--editor-syntax-keyword:#8839ef',
            '--editor-syntax-name:#d20f39',
            '--editor-syntax-function:#1e66f5',
            '--editor-syntax-constant:#fe640b',
            '--editor-syntax-definition:#04a5e5',
            '--editor-syntax-type:#df8e1d',
            '--editor-syntax-operator:#179299',
            '--editor-syntax-string:#40a02b',
        ]);

        // Light mode wins over .dark (higher specificity), so it works on every page of the panel.
        $css = $fontFace . ":root{{$root}}\n.dark{{$dark}}\nhtml[data-nx-mode=light],html[data-nx-mode=light].dark{{$light}}\n";
        $css .= $extra . $extraFonts;

        $css .= self::power($s);
        $css .= self::consolePower($s);
        $css .= self::brand($s);
        $css .= self::admin($s);

        // 1.8.38: Theme Editor -> Animations (panel and website), before the custom CSS so that can still override it.
        $css .= NexoraMotion::css($s);

        $custom = (string) ($s['custom_css'] ?? '');
        if ($custom !== '') {
            // The CSS is printed inside a <style> element, so make sure it cannot close it.
            // Removing "</style" once was not enough ("</</stylestyle>" turned back into "</style>"): every "<" is
            // written as the CSS escape \3c instead, which is the same character for CSS and can never end the element.
            $css .= str_replace('<', '\\3c ', $custom) . "\n";
        }

        // 1.66.1: the CSS goes inside <style>; a "</style" in any value (custom CSS, a font name...) can never close it.
        return str_ireplace('</style', '<\\/style', $css);
    }
}
