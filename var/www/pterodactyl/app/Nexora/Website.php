<?php
/* nxw:NXW-DF8D8908298B */

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:e4f9a5b42a
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Throwable;

/**
 * All-in-One Website addon (Theme Editor → Addons → All-in-One Website, Admin → Manage Website).
 *
 * The panel serves its own public website: /home (hero, games, plans of the Billing Module,
 * locations, reviews, FAQ...) and /home/<slug> (custom pages and redirects). It uses the colours,
 * fonts and logo of the theme. Needs the Billing Module (plans and checkout come from there).
 */
final class Website
{
    public const array SECTIONS = ['features', 'games', 'plans', 'news', 'reviews', 'discord', 'locations', 'faq', 'cta',
        'stats', 'steps', 'hardware', 'panel', 'partners', 'video', 'support', 'promo', 'compare', 'textimage', 'help', 'finder'];

    /** 1.8.38: sections added later start switched off, so an existing website does not change after an update. */
    public const array NEW_SECTIONS = ['stats', 'steps', 'hardware', 'panel', 'partners', 'video', 'support', 'promo', 'compare', 'textimage', 'help', 'finder'];

    /** 1.8.38: the layouts every section can have (the first one is the default). */
    public const array VARIANTS = [
        'features' => ['bento', 'grid', 'list', 'icons'],
        'games' => ['grid', 'large', 'compact'],
        'plans' => ['store', 'tabs', 'pricing'],
        'news' => ['grid', 'list'],
        'reviews' => ['carousel', 'grid'],
        'discord' => ['banner', 'card'],
        'locations' => ['grid', 'pills'],
        'faq' => ['side', 'centered', 'twocol'],
        'cta' => ['banner', 'split', 'minimal'],
        'stats' => ['band', 'cards'],
        'steps' => ['numbers', 'timeline'],
        'hardware' => ['grid', 'split'],
        'panel' => ['right', 'left'],
        'partners' => ['strip', 'grid'],
        'video' => ['wide', 'split'],
        'support' => ['cards', 'list'],
        'promo' => ['banner', 'card'],
        'compare' => ['table'],
        'textimage' => ['zigzag', 'stacked'],
        'help' => ['search', 'cards'],
        'finder' => ['card', 'wide'],
    ];

    /** 1.8.38: background of a section. */
    public const array SECTION_BGS = ['default', 'soft', 'accent', 'contrast', 'image'];

    /** 1.8.38: the small label above each section title, when the admin left it empty. */
    public const array EYEBROWS = [
        'features' => 'Why us', 'games' => 'Games', 'plans' => 'Pricing', 'news' => 'News', 'reviews' => 'Reviews', 'discord' => 'Community',
        'locations' => 'Network', 'faq' => 'FAQ', 'cta' => '', 'stats' => 'In numbers', 'steps' => 'How it works', 'hardware' => 'Hardware',
        'panel' => 'Game panel', 'partners' => 'Partners', 'video' => 'Watch', 'support' => 'Support', 'promo' => 'Limited offer',
        'compare' => 'Compare', 'textimage' => 'More', 'help' => 'Help Center', 'finder' => 'Plan finder',
    ];

    public const array SOCIALS = ['discord', 'youtube', 'x-twitter', 'instagram', 'tiktok', 'twitch', 'facebook', 'github', 'telegram', 'reddit', 'steam', 'envelope', 'globe'];

    public function __construct(private NexoraSettings $settings) {}

    /** 1.68.2: where Manage Website keeps the unsaved changes of an administrator for the live preview (/home?nx-preview=1). */
    public static function draftKey(int $userId): string
    {
        return 'nexora:website-draft:' . $userId;
    }

    /** 1.8.38: forgets the cached data of the website (games, locations, reviews) after a change. */
    public static function flushCache(): void
    {
        try {
            \Illuminate\Support\Facades\Cache::put('nexora:home:gen', (string) microtime(true), 86400 * 30);
        } catch (Throwable) {
            // no cache: nothing to forget
        }
    }

    /**
     * 1.8.38: data of the public pages, kept for a short time (the website is the most visited page of the panel;
     * reading nodes, eggs and reviews on every visit is not needed). Changes show within a minute, or right after a
     * save in Manage Website / the Theme Editor.
     */
    public static function cached(string $key, int $seconds, callable $build): mixed
    {
        try {
            $gen = (string) \Illuminate\Support\Facades\Cache::get('nexora:home:gen', '0');

            return \Illuminate\Support\Facades\Cache::remember('nexora:home:' . $key . ':' . md5($gen), $seconds, $build);
        } catch (Throwable) {
            return $build();
        }
    }

    public static function make(): self
    {
        return new self(app(NexoraSettings::class));
    }

    public static function ready(): bool
    {
        try {
            return Schema::hasTable('nexora_website') && Schema::hasTable('nexora_pages') && Schema::hasTable('nexora_reviews');
        } catch (Throwable) {
            return false;
        }
    }

    /** The website is on (and the Billing Module it needs). */
    public function enabled(): bool
    {
        return $this->settings->bool('home_enabled') && $this->settings->bool('bm_enabled') && self::ready();
    }

    public function settings(): NexoraSettings
    {
        return $this->settings;
    }

    /* ------------------------------------------------------------------ config */

