<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. See LICENSE.txt.
 * Modifying, removing or bypassing the license system or these notices violates the license.
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;
use Throwable;

/**
 * 1.8.41 Nexora Premium Addons.
 *
 * Premium addons are sold separately on Pteromarket and are NOT part of the theme package. 1.8.43: the buyer gets a
 * package sealed for their panel and uploads the zip in Admin → Extensions → Nexora Premium Addons → Upload Addon
 * (PremiumInstaller puts it into <panel>/nexora-addons/<id>/). No license key is asked: the addon runs while the
 * panel's Nexora theme license is active. The theme loads PHP routes (backend/routes.php, backend/public.php), the
 * built script and styles (dist/addon.js, dist/addon.css), extra settings and extra Looks (addon.json).
 *
 * This class holds the catalog shown in the Theme Editor and the admin area, the checkout (PayPal now, Tebex once its
 * store links are set below), the orders of this panel, and the seal / license state of every installed addon.
 */
final class Premium
{
    /** Price of "All Premium Addons - Lifetime" (USD). */
    public const string BUNDLE_PRICE = '39.98';

    public const string CURRENCY = 'USD';

    /** Where buyers open a ticket to get their addons activated. */
    public const string TICKET_URL = 'https://pteromarket.com/tickets';

    public const string STORE_URL = 'https://pteromarket.com';

    /**
     * Tebex checkout links per item ('' = not set up yet, only PayPal is offered).
     * Example: 'bundle' => 'https://your-store.tebex.io/package/1234567'.
     */
    private const array TEBEX = [
        'bundle' => '', 'widgets' => '', 'restarts' => '', 'deck' => '', 'looks' => '',
        'personalize' => '', 'spotlight' => '', 'branding' => '', 'broadcast' => '',
    ];

    /** Seller account, stored scrambled (decoded only to build the checkout form). */
    private const array SELLER = [25, 82, 18, 86, 19, 77, 72, 48, 27, 80, 1, 1, 70, 28, 30, 17, 91, 64];

    private const string SELLER_SALT = 'n3x0r4-pr3m';

    /** Public key of the Pteromarket package signer (Ed25519): every delivered addon package carries a seal made with it. */
    private const string SIGNER = 'QUf2fuUEPpwmGkR43X2YRqTVY+EWeCQfYfAEaGyO9R0=';

    private static ?array $installed = null;

    private static bool $booted = false;

    /* ------------------------------------------------------------------ catalog */

