<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:1e47079598
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

/**
 * 1.8.38 Theme Editor -> Animations.
 *
 * Turns the animation settings into CSS (added to NexoraCss::build, so the editor preview updates live) and into
 * a small config for public/nexora/motion.js (ripple / bounce on click, 3D tilt, custom rules on click or scroll,
 * background effects like snow). Works on the panel and on the All-in-One Website.
 *
 * Every element setting has "default": the theme's own look, no CSS is added for it. A panel that never opens
 * this section looks exactly like before.
 */
final class NexoraMotion
{
    /** Entrance animations (when an element appears). */
    public const array ENTER = [
        'default' => 'Theme default', 'fade' => 'Fade in', 'rise' => 'Rise up', 'drop' => 'Drop down', 'zoom' => 'Zoom in',
        'pop' => 'Pop', 'left' => 'Slide from left', 'right' => 'Slide from right', 'blur' => 'Blur in', 'flip' => 'Flip in',
        'bounce' => 'Bounce in', 'swing' => 'Swing in', 'none' => 'No animation',
    ];

    /** Hover effects of buttons. */
    public const array BTN_HOVER = [
        'default' => 'Theme default', 'lift' => 'Lift', 'grow' => 'Grow', 'shrink' => 'Shrink', 'shine' => 'Shine sweep',
        'tint' => 'Brighten', 'nudge' => 'Icon nudge', 'wobble' => 'Wobble', 'jello' => 'Jelly', 'pulse' => 'Pulse', 'float' => 'Float',
    ];

    /** Hover effects of cards and boxes. */
    public const array CARD_HOVER = [
        'default' => 'Theme default', 'lift' => 'Lift', 'grow' => 'Grow', 'tilt' => '3D tilt (follows the mouse)', 'border' => 'Accent border',
        'tint' => 'Accent tint', 'float' => 'Float', 'none' => 'No hover effect',
    ];

    /** What happens when a button is pressed. */
    public const array PRESS = [
        'default' => 'Theme default', 'press' => 'Press in', 'ripple' => 'Ripple', 'bounce' => 'Bounce', 'jelly' => 'Jelly',
    ];

    /** A calm effect on primary buttons, all the time. */
    public const array IDLE = [
        'none' => 'None', 'shimmer' => 'Shimmer', 'breathe' => 'Breathe', 'float' => 'Float', 'gradient' => 'Moving gradient', 'attention' => 'Attention (every few seconds)',
    ];

    public const array ICON = [
        'default' => 'Theme default', 'bounce' => 'Bounce', 'spin' => 'Spin', 'wiggle' => 'Wiggle', 'pop' => 'Pop', 'slide' => 'Slide right',
    ];

    public const array NAV_HOVER = [
        'default' => 'Theme default', 'slide' => 'Slide right', 'bar' => 'Accent bar', 'tint' => 'Accent tint', 'grow' => 'Grow', 'underline' => 'Underline',
    ];

    public const array INPUT_FOCUS = [
        'default' => 'Theme default', 'ring' => 'Snap ring', 'lift' => 'Lift', 'underline' => 'Accent underline', 'grow' => 'Grow',
    ];

    public const array FX = [
        'none' => 'None', 'snow' => 'Snow', 'embers' => 'Embers', 'stars' => 'Twinkling stars', 'bubbles' => 'Bubbles', 'confetti' => 'Confetti', 'leaves' => 'Autumn leaves',
    ];

    /** Animations for the custom rules (and the keyframes this class prints). */
    public const array RULE_ANIMS = [
        'fade' => 'Fade in', 'rise' => 'Rise up', 'drop' => 'Drop down', 'zoom' => 'Zoom in', 'pop' => 'Pop', 'left' => 'Slide from left',
        'right' => 'Slide from right', 'blur' => 'Blur in', 'flip' => 'Flip in', 'bounce' => 'Bounce in', 'swing' => 'Swing in',
        'pulse' => 'Pulse', 'breathe' => 'Breathe', 'float' => 'Float', 'bob' => 'Bob', 'shake' => 'Shake', 'wobble' => 'Wobble',
        'tada' => 'Tada', 'jello' => 'Jelly', 'rubber' => 'Rubber band', 'heartbeat' => 'Heartbeat', 'spin' => 'Spin', 'flash' => 'Flash',
        'glitch' => 'Glitch',
    ];

    public const array TRIGGERS = ['load' => 'When it appears', 'scroll' => 'When scrolled into view', 'hover' => 'On hover', 'click' => 'On click', 'loop' => 'Always (loop)'];

    /** Easing curves. */
    private const array EASING = [
        'smooth' => 'cubic-bezier(.2,.8,.2,1)',
        'snappy' => 'cubic-bezier(.25,1,.3,1)',
        'bounce' => 'cubic-bezier(.34,1.56,.64,1)',
        'gentle' => 'cubic-bezier(.45,0,.25,1)',
        'linear' => 'linear',
    ];

    /* ------------------------------------------------------------------ targets */