    /** @return array<string, mixed> */
    public static function defaults(): array
    {
        return [
            'brand' => ['name' => '', 'tagline' => 'Game servers, billing and panel in one place.'],
            'hero' => [
                'badge' => 'All-in-One Game Panel',
                'title' => 'All In One Game Panel For Your Hosting',
                'highlight' => 'Game Panel',
                'subtitle' => 'Website, billing and game panel in one place. Pick a game, choose a plan, pay with card or PayPal and your server is online in about a minute.',
                'image' => '',
                'overlay' => 72,
                'layout' => 'center',
                'mockup' => false,
                'cta1_label' => 'View plans',
                'cta1_url' => '#plans',
                'cta2_label' => 'Open game panel',
                'cta2_url' => '/',
                // Real numbers from the owner's Trustpilot page. Off by default: no made-up ratings.
                'trustpilot' => ['on' => false, 'label' => 'Excellent', 'score' => '4.8', 'count' => '1,000+', 'url' => ''],
                // On: the real numbers of this panel (plans, servers, users). Off: the manual numbers below.
                'live_stats' => true,
                'stats' => [
                    ['value' => '99.9%', 'label' => 'Network uptime'],
                    ['value' => '< 60s', 'label' => 'Server setup'],
                    ['value' => '24/7', 'label' => 'Support'],
                ],
                // 1.65.0: "Game Slider" layout - one slide per game for sale (Billing Module categories).
                'slider' => [
                    'games' => [],
                    'autoplay' => true,
                    'interval' => 6,
                    'title' => '{game} Hosting',
                    'price_text' => 'Worldwide servers from {price} / month',
                    'button_label' => 'Order now',
                    'second_label' => '',
                    'second_url' => '',
                    'note' => 'DDoS protection included',
                    'note_icon' => 'shield-halved',
                    'flags' => true,
                    'style' => 'bold',
                    'align' => 'left',
                    'height' => 'tall',
                    'overlay' => 70,
                    'effect' => 'fade',
                    'overrides' => [],
                ],
            ],
            'sections' => array_map(fn (string $id): array => ['id' => $id, 'on' => ! in_array($id, self::NEW_SECTIONS, true), 'variant' => self::VARIANTS[$id][0], 'bg' => 'default', 'bg_image' => '', 'eyebrow' => ''], self::SECTIONS),
            // 1.8.38: the new sections (Theme Editor -> Home Page). Numbers are the live ones of the panel by default.
            'stats' => [
                'title' => '', 'subtitle' => '', 'live' => true,
                'items' => [
                    ['icon' => 'server', 'value' => '2,500+', 'label' => 'Servers online'],
                    ['icon' => 'users', 'value' => '40,000+', 'label' => 'Players every day'],
                    ['icon' => 'signal', 'value' => '99.99%', 'label' => 'Network uptime'],
                    ['icon' => 'headset', 'value' => '< 15 min', 'label' => 'Support reply'],
                ],
            ],
            'steps' => [
                'title' => 'Online in three steps', 'subtitle' => 'No waiting for a person to set your server up.',
                'items' => [
                    ['icon' => 'gamepad', 'title' => 'Pick your game', 'text' => 'Choose from ready-made server software for the games your community plays.'],
                    ['icon' => 'credit-card', 'title' => 'Choose a plan and pay', 'text' => 'Card or PayPal. You get an invoice in the panel right away.'],
                    ['icon' => 'rocket', 'title' => 'Play in a minute', 'text' => 'Your server is created and started automatically. Invite your friends.'],
                ],
            ],
            'hardware' => [
                'title' => 'Built on serious hardware', 'subtitle' => 'Fast CPUs, NVMe storage and a network made for games.', 'image' => '',
                'items' => [
                    ['icon' => 'microchip', 'title' => 'High clock CPUs', 'text' => 'Strong single core speed for smooth ticks, even with many players.', 'spec' => '5 GHz+'],
                    ['icon' => 'memory', 'title' => 'DDR5 memory', 'text' => 'Fast memory for big worlds, modpacks and many plugins.', 'spec' => 'DDR5'],
                    ['icon' => 'hard-drive', 'title' => 'NVMe storage', 'text' => 'Worlds load and save in a moment, backups are quick.', 'spec' => 'Gen4'],
                    ['icon' => 'network-wired', 'title' => 'Low latency network', 'text' => 'Premium routes and peering to keep the ping low.', 'spec' => '10 Gbit/s'],
                    ['icon' => 'shield-halved', 'title' => 'DDoS protection', 'text' => 'Always on and tuned for game traffic.', 'spec' => 'Always on'],
                    ['icon' => 'bolt', 'title' => 'Instant setup', 'text' => 'Servers are created automatically right after the payment.', 'spec' => '< 60 s'],
                ],
            ],
            'panel' => [
                'title' => 'A game panel you will love', 'subtitle' => 'Everything you need to run your server, on any device.', 'image' => '',
                'button_label' => 'Open the panel', 'button_url' => '/',
                'items' => [
                    ['icon' => 'terminal', 'title' => 'Live console'],
                    ['icon' => 'folder-open', 'title' => 'File manager and SFTP'],
                    ['icon' => 'puzzle-piece', 'title' => 'One-click plugins and mods'],
                    ['icon' => 'cloud-arrow-up', 'title' => 'Backups and schedules'],
                    ['icon' => 'users', 'title' => 'Sub-users with permissions'],
                    ['icon' => 'mobile-screen', 'title' => 'Works great on your phone'],
                ],
            ],
            'partners' => ['title' => 'Trusted by communities', 'subtitle' => '', 'items' => []],
            'video' => ['title' => 'See it in action', 'subtitle' => 'A two minute tour of ordering and managing a server.', 'url' => ''],
            'support' => [
                'title' => 'Help when you need it', 'subtitle' => 'Real people who run game servers themselves.', 'badge' => 'Average reply under 15 minutes',
                'items' => [
                    ['icon' => 'ticket', 'title' => 'Tickets', 'text' => 'Open a ticket right from the panel and follow every reply.', 'label' => 'Open the panel', 'url' => '/'],
                    ['icon' => 'discord', 'title' => 'Discord', 'text' => 'Chat with the team and the community.', 'label' => 'Join Discord', 'url' => ''],
                    ['icon' => 'book-open', 'title' => 'Knowledge base', 'text' => 'Step by step guides for every game.', 'label' => 'Browse guides', 'url' => '/home/help'],
                    ['icon' => 'envelope', 'title' => 'E-mail', 'text' => 'For billing and business questions.', 'label' => '', 'url' => ''],
                ],
            ],
            'promo' => [
                'title' => 'Launch offer', 'text' => 'Save 25% on the first month of any plan.', 'code' => 'LAUNCH25', 'ends' => '',
                'button_label' => 'Claim the offer', 'button_url' => '#plans',
            ],
            'compare' => [
                'title' => 'Why players switch to us', 'subtitle' => 'What you get here, compared with a typical host.', 'col_us' => '', 'col_them' => 'Typical host',
                'rows' => [
                    ['label' => 'Server ready in about a minute', 'us' => 'yes', 'them' => 'Hours'],
                    ['label' => 'DDoS protection', 'us' => 'yes', 'them' => 'Extra cost'],
                    ['label' => 'NVMe storage', 'us' => 'yes', 'them' => 'no'],
                    ['label' => 'Full file access and SFTP', 'us' => 'yes', 'them' => 'yes'],
                    ['label' => 'One-click plugins and mods', 'us' => 'yes', 'them' => 'no'],
                    ['label' => 'Support from gamers', 'us' => 'yes', 'them' => 'no'],
                ],
            ],
            'textimage' => [
                'items' => [
                    ['title' => 'Your server, your rules', 'text' => 'Full access to every file, any version, any mod. Switch the game or reinstall in one click.', 'image' => '', 'button_label' => '', 'button_url' => ''],
                ],
            ],
            'help' => ['title' => 'Find answers fast', 'subtitle' => 'Guides and answers for every game and every part of the panel.'],
            // 1.8.39: three questions, then the right plan of the Billing Module.
            'finder' => ['title' => 'Find your perfect server', 'subtitle' => 'Answer three quick questions and we pick the right plan for you.'],
            'features' => [
                'title' => 'Everything in one place',
                'subtitle' => 'No separate billing site, no second login. Order, pay and manage your server on one platform.',
                'items' => [
                    ['icon' => 'bolt', 'title' => 'Instant setup', 'text' => 'Your server is created automatically right after the payment and starts on its own.'],
                    ['icon' => 'shield-halved', 'title' => 'DDoS protection', 'text' => 'Every server sits behind always-on protection, so attacks do not reach your players.'],
                    ['icon' => 'terminal', 'title' => 'Powerful game panel', 'text' => 'Live console, file manager, backups, schedules, sub-users and one-click plugin installs.'],
                    ['icon' => 'credit-card', 'title' => 'Card & PayPal', 'text' => 'Pay securely with card (Stripe) or PayPal. Invoices and renewals right in the panel.'],
                    ['icon' => 'microchip', 'title' => 'High-end hardware', 'text' => 'Fast CPUs with high single-core performance and NVMe storage for smooth gameplay.'],
                    ['icon' => 'headset', 'title' => 'Real support', 'text' => 'Open a ticket from the panel and talk to people who run game servers themselves.'],
                ],
            ],
            'games' => ['title' => 'Games we host', 'subtitle' => 'Ready-made server software for the games your community loves.', 'eggs' => [], 'max' => 18],
            'plans' => ['title' => 'Plans & pricing', 'subtitle' => 'Pick a game and a plan. Upgrade or cancel any time.'],
            'news' => ['title' => 'Latest news', 'subtitle' => 'Updates and announcements from our team.', 'items' => []],
            'discord' => ['title' => 'Join our Discord community', 'text' => 'Get support, read the latest updates and chat with other players.', 'button_label' => 'Join Discord', 'url' => ''],
            'locations' => ['title' => 'Our locations', 'subtitle' => 'Servers close to your players for the lowest ping.', 'ping' => false],
            'reviews' => ['title' => 'What our customers say', 'subtitle' => 'Reviews from people who run their servers with us.', 'submit' => true],
            'faq' => [
                'title' => 'Frequently asked questions',
                'subtitle' => 'Everything you need to know before you order.',
                'items' => [
                    ['q' => 'How fast is my server ready?', 'a' => 'Right after the payment. The server is created automatically and usually runs within a minute.'],
                    ['q' => 'Which payment methods do you accept?', 'a' => 'Credit and debit cards through Stripe, and PayPal. Every payment gets an invoice in the panel.'],
                    ['q' => 'Can I change my game later?', 'a' => 'Yes. Most games can be switched or reinstalled from the panel; contact support if you need another egg.'],
                    ['q' => 'Do I get full access to my files?', 'a' => 'Yes: a full file manager, SFTP access, databases and backups are included in the game panel.'],
                    ['q' => 'What happens if I do not renew?', 'a' => 'You get an invoice a few days before the due date. If it is not paid, the server is suspended and deleted some days later.'],
                    ['q' => 'Can I cancel any time?', 'a' => 'Yes. Cancel in My Plans and the server keeps running until the end of the period you paid for.'],
                ],
            ],
            'cta' => ['title' => 'Ready to start your server?', 'text' => 'Create an account, pick a plan and play in minutes.', 'button_label' => 'Get started', 'button_url' => '#plans'],
            'announce' => ['on' => false, 'text' => 'Join our Discord community for support, updates, and exclusive events!', 'button_label' => 'Join Now', 'url' => ''],
            'navbar' => [
                'links' => [
                    ['label' => 'Features', 'url' => '#features', 'new_tab' => false],
                    ['label' => 'Games', 'url' => '#games', 'new_tab' => false],
                    ['label' => 'Plans', 'url' => '#plans', 'new_tab' => false],
                    ['label' => 'Locations', 'url' => '#locations', 'new_tab' => false],
                    ['label' => 'FAQ', 'url' => '#faq', 'new_tab' => false],
                ],
                'mode_toggle' => true,
                // 1.66.0: solid (normal bar), transparent (sits on the hero, glass after scrolling), floating (rounded pill).
                'style' => 'solid',
                'auto_hide' => false,
                // 1.8.38: a highlighted button in the menu (e.g. "Order now").
                'cta_label' => '',
                'cta_url' => '#plans',
            ],
            'footer' => [
                'about' => 'Premium game server hosting with an all-in-one panel: website, billing and server management in one place.',
                'columns' => [
                    ['title' => 'Product', 'links' => [
                        ['label' => 'Plans', 'url' => '/home#plans'],
                        ['label' => 'Games', 'url' => '/home#games'],
                        ['label' => 'Locations', 'url' => '/home#locations'],
                        ['label' => 'Game panel', 'url' => '/'],
                    ]],
                    ['title' => 'Support', 'links' => [
                        ['label' => 'FAQ', 'url' => '/home#faq'],
                        ['label' => 'My plans', 'url' => '/?billing=plans'],
                        ['label' => 'Invoices', 'url' => '/?billing=invoices'],
                    ]],
                ],
                'socials' => [
                    ['icon' => 'discord', 'url' => 'https://discord.com'],
                    ['icon' => 'youtube', 'url' => 'https://youtube.com'],
                    ['icon' => 'x-twitter', 'url' => 'https://x.com'],
                ],
                'legal' => [],
                'email' => '',
                'copyright' => '',
                'address' => "Example Hosting Ltd.\n123 Business Avenue\nNew York, NY 10001, USA",
            ],
            'seo' => ['title' => '', 'description' => ''],
            // 1.8.20: the look of the whole website (Theme Editor -> Home Page -> Design).
            'design' => [
                'width' => 'normal', 'radius' => 14, 'spacing' => 'normal', 'cards' => 'bordered', 'buttons' => 'rounded',
                'headings' => 'bold', 'align' => 'center', 'alt' => false, 'pattern' => 'none', 'reveal' => 'rise',
                'hero_height' => 'auto', 'dividers' => true, 'scale' => 100, 'glow' => false, 'eyebrow' => true,
                // 1.8.47: lift / grow effects when the mouse is over cards and buttons.
                'hover' => true,
                // 1.8.38
                'font' => 'theme', 'colors' => 'theme', 'primary' => '#4f7cff', 'accent' => '#22d3ee', 'btn_fill' => 'gradient',
                'hero_bg' => 'image', 'hero_video' => '', 'footer' => 'columns', 'back_top' => true, 'body_size' => 15,
                'float' => ['on' => false, 'icon' => 'discord', 'label' => 'Support', 'url' => ''],
            ],
            // 1.66.0: the language the texts above are written in, built-in translation on / off and the admin's own translations.
            'i18n' => ['source' => 'en', 'auto' => true, 'custom' => []],
        ];
    }