    /**
     * The premium addons for sale. Keep ids in sync with the addon packages (addon.json "id").
     *
     * @return array<string, array<string, mixed>>
     */
    public static function catalog(): array
    {
        return [
            'widgets' => [
                'name' => 'Live Server Widgets', 'price' => '14.99', 'icon' => 'signal-stream', 'accent' => '#22c55e',
                'tagline' => 'Live status badges and cards your customers put on their websites, forums and Discord.',
                'features' => [
                    'Status badge (SVG) with players online, for READMEs, forums and stores',
                    'Live server card to embed with one iframe: name, status, players, address, copy button',
                    'JSON feed for developers and Discord bots',
                    'Dark, light and transparent styles, custom accent colour',
                    'Real player counts: Minecraft ping and Steam query, cached for speed',
                    'Every widget has its own secret link, regenerate it any time',
                ],
            ],
            'restarts' => [
                'name' => 'Smart Restarts', 'price' => '9.99', 'icon' => 'clock-rotate-left', 'accent' => '#f59e0b',
                'tagline' => 'Scheduled restarts with in-game countdown warnings, set up in seconds.',
                'features' => [
                    'Daily or weekly restarts at the times you pick',
                    'Countdown messages in chat: 15, 10, 5, 1 minute and 30 seconds before',
                    'Saves the world before restarting (Minecraft, Rust, ARK, Palworld...)',
                    'Game presets with the right commands, fully editable',
                    '"Restart now with countdown" button',
                    'Uses the panel\'s own schedules: nothing extra runs on the node',
                ],
            ],
            'deck' => [
                'name' => 'Command Deck', 'price' => '9.99', 'icon' => 'gamepad', 'accent' => '#8b5cf6',
                'tagline' => 'A board of one-click console commands and macros for every game server.',
                'features' => [
                    'Buttons for the commands you use every day, in your own groups and colours',
                    'Macros: several commands in a row with delays',
                    'Variables like {player} and {amount}: asked when you click',
                    'Ready-made libraries for Minecraft, FiveM, Rust and ARK',
                    'Shared with everyone who manages the server, keyboard shortcuts 1-9',
                    'History of sent commands with one-click resend',
                ],
            ],
            'looks' => [
                'name' => 'Premium Looks Pack', 'price' => '12.99', 'icon' => 'palette', 'accent' => '#ec4899',
                'tagline' => 'Eight complete premium designs for the whole panel, applied in one click.',
                'features' => [
                    'Obsidian, Arctic Pro, Sakura, Carbon Esports, Emerald Ops, Royal Navy, Sandstone and Mono Studio',
                    'Each sets colours, light mode, fonts, sidebar, cards, charts, console and sign in page',
                    'Clean designs without glow, made for serious hosting brands',
                    'Shows up in Theme Editor → Looks with a Premium badge',
                    'Fully editable after applying, like every Look',
                ],
            ],
            'personalize' => [
                'name' => 'Personalize', 'price' => '12.99', 'icon' => 'sliders', 'accent' => '#06b6d4',
                'tagline' => 'Every customer makes the panel their own: colours, wallpaper, density and font size.',
                'features' => [
                    'A Personalize panel for every user, opened from the top bar or with Alt+P',
                    'Accent colour from your palette or a free colour picker (you decide)',
                    'Wallpapers: your own gallery, the customer\'s own image link, or plain',
                    'Density, font size, corner style, sidebar width and reduced motion',
                    'High contrast and colour-blind friendly status colours',
                    'Saved on the account: the same look on every device, applied before the page paints',
                ],
            ],
            'spotlight' => [
                'name' => 'Spotlight', 'price' => '9.99', 'icon' => 'magnifying-glass', 'accent' => '#3b82f6',
                'tagline' => 'Ctrl+K command palette: jump anywhere and control servers without touching the mouse.',
                'features' => [
                    'Search every server, every server page and every panel page in one box',
                    'Start, restart, stop and kill from the keyboard, with confirmation',
                    'Send a console command to any server: "> say hello" on the selected one',
                    'Copy a server address, open files, backups or the console in one step',
                    'Recent and pinned items, fuzzy search, full keyboard control',
                    'Admin commands for administrators: users, nodes, servers, Theme Editor',
                ],
            ],
            'branding' => [
                'name' => 'Server Branding', 'price' => '9.99', 'icon' => 'image', 'accent' => '#f97316',
                'tagline' => 'Customers brand their own servers: banner, icon, colour and tagline on cards and pages.',
                'features' => [
                    'Upload a banner and an icon per server (PNG, JPG, WEBP, GIF)',
                    'Accent colour and a short tagline under the server name',
                    'Shows on the dashboard cards and the server header',
                    'Only the owner and subusers with settings rights can change it',
                    'Size and type checks, images re-encoded on the panel for safety',
                    'You choose who may use it and the largest upload size',
                ],
            ],
            'broadcast' => [
                'name' => 'Broadcast Center', 'price' => '9.99', 'icon' => 'bullhorn', 'accent' => '#ef4444',
                'tagline' => 'Targeted announcements as bars, pop-ups and toasts, scheduled ahead, with read stats.',
                'features' => [
                    'Top bar, centered pop-up or corner toast, in info, success, warning or critical tone',
                    'Target everyone, administrators, customers, or customers on chosen nodes or games',
                    'Start and end time: maintenance notices go up and down by themselves',
                    'Button with your link, dismissible or pinned, show once or every visit',
                    'Seen and dismissed counts for every message',
                    'Live preview while you write, managed on its own admin page',
                ],
            ],
        ];
    }

    /** @return array<string, mixed> */
    public static function bundle(): array
    {
        $sum = array_sum(array_map(static fn (array $a): float => (float) $a['price'], self::catalog()));

        return [
            'name' => 'All Premium Addons - Lifetime', 'price' => self::BUNDLE_PRICE, 'worth' => number_format($sum, 2, '.', ''),
            'tagline' => 'Every premium addon on this page, one payment, lifetime updates for this panel.',
        ];
    }

    public static function priceOf(string $item): ?string
    {
        if ($item === 'bundle') {
            return self::BUNDLE_PRICE;
        }

        return self::catalog()[$item]['price'] ?? null;
    }