    /** @return array<string, array{panel: string, site: string}> */
    private static function targets(): array
    {
        return [
            'btn' => [
                'panel' => ".nx-btn,#app button[class*='bg-primary'],#app a[class*='bg-primary'],.nx-auth button[type='submit'],.nx-auth .nx-auth-btn",
                'site' => '.eh-btn:not(.is-disabled)',
            ],
            'btnPrimary' => [
                'panel' => ".nx-btn-primary,#app button[class*='bg-primary'],#app a[class*='bg-primary'],.nx-auth button[type='submit']",
                'site' => '.eh-btn-primary',
            ],
            'card' => [
                'panel' => '.nx-box,.nx-stat,.nx-plg-card,.nx-acc-card,.nx-db-card,.nx-act-card,.nx-px-vcard,.nx-fr-catcard,.nx-role-card,.nx-lic-card',
                'site' => '.eh-feature,.eh-plan,.eh-game,.eh-review,.eh-post,.eh-loc,.eh-step,.eh-hw,.eh-sup,.eh-kb-cat,.eh-kb-item,.eh-tb',
            ],
            'server' => ['panel' => '.nx-card', 'site' => ''],
            'nav' => ['panel' => '.nx-sb-link', 'site' => '.eh-links a'],
            'page' => ['panel' => '[data-nexora-content]>*', 'site' => ''],
            'modal' => ['panel' => '.nx-modal', 'site' => ''],
            'toast' => ['panel' => '.nx-toast', 'site' => ''],
            'menu' => ['panel' => '.nx-menu,.nx-tb-menu', 'site' => ''],
            'input' => [
                'panel' => "#app input:not([type='checkbox']):not([type='radio']):not([type='range']):not([type='color']),#app select,#app textarea,.nx-auth input",
                'site' => '.eh-input',
            ],
            'rows' => ['panel' => '#app table tbody tr', 'site' => ''],
            'hero' => ['panel' => '', 'site' => '.eh-hero-text>*,.eh-gs-slide.is-on .eh-gs-text>*'],
            'icon' => ['panel' => '.nx-sb-link :is(svg,i,.nx-fa),.nx-btn :is(svg,i,.nx-fa)', 'site' => '.eh-btn i,.eh-feature-ico i,.eh-links a i'],
        ];
    }

    /** Selector of a target for the chosen place (panel, website or both). */
    private static function sel(string $target, string $where): string
    {
        $t = self::targets()[$target] ?? ['panel' => '', 'site' => ''];
        $parts = [];
        if ($where !== 'site' && $t['panel'] !== '') {
            $parts[] = $t['panel'];
        }
        if ($where !== 'panel' && $t['site'] !== '') {
            $parts[] = $t['site'];
        }

        return implode(',', $parts);
    }

    /** Adds a suffix (":hover", "::after") to every part of a selector list. */
    private static function each(string $list, string $suffix, string $prefix = ''): string
    {
        if ($list === '') {
            return '';
        }
        $out = [];
        foreach (self::split($list) as $part) {
            $out[] = $prefix . $part . $suffix;
        }

        return implode(',', $out);
    }

    /** Splits a selector list on top level commas (not the ones inside :is(...) or [..]). */
    private static function split(string $list): array
    {
        $parts = [];
        $depth = 0;
        $cur = '';
        $len = strlen($list);
        for ($i = 0; $i < $len; $i++) {
            $ch = $list[$i];
            if ($ch === '(' || $ch === '[') {
                $depth++;
            } elseif ($ch === ')' || $ch === ']') {
                $depth = max(0, $depth - 1);
            }
            if ($ch === ',' && $depth === 0) {
                $parts[] = trim($cur);
                $cur = '';
                continue;
            }
            $cur .= $ch;
        }
        if (trim($cur) !== '') {
            $parts[] = trim($cur);
        }

        return array_values(array_filter($parts, fn (string $p): bool => $p !== ''));
    }

    /* ------------------------------------------------------------------ helpers */

    private static function pick(array $s, string $key, array $allowed, string $fallback): string
    {
        $v = (string) ($s[$key] ?? $fallback);

        return array_key_exists($v, $allowed) ? $v : $fallback;
    }

    public static function enabled(array $s): bool
    {
        return ($s['anim_enabled'] ?? '1') === '1';
    }

    private static function where(array $s): string
    {
        return in_array($s['anim_where'] ?? 'both', ['both', 'panel', 'site'], true) ? (string) ($s['anim_where'] ?? 'both') : 'both';
    }

    /** Base duration in ms, scaled by the speed setting (200% = twice as fast). */
    private static function ms(array $s, int $base): int
    {
        $speed = max(40, min(250, (int) ($s['anim_speed'] ?? 100)));

        return (int) round($base * 100 / $speed);
    }

    /* ------------------------------------------------------------------ keyframes */