    /**
     * 1.8.38: complete website designs in one click (Theme Editor -> Home Page -> Presets), modelled on how serious game
     * hosting companies build their sites. A preset sets the design, the hero, the menu and which sections show in which
     * order and layout; with "Keep my texts" off it also writes its own texts.
     *
     * @return array<string, array<string, mixed>>
     */
    public static function presets(): array
    {
        $sec = static fn (string $id, string $variant = '', string $bg = 'default', string $eyebrow = ''): array => ['id' => $id, 'variant' => $variant, 'bg' => $bg, 'eyebrow' => $eyebrow];

        return [
            // 1.8.47: a serious hosting site built around the Billing Module: configurator in the hero, clean pricing.
            'vanguard' => [
                'name' => 'Vanguard', 'tag' => 'Hosting · New', 'text' => 'A real hosting company look: server configurator in the hero, clear pricing with savings per period, hardware, network and support. No glow, calm and fast.',
                'design' => ['width' => 'wide', 'radius' => 10, 'spacing' => 'normal', 'cards' => 'bordered', 'buttons' => 'rounded', 'headings' => 'bold', 'align' => 'left',
                    'alt' => true, 'pattern' => 'none', 'reveal' => 'none', 'hero_height' => 'auto', 'dividers' => false, 'scale' => 100, 'eyebrow' => true, 'glow' => false,
                    'btn_fill' => 'solid', 'hero_bg' => 'solid', 'footer' => 'columns', 'back_top' => true, 'hover' => false],
                'hero' => ['layout' => 'deploy', 'mockup' => false, 'badge' => 'All systems operational', 'title' => 'Game servers that are online in 60 seconds', 'highlight' => 'online in 60 seconds',
                    'subtitle' => 'Pick your game, pick a plan, pay once and play. NVMe storage, DDoS protection and a control panel your players will not notice.', 'cta1_label' => 'See all plans', 'cta2_label' => 'Open the panel'],
                'navbar' => ['style' => 'solid', 'cta_label' => 'Client area'],
                'sections' => [$sec('stats', 'band', 'soft'), $sec('plans', 'pricing'), $sec('features', 'grid', 'soft'), $sec('hardware', 'split'), $sec('locations', 'grid', 'soft'),
                    $sec('steps', 'numbers'), $sec('reviews', 'grid', 'soft'), $sec('faq', 'twocol'), $sec('cta', 'split', 'contrast')],
            ],
            'titan' => [
                'name' => 'Titan', 'tag' => 'Enterprise', 'text' => 'Corporate and trustworthy: split hero with a panel preview, numbers, hardware, comparison and support.',
                'design' => ['width' => 'wide', 'radius' => 12, 'spacing' => 'normal', 'cards' => 'bordered', 'buttons' => 'rounded', 'headings' => 'bold', 'align' => 'left',
                    'alt' => true, 'pattern' => 'none', 'reveal' => 'rise', 'hero_height' => 'tall', 'dividers' => false, 'scale' => 100, 'eyebrow' => true,
                    'btn_fill' => 'solid', 'hero_bg' => 'mesh', 'footer' => 'columns', 'back_top' => true],
                'hero' => ['layout' => 'split', 'mockup' => true, 'badge' => 'Enterprise grade game hosting', 'title' => 'Game servers built for serious communities', 'highlight' => 'serious communities',
                    'subtitle' => 'High clock CPUs, NVMe storage and always-on DDoS protection, with a game panel your whole team can use.', 'cta1_label' => 'See plans', 'cta2_label' => 'Open game panel'],
                'navbar' => ['style' => 'solid', 'cta_label' => 'Get started'],
                'sections' => [$sec('stats', 'band', 'soft'), $sec('features', 'grid'), $sec('games', 'grid', 'soft'), $sec('plans', 'store'), $sec('hardware', 'split', 'soft'),
                    $sec('panel', 'right'), $sec('compare', 'table', 'soft'), $sec('reviews', 'grid'), $sec('support', 'cards', 'soft'), $sec('faq', 'side'), $sec('cta', 'split')],
            ],
            'blaze' => [
                'name' => 'Blaze', 'tag' => 'Esports', 'text' => 'Loud and fast: game slider, capital titles, sharp buttons, big game tiles and a promo banner.',
                'design' => ['width' => 'wide', 'radius' => 4, 'spacing' => 'compact', 'cards' => 'flat', 'buttons' => 'square', 'headings' => 'caps', 'align' => 'left',
                    'alt' => true, 'pattern' => 'grid', 'reveal' => 'zoom', 'hero_height' => 'screen', 'dividers' => false, 'scale' => 105, 'eyebrow' => true,
                    'btn_fill' => 'solid', 'hero_bg' => 'image', 'footer' => 'columns', 'back_top' => true],
                'hero' => ['layout' => 'slider', 'badge' => 'Low ping. No lag.', 'title' => 'Dominate on servers that never lag', 'highlight' => 'never lag',
                    'subtitle' => 'Esports grade hardware, instant setup and DDoS protection for every match.', 'cta1_label' => 'Order now', 'cta2_label' => 'Game panel'],
                'navbar' => ['style' => 'transparent', 'cta_label' => 'Order now'],
                'sections' => [$sec('promo', 'banner', 'accent'), $sec('games', 'large'), $sec('plans', 'tabs', 'soft'), $sec('stats', 'cards'), $sec('features', 'icons', 'soft'),
                    $sec('reviews', 'carousel'), $sec('discord', 'banner', 'soft'), $sec('faq', 'twocol'), $sec('cta', 'banner')],
            ],
            'pixel' => [
                'name' => 'Pixel', 'tag' => 'Community', 'text' => 'Friendly and affordable: plans first, how it works, locations and a big Discord call.',
                'design' => ['width' => 'normal', 'radius' => 18, 'spacing' => 'compact', 'cards' => 'flat', 'buttons' => 'pill', 'headings' => 'bold', 'align' => 'center',
                    'alt' => false, 'pattern' => 'dots', 'reveal' => 'rise', 'hero_height' => 'auto', 'dividers' => true, 'scale' => 100, 'eyebrow' => true,
                    'btn_fill' => 'gradient', 'hero_bg' => 'gradient', 'footer' => 'centered', 'back_top' => true],
                'hero' => ['layout' => 'center', 'badge' => 'Servers from a few euros a month', 'title' => 'Your own game server in 60 seconds', 'highlight' => '60 seconds',
                    'subtitle' => 'Cheap, fast and easy. Pick a game, pick a plan, invite your friends.', 'cta1_label' => 'See prices', 'cta2_label' => 'Game panel'],
                'navbar' => ['style' => 'floating', 'cta_label' => ''],
                'sections' => [$sec('plans', 'store'), $sec('finder', 'card', 'soft'), $sec('steps', 'numbers'), $sec('features', 'grid'), $sec('games', 'compact', 'soft'), $sec('locations', 'pills'),
                    $sec('reviews', 'carousel', 'soft'), $sec('faq', 'twocol'), $sec('discord', 'card'), $sec('cta', 'minimal')],
            ],
            'nova' => [
                'name' => 'Nova', 'tag' => 'Modern', 'text' => 'Clean like a modern SaaS: calm titles, roomy spacing, partners, panel showcase and steps.',
                'design' => ['width' => 'normal', 'radius' => 16, 'spacing' => 'roomy', 'cards' => 'raised', 'buttons' => 'rounded', 'headings' => 'light', 'align' => 'center',
                    'alt' => false, 'pattern' => 'none', 'reveal' => 'fade', 'hero_height' => 'tall', 'dividers' => false, 'scale' => 100, 'eyebrow' => true,
                    'btn_fill' => 'solid', 'hero_bg' => 'mesh', 'footer' => 'columns', 'back_top' => true],
                'hero' => ['layout' => 'center', 'badge' => 'The all-in-one game platform', 'title' => 'Game hosting that simply works', 'highlight' => 'simply works',
                    'subtitle' => 'Order, pay and manage your server in one place. No second login, no waiting.', 'cta1_label' => 'Start now', 'cta2_label' => 'Explore the panel'],
                'navbar' => ['style' => 'floating', 'cta_label' => 'Start now'],
                'sections' => [$sec('partners', 'strip'), $sec('features', 'bento'), $sec('panel', 'right', 'soft'), $sec('steps', 'timeline'), $sec('plans', 'store', 'soft'),
                    $sec('reviews', 'grid'), $sec('faq', 'centered', 'soft'), $sec('cta', 'banner')],
            ],
            'forge' => [
                'name' => 'Forge', 'tag' => 'Performance', 'text' => 'Hardware first: specs, numbers, locations and a comparison for players who care about performance.',
                'design' => ['width' => 'wide', 'radius' => 8, 'spacing' => 'normal', 'cards' => 'outline', 'buttons' => 'rounded', 'headings' => 'bold', 'align' => 'left',
                    'alt' => true, 'pattern' => 'lines', 'reveal' => 'rise', 'hero_height' => 'auto', 'dividers' => false, 'scale' => 100, 'eyebrow' => true,
                    'btn_fill' => 'solid', 'hero_bg' => 'image', 'footer' => 'columns', 'back_top' => true],
                'hero' => ['layout' => 'split', 'mockup' => true, 'badge' => 'High performance hosting', 'title' => 'Raw power for your game server', 'highlight' => 'Raw power',
                    'subtitle' => 'High clock CPUs, DDR5 memory and NVMe storage in every plan. No overselling.', 'cta1_label' => 'Compare plans', 'cta2_label' => 'Game panel'],
                'navbar' => ['style' => 'solid', 'cta_label' => 'Order'],
                'sections' => [$sec('hardware', 'grid'), $sec('stats', 'cards', 'soft'), $sec('plans', 'store'), $sec('locations', 'grid', 'soft'), $sec('compare', 'table'),
                    $sec('features', 'list', 'soft'), $sec('support', 'list'), $sec('faq', 'side', 'soft'), $sec('cta', 'split')],
            ],
            'aurora' => [
                'name' => 'Aurora', 'tag' => 'Premium', 'text' => 'Dark luxury: full screen hero, light titles, moving gradient buttons, video and panel showcase.',
                'design' => ['width' => 'normal', 'radius' => 20, 'spacing' => 'roomy', 'cards' => 'outline', 'buttons' => 'pill', 'headings' => 'light', 'align' => 'center',
                    'alt' => false, 'pattern' => 'none', 'reveal' => 'fade', 'hero_height' => 'screen', 'dividers' => true, 'scale' => 110, 'eyebrow' => true,
                    'btn_fill' => 'gradient', 'hero_bg' => 'mesh', 'footer' => 'centered', 'back_top' => true],
                'hero' => ['layout' => 'center', 'badge' => 'Premium game hosting', 'title' => 'Hosting that feels premium', 'highlight' => 'premium',
                    'subtitle' => 'Beautiful panel, fast hardware and people who care. Everything your server deserves.', 'cta1_label' => 'Choose a plan', 'cta2_label' => 'Watch the tour'],
                'navbar' => ['style' => 'transparent', 'cta_label' => 'Get started'],
                'sections' => [$sec('features', 'icons'), $sec('video', 'wide', 'soft'), $sec('games', 'grid'), $sec('panel', 'left', 'soft'), $sec('plans', 'store'),
                    $sec('reviews', 'carousel', 'soft'), $sec('faq', 'centered'), $sec('cta', 'banner')],
            ],
            'starter' => [
                'name' => 'Starter', 'tag' => 'One page', 'text' => 'Simple and short: hero, plans, a few features, FAQ and a minimal footer.',
                'design' => ['width' => 'normal', 'radius' => 12, 'spacing' => 'compact', 'cards' => 'bordered', 'buttons' => 'rounded', 'headings' => 'bold', 'align' => 'center',
                    'alt' => false, 'pattern' => 'none', 'reveal' => 'none', 'hero_height' => 'compact', 'dividers' => true, 'scale' => 95, 'eyebrow' => false,
                    'btn_fill' => 'solid', 'hero_bg' => 'solid', 'footer' => 'minimal', 'back_top' => false],
                'hero' => ['layout' => 'center', 'badge' => '', 'title' => 'Game servers, simply', 'highlight' => '',
                    'subtitle' => 'Pick a plan and play in a minute.', 'cta1_label' => 'See plans', 'cta2_label' => ''],
                'navbar' => ['style' => 'solid', 'cta_label' => ''],
                'sections' => [$sec('plans', 'tabs'), $sec('features', 'list'), $sec('faq', 'centered'), $sec('cta', 'minimal')],
            ],
            'helpdesk' => [
                'name' => 'Helpdesk', 'tag' => 'Support first', 'text' => 'Built around support: channels, Help Center search, steps and Discord. Great for beginners.',
                'design' => ['width' => 'normal', 'radius' => 14, 'spacing' => 'normal', 'cards' => 'bordered', 'buttons' => 'rounded', 'headings' => 'bold', 'align' => 'center',
                    'alt' => true, 'pattern' => 'none', 'reveal' => 'rise', 'hero_height' => 'auto', 'dividers' => false, 'scale' => 100, 'eyebrow' => true,
                    'btn_fill' => 'solid', 'hero_bg' => 'gradient', 'footer' => 'columns', 'back_top' => true],
                'hero' => ['layout' => 'center', 'badge' => 'Real people, real fast', 'title' => 'Game hosting with support that answers', 'highlight' => 'support that answers',
                    'subtitle' => 'New to servers? We help you set up, install mods and fix problems.', 'cta1_label' => 'See plans', 'cta2_label' => 'Help Center'],
                'navbar' => ['style' => 'solid', 'cta_label' => 'Get help'],
                'sections' => [$sec('support', 'cards'), $sec('finder', 'card', 'soft'), $sec('help', 'search'), $sec('steps', 'numbers', 'soft'), $sec('plans', 'store', 'soft'), $sec('features', 'grid'),
                    $sec('faq', 'side', 'soft'), $sec('discord', 'banner'), $sec('cta', 'banner')],
            ],
        ];
    }