    public static function nameOf(string $item): string
    {
        return $item === 'bundle' ? self::bundle()['name'] : (string) (self::catalog()[$item]['name'] ?? $item);
    }

    /* ------------------------------------------------------------------ checkout */

    /**
     * Starts an order and returns the fields of the PayPal checkout form. The addons are not activated by paying:
     * the buyer opens a ticket on Pteromarket with the order reference and gets the addon package and license key.
     *
     * @return array{ref: string, action: string, fields: array<string, string>, tebex: string}
     */
    public static function checkout(string $item, int $userId): array
    {
        $price = self::priceOf($item);
        if ($price === null) {
            throw new \InvalidArgumentException('Unknown item.');
        }
        $ref = 'NX-' . strtoupper(Str::random(4)) . '-' . strtoupper(Str::random(4));
        $panel = rtrim((string) config('app.url'), '/');
        $domain = (string) (parse_url($panel, PHP_URL_HOST) ?: $panel);

        self::saveOrder([
            'ref' => $ref, 'item' => $item, 'name' => self::nameOf($item), 'price' => $price, 'currency' => self::CURRENCY,
            'status' => 'started', 'user' => $userId, 'created' => time(), 'paid' => null, 'provider' => 'paypal', 'tx' => '',
        ]);

        return [
            'ref' => $ref,
            'action' => 'https://www.paypal.com/cgi-bin/webscr',
            'fields' => [
                'cmd' => '_xclick',
                // Scrambled for the trip to the browser; the editor unscrambles it right before the form is sent.
                'business' => self::scramble(self::seller()),
                'item_name' => 'Nexora ' . self::nameOf($item) . ' (' . $domain . ')',
                'item_number' => 'nexora-' . $item,
                'amount' => $price,
                'currency_code' => self::CURRENCY,
                'invoice' => $ref,
                'custom' => $ref . '|' . $domain,
                'no_shipping' => '1',
                'no_note' => '1',
                'rm' => '1',
                'charset' => 'utf-8',
                'return' => $panel . '/nexora/premium/thanks?ref=' . rawurlencode($ref),
                'cancel_return' => $panel . '/panel/extensions?nexora=premium',
            ],
            'tebex' => self::TEBEX[$item] ?? '',
        ];
    }

    /** The buyer came back from the payment page: the order counts as paid and waits for activation. */
    public static function returned(string $ref, array $query): ?array
    {
        $orders = self::orders();
        if (! isset($orders[$ref])) {
            return null;
        }
        $o = $orders[$ref];
        if ($o['status'] === 'started') {
            $o['status'] = 'paid';
            $o['paid'] = time();
            $o['tx'] = mb_substr(preg_replace('/[^A-Za-z0-9]/', '', (string) ($query['tx'] ?? $query['PayerID'] ?? '')) ?? '', 0, 40);
            $o['first_return'] = true;
            self::saveOrder($o);
        } else {
            $o['first_return'] = false;
        }

        return $o;
    }

    /** @return array<string, array<string, mixed>> newest first */
    public static function orders(): array
    {
        $data = self::readJson('orders.json');
        $out = [];
        foreach ($data as $ref => $o) {
            if (is_array($o) && is_string($ref) && preg_match('/^NX-[A-Z0-9]{4}-[A-Z0-9]{4}$/', $ref)) {
                $out[$ref] = $o;
            }
        }
        uasort($out, static fn (array $a, array $b): int => ($b['created'] ?? 0) <=> ($a['created'] ?? 0));

        return $out;
    }

    private static function saveOrder(array $order): void
    {
        $lock = Cache::lock('nexora:premium:orders', 5);
        $lock->block(5, function () use ($order): void {
            $all = self::readJson('orders.json');
            unset($order['first_return']);
            $all[$order['ref']] = $order;
            // Keep the last 200 orders; unpaid ones older than 30 days go.
            $all = array_filter($all, static fn ($o): bool => is_array($o) && (($o['status'] ?? '') !== 'started' || ($o['created'] ?? 0) > time() - 2592000));
            if (count($all) > 200) {
                uasort($all, static fn (array $a, array $b): int => ($b['created'] ?? 0) <=> ($a['created'] ?? 0));
                $all = array_slice($all, 0, 200, true);
            }
            self::writeJson('orders.json', $all);
        });
    }