    private static function keyframes(): string
    {
        return '@keyframes nxa-fade{from{opacity:0}}'
            . '@keyframes nxa-rise{from{opacity:0;transform:translateY(16px)}}'
            . '@keyframes nxa-drop{from{opacity:0;transform:translateY(-16px)}}'
            . '@keyframes nxa-zoom{from{opacity:0;transform:scale(.93)}}'
            . '@keyframes nxa-pop{0%{opacity:0;transform:scale(.82)}60%{opacity:1;transform:scale(1.035)}100%{transform:none}}'
            . '@keyframes nxa-left{from{opacity:0;transform:translateX(-22px)}}'
            . '@keyframes nxa-right{from{opacity:0;transform:translateX(22px)}}'
            . '@keyframes nxa-blur{from{opacity:0;filter:blur(10px)}}'
            . '@keyframes nxa-flip{from{opacity:0;transform:perspective(800px) rotateX(-22deg) translateY(10px)}}'
            . '@keyframes nxa-bounce{0%{opacity:0;transform:translateY(26px)}55%{opacity:1;transform:translateY(-7px)}75%{transform:translateY(3px)}100%{transform:none}}'
            . '@keyframes nxa-swing{0%{opacity:0;transform:rotate(-5deg) translateY(10px);transform-origin:top left}100%{transform-origin:top left}}'
            . '@keyframes nxa-pulse{50%{transform:scale(1.045)}}'
            . '@keyframes nxa-breathe{50%{transform:scale(1.025)}}'
            . '@keyframes nxa-float{50%{transform:translateY(-5px)}}'
            . '@keyframes nxa-bob{50%{transform:translateY(-2px)}}'
            . '@keyframes nxa-shake{10%,90%{transform:translateX(-1px)}20%,80%{transform:translateX(2px)}30%,50%,70%{transform:translateX(-4px)}40%,60%{transform:translateX(4px)}}'
            . '@keyframes nxa-wobble{15%{transform:translateX(-6px) rotate(-3deg)}30%{transform:translateX(5px) rotate(2deg)}45%{transform:translateX(-3px) rotate(-1.5deg)}60%{transform:translateX(2px) rotate(1deg)}75%{transform:translateX(-1px) rotate(-.5deg)}}'
            . '@keyframes nxa-tada{10%,20%{transform:scale(.95) rotate(-3deg)}30%,50%,70%,90%{transform:scale(1.06) rotate(3deg)}40%,60%,80%{transform:scale(1.06) rotate(-3deg)}100%{transform:none}}'
            . '@keyframes nxa-jello{30%{transform:scale(1.12,.88)}40%{transform:scale(.9,1.1)}50%{transform:scale(1.06,.94)}65%{transform:scale(.98,1.02)}75%{transform:scale(1.01,.99)}100%{transform:none}}'
            . '@keyframes nxa-rubber{30%{transform:scale(1.2,.8)}40%{transform:scale(.8,1.2)}50%{transform:scale(1.1,.9)}65%{transform:scale(.95,1.05)}75%{transform:scale(1.04,.96)}100%{transform:none}}'
            . '@keyframes nxa-heartbeat{14%,42%{transform:scale(1.09)}28%,70%{transform:none}}'
            . '@keyframes nxa-spin{to{transform:rotate(360deg)}}'
            . '@keyframes nxa-flash{25%,75%{opacity:.3}}'
            . '@keyframes nxa-glitch{0%,100%{transform:none}20%{transform:translate(-2px,1px) skewX(-6deg)}40%{transform:translate(2px,-1px) skewX(4deg)}60%{transform:translate(-1px,0) skewX(-2deg)}80%{transform:translate(1px,1px)}}'
            . '@keyframes nxa-wiggle{25%{transform:rotate(-12deg)}75%{transform:rotate(12deg)}}'
            . '@keyframes nxa-iconpop{50%{transform:scale(1.3)}}'
            . '@keyframes nxa-iconbounce{40%{transform:translateY(-4px)}70%{transform:translateY(1px)}}'
            . '@keyframes nxa-press{40%{transform:scale(.92)}70%{transform:scale(1.04)}100%{transform:none}}'
            . '@keyframes nxa-ripple{to{transform:translate(-50%,-50%) scale(1);opacity:0}}'
            . '@keyframes nxa-shine{from{background-position:150% 0}to{background-position:-60% 0}}'
            . '@keyframes nxa-gradient{0%,100%{background-position:0% 50%}50%{background-position:100% 50%}}'
            . '@keyframes nxa-attention{0%,82%,100%{transform:none}85%{transform:scale(1.06) rotate(-2deg)}88%{transform:scale(1.06) rotate(2deg)}91%{transform:scale(1.06) rotate(-2deg)}94%{transform:scale(1.06) rotate(1deg)}}'
            . "\n";
    }

    /* ------------------------------------------------------------------ the CSS */