    /** Navbar styles of the website (1.66.0). */
    public const array NAV_STYLES = ['solid', 'transparent', 'floating'];

    /**
     * Translations for the page: custom[lang][original text] = translated text.
     *
     * @param  array<string, mixed>  $config
     * @return array<string, mixed>
     */
    public static function langConfig(array $config, string $default, bool $switcher): array
    {
        $i = is_array($config['i18n'] ?? null) ? $config['i18n'] : self::defaults()['i18n'];
        $custom = [];
        foreach (is_array($i['custom'] ?? null) ? $i['custom'] : [] as $row) {
            if (is_array($row) && ($row['from'] ?? '') !== '' && ($row['to'] ?? '') !== '') {
                $custom[(string) $row['lang']][(string) $row['from']] = (string) $row['to'];
            }
        }

        return [
            'source' => (string) ($i['source'] ?? 'en'),
            'default' => $default,
            'switcher' => $switcher,
            'auto' => (bool) ($i['auto'] ?? true),
            'custom' => (object) $custom,
        ];
    }

    /** @var array<string, mixed>|null 1.8.38: the cleaned config, read once per request */
    private static ?array $configMemo = null;

    /** @return array<string, mixed> */
    public function config(): array
    {
        if (self::$configMemo !== null) {
            return self::$configMemo;
        }
        $stored = [];
        try {
            $raw = DB::table('nexora_website')->where('key', 'config')->value('value');
            $stored = is_string($raw) ? (json_decode($raw, true) ?: []) : [];
        } catch (Throwable) {
            $stored = [];
        }

        return self::$configMemo = self::clean($stored);
    }