    private static function seller(): string
    {
        $out = '';
        foreach (self::SELLER as $i => $b) {
            $out .= chr($b ^ ord(self::SELLER_SALT[$i % strlen(self::SELLER_SALT)]));
        }

        return $out;
    }

    /** Reversed base64 with a marker: unscrambled by the editor. */
    private static function scramble(string $v): string
    {
        return 'nx:' . strrev(base64_encode($v));
    }

    /* ------------------------------------------------------------------ installed addons */

    public static function dir(): string
    {
        return base_path('nexora-addons');
    }

    /**
     * Addons found in <panel>/nexora-addons/<id>/addon.json.
     *
     * @return array<string, array<string, mixed>>
     */
    public static function installed(): array
    {
        if (self::$installed !== null) {
            return self::$installed;
        }
        $out = [];
        try {
            foreach (glob(self::dir() . '/*/addon.json') ?: [] as $file) {
                $folder = basename(dirname($file));
                $json = json_decode((string) @file_get_contents($file), true);
                if (! is_array($json) || ! preg_match('/^[a-z][a-z0-9-]{1,30}$/', (string) ($json['id'] ?? '')) || $json['id'] !== $folder) {
                    continue;
                }
                $id = $json['id'];
                $out[$id] = [
                    'id' => $id,
                    'name' => mb_substr(strip_tags((string) ($json['name'] ?? $id)), 0, 60),
                    'version' => mb_substr(preg_replace('/[^0-9a-z.\-]/i', '', (string) ($json['version'] ?? '1.0.0')) ?? '', 0, 20),
                    'product' => preg_replace('/[^a-z0-9-]/', '', (string) ($json['product'] ?? 'nexora-addon-' . $id)) ?: 'nexora-addon-' . $id,
                    'requires' => (string) ($json['requires'] ?? ''),
                    'licensee' => mb_substr(strip_tags((string) ($json['licensee'] ?? '')), 0, 80),
                    'order' => mb_substr(strip_tags((string) ($json['order'] ?? '')), 0, 40),
                    'path' => dirname($file),
                    'js' => is_file(dirname($file) . '/dist/addon.js'),
                    'css' => is_file(dirname($file) . '/dist/addon.css'),
                    'routes' => is_file(dirname($file) . '/backend/routes.php'),
                    'public' => is_file(dirname($file) . '/backend/public.php'),
                    'looks' => is_file(dirname($file) . '/looks.json'),
                    'settings' => is_array($json['settings'] ?? null) ? $json['settings'] : [],
                    'admin_pages' => is_array($json['admin_pages'] ?? null) ? array_slice($json['admin_pages'], 0, 5) : [],
                    'theme_ok' => self::themeOk((string) ($json['requires'] ?? '')),
                    'seal' => self::readSeal($id, $json['seal'] ?? null),
                ];
            }
        } catch (Throwable) {
            // an unreadable folder must never break the panel
        }
        ksort($out);

        return self::$installed = $out;
    }

    /** Reads the addon folders again (after an upload or an uninstall). */
    public static function forget(): void
    {
        self::$installed = null;
    }

    private static function themeOk(string $requires): bool
    {
        if ($requires === '' || ! preg_match('/^\d+\.\d+\.\d+$/', $requires)) {
            return true;
        }
        $version = NexoraSettings::version();

        return $version === 'dev' || version_compare($version, $requires, '>=');
    }

    /** Installed, sealed for this panel, theme license active, switched on and made for this theme version. */
    public static function active(string $id): bool
    {
        return self::state($id)['code'] === 'active';
    }

    /** @return list<string> */
    public static function activeIds(): array
    {
        return array_values(array_filter(array_keys(self::installed()), [self::class, 'active']));
    }

    public static function disabled(string $id): bool
    {
        return (self::readJson('disabled.json')[$id] ?? false) === true;
    }

    public static function setDisabled(string $id, bool $off): void
    {
        $all = self::readJson('disabled.json');
        $all[$id] = $off;
        self::writeJson('disabled.json', array_filter($all));
    }

    /* ------------------------------------------------------------------ licenses (1.8.43: the theme license) */