    public static function css(array $s): string
    {
        if (($s['anim_still'] ?? '0') === '1') {
            // Still mode: no motion at all, everywhere (slow computers, people who get dizzy).
            return "/*nxa*/*,*::before,*::after{animation-duration:.001ms!important;animation-iteration-count:1!important;transition-duration:.001ms!important;scroll-behavior:auto!important}/*nxa-end*/\n";
        }
        if (! self::enabled($s)) {
            return '';
        }

        $where = self::where($s);
        $ease = self::EASING[$s['anim_easing'] ?? 'smooth'] ?? self::EASING['smooth'];
        $t = self::ms($s, 420);
        $th = self::ms($s, 220);
        $stagger = max(0, min(200, (int) ($s['anim_stagger'] ?? 45)));
        $rules = '';
        $hasAny = false;

        // ---- entrance animations
        $enterList = [
            ['card', 'anim_card_enter', false, true],
            ['server', 'anim_server_enter', false, true],
            ['page', 'anim_page', false, false],
            ['modal', 'anim_modal', true, false],
            ['toast', 'anim_toast', true, false],
            ['menu', 'anim_menu', true, false],
            ['rows', 'anim_rows', false, true],
            ['hero', 'anim_site_hero', false, true],
        ];
        foreach ($enterList as [$target, $key, $important, $staggered]) {
            $v = self::pick($s, $key, self::ENTER, 'default');
            if ($v === 'default') {
                continue;
            }
            $sel = self::sel($target, $where);
            if ($sel === '') {
                continue;
            }
            $hasAny = true;
            $imp = $important ? '!important' : '';
            $wrapped = self::each($sel, '', 'html body ');
            if ($v === 'none') {
                $rules .= $wrapped . "{animation:none{$imp}}\n";
                continue;
            }
            $dur = $target === 'toast' || $target === 'menu' ? self::ms($s, 260) : ($target === 'page' ? self::ms($s, 380) : $t);
            $rules .= $wrapped . "{animation:nxa-{$v} {$dur}ms {$ease} backwards{$imp}}\n";
            if ($staggered && $stagger > 0 && ($s['anim_stagger_on'] ?? '1') !== '0') {
                for ($n = 2; $n <= 12; $n++) {
                    $rules .= self::each($sel, ":nth-child({$n})", 'html body ') . '{animation-delay:' . (($n - 1) * $stagger) . "ms}\n";
                }
            }
        }

        // ---- buttons
        $btn = self::sel('btn', $where);
        $btnHover = self::pick($s, 'anim_btn_hover', self::BTN_HOVER, 'default');
        $press = self::pick($s, 'anim_btn_press', self::PRESS, 'default');
        if ($btn !== '' && ($btnHover !== 'default' || $press !== 'default')) {
            $hasAny = true;
            $rules .= self::each($btn, '', 'html body ') . "{transition:transform {$th}ms {$ease},box-shadow {$th}ms {$ease},filter {$th}ms {$ease},background-color .15s,border-color .15s,color .15s,background-position .6s ease}\n";
            $hover = self::each($btn, ':hover:not(:disabled)', 'html body ');
            $rules .= match ($btnHover) {
                'lift' => $hover . "{transform:translateY(-2px);box-shadow:0 10px 22px -14px rgb(0 0 0 / .6)}\n",
                'grow' => $hover . "{transform:scale(1.04)}\n",
                'shrink' => $hover . "{transform:scale(.96)}\n",
                'tint' => $hover . "{filter:brightness(1.12) saturate(1.05)}\n",
                'shine' => self::each($btn, '', 'html body ') . '{background-image:linear-gradient(110deg,transparent 35%,rgb(255 255 255 / .22) 50%,transparent 65%);background-size:250% 100%;background-repeat:no-repeat;background-position:150% 0}' . "\n"
                    . $hover . "{background-position:-60% 0}\n",
                'nudge' => self::each($btn, ' :is(svg,i,.nx-fa)', 'html body ') . "{transition:transform {$th}ms {$ease}}\n" . self::each($btn, ':hover :is(svg,i,.nx-fa):last-child', 'html body ') . "{transform:translateX(3px)}\n",
                'wobble' => $hover . '{animation:nxa-wobble ' . self::ms($s, 700) . "ms ease}\n",
                'jello' => $hover . '{animation:nxa-jello ' . self::ms($s, 700) . "ms ease}\n",
                'pulse' => $hover . '{animation:nxa-pulse ' . self::ms($s, 900) . "ms ease-in-out infinite}\n",
                'float' => $hover . '{animation:nxa-float ' . self::ms($s, 1400) . "ms ease-in-out infinite}\n",
                default => '',
            };
            if ($press === 'press') {
                $rules .= self::each($btn, ':active:not(:disabled)', 'html body ') . "{transform:scale(.95)!important;transition-duration:60ms}\n";
            }
        }
        // JS driven press effects (motion.js adds the class / the ripple element).
        $rules .= '.nxa-ripple-host{position:relative;overflow:hidden;isolation:isolate}'
            . '.nxa-ripple{position:absolute;border-radius:50%;pointer-events:none;background:currentColor;opacity:.28;transform:translate(-50%,-50%) scale(0);animation:nxa-ripple ' . self::ms($s, 600) . 'ms ease-out forwards;z-index:0}'
            . 'html body .nxa-press-bounce{animation:nxa-press ' . self::ms($s, 380) . 'ms ' . self::EASING['bounce'] . '!important}'
            . 'html body .nxa-press-jelly{animation:nxa-jello ' . self::ms($s, 560) . "ms ease!important}\n";

        // Idle effect of primary buttons.
        $idle = self::pick($s, 'anim_btn_idle', self::IDLE, 'none');
        $prim = self::sel('btnPrimary', $where);
        if ($idle !== 'none' && $prim !== '') {
            $hasAny = true;
            $p = self::each($prim, '', 'html body ');
            $rules .= match ($idle) {
                'shimmer' => $p . '{background-image:linear-gradient(110deg,transparent 40%,rgb(255 255 255 / .25) 50%,transparent 60%);background-size:250% 100%;background-repeat:no-repeat;animation:nxa-shine ' . self::ms($s, 2800) . "ms ease-in-out infinite}\n",
                'breathe' => $p . '{animation:nxa-breathe ' . self::ms($s, 3200) . "ms ease-in-out infinite}\n",
                'float' => $p . '{animation:nxa-float ' . self::ms($s, 2600) . "ms ease-in-out infinite}\n",
                'gradient' => $p . '{background-image:linear-gradient(110deg,var(--primary),var(--accent,var(--primary)),var(--primary));background-size:220% 220%;animation:nxa-gradient ' . self::ms($s, 5000) . "ms ease infinite}\n",
                'attention' => $p . '{animation:nxa-attention ' . self::ms($s, 6000) . "ms ease-in-out infinite}\n",
                default => '',
            };
        }

        // ---- cards and server cards (hover)
        foreach ([['card', 'anim_card_hover', 3], ['server', 'anim_server_hover', 3]] as [$target, $key, $lift]) {
            $v = self::pick($s, $key, self::CARD_HOVER, 'default');
            $sel = self::sel($target, $where);
            if ($v === 'default' || $sel === '') {
                continue;
            }
            $hasAny = true;
            $base = self::each($sel, '', 'html body ');
            // Not while something inside has the focus (an open menu of a server card): a moved card would
            // trap that menu in its own layer.
            $hover = self::each($sel, ':hover:not(:focus-within)', 'html body ');
            if ($v === 'none') {
                $rules .= self::each($sel, ':hover', 'html body ') . "{transform:none!important;box-shadow:none}\n";
                continue;
            }
            $rules .= $base . "{transition:transform {$th}ms {$ease},box-shadow {$th}ms {$ease},border-color .2s,background-color .2s}\n";
            $rules .= match ($v) {
                'lift' => $hover . "{transform:translateY(-{$lift}px);box-shadow:0 18px 34px -22px rgb(0 0 0 / .65)}\n",
                'grow' => $hover . "{transform:scale(1.018)}\n",
                'tilt' => $hover . "{transform:perspective(900px) rotateX(var(--nxa-rx,0deg)) rotateY(var(--nxa-ry,0deg)) translateY(-2px)}\n",
                'border' => $hover . "{border-color:color-mix(in oklab,var(--primary) 60%,var(--border))!important}\n",
                'tint' => $hover . "{box-shadow:inset 0 0 0 999px color-mix(in oklab,var(--primary) 7%,transparent)}\n",
                'float' => $hover . '{animation:nxa-float ' . self::ms($s, 1600) . "ms ease-in-out infinite}\n",
                default => '',
            };
        }

        // ---- navigation links
        $nav = self::pick($s, 'anim_nav_hover', self::NAV_HOVER, 'default');
        $navSel = self::sel('nav', $where);
        if ($nav !== 'default' && $navSel !== '') {
            $hasAny = true;
            $base = self::each($navSel, '', 'html body ');
            $hover = self::each($navSel, ':hover', 'html body ');
            $rules .= $base . "{transition:transform {$th}ms {$ease},box-shadow {$th}ms {$ease},background-color .15s,background-size {$th}ms {$ease},color .15s}\n";
            $rules .= match ($nav) {
                'slide' => $hover . "{transform:translateX(4px)}\n",
                'bar' => $hover . "{box-shadow:inset 3px 0 0 var(--primary)}\n",
                'tint' => $hover . "{background-color:color-mix(in oklab,var(--primary) 12%,transparent)}\n",
                'grow' => $hover . "{transform:scale(1.03)}\n",
                'underline' => $base . '{background-image:linear-gradient(var(--primary),var(--primary));background-repeat:no-repeat;background-position:0 100%;background-size:0 2px}' . "\n" . $hover . "{background-size:100% 2px}\n",
                default => '',
            };
        }

        // ---- icons in links and buttons
        $icon = self::pick($s, 'anim_icons', self::ICON, 'default');
        $iconSel = self::sel('icon', $where);
        if ($icon !== 'default' && $iconSel !== '') {
            $hasAny = true;
            // The animation starts when the link / button around the icon is hovered.
            $hostHover = [];
            foreach (self::split($iconSel) as $part) {
                if (preg_match('/^(.+?)\s+(:is\(.+\)|[a-z.][^\s]*)$/', $part, $m)) {
                    $hostHover[] = 'html body ' . $m[1] . ':hover ' . $m[2];
                }
            }
            $hh = implode(',', $hostHover);
            if ($hh !== '') {
                $rules .= match ($icon) {
                    'bounce' => $hh . '{animation:nxa-iconbounce ' . self::ms($s, 500) . "ms ease}\n",
                    'spin' => $hh . '{animation:nxa-spin ' . self::ms($s, 600) . "ms {$ease}}\n",
                    'wiggle' => $hh . '{animation:nxa-wiggle ' . self::ms($s, 400) . "ms ease 2}\n",
                    'pop' => $hh . '{animation:nxa-iconpop ' . self::ms($s, 320) . "ms ease}\n",
                    'slide' => self::each($iconSel, '', 'html body ') . "{transition:transform {$th}ms {$ease}}\n" . $hh . "{transform:translateX(3px)}\n",
                    default => '',
                };
            }
        }

        // ---- inputs
        $focus = self::pick($s, 'anim_input_focus', self::INPUT_FOCUS, 'default');
        $inSel = self::sel('input', $where);
        if ($focus !== 'default' && $inSel !== '') {
            $hasAny = true;
            $base = self::each($inSel, '', 'html body ');
            $f = self::each($inSel, ':focus', 'html body ');
            $rules .= $base . "{transition:transform {$th}ms {$ease},box-shadow {$th}ms {$ease},outline-offset {$th}ms {$ease},border-color .15s}\n";
            $rules .= match ($focus) {
                'ring' => $base . '{outline:2px solid transparent;outline-offset:6px}' . "\n" . $f . "{outline-color:color-mix(in oklab,var(--primary) 55%,transparent)!important;outline-offset:1px}\n",
                'lift' => $f . "{transform:translateY(-1px);box-shadow:0 8px 18px -12px rgb(0 0 0 / .6)}\n",
                'underline' => $f . "{box-shadow:inset 0 -2px 0 var(--primary)!important}\n",
                'grow' => $f . "{transform:scale(1.012)}\n",
                default => '',
            };
        }

        // ---- custom rules
        $custom = self::rules((string) ($s['anim_rules'] ?? '[]'));
        foreach ($custom as $i => $r) {
            $hasAny = true;
            $anim = 'nxa-' . $r['anim'];
            $loop = in_array($r['anim'], ['pulse', 'breathe', 'float', 'bob', 'spin', 'flash', 'heartbeat'], true);
            $count = $r['trigger'] === 'loop' ? 'infinite' : ($r['repeat'] === 0 ? 'infinite' : (string) $r['repeat']);
            $fill = $r['trigger'] === 'loop' || $loop ? 'none' : 'backwards';
            $tf = in_array($r['anim'], ['pulse', 'breathe', 'float', 'bob', 'flash', 'heartbeat'], true) ? 'ease-in-out' : ($r['anim'] === 'spin' ? 'linear' : $ease);
            $decl = "animation:{$anim} {$r['duration']}ms {$tf} {$r['delay']}ms {$count} {$fill}";
            $sel = $r['selector'];
            $rules .= match ($r['trigger']) {
                'hover' => self::each($sel, ':hover') . "{{$decl}}\n",
                'click' => self::each($sel, '.nxa-clicked') . "{{$decl}}\n",
                'scroll' => self::each($sel, ':not(.nxa-seen)', 'html.nxa-js ') . "{opacity:0}\n" . self::each($sel, '.nxa-seen', 'html.nxa-js ') . "{{$decl}}\n",
                default => self::each($sel, '') . "{{$decl}}\n",
            };
        }

        // ---- background effects
        if (self::pick($s, 'anim_fx', self::FX, 'none') !== 'none') {
            $rules .= '.nxa-fx{position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:2147483000}' . "\n";
            $hasAny = true;
        }

        if (! $hasAny) {
            return '';
        }

        $css = self::keyframes() . $rules;
        if (($s['anim_reduced'] ?? '1') === '1') {
            $css = '@media (prefers-reduced-motion:no-preference){' . "\n" . $css . "}\n";
        }

        // Markers: the Animation Studio in the Theme Editor takes this part for its own stage.
        return "/*nxa*/\n" . $css . "/*nxa-end*/\n";
    }