    /** @param array<string, mixed> $input */
    public function save(array $input): array
    {
        $clean = self::clean($input);
        DB::table('nexora_website')->updateOrInsert(['key' => 'config'], ['value' => json_encode($clean), 'updated_at' => now(), 'created_at' => now()]);
        self::$configMemo = null;
        self::flushCache();

        return $clean;
    }

    /* ------------------------------------------------------------------ cleaning */

    private static function str(mixed $v, int $max, string $fallback = ''): string
    {
        if (! is_scalar($v)) {
            return $fallback;
        }

        return mb_substr(trim(strip_tags((string) $v)), 0, $max);
    }

    public static function url(mixed $v): string
    {
        $v = is_scalar($v) ? trim((string) $v) : '';
        if ($v === '') {
            return '';
        }

        // 1.79.0: "//host" and "/\host" are links to another site, not paths of this panel.
        if (str_starts_with($v, '//') || str_starts_with($v, '/\\')) {
            return '';
        }

        return preg_match('~^(https?://[^\s"\'<>]+|/[^\s"\'<>]*|#[A-Za-z0-9_-]*|mailto:[^\s"\'<>]+)$~i', $v) ? mb_substr($v, 0, 500) : '';
    }

    private static function image(mixed $v): string
    {
        $v = is_scalar($v) ? trim((string) $v) : '';

        return preg_match('~^(/nexora/[A-Za-z0-9/._-]+|https?://[^\s"\'<>()]+)$~i', $v) ? mb_substr($v, 0, 500) : '';
    }

    private static function icon(mixed $v, string $fallback = 'star'): string
    {
        $v = is_scalar($v) ? strtolower(trim((string) $v)) : '';

        return preg_match('/^[a-z0-9-]{1,40}$/', $v) ? $v : $fallback;
    }

    private static function bool(mixed $v, bool $fallback): bool
    {
        return is_bool($v) ? $v : (is_scalar($v) ? in_array((string) $v, ['1', 'true'], true) : $fallback);
    }