    /**
     * 1.8.43: a premium addon needs no license key of its own. It runs while the Nexora license of this panel is
     * active (the same license the theme checks against Pteromarket), and only from a package that the seller sealed
     * for this panel: addon.json "seal" is signed with the Pteromarket key (Ed25519) and names the panel address and,
     * optionally, a fingerprint of the panel's Nexora license key. A copy sealed for another panel does not run here.
     *
     * When the store's license answer lists the addons of the license ("addons": ["widgets", ...] or ["bundle"]), an
     * addon that is not on the list stops as well. A store that does not send the list restricts nothing.
     *
     * @return array{code: string, message: string, seal: ?array<string, mixed>}
     */
    public static function state(string $id): array
    {
        $a = self::installed()[$id] ?? null;
        if ($a === null) {
            return ['code' => 'missing', 'message' => 'This addon is not installed.', 'seal' => null];
        }
        $seal = $a['seal'];
        $out = static fn (string $code, string $message) => ['code' => $code, 'message' => $message, 'seal' => $seal];
        if (! $a['theme_ok']) {
            return $out('theme_version', 'This addon needs Nexora ' . $a['requires'] . ' or newer. Update the theme first.');
        }
        if ($seal === null) {
            return $out('unsealed', 'This package is not sealed by Pteromarket. Upload the package you received in your Pteromarket ticket.');
        }
        if (! $seal['panel_ok']) {
            return $out('other_panel', 'This package was made for ' . $seal['panel'] . ', not for this panel (' . self::host((string) config('app.url')) . '). Ask for a package for this panel in your Pteromarket ticket.');
        }
        if (! $seal['license_ok']) {
            return $out('other_license', 'This package belongs to a different Nexora license than the one on this panel.');
        }
        if (! self::themeLicensed()) {
            return $out('theme_license', 'The Nexora license of this panel is not active. Premium addons run while the theme license is active.');
        }
        $owned = self::storeAddons();
        if ($owned !== null && ! in_array($id, $owned, true) && ! in_array('bundle', $owned, true) && ! in_array('all', $owned, true)) {
            return $out('not_owned', 'Pteromarket does not list this addon on the license of this panel.');
        }
        if (self::disabled($id)) {
            return $out('off', 'Switched off.');
        }

        return $out('active', 'Active.');
    }

    /** True while the panel's Nexora theme license is valid (grace and offline tolerance included). */
    public static function themeLicensed(): bool
    {
        try {
            return class_exists(Integrity::class) ? Integrity::ok() : true;
        } catch (Throwable) {
            return true;
        }
    }

    /** Addons the store lists on this panel's license, or null when the store does not say. @return list<string>|null */
    public static function storeAddons(): ?array
    {
        try {
            if (! class_exists(License::class)) {
                return null;
            }
            $list = License::status()['addons'] ?? null;
            if (! is_array($list)) {
                return null;
            }

            return array_values(array_filter(array_map(static fn ($v): string => strtolower(preg_replace('/^nexora-addons?-/', '', trim((string) $v)) ?? ''), $list)));
        } catch (Throwable) {
            return null;
        }
    }

    /** Lowercase host without "www." and port. */
    public static function host(string $url): string
    {
        $url = trim($url);
        if ($url === '') {
            return '';
        }
        $h = strtolower(rtrim((string) parse_url(preg_match('#^[a-z][a-z0-9+.-]*://#i', $url) ? $url : 'https://' . $url, PHP_URL_HOST), '.'));

        return (string) preg_replace('/^www\./', '', $h);
    }

    /** The text the seller signs: one line per field. */
    public static function sealText(array $seal): string
    {
        return implode("\n", [
            'NXSEAL1',
            (string) ($seal['id'] ?? ''),
            self::host((string) ($seal['panel'] ?? '')),
            (string) ($seal['license'] ?? ''),
            (string) ($seal['licensee'] ?? ''),
            (string) ($seal['order'] ?? ''),
            (string) (int) ($seal['issued'] ?? 0),
        ]);
    }

    /** Fingerprint of a Nexora license key, as the seller puts it into the seal. */
    public static function licenseHash(string $key): string
    {
        return hash('sha256', 'nexora-license|' . strtoupper(trim($key)));
    }