    /* ------------------------------------------------------------------ custom rules */

    /**
     * The custom rules, cleaned: a CSS selector (no braces, no ";", no "<", no comments), an animation of the
     * list, a trigger and the times.
     *
     * @return list<array{on: bool, label: string, selector: string, anim: string, trigger: string, duration: int, delay: int, repeat: int}>
     */
    public static function rules(mixed $raw, bool $keepOff = false): array
    {
        $list = is_string($raw) ? json_decode($raw, true) : $raw;
        if (! is_array($list)) {
            return [];
        }
        $out = [];
        foreach (array_slice(array_values($list), 0, 40) as $r) {
            if (! is_array($r)) {
                continue;
            }
            $sel = self::cleanSelector((string) ($r['selector'] ?? ''));
            $on = ($r['on'] ?? true) !== false && ($r['on'] ?? true) !== '0';
            if ($sel === '' && ! $keepOff) {
                continue;
            }
            if (! $on && ! $keepOff) {
                continue;
            }
            $out[] = [
                'on' => $on,
                'label' => mb_substr(trim(strip_tags((string) ($r['label'] ?? ''))), 0, 60),
                'selector' => $sel,
                'anim' => array_key_exists((string) ($r['anim'] ?? ''), self::RULE_ANIMS) ? (string) $r['anim'] : 'rise',
                'trigger' => array_key_exists((string) ($r['trigger'] ?? ''), self::TRIGGERS) ? (string) $r['trigger'] : 'load',
                'duration' => max(80, min(8000, (int) ($r['duration'] ?? 600))),
                'delay' => max(0, min(8000, (int) ($r['delay'] ?? 0))),
                'repeat' => max(0, min(20, (int) ($r['repeat'] ?? 1))),
            ];
        }

        return $out;
    }