    /**
     * Fills in what is missing with the defaults and drops everything that is not allowed.
     *
     * @param  array<string, mixed>  $in
     * @return array<string, mixed>
     */
    public static function clean(array $in): array
    {
        $d = self::defaults();
        $get = static fn (string $section): array => is_array($in[$section] ?? null) ? $in[$section] : [];
        $text = static function (array $src, array $def, array $limits): array {
            $out = [];
            foreach ($limits as $key => $max) {
                $out[$key] = array_key_exists($key, $src) ? self::str($src[$key], $max) : $def[$key];
            }

            return $out;
        };
        $list = static function (mixed $items, int $max, callable $map, array $fallback): array {
            if (! is_array($items)) {
                return $fallback;
            }
            $out = [];
            foreach (array_slice(array_values($items), 0, $max) as $item) {
                if (is_array($item) && ($row = $map($item)) !== null) {
                    $out[] = $row;
                }
            }

            return $out;
        };

        $brand = $text($get('brand'), $d['brand'], ['name' => 40, 'tagline' => 160]);

        $h = $get('hero');
        $hero = $text($h, $d['hero'], ['badge' => 60, 'title' => 120, 'highlight' => 60, 'subtitle' => 400, 'cta1_label' => 30, 'cta2_label' => 30]);
        $hero['image'] = array_key_exists('image', $h) ? self::image($h['image']) : '';
        $hero['overlay'] = isset($h['overlay']) && is_numeric($h['overlay']) ? max(0, min(95, (int) $h['overlay'])) : $d['hero']['overlay'];
        $hero['layout'] = in_array($h['layout'] ?? '', ['split', 'center', 'slider', 'deploy'], true) ? $h['layout'] : $d['hero']['layout'];
        $hero['slider'] = self::cleanSlider(is_array($h['slider'] ?? null) ? $h['slider'] : [], $d['hero']['slider']);
        $hero['mockup'] = self::bool($h['mockup'] ?? null, true);
        $hero['live_stats'] = self::bool($h['live_stats'] ?? null, true);
        $hero['cta1_url'] = array_key_exists('cta1_url', $h) ? self::url($h['cta1_url']) : $d['hero']['cta1_url'];
        $hero['cta2_url'] = array_key_exists('cta2_url', $h) ? self::url($h['cta2_url']) : $d['hero']['cta2_url'];
        $tp = is_array($h['trustpilot'] ?? null) ? $h['trustpilot'] : [];
        $tpd = $d['hero']['trustpilot'];
        $hero['trustpilot'] = [
            'on' => self::bool($tp['on'] ?? null, $tpd['on']),
            'label' => array_key_exists('label', $tp) ? self::str($tp['label'], 30) : $tpd['label'],
            'score' => isset($tp['score']) && is_numeric($tp['score']) ? number_format(max(0, min(5, (float) $tp['score'])), 1) : $tpd['score'],
            'count' => array_key_exists('count', $tp) ? self::str($tp['count'], 20) : $tpd['count'],
            'url' => array_key_exists('url', $tp) ? self::url($tp['url']) : '',
        ];
        $hero['stats'] = $list($h['stats'] ?? null, 4, fn (array $s): ?array => self::str($s['value'] ?? '', 20) === '' ? null
            : ['value' => self::str($s['value'], 20), 'label' => self::str($s['label'] ?? '', 40)], $d['hero']['stats']);

        $sections = [];
        $seen = [];
        $sectionRow = static function (string $id, array $s, bool $on): array {
            $variants = self::VARIANTS[$id];

            return [
                'id' => $id,
                'on' => $on,
                'variant' => in_array($s['variant'] ?? '', $variants, true) ? (string) $s['variant'] : $variants[0],
                'bg' => in_array($s['bg'] ?? '', self::SECTION_BGS, true) ? (string) $s['bg'] : 'default',
                'bg_image' => self::image($s['bg_image'] ?? ''),
                'eyebrow' => self::str($s['eyebrow'] ?? '', 40),
            ];
        };
        foreach (is_array($in['sections'] ?? null) ? $in['sections'] : [] as $s) {
            $id = is_array($s) ? (string) ($s['id'] ?? '') : '';
            if (in_array($id, self::SECTIONS, true) && ! isset($seen[$id])) {
                $seen[$id] = true;
                $sections[] = $sectionRow($id, $s, self::bool($s['on'] ?? true, true));
            }
        }
        foreach (self::SECTIONS as $id) {
            if (! isset($seen[$id])) {
                // 1.8.38: sections that came with an update start off (the website does not change by itself).
                $sections[] = $sectionRow($id, [], ! in_array($id, self::NEW_SECTIONS, true));
            }
        }

        $f = $get('features');
        $features = $text($f, $d['features'], ['title' => 80, 'subtitle' => 300]);
        $features['items'] = $list($f['items'] ?? null, 12, fn (array $i): ?array => self::str($i['title'] ?? '', 60) === '' ? null
            : ['icon' => self::icon($i['icon'] ?? ''), 'title' => self::str($i['title'], 60), 'text' => self::str($i['text'] ?? '', 300)], $d['features']['items']);

        $g = $get('games');
        $games = $text($g, $d['games'], ['title' => 80, 'subtitle' => 300]);
        $games['eggs'] = array_values(array_unique(array_filter(array_map('intval', is_array($g['eggs'] ?? null) ? $g['eggs'] : []), fn (int $v): bool => $v > 0)));
        $games['max'] = isset($g['max']) && is_numeric($g['max']) ? max(4, min(60, (int) $g['max'])) : $d['games']['max'];

        $nw = $get('news');
        $news = $text($nw, $d['news'], ['title' => 80, 'subtitle' => 300]);
        $news['items'] = $list($nw['items'] ?? null, 12, fn (array $i): ?array => self::str($i['title'] ?? '', 100) === '' ? null : [
            'title' => self::str($i['title'], 100),
            'text' => self::str($i['text'] ?? '', 1000),
            'date' => self::str($i['date'] ?? '', 40),
            'image' => self::image($i['image'] ?? ''),
            'url' => self::url($i['url'] ?? ''),
        ], $d['news']['items']);

        $dc = $get('discord');
        $discord = $text($dc, $d['discord'], ['title' => 80, 'text' => 300, 'button_label' => 30]);
        $discord['url'] = array_key_exists('url', $dc) ? self::url($dc['url']) : '';

        $an = $get('announce');
        $announce = $text($an, $d['announce'], ['text' => 160, 'button_label' => 30]);
        $announce['on'] = self::bool($an['on'] ?? null, false);
        $announce['url'] = array_key_exists('url', $an) ? self::url($an['url']) : '';

        $plans = $text($get('plans'), $d['plans'], ['title' => 80, 'subtitle' => 300]);
        $locations = $text($get('locations'), $d['locations'], ['title' => 80, 'subtitle' => 300]);
        $locations['ping'] = self::bool($get('locations')['ping'] ?? null, false);
        $r = $get('reviews');
        $reviews = $text($r, $d['reviews'], ['title' => 80, 'subtitle' => 300]);
        $reviews['submit'] = self::bool($r['submit'] ?? null, true);

        $q = $get('faq');
        $faq = $text($q, $d['faq'], ['title' => 80, 'subtitle' => 300]);
        $faq['items'] = $list($q['items'] ?? null, 40, fn (array $i): ?array => self::str($i['q'] ?? '', 200) === '' ? null
            : ['q' => self::str($i['q'], 200), 'a' => self::str($i['a'] ?? '', 2000)], $d['faq']['items']);

        $c = $get('cta');
        $cta = $text($c, $d['cta'], ['title' => 100, 'text' => 300, 'button_label' => 30]);
        $cta['button_url'] = array_key_exists('button_url', $c) ? self::url($c['button_url']) : $d['cta']['button_url'];

        $n = $get('navbar');
        $navbar = [
            'links' => $list($n['links'] ?? null, 8, fn (array $l): ?array => self::str($l['label'] ?? '', 30) === '' || self::url($l['url'] ?? '') === '' ? null
                : ['label' => self::str($l['label'], 30), 'url' => self::url($l['url']), 'new_tab' => self::bool($l['new_tab'] ?? false, false)], $d['navbar']['links']),
            'mode_toggle' => self::bool($n['mode_toggle'] ?? null, true),
            'style' => in_array($n['style'] ?? '', self::NAV_STYLES, true) ? (string) $n['style'] : 'solid',
            'auto_hide' => self::bool($n['auto_hide'] ?? null, false),
            'cta_label' => self::str($n['cta_label'] ?? '', 30),
            'cta_url' => array_key_exists('cta_url', $n) ? self::url($n['cta_url']) : '#plans',
        ];

        $ft = $get('footer');
        $footer = $text($ft, $d['footer'], ['about' => 400, 'copyright' => 120, 'address' => 200]);
        $footer['email'] = array_key_exists('email', $ft) && filter_var($ft['email'], FILTER_VALIDATE_EMAIL) ? (string) $ft['email'] : '';
        $footer['columns'] = $list($ft['columns'] ?? null, 4, fn (array $col): ?array => self::str($col['title'] ?? '', 40) === '' ? null : [
            'title' => self::str($col['title'], 40),
            'links' => (function () use ($col): array {
                $links = [];
                foreach (array_slice(is_array($col['links'] ?? null) ? array_values($col['links']) : [], 0, 10) as $l) {
                    if (is_array($l) && self::str($l['label'] ?? '', 40) !== '' && self::url($l['url'] ?? '') !== '') {
                        $links[] = ['label' => self::str($l['label'], 40), 'url' => self::url($l['url'])];
                    }
                }

                return $links;
            })(),
        ], $d['footer']['columns']);
        $footer['legal'] = $list($ft['legal'] ?? null, 6, fn (array $l): ?array => self::str($l['label'] ?? '', 40) === '' || self::url($l['url'] ?? '') === '' ? null
            : ['label' => self::str($l['label'], 40), 'url' => self::url($l['url'])], []);
        $footer['socials'] = $list($ft['socials'] ?? null, 10, fn (array $s): ?array => self::url($s['url'] ?? '') === '' ? null
            : ['icon' => in_array($s['icon'] ?? '', self::SOCIALS, true) ? $s['icon'] : 'globe', 'url' => self::url($s['url'])], $d['footer']['socials']);

        $seo = $text($get('seo'), $d['seo'], ['title' => 80, 'description' => 300]);

        // ---- 1.8.38 new sections
        $st = $get('stats');
        $stats = $text($st, $d['stats'], ['title' => 80, 'subtitle' => 300]);
        $stats['live'] = self::bool($st['live'] ?? null, true);
        $stats['items'] = $list($st['items'] ?? null, 6, fn (array $i): ?array => self::str($i['value'] ?? '', 24) === '' ? null
            : ['icon' => self::icon($i['icon'] ?? '', 'star'), 'value' => self::str($i['value'], 24), 'label' => self::str($i['label'] ?? '', 50)], $d['stats']['items']);

        $sp = $get('steps');
        $steps = $text($sp, $d['steps'], ['title' => 80, 'subtitle' => 300]);
        $steps['items'] = $list($sp['items'] ?? null, 6, fn (array $i): ?array => self::str($i['title'] ?? '', 60) === '' ? null
            : ['icon' => self::icon($i['icon'] ?? '', 'circle'), 'title' => self::str($i['title'], 60), 'text' => self::str($i['text'] ?? '', 300)], $d['steps']['items']);

        $hw = $get('hardware');
        $hardware = $text($hw, $d['hardware'], ['title' => 80, 'subtitle' => 300]);
        $hardware['image'] = array_key_exists('image', $hw) ? self::image($hw['image']) : '';
        $hardware['items'] = $list($hw['items'] ?? null, 9, fn (array $i): ?array => self::str($i['title'] ?? '', 60) === '' ? null
            : ['icon' => self::icon($i['icon'] ?? '', 'microchip'), 'title' => self::str($i['title'], 60), 'text' => self::str($i['text'] ?? '', 300), 'spec' => self::str($i['spec'] ?? '', 24)], $d['hardware']['items']);

        $pn = $get('panel');
        $panel = $text($pn, $d['panel'], ['title' => 80, 'subtitle' => 300, 'button_label' => 30]);
        $panel['image'] = array_key_exists('image', $pn) ? self::image($pn['image']) : '';
        $panel['button_url'] = array_key_exists('button_url', $pn) ? self::url($pn['button_url']) : $d['panel']['button_url'];
        $panel['items'] = $list($pn['items'] ?? null, 10, fn (array $i): ?array => self::str($i['title'] ?? '', 60) === '' ? null
            : ['icon' => self::icon($i['icon'] ?? '', 'check'), 'title' => self::str($i['title'], 60)], $d['panel']['items']);

        $pt = $get('partners');
        $partners = $text($pt, $d['partners'], ['title' => 80, 'subtitle' => 300]);
        $partners['items'] = $list($pt['items'] ?? null, 24, fn (array $i): ?array => self::image($i['image'] ?? '') === '' && self::str($i['name'] ?? '', 40) === '' ? null
            : ['name' => self::str($i['name'] ?? '', 40), 'image' => self::image($i['image'] ?? ''), 'url' => self::url($i['url'] ?? '')], []);

        $vd = $get('video');
        $video = $text($vd, $d['video'], ['title' => 80, 'subtitle' => 300]);
        $vurl = is_scalar($vd['url'] ?? null) ? trim((string) $vd['url']) : '';
        $video['url'] = NexoraSettings::youtubeId($vurl) !== '' ? mb_substr($vurl, 0, 300) : (preg_match('~^(/nexora/[A-Za-z0-9/._-]+|https://[^\s"\'<>()]+)\.(mp4|webm)$~i', $vurl) ? mb_substr($vurl, 0, 300) : '');

        $su = $get('support');
        $support = $text($su, $d['support'], ['title' => 80, 'subtitle' => 300, 'badge' => 80]);
        $support['items'] = $list($su['items'] ?? null, 6, fn (array $i): ?array => self::str($i['title'] ?? '', 60) === '' ? null
            : ['icon' => self::icon($i['icon'] ?? '', 'headset'), 'title' => self::str($i['title'], 60), 'text' => self::str($i['text'] ?? '', 300),
                'label' => self::str($i['label'] ?? '', 30), 'url' => self::url($i['url'] ?? '')], $d['support']['items']);

        $pr = $get('promo');
        $promo = $text($pr, $d['promo'], ['title' => 80, 'text' => 300, 'code' => 30, 'button_label' => 30]);
        $promo['ends'] = is_scalar($pr['ends'] ?? null) && preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/', (string) $pr['ends']) ? (string) $pr['ends'] : '';
        $promo['button_url'] = array_key_exists('button_url', $pr) ? self::url($pr['button_url']) : $d['promo']['button_url'];

        $cp = $get('compare');
        $compare = $text($cp, $d['compare'], ['title' => 80, 'subtitle' => 300, 'col_us' => 40, 'col_them' => 40]);
        $compare['rows'] = $list($cp['rows'] ?? null, 16, fn (array $r): ?array => self::str($r['label'] ?? '', 80) === '' ? null
            : ['label' => self::str($r['label'], 80), 'us' => self::str($r['us'] ?? 'yes', 40), 'them' => self::str($r['them'] ?? 'no', 40)], $d['compare']['rows']);

        $ti = $get('textimage');
        $textimage = ['items' => $list($ti['items'] ?? null, 6, fn (array $i): ?array => self::str($i['title'] ?? '', 80) === '' ? null : [
            'title' => self::str($i['title'], 80), 'text' => self::str($i['text'] ?? '', 1200), 'image' => self::image($i['image'] ?? ''),
            'button_label' => self::str($i['button_label'] ?? '', 30), 'button_url' => self::url($i['button_url'] ?? ''),
        ], $d['textimage']['items'])];

        $help = $text($get('help'), $d['help'], ['title' => 80, 'subtitle' => 300]);
        $finder = $text($get('finder'), $d['finder'], ['title' => 80, 'subtitle' => 300]);

        $ds = $get('design');
        $dd = $d['design'];
        $pick = static fn (string $k, array $allowed): string => in_array($ds[$k] ?? null, $allowed, true) ? (string) $ds[$k] : (string) $dd[$k];
        $num = static fn (string $k, int $min, int $max): int => isset($ds[$k]) && is_numeric($ds[$k]) ? max($min, min($max, (int) $ds[$k])) : (int) $dd[$k];
        $design = [
            'width' => $pick('width', ['normal', 'wide', 'full']),
            'radius' => $num('radius', 0, 28),
            'spacing' => $pick('spacing', ['compact', 'normal', 'roomy']),
            'cards' => $pick('cards', ['bordered', 'flat', 'raised', 'outline']),
            'buttons' => $pick('buttons', ['rounded', 'pill', 'square']),
            'headings' => $pick('headings', ['bold', 'light', 'caps']),
            'align' => $pick('align', ['center', 'left']),
            'alt' => self::bool($ds['alt'] ?? null, false),
            'pattern' => $pick('pattern', ['none', 'grid', 'dots', 'lines']),
            'reveal' => $pick('reveal', ['rise', 'fade', 'zoom', 'none']),
            'hero_height' => $pick('hero_height', ['auto', 'compact', 'tall', 'screen']),
            'dividers' => self::bool($ds['dividers'] ?? null, true),
            'scale' => $num('scale', 85, 120),
            'glow' => self::bool($ds['glow'] ?? null, false),
            'eyebrow' => self::bool($ds['eyebrow'] ?? null, true),
            'hover' => self::bool($ds['hover'] ?? null, true),
            // 1.8.38
            'font' => is_string($ds['font'] ?? null) && ($ds['font'] === 'theme' || Fonts::exists($ds['font'])) ? $ds['font'] : 'theme',
            'colors' => $pick('colors', ['theme', 'own']),
            'primary' => is_string($ds['primary'] ?? null) && preg_match('/^#[0-9a-fA-F]{6}$/', $ds['primary']) ? strtolower($ds['primary']) : (string) $dd['primary'],
            'accent' => is_string($ds['accent'] ?? null) && preg_match('/^#[0-9a-fA-F]{6}$/', $ds['accent']) ? strtolower($ds['accent']) : (string) $dd['accent'],
            'btn_fill' => $pick('btn_fill', ['gradient', 'solid', 'outline', 'glass']),
            'hero_bg' => $pick('hero_bg', ['image', 'gradient', 'mesh', 'solid', 'video']),
            'hero_video' => is_scalar($ds['hero_video'] ?? null) && preg_match('~^(/nexora/[A-Za-z0-9/._-]+|https://[^\s"\'<>()]+)\.(mp4|webm)$~i', trim((string) $ds['hero_video'])) ? mb_substr(trim((string) $ds['hero_video']), 0, 300) : '',
            'footer' => $pick('footer', ['columns', 'centered', 'minimal']),
            'back_top' => self::bool($ds['back_top'] ?? null, true),
            'body_size' => $num('body_size', 14, 18),
            'float' => (function () use ($ds): array {
                $f = is_array($ds['float'] ?? null) ? $ds['float'] : [];

                return [
                    'on' => self::bool($f['on'] ?? null, false),
                    'icon' => in_array($f['icon'] ?? '', ['discord', 'headset', 'comments', 'ticket', 'envelope', 'life-ring', 'cart-shopping'], true) ? (string) $f['icon'] : 'discord',
                    'label' => self::str($f['label'] ?? 'Support', 24),
                    'url' => self::url($f['url'] ?? ''),
                ];
            })(),
        ];

        $tr = $get('i18n');
        $codes = NexoraSettings::LANGUAGE_CODES;
        $i18n = [
            'source' => in_array($tr['source'] ?? '', $codes, true) ? (string) $tr['source'] : 'en',
            'auto' => self::bool($tr['auto'] ?? null, true),
            'custom' => $list($tr['custom'] ?? null, 600, fn (array $r): ?array => ! in_array($r['lang'] ?? '', $codes, true)
                || self::str($r['from'] ?? '', 600) === '' || self::str($r['to'] ?? '', 600) === '' ? null
                : ['lang' => (string) $r['lang'], 'from' => self::str($r['from'], 600), 'to' => self::str($r['to'], 600)], []),
        ];

        return compact('brand', 'hero', 'sections', 'features', 'games', 'plans', 'news', 'discord', 'locations', 'reviews', 'faq', 'cta', 'announce', 'navbar', 'footer', 'seo', 'design', 'i18n',
            'stats', 'steps', 'hardware', 'panel', 'partners', 'video', 'support', 'promo', 'compare', 'textimage', 'help', 'finder');
    }