    /**
     * The checked seal of an addon.json, or null when it is missing or its signature is wrong.
     *
     * @return array{panel: string, licensee: string, order: string, issued: int, bound: bool, panel_ok: bool, license_ok: bool}|null
     */
    public static function readSeal(string $id, mixed $seal): ?array
    {
        try {
            if (! is_array($seal) || ! function_exists('sodium_crypto_sign_verify_detached') || ($seal['id'] ?? null) !== $id) {
                return null;
            }
            $sig = (string) base64_decode(strtr((string) ($seal['sig'] ?? ''), '-_', '+/'), true);
            if (strlen($sig) !== SODIUM_CRYPTO_SIGN_BYTES || ! sodium_crypto_sign_verify_detached($sig, self::sealText($seal), (string) base64_decode(self::SIGNER))) {
                return null;
            }
            $panel = self::host((string) ($seal['panel'] ?? ''));
            $license = strtolower((string) ($seal['license'] ?? ''));
            $current = self::host((string) config('app.url'));
            $themeKey = class_exists(License::class) ? trim((string) (License::local()['key'] ?? '')) : '';

            return [
                'panel' => $panel,
                'licensee' => mb_substr(strip_tags((string) ($seal['licensee'] ?? '')), 0, 80),
                'order' => mb_substr(strip_tags((string) ($seal['order'] ?? '')), 0, 40),
                'issued' => (int) ($seal['issued'] ?? 0),
                'bound' => $license !== '',
                'panel_ok' => $panel !== '' && $current !== '' && hash_equals($panel, $current),
                'license_ok' => $license === '' || ($themeKey !== '' && hash_equals($license, self::licenseHash($themeKey))),
            ];
        } catch (Throwable) {
            return null;
        }
    }

    /* ------------------------------------------------------------------ loading */

    /** Autoloader for the PHP classes of active addons: NexoraAddons\<Studly>\Foo → backend/src/Foo.php. */
    public static function boot(): void
    {
        if (self::$booted) {
            return;
        }
        self::$booted = true;
        spl_autoload_register(static function (string $class): void {
            if (! str_starts_with($class, 'NexoraAddons\\')) {
                return;
            }
            $parts = explode('\\', $class);
            if (count($parts) < 3) {
                return;
            }
            $id = Str::kebab($parts[1]);
            if (! self::active($id)) {
                return;
            }
            $rel = implode('/', array_slice($parts, 2));
            if (! preg_match('/^[A-Za-z0-9_\/]+$/', $rel)) {
                return;
            }
            $file = self::installed()[$id]['path'] . '/backend/src/' . $rel . '.php';
            if (is_file($file)) {
                require_once $file;
            }
        });
    }

    /** Route files of the active addons ('routes' = signed-in API, 'public' = public pages). @return array<string, string> id => file */
    public static function routeFiles(string $kind): array
    {
        $out = [];
        try {
            self::boot();
            foreach (self::activeIds() as $id) {
                $a = self::installed()[$id];
                if ($a[$kind] ?? false) {
                    $out[$id] = $a['path'] . '/backend/' . ($kind === 'public' ? 'public.php' : 'routes.php');
                }
            }
        } catch (Throwable) {
        }

        return $out;
    }

    /** Scripts and styles for the browser (only active addons). @return list<array{id: string, version: string, js: string, css: string, settings: array}> */
    public static function clientList(array $values): array
    {
        $out = [];
        try {
            foreach (self::activeIds() as $id) {
                $a = self::installed()[$id];
                $settings = [];
                foreach ($a['settings'] as $f) {
                    $key = (string) ($f['key'] ?? '');
                    if ($key !== '' && ($f['public'] ?? true) && str_starts_with($key, 'pa_' . str_replace('-', '_', $id) . '_')) {
                        $settings[$key] = (string) ($values[$key] ?? ($f['default'] ?? ''));
                    }
                }
                $v = rawurlencode($a['version']);
                $out[] = [
                    'id' => $id, 'version' => $a['version'],
                    'js' => $a['js'] ? "/nexora/addon-assets/{$id}/addon.js?v={$v}" : '',
                    'css' => $a['css'] ? "/nexora/addon-assets/{$id}/addon.css?v={$v}" : '',
                    'settings' => $settings,
                ];
            }
        } catch (Throwable) {
        }

        return $out;
    }