    public static function cleanRules(mixed $raw): string
    {
        return (string) json_encode(self::rules($raw, true), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    }

    /** A CSS selector that can never break out of its rule. Empty when it is not safe. */
    public static function cleanSelector(string $sel): string
    {
        $sel = trim(preg_replace('/\s+/', ' ', $sel) ?? '');
        if ($sel === '' || mb_strlen($sel) > 300) {
            return '';
        }
        if (preg_match('/[{};<\\\\@]|\/\*|\*\//', $sel)) {
            return '';
        }
        // Only the characters selectors use.
        if (! preg_match('/^[A-Za-z0-9\s_\-.#:>\[\]=\"\'()*,+~^$|%]+$/', $sel)) {
            return '';
        }
        // Brackets and quotes must be balanced.
        if (substr_count($sel, '(') !== substr_count($sel, ')') || substr_count($sel, '[') !== substr_count($sel, ']')
            || substr_count($sel, '"') % 2 !== 0 || substr_count($sel, "'") % 2 !== 0) {
            return '';
        }

        return $sel;
    }

    /* ------------------------------------------------------------------ motion.js */

    /**
     * What public/nexora/motion.js needs, or null when it has nothing to do.
     *
     * @return array<string, mixed>|null
     */
    public static function jsConfig(array $s, string $place): ?array
    {
        if (($s['anim_still'] ?? '0') === '1' || ! self::enabled($s)) {
            return null;
        }
        $where = self::where($s);
        $here = $place === 'site' ? $where !== 'panel' : $where !== 'site';
        $cfg = [];
        $press = self::pick($s, 'anim_btn_press', self::PRESS, 'default');
        if ($here && in_array($press, ['ripple', 'bounce', 'jelly'], true)) {
            $cfg['press'] = ['type' => $press, 'sel' => self::sel('btn', $place === 'site' ? 'site' : 'panel')];
        }
        $tilt = [];
        foreach ([['card', 'anim_card_hover'], ['server', 'anim_server_hover']] as [$target, $key]) {
            if ($here && self::pick($s, $key, self::CARD_HOVER, 'default') === 'tilt') {
                $sel = self::sel($target, $place === 'site' ? 'site' : 'panel');
                if ($sel !== '') {
                    $tilt[] = $sel;
                }
            }
        }
        if ($tilt !== []) {
            $cfg['tilt'] = implode(',', $tilt);
        }
        $rules = [];
        foreach (self::rules((string) ($s['anim_rules'] ?? '[]')) as $r) {
            if (in_array($r['trigger'], ['click', 'scroll'], true)) {
                $rules[] = ['sel' => $r['selector'], 'on' => $r['trigger']];
            }
        }
        if ($rules !== []) {
            $cfg['rules'] = $rules;
        }
        $fx = self::pick($s, 'anim_fx', self::FX, 'none');
        $fxWhere = in_array($s['anim_fx_where'] ?? 'site', ['site', 'panel', 'both'], true) ? (string) ($s['anim_fx_where'] ?? 'site') : 'site';
        if ($fx !== 'none' && ($fxWhere === 'both' || $fxWhere === $place)) {
            $cfg['fx'] = ['type' => $fx, 'amount' => max(5, min(100, (int) ($s['anim_fx_amount'] ?? 40))), 'speed' => max(40, min(250, (int) ($s['anim_speed'] ?? 100)))];
        }
        if ($cfg === []) {
            return null;
        }
        $cfg['reduced'] = ($s['anim_reduced'] ?? '1') === '1';

        return $cfg;
    }

    /* ------------------------------------------------------------------ presets */

    /**
     * One click looks for the whole Animations section.
     *
     * @return array<string, array{name: string, text: string, values: array<string, string>}>
     */
    public static function presets(): array
    {
        $off = [
            'anim_card_enter' => 'default', 'anim_server_enter' => 'default', 'anim_page' => 'default', 'anim_modal' => 'default',
            'anim_toast' => 'default', 'anim_menu' => 'default', 'anim_rows' => 'default', 'anim_site_hero' => 'default',
            'anim_btn_hover' => 'default', 'anim_btn_press' => 'default', 'anim_btn_idle' => 'none', 'anim_card_hover' => 'default',
            'anim_server_hover' => 'default', 'anim_nav_hover' => 'default', 'anim_icons' => 'default', 'anim_input_focus' => 'default',
            'anim_speed' => '100', 'anim_easing' => 'smooth', 'anim_stagger' => '45', 'anim_stagger_on' => '1', 'anim_still' => '0', 'anim_enabled' => '1',
        ];

        return [
            'default' => ['name' => 'Theme Default', 'text' => 'The theme exactly as it ships. Nothing extra moves.', 'values' => $off],
            'subtle' => ['name' => 'Subtle', 'text' => 'Calm fades and a small lift. Professional, never in the way.', 'values' => array_merge($off, [
                'anim_card_enter' => 'fade', 'anim_server_enter' => 'rise', 'anim_page' => 'fade', 'anim_modal' => 'zoom', 'anim_toast' => 'right',
                'anim_btn_press' => 'press', 'anim_input_focus' => 'ring', 'anim_site_hero' => 'rise', 'anim_easing' => 'smooth', 'anim_stagger' => '35',
            ])],
            'smooth' => ['name' => 'Smooth', 'text' => 'Everything glides in: cards rise one after another, pages fade, buttons lift.', 'values' => array_merge($off, [
                'anim_card_enter' => 'rise', 'anim_server_enter' => 'rise', 'anim_page' => 'rise', 'anim_modal' => 'rise', 'anim_toast' => 'right', 'anim_menu' => 'zoom',
                'anim_rows' => 'fade', 'anim_btn_hover' => 'lift', 'anim_btn_press' => 'press', 'anim_card_hover' => 'lift', 'anim_server_hover' => 'lift',
                'anim_nav_hover' => 'slide', 'anim_input_focus' => 'ring', 'anim_site_hero' => 'rise', 'anim_easing' => 'smooth', 'anim_stagger' => '50',
            ])],
            'snappy' => ['name' => 'Snappy', 'text' => 'Fast and crisp: quick pops, ripples on click, sharp timing.', 'values' => array_merge($off, [
                'anim_card_enter' => 'zoom', 'anim_server_enter' => 'zoom', 'anim_page' => 'fade', 'anim_modal' => 'pop', 'anim_toast' => 'pop', 'anim_menu' => 'zoom',
                'anim_btn_hover' => 'grow', 'anim_btn_press' => 'ripple', 'anim_card_hover' => 'border', 'anim_server_hover' => 'border', 'anim_nav_hover' => 'tint',
                'anim_icons' => 'pop', 'anim_input_focus' => 'ring', 'anim_site_hero' => 'zoom', 'anim_speed' => '150', 'anim_easing' => 'snappy', 'anim_stagger' => '25',
            ])],
            'playful' => ['name' => 'Playful', 'text' => 'Bouncy and fun: cards bounce in, buttons jiggle, icons wiggle.', 'values' => array_merge($off, [
                'anim_card_enter' => 'bounce', 'anim_server_enter' => 'bounce', 'anim_page' => 'rise', 'anim_modal' => 'pop', 'anim_toast' => 'bounce', 'anim_menu' => 'pop',
                'anim_btn_hover' => 'jello', 'anim_btn_press' => 'bounce', 'anim_btn_idle' => 'attention', 'anim_card_hover' => 'float', 'anim_server_hover' => 'lift',
                'anim_nav_hover' => 'grow', 'anim_icons' => 'wiggle', 'anim_input_focus' => 'grow', 'anim_site_hero' => 'bounce', 'anim_easing' => 'bounce', 'anim_stagger' => '60',
            ])],
            'esports' => ['name' => 'Esports', 'text' => 'Aggressive and loud: slides from the side, shine on buttons, 3D tilt cards.', 'values' => array_merge($off, [
                'anim_card_enter' => 'left', 'anim_server_enter' => 'left', 'anim_page' => 'right', 'anim_modal' => 'flip', 'anim_toast' => 'right', 'anim_menu' => 'drop',
                'anim_rows' => 'left', 'anim_btn_hover' => 'shine', 'anim_btn_press' => 'ripple', 'anim_btn_idle' => 'shimmer', 'anim_card_hover' => 'tilt',
                'anim_server_hover' => 'tilt', 'anim_nav_hover' => 'bar', 'anim_icons' => 'slide', 'anim_input_focus' => 'underline', 'anim_site_hero' => 'left',
                'anim_speed' => '130', 'anim_easing' => 'snappy', 'anim_stagger' => '40',
            ])],
            'premium' => ['name' => 'Premium', 'text' => 'Slow, soft and expensive: blur-ins, gentle curves, moving gradient buttons.', 'values' => array_merge($off, [
                'anim_card_enter' => 'blur', 'anim_server_enter' => 'blur', 'anim_page' => 'blur', 'anim_modal' => 'zoom', 'anim_toast' => 'fade', 'anim_menu' => 'fade',
                'anim_btn_hover' => 'lift', 'anim_btn_press' => 'press', 'anim_btn_idle' => 'gradient', 'anim_card_hover' => 'tint', 'anim_server_hover' => 'grow',
                'anim_nav_hover' => 'tint', 'anim_input_focus' => 'ring', 'anim_site_hero' => 'blur', 'anim_speed' => '75', 'anim_easing' => 'gentle', 'anim_stagger' => '70',
            ])],
            'still' => ['name' => 'Still', 'text' => 'No motion at all, not even the theme\'s own. For slow computers and motion-sensitive people.', 'values' => array_merge($off, ['anim_still' => '1'])],
        ];
    }
}