    /**
     * Game Slider settings (1.65.0).
     *
     * @param  array<string, mixed>  $sl
     * @param  array<string, mixed>  $d
     * @return array<string, mixed>
     */
    private static function cleanSlider(array $sl, array $d): array
    {
        $str = static fn (string $k, int $max): string => array_key_exists($k, $sl) ? self::str($sl[$k], $max) : (string) $d[$k];
        $pick = static fn (string $k, array $allowed): string => in_array($sl[$k] ?? '', $allowed, true) ? (string) $sl[$k] : (string) $d[$k];
        $overrides = [];
        foreach (array_slice(is_array($sl['overrides'] ?? null) ? array_values($sl['overrides']) : [], 0, 60) as $o) {
            $id = is_array($o) ? (int) ($o['id'] ?? 0) : 0;
            if ($id <= 0) {
                continue;
            }
            $overrides[] = [
                'id' => $id,
                'title' => self::str($o['title'] ?? '', 80),
                'image' => self::image($o['image'] ?? ''),
                'subtitle' => self::str($o['subtitle'] ?? '', 120),
            ];
        }

        return [
            'games' => array_values(array_unique(array_filter(array_map('intval', is_array($sl['games'] ?? null) ? $sl['games'] : []), fn (int $v): bool => $v > 0))),
            'autoplay' => self::bool($sl['autoplay'] ?? null, (bool) $d['autoplay']),
            'interval' => isset($sl['interval']) && is_numeric($sl['interval']) ? max(3, min(30, (int) $sl['interval'])) : (int) $d['interval'],
            'title' => $str('title', 80),
            'price_text' => $str('price_text', 120),
            'button_label' => $str('button_label', 30),
            'second_label' => $str('second_label', 30),
            'second_url' => array_key_exists('second_url', $sl) ? self::url($sl['second_url']) : '',
            'note' => $str('note', 80),
            'note_icon' => self::icon($sl['note_icon'] ?? '', (string) $d['note_icon']),
            'flags' => self::bool($sl['flags'] ?? null, (bool) $d['flags']),
            'style' => $pick('style', ['bold', 'clean']),
            'align' => $pick('align', ['left', 'center']),
            'height' => $pick('height', ['medium', 'tall', 'full']),
            'overlay' => isset($sl['overlay']) && is_numeric($sl['overlay']) ? max(0, min(95, (int) $sl['overlay'])) : (int) $d['overlay'],
            'effect' => $pick('effect', ['fade', 'slide', 'zoom']),
            'overrides' => $overrides,
        ];
    }