    /**
     * Theme Editor addon cards of active addons with settings (merged into the Addons list).
     *
     * @return list<array<string, mixed>>
     */
    public static function schemaAddons(): array
    {
        $out = [];
        try {
            foreach (self::activeIds() as $id) {
                $a = self::installed()[$id];
                $fields = [];
                $prefix = 'pa_' . str_replace('-', '_', $id) . '_';
                foreach ($a['settings'] as $f) {
                    $key = (string) ($f['key'] ?? '');
                    $type = (string) ($f['type'] ?? 'text');
                    if (! str_starts_with($key, $prefix) || ! in_array($type, ['toggle', 'text', 'textarea', 'select', 'color', 'range'], true)) {
                        continue;
                    }
                    $field = ['key' => $key, 'type' => $type, 'label' => mb_substr((string) ($f['label'] ?? $key), 0, 80), 'default' => (string) ($f['default'] ?? '')];
                    foreach (['help', 'placeholder'] as $k) {
                        if (isset($f[$k])) {
                            $field[$k] = mb_substr((string) $f[$k], 0, 400);
                        }
                    }
                    if ($type === 'select' && is_array($f['options'] ?? null)) {
                        $field['options'] = array_map('strval', $f['options']);
                    }
                    if ($type === 'range') {
                        foreach (['min', 'max', 'step'] as $k) {
                            $field[$k] = (int) ($f[$k] ?? 0);
                        }
                        $field['unit'] = (string) ($f['unit'] ?? '');
                    }
                    $fields[] = $field;
                }
                $cat = self::catalog()[$id] ?? null;
                $out[] = [
                    'id' => 'premium-' . $id, 'logo' => 'premium', 'title' => $a['name'], 'tag' => 'Addon',
                    'text' => (string) ($cat['tagline'] ?? 'Premium addon.'),
                    'fields' => $fields !== [] ? $fields : [['type' => 'note', 'text' => 'This addon has no settings. Manage it in Theme Editor → Premium.']],
                ];
            }
        } catch (Throwable) {
        }

        return $out;
    }

    /** Extra Looks of active addons (looks.json: name => {description, tags, values}). @return array<string, array<string, mixed>> */
    public static function looks(array $base): array
    {
        $out = [];
        try {
            foreach (self::activeIds() as $id) {
                $a = self::installed()[$id];
                if (! $a['looks']) {
                    continue;
                }
                $json = json_decode((string) @file_get_contents($a['path'] . '/looks.json'), true);
                foreach (is_array($json) ? $json : [] as $name => $look) {
                    if (! is_string($name) || ! is_array($look) || ! is_array($look['values'] ?? null)) {
                        continue;
                    }
                    $values = array_intersect_key(array_map('strval', array_filter($look['values'], 'is_scalar')), $base);
                    $out[mb_substr(strip_tags($name), 0, 40)] = [
                        'description' => mb_substr(strip_tags((string) ($look['description'] ?? '')), 0, 300),
                        'tags' => array_values(array_unique(array_merge(['premium'], array_map('strval', (array) ($look['tags'] ?? []))))),
                        'values' => array_merge($base, $values, ['preset' => 'Custom']),
                        'premium' => true,
                    ];
                }
            }
        } catch (Throwable) {
        }

        return $out;
    }

    /** Absolute path of an asset of an active addon, or null. */
    public static function asset(string $id, string $file): ?string
    {
        if (! preg_match('/^[a-z][a-z0-9-]{1,30}$/', $id) || ! preg_match('/^[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)*\.(js|css|svg|png|webp|jpg|woff2)$/', $file) || ! self::active($id)) {
            return null;
        }
        $base = realpath(self::installed()[$id]['path'] . '/dist');
        $path = $base ? realpath($base . '/' . $file) : false;

        return $path && str_starts_with($path, $base . DIRECTORY_SEPARATOR) && is_file($path) ? $path : null;
    }

    /* ------------------------------------------------------------------ storage */

    /** A storage folder for an addon's own data (storage/nexora/addons/<id>). */
    public static function dataDir(string $id): string
    {
        $dir = storage_path('nexora/addons/' . preg_replace('/[^a-z0-9-]/', '', $id));
        if (! is_dir($dir)) {
            @mkdir($dir, 0750, true);
        }

        return $dir;
    }

    private static function readJson(string $name): array
    {
        $file = storage_path('nexora/premium/' . $name);
        $data = is_file($file) ? json_decode((string) @file_get_contents($file), true) : null;

        return is_array($data) ? $data : [];
    }

    private static function writeJson(string $name, array $data): void
    {
        $dir = storage_path('nexora/premium');
        if (! is_dir($dir)) {
            @mkdir($dir, 0750, true);
        }
        $tmp = $dir . '/' . $name . '.' . Str::random(6) . '.tmp';
        file_put_contents($tmp, json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));
        @rename($tmp, $dir . '/' . $name);
    }
}