    /**
     * The slides of the Game Slider: one per game for sale (category of the Billing Module with plans),
     * with its background, the countries it can be ordered in and the lowest price per month.
     *
     * @param  list<array<string, mixed>>  $catalog  BillingModule::catalog() (categories with plans)
     * @return list<array<string, mixed>>
     */
    public function slides(array $config, array $catalog, string $currency, bool $signedIn): array
    {
        $sl = $config['hero']['slider'];
        $byId = [];
        foreach ($catalog as $cat) {
            $byId[(int) $cat['id']] = $cat;
        }
        $order = $sl['games'] !== [] ? array_values(array_filter($sl['games'], fn (int $id): bool => isset($byId[$id]))) : array_keys($byId);
        $overrides = [];
        foreach ($sl['overrides'] as $o) {
            $overrides[(int) $o['id']] = $o;
        }

        // Countries per category: the locations of the nodes its plans may use.
        $nodeLocation = [];
        $locationCountry = [];
        try {
            $nodeLocation = DB::table('nodes')->pluck('location_id', 'id')->map(fn ($v): int => (int) $v)->all();
            foreach (DB::table('locations')->get(['id', 'short']) as $l) {
                $locationCountry[(int) $l->id] = FreeServers::country((string) $l->short);
            }
        } catch (Throwable) {
            // no flags then
        }
        $planNodes = [];
        try {
            foreach (DB::table(BillingModule::T_PLANS)->where('visible', true)->get(['id', 'nodes']) as $p) {
                $ids = BillingModule::idList((string) $p->nodes);
                $planNodes[(int) $p->id] = $ids !== [] ? $ids : array_keys($nodeLocation);
            }
        } catch (Throwable) {
            $planNodes = [];
        }

        $out = [];
        foreach ($order as $id) {
            $cat = $byId[$id];
            $o = $overrides[$id] ?? null;
            $countries = [];
            foreach ($cat['items'] as $plan) {
                foreach ($planNodes[(int) $plan['id']] ?? [] as $node) {
                    $cc = $locationCountry[$nodeLocation[$node] ?? 0] ?? '';
                    if ($cc !== '' && preg_match('/^[a-z]{2}$/', $cc)) {
                        $countries[$cc] = true;
                    }
                }
            }
            $image = ($o['image'] ?? '') !== '' ? $o['image']
                : ($cat['image'] ?: (($cat['items'][0]['image'] ?? '') ?: (string) ($cat['items'][0]['egg']['image'] ?? '')));
            $price = $cat['from'] !== null ? self::price((int) $cat['from'], $currency) : '';
            $title = ($o['title'] ?? '') !== '' ? $o['title'] : str_replace('{game}', (string) $cat['name'], $sl['title']);
            $target = '/?billing=games&cat=' . $id;
            $out[] = [
                'id' => $id,
                'name' => (string) $cat['name'],
                'title' => $title,
                // The template, so another language can translate "{game} Hosting" (empty: own title of this game).
                'title_tpl' => ($o['title'] ?? '') !== '' ? '' : $sl['title'],
                'subtitle' => (string) ($o['subtitle'] ?? ''),
                'image' => $image,
                'icon' => (string) ($cat['icon'] ?: 'gamepad'),
                'accent' => (string) ($cat['accent'] ?? ''),
                'countries' => array_slice(array_keys($countries), 0, 24),
                'price' => $price,
                'price_text' => $price !== '' && $sl['price_text'] !== '' ? str_replace('{price}', $price, $sl['price_text']) : '',
                'order_url' => $signedIn ? $target : CustomRoutes::url('login') . '?redirect=' . rawurlencode($target),
            ];
        }

        return $out;
    }

    /* ------------------------------------------------------------------ data for the page */

    public function siteName(array $config): string
    {
        $name = $config['brand']['name'] ?? '';
        if ($name === '') {
            $name = $this->settings->get('site_name') ?: (string) config('app.name', 'Pterodactyl');
        }

        return $name;
    }

    /**
     * The text shown next to the logo on the website (navbar and footer): the website name, else the Site Name
     * from Theme Editor -> Brand. Empty = only the logo is shown (no fallback to the panel name).
     */
    public function brandText(array $config): string
    {
        $name = trim((string) ($config['brand']['name'] ?? ''));

        return $name !== '' ? $name : trim((string) $this->settings->get('site_name'));
    }

    /** Logo for light mode ('' = the dark mode logo is used in both modes). */
    public function logoLight(): string
    {
        return $this->settings->get('logo_light');
    }

    public function logo(): string
    {
        $logo = $this->settings->get('logo_dark');

        return $logo !== '' ? $logo : '/nexora/logo.png';
    }

    /** @return list<array<string, mixed>> visible pages for menus */
    public function pages(): array
    {
        try {
            return DB::table('nexora_pages')->where('visible', true)->orderBy('sort')->orderBy('id')->get()
                ->map(fn ($p): array => [
                    'slug' => (string) $p->slug,
                    'title' => (string) $p->title,
                    'type' => (string) $p->type,
                    'url' => $p->type === 'redirect' ? (string) $p->url : '/home/' . $p->slug,
                    'new_tab' => (bool) $p->new_tab,
                    'place' => (string) $p->place,
                ])->all();
        } catch (Throwable) {
            return [];
        }
    }

    /** Games for the "Games we host" section. @return list<array<string, mixed>> */
    public function games(array $config): array
    {
        $ids = $config['games']['eggs'] ?? [];
        try {
            if ($ids === [] && Schema::hasTable(BillingModule::T_PLANS)) {
                $ids = DB::table(BillingModule::T_PLANS)->where('visible', true)->distinct()->pluck('egg_id')->map(fn ($v): int => (int) $v)->all();
            }
            $q = DB::table('eggs')->orderBy('name');
            if ($ids !== []) {
                $q->whereIn('id', $ids);
            }
            $out = [];
            foreach ($q->limit((int) ($config['games']['max'] ?? 18))->get(['id', 'name', 'description']) as $egg) {
                $group = EggGroups::for((int) $egg->id);
                $look = $this->settings->eggLook((int) $egg->id, (string) $egg->name, $group);
                $out[] = [
                    'id' => (int) $egg->id,
                    'name' => (string) $egg->name,
                    'group' => $group,
                    'description' => mb_substr(trim(strip_tags((string) ($egg->description ?? ''))), 0, 120),
                    'image' => (string) ($look['image'] ?? ''),
                    'logo' => (string) ($look['logo'] ?? ''),
                    'kind' => is_array($look['kind'] ?? null) ? $look['kind'] : null,
                ];
            }

            return $out;
        } catch (Throwable) {
            return [];
        }
    }

    /** Locations that have nodes. @return list<array<string, mixed>> */
    public function locations(): array
    {
        try {
            $counts = DB::table('nodes')->selectRaw('location_id, COUNT(*) as c')->groupBy('location_id')->pluck('c', 'location_id');
            if ($counts->isEmpty()) {
                return [];
            }
            $names = function_exists('locale_get_display_region');
            // 1.8.39 Ping test: the Wings address of the nodes of every location (the browser of the visitor times them).
            $ping = [];
            foreach (DB::table('nodes')->get() as $n) {
                $port = (int) ($n->daemonListen ?? $n->daemon_listen ?? 8080);
                $ping[(int) $n->location_id][] = sprintf('%s://%s:%d', ($n->scheme ?? 'https') === 'http' ? 'http' : 'https', (string) $n->fqdn, $port);
            }
            $out = [];
            foreach (DB::table('locations')->whereIn('id', $counts->keys()->all())->orderBy('short')->get(['id', 'short', 'long']) as $l) {
                $cc = FreeServers::country((string) $l->short);
                $country = '';
                if ($cc !== '' && $names) {
                    $country = (string) locale_get_display_region('-' . strtoupper($cc), 'en');
                    $country = $country === strtoupper($cc) ? '' : $country;
                }
                $out[] = [
                    'short' => (string) $l->short,
                    'long' => (string) ($l->long ?? ''),
                    'country' => $cc,
                    'country_name' => $country,
                    'nodes' => (int) ($counts[$l->id] ?? 0),
                    'ping' => array_slice($ping[(int) $l->id] ?? [], 0, 3),
                ];
            }

            return $out;
        } catch (Throwable) {
            return [];
        }
    }

    /** @return list<array<string, mixed>> */
    public function reviews(): array
    {
        try {
            return DB::table('nexora_reviews')->where('approved', true)->orderBy('sort')->orderByDesc('id')->limit(30)->get()
                ->map(fn ($r): array => [
                    'name' => (string) $r->name,
                    'subtitle' => (string) $r->subtitle,
                    'avatar' => (string) ($r->avatar !== '' ? $r->avatar : ($r->user_id ? \Pterodactyl\Http\Controllers\Nexora\AccountController::avatarFor((int) $r->user_id) : '')),
                    'rating' => max(1, min(5, (int) $r->rating)),
                    'text' => (string) $r->text,
                    'date' => $r->created_at ? \Carbon\CarbonImmutable::parse((string) $r->created_at)->format('M Y') : '',
                ])->all();
        } catch (Throwable) {
            return [];
        }
    }

    /** "€9.00", "$9.00", "£9.00", or "9.00 RSD". */
    public static function price(int $cents, string $currency): string
    {
        $zero = in_array($currency, BillingModule::ZERO_DECIMAL, true);
        $n = number_format($cents / 100, $zero ? 0 : 2, '.', ',');
        $sym = ['EUR' => '€', 'USD' => '$', 'GBP' => '£', 'CAD' => 'C$', 'AUD' => 'A$', 'NZD' => 'NZ$', 'BRL' => 'R$', 'INR' => '₹', 'TRY' => '₺', 'PLN' => 'zł'][$currency] ?? null;

        return $sym === null ? $n . ' ' . $currency : (in_array($currency, ['PLN'], true) ? $n . ' ' . $sym : $sym . $n);
    }

    /** Markdown of a page as safe HTML (raw HTML is removed). */
    public static function markdown(string $text): string
    {
        return Str::markdown($text, ['html_input' => 'strip', 'allow_unsafe_links' => false]);
    }

    /** Where the order button of a plan leads (sign in first for guests). */
    public static function orderUrl(int $category, int $plan, bool $signedIn): string
    {
        $target = '/?billing=games&cat=' . $category . '&plan=' . $plan;

        return $signedIn ? $target : CustomRoutes::url('login') . '?redirect=' . rawurlencode($target);
    }
}
