<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:04704460f0
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Throwable;

/**
 * Storage for the Nexora theme settings (table `nexora_settings`). Secrets are stored
 * encrypted. Never expose `all()` to the browser: use `publicConfig()` instead.
 */
final class NexoraSettings
{
    /** Server card styles of the dashboard (Theme Editor -> Layout -> Server Card Style, and the users' own pick). */
    public const array CARD_STYLES = ['row', 'grid', 'banner', 'compact', 'showcase', 'poster', 'hud', 'arena', 'table', 'tile', 'split', 'minimal'];

    public const string MASK = '********';

    private const string UPLOAD_PREFIX = '/nexora/uploads/';

    /** @var array<string, string>|null */
    private ?array $cache = null;
    /** @var array{images: array<string,string>, logos: array<string,string>, kinds: array<string,string>}|null */
    private ?array $lookCache = null;

    /** @var array<string, string>|null 1.8.30: defaults + stored values, without the demo sandbox overlay */
    private ?array $base = null;

    /** @return array<string, string> */
    public function all(): array
    {
        if ($this->cache !== null) {
            return $this->cache;
        }

        if ($this->base === null) {
            $stored = [];
            try {
                foreach (DB::table('nexora_settings')->get() as $row) {
                    $value = (string) ($row->value ?? '');
                    if ($this->isSecret($row->key) && $value !== '') {
                        try {
                            $value = Crypt::decryptString($value);
                        } catch (Throwable) {
                            $value = '';
                        }
                    }
                    $stored[$row->key] = $value;
                }
            } catch (Throwable) {
                // Table is missing (theme not migrated yet): fall back to defaults.
            }
            $base = array_merge(NexoraSchema::defaults(), $stored);
            if (($base['ov_layout'] ?? '') === '') {
                $base['ov_layout'] = $this->initialOverviewLayout($base, $stored);
            }
            $this->base = $base;
        }

        // Demo account in the Theme Editor (sandbox mode): its own saved theme, only for itself.
        // 1.8.30: the settings are read once per request now (one shared instance, see routes/nexora.php), so the
        // overlay is added on every call: it depends on the session, which may not be started at the first call.
        $overlay = DemoTheme::overlay();
        if ($overlay === []) {
            return $this->base;
        }
        $merged = array_merge($this->base, $overlay);
        if (($merged['ov_layout'] ?? '') === '') {
            $merged['ov_layout'] = $this->base['ov_layout'];
        }

        return $this->cache = $merged;
    }

    /**
     * Overview layout when none was saved yet: panels that saved the old Overview switches keep
     * their look (same blocks, same order, same widths), everyone else gets the new default.
     *
     * @param  array<string, string>  $s
     * @param  array<string, string>  $stored
     */
    private function initialOverviewLayout(array $s, array $stored): string
    {
        $legacyKeys = ['ov_hero', 'ov_stats', 'ov_chart_cpu', 'ov_chart_memory', 'ov_chart_network', 'ov_chart_disk', 'ov_chart_columns', 'ov_info', 'ov_actions', 'ov_order'];
        if (! array_intersect_key($stored, array_flip($legacyKeys))) {
            return (string) $this->cleanOvLayout(array_map(
                static fn (array $b): array => ['id' => $b['id'], 'on' => $b['on'], 'span' => $b['span'], 'style' => $b['style'] ?? null],
                NexoraSchema::overviewBlocks()
            ));
        }

        $on = static fn (string $k): bool => ($s[$k] ?? '') === '1';
        $charts = array_values(array_filter(['cpu', 'memory', 'network', 'disk'], fn (string $c): bool => $on('ov_chart_' . $c)));
        $cols = (string) ($s['ov_chart_columns'] ?? 'auto');
        $chartSpan = in_array($cols, ['1', '2', '3', '4'], true) ? intdiv(12, (int) $cols) : (count($charts) <= 1 ? 12 : (count($charts) === 2 ? 6 : 4));
        $infoSpan = $on('ov_info') && $on('ov_actions') ? 6 : 12;

        $row = static fn (string $id, bool $enabled, int $span, ?string $style = null): array => ['id' => $id, 'on' => $enabled, 'span' => $span, 'style' => $style];
        $chartRows = array_map(fn (string $c): array => $row($c, in_array($c, $charts, true), $chartSpan, 'chart'), ['cpu', 'memory', 'network', 'disk']);
        $infoRows = [$row('info', $on('ov_info'), $infoSpan), $row('actions', $on('ov_actions'), $infoSpan)];

        $list = array_merge(
            [$row('hero', $on('ov_hero'), 12), $row('stats', $on('ov_stats'), 12), $row('billing', true, 12)],
            ($s['ov_order'] ?? 'charts') === 'info' ? array_merge($infoRows, $chartRows) : array_merge($chartRows, $infoRows)
        );

        return (string) $this->cleanOvLayout($list);
    }

    /**
     * Overview layout: JSON list of {id, on, span, style}. Unknown / repeated blocks are dropped,
     * blocks that are missing are appended switched off.
     */
    private function cleanOvLayout(mixed $raw): ?string
    {
        $list = is_string($raw) ? json_decode($raw, true) : $raw;
        if (! is_array($list) || $list === []) {
            return null;
        }

        $defs = [];
        foreach (NexoraSchema::overviewBlocks() as $b) {
            $defs[$b['id']] = $b;
        }

        $out = [];
        $seen = [];
        $build = static function (array $def, array $item, bool $fallbackOn): array {
            $span = (int) ($item['span'] ?? $def['span']);
            $row = [
                'id' => $def['id'],
                'on' => filter_var($item['on'] ?? $fallbackOn, FILTER_VALIDATE_BOOLEAN),
                'span' => in_array($span, [3, 4, 6, 8, 12], true) ? $span : $def['span'],
            ];
            if (isset($def['styles'])) {
                $row['style'] = in_array($item['style'] ?? '', $def['styles'], true) ? $item['style'] : $def['style'];
            }

            return $row;
        };

        foreach ($list as $item) {
            $id = is_array($item) ? (string) ($item['id'] ?? '') : '';
            if (! isset($defs[$id]) || isset($seen[$id])) {
                continue;
            }
            $seen[$id] = true;
            $out[] = $build($defs[$id], $item, true);
        }
        foreach ($defs as $id => $def) {
            if (! isset($seen[$id])) {
                $out[] = $build($def, ['on' => false], false);
            }
        }

        return (string) json_encode($out, JSON_UNESCAPED_SLASHES);
    }

    /**
     * Public config for unsaved editor values (Theme Editor live preview). The values are
     * only used for this response, nothing is stored.
     *
     * @param  array<string, string>  $values
     * @return array<string, mixed>
     */
    public function previewConfig(array $values): array
    {
        $clone = clone $this;
        $fields = NexoraSchema::fields();
        $merged = $this->all();
        foreach ($values as $key => $raw) {
            if (! isset($fields[$key]) || $this->isSecret($key)) {
                continue;
            }
            $clean = $this->clean($fields[$key], $raw);
            if ($clean !== null) {
                $merged[$key] = $clean;
            }
        }
        $clone->cache = $merged;

        return $clone->publicConfig();
    }

    public function get(string $key, string $default = ''): string
    {
        return $this->all()[$key] ?? $default;
    }

    public function bool(string $key): bool
    {
        return $this->get($key) === '1';
    }

    /**
     * Validate and persist a set of values. Unknown keys are ignored.
     *
     * @param  array<string, mixed>  $values
     */
    public function save(array $values): void
    {
        $fields = NexoraSchema::fields();

        foreach ($values as $key => $raw) {
            $key = (string) $key;
            $isEgg = (bool) preg_match('/^egg_(image|logo)\.\d+$/', $key);
            $isKind = (bool) preg_match('/^egg_kind\.\d+$/', $key);
            if (! $isEgg && ! $isKind && ! isset($fields[$key])) {
                continue;
            }

            if ($isKind) {
                $value = is_string($raw) && ($raw === '' || EggKinds::valid($raw)) ? $raw : null;
            } else {
                $value = $isEgg ? $this->cleanImage($raw) : $this->clean($fields[$key], $raw);
            }
            if ($value === null) {
                continue;
            }

            if ($this->isSecret($key)) {
                if ($value === self::MASK) {
                    continue;
                }
                $value = $value === '' ? '' : Crypt::encryptString($value);
            }

            DB::table('nexora_settings')->updateOrInsert(
                ['key' => $key],
                ['value' => $value, 'updated_at' => now(), 'created_at' => now()]
            );
        }

        $this->cache = null;
        $this->base = null;
        $this->lookCache = null;

        // Google AdSense: ads.txt follows the settings (1.62.0).
        if (array_intersect(array_keys($values), ['ads_enabled', 'ads_client', 'ads_txt', 'ads_network', 'ads_txt_lines']) !== []) {
            Ads::writeAdsTxt($this->all());
        }

        if (array_key_exists('seo_index', $values)) {
            Seo::reset();
            Seo::writeRobots(($values['seo_index'] ?? '0') === '1' || $values['seo_index'] === true);
        }
    }

    public function reset(): void
    {
        // Egg images, logos and kinds are kept: they are not part of the theme. So is the
        // demo account (Admin → Users), which is stored next to the settings.
        $keys = DB::table('nexora_settings')->pluck('key')
            ->reject(fn ($k): bool => (bool) preg_match('/^(egg_(image|logo|kind)\.\d+|demo_(config|snapshot|state|theme_snapshot))$/', (string) $k))
            ->all();
        foreach (array_chunk($keys, 200) as $chunk) {
            DB::table('nexora_settings')->whereIn('key', $chunk)->delete();
        }
        $this->cache = null;
        $this->base = null;
        $this->lookCache = null;
        Ads::writeAdsTxt([]);
    }

    /** @return array<string, string> egg id => image url */
    public function eggImages(): array
    {
        return $this->eggValues('image');
    }

    /** @return array<string, string> egg id => logo url */
    public function eggLogos(): array
    {
        return $this->eggValues('logo');
    }

    /** @return array<string, string> egg id => kind chosen by the admin */
    public function eggKinds(): array
    {
        return array_filter($this->eggValues('kind'), fn (string $k): bool => EggKinds::valid($k));
    }

    /** @return array<string, string> */
    private function eggValues(string $type): array
    {
        $out = [];
        foreach ($this->all() as $key => $value) {
            if ($value !== '' && preg_match('/^egg_' . $type . '\.(\d+)$/', $key, $m)) {
                $out[$m[1]] = $value;
            }
        }

        return $out;
    }

    /**
     * Everything a server card / server page needs to draw the egg: the uploaded background
     * and logo, and the built-in look of the software (used when nothing was uploaded).
     *
     * @return array{image: string, logo: string, kind: array{id: string, label: string, icon: string, brand: bool, from: string, to: string}}
     */
    public function eggLook(int $eggId, string $name, string $nest = '', string $dockerImage = ''): array
    {
        static $memo = [];
        if ($this->lookCache === null) {
            $this->lookCache = ['images' => $this->eggImages(), 'logos' => $this->eggLogos(), 'kinds' => $this->eggKinds()];
        }
        $id = (string) $eggId;
        $kind = $this->lookCache['kinds'][$id] ?? ($memo[$id . '|' . $name . '|' . $nest . '|' . $dockerImage] ??= EggKinds::detect($name, $nest, $dockerImage));

        return [
            'image' => $this->lookCache['images'][$id] ?? '',
            'logo' => $this->lookCache['logos'][$id] ?? '',
            'kind' => EggKinds::describe($kind),
        ];
    }

    /** 1.68.4: the pages the Preloader can be limited to (Theme Editor -> Preloader -> Where to Show It). */
    public const array PRELOADER_PAGES = [
        'home' => 'Home page (/home)',
        'site' => 'Website pages (/home/...)',
        'dashboard' => 'Dashboard',
        'server' => 'Server pages',
        'account' => 'Account',
        'auth' => 'Sign in & sign up',
        'forum' => 'Community Forum',
        'tickets' => 'Support Tickets',
        'billing' => 'Store & Billing',
        'free' => 'Free Servers',
        'notifications' => 'Notifications',
        'vps' => 'VPS pages',
    ];

    /** @return list<string> */
    public static function preloaderPages(mixed $raw): array
    {
        $parts = is_array($raw) ? $raw : explode(',', (string) $raw);

        return array_values(array_intersect(array_keys(self::PRELOADER_PAGES), array_map(static fn ($p) => trim((string) $p), $parts)));
    }

    /**
     * 1.68.4: the extra addresses of the Preloader, one per line ("/home", "/server/*"). Only plain addresses
     * starting with "/" are kept; a trailing * matches everything below.
     *
     * @return list<string>
     */
    public static function preloaderPaths(mixed $raw): array
    {
        $out = [];
        foreach (preg_split('/[\r\n,]+/', (string) $raw) ?: [] as $line) {
            $line = trim($line);
            if ($line === '' || $line[0] !== '/' || strlen($line) > 120 || ! preg_match('#^/[A-Za-z0-9/_\-.~%]*\*?$#', $line)) {
                continue;
            }
            $line = $line === '/' ? '/' : (str_ends_with($line, '*') ? $line : rtrim($line, '/'));
            $out[$line] = $line;
            if (count($out) >= 40) {
                break;
            }
        }

        return array_values($out);
    }

    /** Theme Editor -> Preloader -> Loading Bar. */
    private static function loadingBar(array $s): array
    {
        $hex = static fn (string $k, string $d): string => preg_match('/^#[0-9a-f]{3,8}$/i', (string) ($s[$k] ?? '')) ? (string) $s[$k] : $d;
        $count = ['one' => 1, 'two' => 2, 'three' => 3][$s['loadbar_colors'] ?? 'theme'] ?? 0;
        $style = (string) ($s['loadbar_style'] ?? 'gradient');

        return [
            'style' => in_array($style, ['solid', 'gradient', 'flow', 'striped', 'comet', 'center'], true) ? $style : 'gradient',
            'colors' => array_slice([$hex('loadbar_color1', '#3b82f6'), $hex('loadbar_color2', '#22d3ee'), $hex('loadbar_color3', '#a855f7')], 0, $count),
            'height' => max(1, min(8, (int) ($s['loadbar_height'] ?? 3))),
            'position' => ($s['loadbar_position'] ?? 'top') === 'bottom' ? 'bottom' : 'top',
            'speed' => max(50, min(200, (int) ($s['loadbar_speed'] ?? 100))),
            'round' => ($s['loadbar_round'] ?? '0') === '1',
            'track' => ($s['loadbar_track'] ?? '0') === '1',
            'spinner' => ($s['loadbar_spinner'] ?? '0') === '1',
            'glow' => ($s['loadbar_glow'] ?? '0') === '1',
            'follow' => ($s['loadbar_follow'] ?? '1') === '1',
            'saves' => ($s['loadbar_saves'] ?? '0') === '1',
        ];
    }

    /**
     * The loading screen settings the browser gets (window.NexoraConfig.preloader, and the /home website).
     *
     * @param  array<string, string>  $s
     * @return array<string, mixed>
     */
    public function preloaderConfig(array $s): array
    {
        $selected = ($s['preloader_where'] ?? 'all') === 'selected';

        return [
            'enabled' => ($s['preloader_enabled'] ?? '0') === '1',
            'style' => in_array($s['preloader_style'] ?? 'pulse', ['pulse', 'ring', 'orbit', 'bars', 'dots', 'cube', 'progress', 'glitch', 'spinner', 'logo', 'line'], true) ? $s['preloader_style'] : 'pulse',
            'logo' => ($s['preloader_logo'] ?? '1') === '1' ? (($s['logo_dark'] ?? '') !== '' ? $s['logo_dark'] : '/nexora/logo.png') : '',
            'logoLight' => ($s['preloader_logo'] ?? '1') === '1' ? ($s['logo_light'] ?? '') : '',
            'name' => $s['site_name'] ?? '',
            'text' => mb_substr((string) ($s['preloader_text'] ?? ''), 0, 80),
            'bg' => in_array($s['preloader_bg'] ?? 'theme', ['theme', 'card', 'gradient', 'blur'], true) ? $s['preloader_bg'] : 'theme',
            'speed' => max(50, min(200, (int) ($s['preloader_speed'] ?? 100))),
            'exit' => in_array($s['preloader_exit'] ?? 'fade', ['fade', 'zoom', 'slide', 'none'], true) ? $s['preloader_exit'] : 'fade',
            'glow' => ($s['preloader_glow'] ?? '0') === '1',
            'size' => max(32, min(120, (int) ($s['preloader_size'] ?? 64))),
            'min' => max(0, min(3000, (int) ($s['preloader_min'] ?? 500))),
            'once' => ($s['preloader_once'] ?? '0') === '1',
            'color' => ($s['preloader_custom'] ?? '0') === '1' ? (string) ($s['preloader_color'] ?? '') : '',
            'color2' => ($s['preloader_custom'] ?? '0') === '1' ? (string) ($s['preloader_color2'] ?? '') : '',
            'routes' => ($s['preloader_routes'] ?? '1') === '1',
            'bar' => self::loadingBar($s),
            // 1.68.4: "all" = every page (as before); "selected" = only the chosen pages and addresses.
            'where' => $selected ? 'selected' : 'all',
            'pages' => $selected ? self::preloaderPages($s['preloader_pages'] ?? 'home') : [],
            'paths' => $selected ? self::preloaderPaths($s['preloader_paths'] ?? '') : [],
            'nav' => $selected && ($s['preloader_nav'] ?? '0') === '1',
        ];
    }

    /**
     * The values the browser needs to render the theme. Contains no secrets.
     *
     * @return array<string, mixed>
     */
    /**
     * What stands next to the brand name when no logo is uploaded (Theme Editor -> Brand).
     *
     * @return array{mark: string, initials: string, icon: string}
     */
    public static function brandMark(array $s): array
    {
        $mark = (string) ($s['brand_mark'] ?? 'logo');
        if (!in_array($mark, ['logo', 'initials', 'icon', 'none'], true)) {
            $mark = 'logo';
        }

        $initials = preg_replace('/[^\p{L}\p{N}&+]/u', '', (string) ($s['brand_initials'] ?? '')) ?? '';
        if ($initials === '') {
            $words = preg_split('/\s+/u', trim(preg_replace('/[^\p{L}\p{N}\s]/u', ' ', (string) ($s['site_name'] ?? '')) ?? ''), -1, PREG_SPLIT_NO_EMPTY) ?: [];
            $initials = match (true) {
                count($words) > 1 => mb_substr($words[0], 0, 1) . mb_substr($words[1], 0, 1),
                count($words) === 1 => mb_substr($words[0], 0, 2),
                default => 'N',
            };
        }

        $icon = strtolower(trim((string) ($s['brand_icon'] ?? 'server')));
        $icon = preg_replace('/^(fa-(solid|regular|brands)\s+)?fa-/', '', $icon) ?? '';
        $icon = preg_replace('/[^a-z0-9-]/', '', $icon) ?? '';

        return [
            'mark' => $mark,
            'initials' => mb_strtoupper(mb_substr($initials, 0, 3)),
            'icon' => $icon !== '' ? mb_substr($icon, 0, 40) : 'server',
        ];
    }

    /** One of the allowed values; the first one when the stored value is unknown. */
    private static function pick(string $value, array $allowed): string
    {
        return in_array($value, $allowed, true) ? $value : $allowed[0];
    }

    /** Profile in the top bar: "auto" shows picture and name on Floating / Solid, nothing on Classic. */
    private static function topbarProfile(array $s): string
    {
        $v = self::pick($s['topbar_profile'] ?? '', ['auto', 'full', 'avatar', 'off']);

        return $v === 'auto' ? (self::pick($s['topbar_style'] ?? '', ['classic', 'floating', 'solid']) === 'classic' ? 'off' : 'full') : $v;
    }

    /**
     * 1.77.0 Real game logos for the addons (Theme Editor -> Eggs -> Game Logos): an uploaded logo, a PNG in
     * public/nexora/games/<game>.png (Minecraft and FiveM are included), the official Steam logo (Rust, DayZ), or none
     * (the page shows a plain icon then, never a made-up logo).
     *
     * @return array<string, array{src: string, wide: bool}>
     */
    public static function gameLogos(array $s): array
    {
        $steam = ['rust' => 252490, 'dayz' => 221100];
        $out = [];
        foreach (['minecraft', 'fivem', 'rust', 'dayz', 'hytale'] as $game) {
            $own = trim((string) ($s['game_logo_' . $game] ?? ''));
            $file = 'nexora/games/' . $game . '.png';
            $bundled = function_exists('public_path') ? is_file(public_path($file)) : is_file(dirname(__DIR__, 2) . '/public/' . $file);
            if ($own !== '') {
                $out[$game] = ['src' => $own, 'wide' => false];
            } elseif ($bundled) {
                $out[$game] = ['src' => '/' . $file, 'wide' => false];
            } elseif (isset($steam[$game])) {
                $out[$game] = ['src' => 'https://cdn.cloudflare.steamstatic.com/steam/apps/' . $steam[$game] . '/logo.png', 'wide' => true];
            } else {
                $out[$game] = ['src' => '', 'wide' => false];
            }
        }

        return $out;
    }

    /**
     * 1.8.7: "icon | text" lines of the sign in feature list, up to 4.
     *
     * @return list<array{icon: string, text: string}>
     */
    public static function authFeatures(string $raw): array
    {
        $out = [];
        foreach (preg_split('/\r\n|\r|\n/', $raw) ?: [] as $line) {
            [$icon, $text] = array_pad(array_map('trim', explode('|', $line, 2)), 2, '');
            if ($text === '' && $icon !== '') {
                [$icon, $text] = ['check', $icon];
            }
            if ($text === '') {
                continue;
            }
            $icon = preg_match('/^[a-z0-9-]{1,40}$/', strtolower($icon)) ? strtolower($icon) : 'check';
            $out[] = ['icon' => $icon, 'text' => mb_substr($text, 0, 80)];
            if (count($out) === 4) {
                break;
            }
        }

        return $out;
    }

    /**
     * 1.8.7: "Text | address" lines under the sign in form, up to 5. Only https:// and paths of this panel.
     *
     * @return list<array{label: string, url: string}>
     */
    public static function authLinks(string $raw): array
    {
        $out = [];
        foreach (preg_split('/\r\n|\r|\n/', $raw) ?: [] as $line) {
            [$label, $url] = array_pad(array_map('trim', explode('|', $line, 2)), 2, '');
            if ($label === '' || $url === '' || ! preg_match('~^(https://[^\s"\'<>]+|/(?![/\\\\])[^\s"\'<>]*)$~i', $url)) {
                continue;
            }
            $out[] = ['label' => mb_substr($label, 0, 40), 'url' => mb_substr($url, 0, 300)];
            if (count($out) === 5) {
                break;
            }
        }

        return $out;
    }

    /**
     * 1.8.7: live numbers for the sign in page (servers, users, locations), cached for 10 minutes. Only counts,
     * nothing about a single user or server.
     *
     * @param array<string, string> $s
     * @return list<array{key: string, value: int, label: string}>|null
     */
    private static function authStats(array $s): ?array
    {
        try {
            $counts = \Illuminate\Support\Facades\Cache::remember('nexora:auth-stats', 600, static function (): array {
                $db = \Illuminate\Support\Facades\DB::class;

                return [
                    'servers' => (int) $db::table('servers')->count(),
                    'users' => (int) $db::table('users')->count(),
                    'locations' => (int) $db::table('locations')->count(),
                ];
            });
        } catch (\Throwable) {
            return null;
        }
        $out = [];
        foreach (['servers' => 'Servers', 'users' => 'Users', 'locations' => 'Locations'] as $key => $label) {
            if (($s['auth_stats_' . $key] ?? '1') === '1') {
                $out[] = ['key' => $key, 'value' => (int) ($counts[$key] ?? 0), 'label' => $label];
            }
        }

        return $out !== [] ? $out : null;
    }

    /** The logo uploaded in the panel's own settings (Pterodactyl 2.0.0-beta.3 and newer), or ''. */
    public static function panelLogo(): string
    {
        try {
            $class = '\\Pterodactyl\\Actions\\Settings\\ReplaceBrandLogo';
            $url = class_exists($class) ? $class::url() : null;

            return is_string($url) && preg_match('#^(/|https?://)[^\s"\'<>]*$#', $url) ? $url : '';
        } catch (\Throwable) {
            return '';
        }
    }

    public function publicConfig(): array
    {
        $s = $this->all();
        $ready = fn (string $p): bool => $s[$p . '_enabled'] === '1' && $s[$p . '_client_id'] !== '' && $s[$p . '_client_secret'] !== '';

        $nxCfg = [
            'name' => $s['site_name'],
            // 1.8.44: no Nexora logo -> the panel logo uploaded in Admin -> Settings (Pterodactyl 2.0.0-beta.3+).
            'logo' => $s['logo_dark'] !== '' ? $s['logo_dark'] : self::panelLogo(),
            'brand' => self::brandMark($s),
            // 1.8.38 Theme Editor -> Animations: what public/nexora/motion.js needs (null: nothing to do).
            'motion' => NexoraMotion::jsConfig($s, 'panel'),
            'motionSite' => NexoraMotion::jsConfig($s, 'site'),
            // 1.8.40 Storage Hosting: storage boxes get the Storage page instead of the console and lose the game pages.
            // 1.8.41 Premium Addons: scripts, styles and public settings of the installed, licensed addons.
            'premium' => Premium::clientList($s),
            'storage' => ($s['storage_enabled'] ?? '0') === '1' ? [
                'eggs' => $this->idList('storage_eggs'),
                'title' => $this->plainLabel($s['storage_title'] ?? '', 'Storage', 40),
                'hide' => ($s['storage_hide'] ?? '1') === '1',
            ] : null,
            'gameLogos' => self::gameLogos($s),
            'logoLight' => $s['logo_light'] ?? '',
            'copyright' => $s['copyright'],
            'discord' => ['show' => $s['show_discord'] === '1' && $s['discord_link'] !== '', 'link' => $s['discord_link']],
            'layout' => [
                'style' => 'sidebar',
                'cardImages' => $s['card_images'] === '1',
                'cardImageOpacity' => (int) $s['card_image_opacity'],
                'cardLogos' => $s['card_logos'] === '1',
                'cardOfficial' => ($s['card_official_logos'] ?? '1') === '1',
                'cardArt' => $s['card_art'] === '1',
                'cardStyle' => in_array($s['card_style'], self::CARD_STYLES, true) ? $s['card_style'] : 'row',
                'cardStyleUser' => ($s['card_style_user'] ?? '1') === '1',
                'cardButton' => $s['card_manage_label'] !== '' ? $s['card_manage_label'] : 'Manage',
                'cardFlag' => $s['card_show_flag'] === '1',
                'cardAddress' => $s['card_show_address'] === '1',
                'cardStatus' => $s['card_status_border'] === '1' ? ($s['card_status_offline'] === '1' ? 'all' : 'active') : 'off',
                'cardStatusStyle' => in_array($s['card_status_style'], ['full', 'start', 'dot'], true) ? $s['card_status_style'] : 'full',
                'cardStatusGlow' => max(0, min(100, (int) $s['card_status_glow'])),
                // 1.8.30: Layout -> Server Cards (more)
                'cardColumns' => in_array($s['card_columns'] ?? 'auto', ['1', '2', '3', '4', '5'], true) ? (int) $s['card_columns'] : 0,
                'cardGap' => max(4, min(32, (int) ($s['card_gap'] ?? 14))),
                'cardRadius' => ($s['card_radius_custom'] ?? '0') === '1' ? max(0, min(32, (int) ($s['card_radius'] ?? 16))) : null,
                'cardStats' => in_array($s['card_stats'] ?? 'all', ['all', 'memcpu', 'mem', 'none'], true) ? $s['card_stats'] : 'all',
                'cardUptime' => ($s['card_uptime'] ?? '0') === '1',
                'cardSort' => in_array($s['card_sort'] ?? 'name', ['name', 'status', 'newest', 'oldest'], true) ? $s['card_sort'] : 'name',
                'cardPower' => ($s['card_power'] ?? '0') === '1',
                'cardHover' => ($s['card_hover'] ?? '1') === '1',
            ],
            // 1.8.30 Discord Bot addon: the Discord card on Account -> Overview.
            'discordBot' => ($s['dbot_enabled'] ?? '0') === '1' && trim((string) ($s['dbot_client_secret'] ?? '')) !== '',
            'server' => [
                'sidebar' => $s['server_sidebar'] === '1',
                'landing' => $s['server_landing'] === 'console' ? 'console' : 'overview',
                'console' => $s['console_style'] === 'original' ? 'original' : 'nexora',
                'bar' => $s['server_bar'] === '1',
                'barPower' => $s['server_bar_power'] === '1',
                'barKill' => $s['server_bar_kill'] === '1',
                'sidebarPower' => $s['sidebar_power'] === '1',
                'sidebarPowerStyle' => in_array($s['sidebar_power_style'], ['labels', 'overview'], true) ? $s['sidebar_power_style'] : 'compact',
                'power' => [
                    'labels' => ($s['power_labels'] ?? '0') === '1',
                    'kill' => ($s['power_kill'] ?? '0') === '1',
                    'text' => [
                        'start' => mb_substr((string) ($s['power_text_start'] ?? ''), 0, 20),
                        'restart' => mb_substr((string) ($s['power_text_restart'] ?? ''), 0, 20),
                        'stop' => mb_substr((string) ($s['power_text_stop'] ?? ''), 0, 20),
                        'kill' => mb_substr((string) ($s['power_text_kill'] ?? ''), 0, 20),
                    ],
                ],
                'sidebarAddress' => $s['sidebar_address'] !== '0',
                'sidebarStyle' => ($s['sb_server_style'] ?? 'compact') === 'card' ? 'card' : 'compact',
                // 1.75.0 Server Navigation Bar (Theme Editor -> Sidebar).
                'tabs' => ($s['server_tabs'] ?? '0') === '1' ? [
                    'mode' => self::pick($s['server_tabs_mode'] ?? '', ['both', 'only']),
                    'layout' => self::pick($s['server_tabs_layout'] ?? '', ['smart', 'groups', 'flat']),
                    'style' => self::pick($s['server_tabs_style'] ?? '', ['glass', 'solid', 'pills', 'underline']),
                    'place' => self::pick($s['server_tabs_place'] ?? '', ['inside', 'below']),
                    'show' => self::pick($s['server_tabs_show'] ?? '', ['both', 'icons', 'text']),
                    'align' => self::pick($s['server_tabs_align'] ?? '', ['start', 'center', 'stretch']),
                    'mobile' => self::pick($s['server_tabs_mobile'] ?? '', ['scroll', 'menu']),
                    'sticky' => ($s['server_tabs_sticky'] ?? '1') === '1',
                ] : null,
                'switcher' => ($s['server_switcher'] ?? '1') === '1',
                'sidebarLocation' => ($s['sidebar_location'] ?? '1') !== '0',
                'sidebarBack' => ($s['sidebar_back'] ?? '1') !== '0',
                'sidebarSearch' => ($s['sidebar_search'] ?? '1') !== '0',
                'sidebarReorder' => ($s['sidebar_reorder'] ?? '1') !== '0',
            ],
            'privacy' => [
                'ipBlur' => $s['ip_blur'] === '1',
                'ipReveal' => $s['ip_blur_reveal'] !== '0',
            ],
            'addons' => [
                'playerHeads' => $s['player_heads'] === '1',
                'itemIcons' => $s['player_item_icons'] === '1',
                'playerActions' => $s['player_actions'] === '1',
                'cracked' => $s['properties_cracked'] === '1',
                'rawProperties' => $s['properties_raw'] === '1',
                'motdIcon' => $s['motd_icon'] === '1',
                'motdHex' => $s['motd_hex'] === '1',
                'mapCustomUrl' => $s['map_custom_url'] === '1',
            ],
            'dashboard' => [
                'style' => $s['dashboard_style'] === 'original' ? 'original' : 'nexora',
                // Side box: recent activity or the widget of a Discord server (Theme Editor -> Dashboard -> Side Box).
                'activity' => $s['dash_activity'] !== '0' && ($s['dash_side_type'] ?? 'activity') !== 'discord'
                    ? ['count' => max(3, min(8, (int) $s['dash_activity_count']))]
                    : null,
                'discord' => $s['dash_activity'] !== '0' && ($s['dash_side_type'] ?? 'activity') === 'discord' && preg_match('/^\d{15,25}$/', trim((string) ($s['dash_discord_id'] ?? '')))
                    ? [
                        'id' => trim((string) $s['dash_discord_id']),
                        'invite' => preg_match('#^https://(discord\.gg|discord\.com/invite|discordapp\.com/invite)/[A-Za-z0-9_-]+/?$#', trim((string) ($s['dash_discord_invite'] ?? ''))) ? trim((string) $s['dash_discord_invite']) : '',
                        'title' => $this->plainLabel((string) ($s['dash_discord_title'] ?? ''), '', 40),
                        'mode' => ($s['dash_discord_mode'] ?? 'native') === 'official' ? 'official' : 'native',
                        'theme' => ($s['dash_discord_theme'] ?? 'dark') === 'light' ? 'light' : 'dark',
                        'height' => max(280, min(640, (int) ($s['dash_discord_height'] ?? 460))),
                        'avatars' => ($s['dash_discord_avatars'] ?? '1') === '1',
                        'game' => ($s['dash_discord_game'] ?? '1') === '1',
                    ]
                    : null,
                'welcome' => $s['welcome_enabled'] === '1'
                    ? [
                        'title' => $s['welcome_title'],
                        'subtitle' => $s['welcome_subtitle'],
                        // 1.8.45 Hero header: greeting card with a clock, "Jump to anything" and "What's new".
                        'style' => ($s['welcome_style'] ?? 'classic') === 'hero' ? 'hero' : 'classic',
                        'label' => mb_substr(trim((string) ($s['welcome_label'] ?? '')), 0, 40),
                        'clock' => ($s['welcome_clock'] ?? '1') === '1',
                        'clockFormat' => in_array($s['welcome_clock_format'] ?? 'auto', ['12', '24', 'auto'], true) ? $s['welcome_clock_format'] : 'auto',
                        'jump' => ($s['welcome_jump'] ?? '1') === '1',
                        'news' => ($s['welcome_news'] ?? '1') === '1',
                        'newsTitle' => mb_substr(trim((string) ($s['welcome_news_title'] ?? '')), 0, 40),
                        'shapes' => ($s['welcome_shapes'] ?? '1') === '1',
                    ]
                    : null,
                'promo' => $s['promo_enabled'] === '1' ? $this->promoCards() : [],
                'promoLook' => [
                    'art' => $s['promo_art'] === '1',
                    'artOpacity' => max(4, min(40, (int) $s['promo_art_opacity'])),
                    'tint' => $s['promo_tint'] === '1',
                    'pattern' => $s['promo_pattern'] === '1',
                    'hover' => $s['promo_hover'] === '1',
                ],
            ],
            'topbar' => [
                'enabled' => $s['topbar_enabled'] === '1',
                'languages' => $s['language_switcher'] === '1' && count($this->languageList($s)) > 1,
                'language' => in_array($s['default_language'], self::LANGUAGE_CODES, true) ? $s['default_language'] : 'en',
                'list' => $this->languageList($s),
                'modes' => $s['mode_switcher'] === '1',
                // 1.75.0 Top Bar Style (Theme Editor -> Sidebar).
                'style' => self::pick($s['topbar_style'] ?? '', ['classic', 'floating', 'solid']),
                'bg' => self::pick($s['topbar_bg'] ?? '', ['glass', 'card', 'gradient', 'accent']),
                'height' => max(52, min(84, (int) ($s['topbar_height'] ?? 64))),
                'radius' => max(0, min(32, (int) ($s['topbar_radius'] ?? 18))),
                'gap' => max(0, min(32, (int) ($s['topbar_gap'] ?? 14))),
                'shadow' => max(0, min(100, (int) ($s['topbar_shadow'] ?? 45))),
                'line' => ($s['topbar_line'] ?? '0') === '1',
                'sticky' => ($s['topbar_sticky'] ?? '1') === '1',
                'profile' => self::topbarProfile($s),
                'greeting' => ($s['topbar_greeting'] ?? '0') === '1',
                'search' => self::pick($s['topbar_search'] ?? '', ['full', 'compact', 'off']),
                'buttons' => self::pick($s['topbar_buttons'] ?? '', ['boxed', 'plain', 'round']),
                // 1.76.0 Search Bar (Theme Editor -> Sidebar).
                'searchStyle' => self::pick($s['search_style'] ?? '', ['soft', 'outline', 'filled', 'glass', 'underline']),
                'searchSize' => self::pick($s['search_size'] ?? '', ['medium', 'small', 'large']),
                'searchWidth' => max(220, min(640, (int) ($s['search_width'] ?? 380))),
                'searchRadius' => max(0, min(26, (int) ($s['search_radius'] ?? 14))),
                'searchPlaceholder' => mb_substr(trim(strip_tags((string) ($s['search_placeholder'] ?? ''))), 0, 60),
                'searchServers' => ($s['search_servers'] ?? '1') === '1',
                'searchShortcut' => ($s['search_shortcut'] ?? '1') === '1',
                'mode' => in_array($s['default_mode'], ['dark', 'light', 'system'], true) ? $s['default_mode'] : 'dark',
            ],
            'resourceAlerts' => ($s['ra_enabled'] ?? '0') === '1' ? [
                'warn' => max(50, min(98, (int) ($s['ra_warn'] ?? 80))),
                'crit' => max(max(50, min(98, (int) ($s['ra_warn'] ?? 80))) + 1, min(100, (int) ($s['ra_crit'] ?? 95))),
                'cpu' => ($s['ra_cpu'] ?? '1') === '1',
                'memory' => ($s['ra_memory'] ?? '1') === '1',
                'disk' => ($s['ra_disk'] ?? '1') === '1',
                'toast' => ($s['ra_toast'] ?? '1') === '1',
                'banner' => ($s['ra_banner'] ?? '1') === '1',
                'sustain' => max(0, min(120, (int) ($s['ra_sustain'] ?? 10))),
                'cooldown' => max(1, min(120, (int) ($s['ra_cooldown'] ?? 10))),
            ] : null,
            'app' => ($s['app_enabled'] ?? '0') === '1' ? [
                'name' => AppIcons::name($s),
                'icon' => AppIcons::urls($s)['any-192'],
                // 1.8.1: the top bar button is its own option (new key, so a button switched on in older versions
                // does not come back by itself). Default: only the browser's install icon in the address bar.
                'button' => mb_substr(trim((string) ($s['app_topbar_text'] ?? '')), 0, 24) ?: AppIcons::shortName($s) . ' App',
                'showButton' => ($s['app_topbar_button'] ?? '0') === '1',
                'ios' => ($s['app_ios_help'] ?? '1') === '1',
                'hideInstalled' => ($s['app_hide_installed'] ?? '1') === '1',
                'color' => $s['app_color'],
            ] : null,
            'look' => [
                'cards' => in_array($s['cards_style'], ['solid', 'glass', 'outline'], true) ? $s['cards_style'] : 'solid',
                'glow' => $s['glass_glow'] === '1',
                'glowStyle' => in_array($s['bg_glow_style'], ['corners', 'aurora', 'spot'], true) ? $s['bg_glow_style'] : 'corners',
                'wallpaper' => $s['bg_image'] !== '',
                'wallpaperLight' => $s['bg_image_light'] === '1',
                'hover' => $s['cards_hover'] === '1',
                'pattern' => in_array($s['bg_pattern'] ?? 'none', NexoraCss::patterns(), true) && ($s['bg_pattern'] ?? 'none') !== 'none' ? $s['bg_pattern'] : '',
            ],
            'toasts' => [
                'style' => in_array($s['toast_style'], ['glass', 'solid', 'accent', 'colored'], true) ? $s['toast_style'] : 'glass',
                'position' => in_array($s['toast_position'], ['top-right', 'top-center', 'bottom-right', 'bottom-center', 'top-left', 'bottom-left'], true) ? $s['toast_position'] : 'top-right',
                'duration' => max(2, min(15, (int) $s['toast_duration'])),
                'progress' => $s['toast_progress'] === '1',
                'login' => $s['toast_login'] === '1' ? ['title' => $s['toast_login_text'], 'text' => $s['toast_login_sub']] : null,
                'register' => $s['toast_register'] === '1' ? ['title' => $s['toast_register_text'], 'text' => $s['toast_register_sub']] : null,
                'logout' => $s['toast_logout'] === '1' ? ['title' => $s['toast_logout_text']] : null,
            ],
            'announcements' => $this->announcements(),
            'charts' => [
                'style' => in_array($s['chart_style'], ['area', 'line', 'bars'], true) ? $s['chart_style'] : 'area',
                'range' => in_array((int) $s['chart_range'], [60, 120, 300, 600], true) ? (int) $s['chart_range'] : 120,
                'smooth' => $s['chart_smooth'] === '1',
                'flow' => ($s['chart_flow'] ?? '1') !== '0',
                'grid' => $s['chart_grid'] === '1',
                'tooltip' => $s['chart_tooltip'] === '1',
            ],
            'overview' => [
                'layout' => json_decode((string) $this->cleanOvLayout($s['ov_layout']), true) ?: [],
                'height' => max(90, min(300, (int) $s['ov_chart_height'])),
                'ringSize' => max(100, min(240, (int) $s['ov_ring_size'])),
                'ringWidth' => max(4, min(28, (int) $s['ov_ring_width'])),
                'ringRound' => $s['ov_ring_round'] === '1',
                // Users may rearrange the blocks themselves (Theme Editor -> Layout -> Overview Page).
                'user' => ($s['ov_user_move'] ?? '0') === '1' ? [
                    'hide' => ($s['ov_user_hide'] ?? '0') === '1',
                    'resize' => ($s['ov_user_resize'] ?? '0') === '1',
                ] : null,
            ],
            'console' => [
                'cards' => array_values(array_filter(['address', 'cpu', 'memory', 'disk', 'network'], fn (string $c): bool => $s['con_' . $c] === '1')),
                'graph' => in_array($s['con_graph'], ['none', 'small', 'large'], true) ? $s['con_graph'] : 'small',
                'side' => in_array($s['con_side'], ['left', 'right', 'top', 'bottom'], true) ? $s['con_side'] : 'left',
                'charts' => ($s['con_charts'] ?? '1') === '1',
                'graphType' => in_array($s['con_graph_type'] ?? 'chart', ['chart', 'ring', 'both'], true) ? $s['con_graph_type'] : 'chart',
                'views' => array_map(
                    static fn (string $k): string => in_array($s[$k] ?? 'same', ['same', 'chart', 'ring', 'both', 'none'], true) ? $s[$k] : 'same',
                    ['cpu' => 'con_view_cpu', 'memory' => 'con_view_memory', 'disk' => 'con_view_disk']
                ),
                'ring' => [
                    'size' => max(56, min(120, (int) ($s['con_ring_size'] ?? 76))),
                    'width' => max(3, min(16, (int) ($s['con_ring_width'] ?? 8))),
                    'round' => ($s['con_ring_round'] ?? '1') === '1',
                    'text' => in_array($s['con_ring_text'] ?? 'percent', ['percent', 'value', 'none'], true) ? $s['con_ring_text'] : 'percent',
                    'levels' => ($s['con_ring_levels'] ?? '1') === '1',
                ],
                'colors' => ($s['con_chart_colors'] ?? '0') === '1' ? array_map(
                    static fn (string $k): string => preg_match('/^#[0-9a-fA-F]{6}$/', (string) ($s[$k] ?? '')) ? $s[$k] : '',
                    ['cpu' => 'con_color_cpu', 'memory' => 'con_color_memory', 'disk' => 'con_color_disk', 'rx' => 'con_color_rx', 'tx' => 'con_color_tx']
                ) : null,
                'address' => [
                    'style' => in_array($s['con_address_style'] ?? 'tile', ['minimal', 'classic', 'modern', 'compact', 'aurora', 'terminal', 'tile', 'pill', 'connect'], true) ? $s['con_address_style'] : 'tile',
                    'size' => max(12, min(24, (int) ($s['con_address_size'] ?? 14))),
                    'port' => in_array($s['con_address_port'] ?? 'accent', ['accent', 'badge', 'plain'], true) ? $s['con_address_port'] : 'accent',
                    'mono' => ($s['con_address_mono'] ?? '1') === '1',
                    'title' => $this->plainLabel((string) ($s['con_address_title'] ?? ''), 'Server address', 40),
                    'hint' => mb_substr(trim((string) preg_replace('/[\x00-\x1f\x7f]+/u', '', (string) ($s['con_address_hint'] ?? ''))), 0, 90),
                    'button' => $this->plainLabel((string) ($s['con_address_button'] ?? ''), 'Copy full address', 30),
                    'split' => ($s['con_address_split'] ?? '1') === '1',
                    'dot' => ($s['con_address_dot'] ?? '0') === '1',
                    'color' => ($s['con_address_custom'] ?? '0') === '1' && preg_match('/^#[0-9a-fA-F]{6}$/', (string) ($s['con_address_color'] ?? '')) ? $s['con_address_color'] : '',
                    'chip' => ($s['con_address_chip'] ?? '1') === '1',
                ],
                'graphUser' => ($s['con_graph_user'] ?? '1') === '1',
                'graphLine' => max(1.0, min(4.0, (float) ($s['con_graph_line'] ?? 1.5))),
                'graphFill' => max(0, min(70, (int) ($s['con_graph_fill'] ?? 24))) / 100,
                'graphFade' => ($s['con_graph_fade'] ?? '1') === '1',
                'cardStyle' => ($s['con_card_style'] ?? 'minimal') === 'boxed' ? 'boxed' : 'minimal',
                // 1.8.15: page layout (Classic / Hub / Stage) and the stat tiles of Hub and Stage.
                'layout' => in_array($s['con_layout'] ?? 'classic', ['classic', 'hub', 'stage', 'deck', 'dock'], true) ? $s['con_layout'] : 'classic',
                'tiles' => [
                    'style' => in_array($s['con_tile_style'] ?? 'watermark', ['watermark', 'spark', 'meter', 'ring', 'badge'], true) ? $s['con_tile_style'] : 'watermark',
                    'image' => ($s['con_tile_image'] ?? '1') === '1',
                    'network' => ($s['con_tile_network'] ?? '0') === '1',
                ],
                'hubInfo' => ($s['con_hub_info'] ?? '1') === '1',
                // 1.8.18: side column of the Hub layout.
                'hub' => [
                    'charts' => match ($s['con_hub_charts'] ?? 'cpu_mem') {
                        'none' => [],
                        'cpu' => ['cpu'],
                        'cpu_mem_net' => ['cpu', 'memory', 'network'],
                        'all' => ['cpu', 'memory', 'disk', 'network'],
                        default => ['cpu', 'memory'],
                    },
                    'look' => in_array($s['con_hub_chart_look'] ?? 'cards', ['cards', 'stack', 'bare'], true) ? $s['con_hub_chart_look'] : 'cards',
                    'height' => max(50, min(240, (int) ($s['con_hub_chart_h'] ?? 96))),
                    'axis' => ($s['con_hub_chart_axis'] ?? '1') === '1',
                    'order' => ($s['con_hub_order'] ?? 'info') === 'charts' ? 'charts' : 'info',
                    'rows' => [
                        'name' => ($s['con_info_name'] ?? '1') === '1',
                        'uptime' => ($s['con_info_uptime'] ?? '1') === '1',
                        'address' => ($s['con_info_address'] ?? '1') === '1',
                        'id' => ($s['con_info_id'] ?? '1') === '1',
                        'node' => ($s['con_info_node'] ?? '1') === '1',
                        'location' => ($s['con_info_location'] ?? '1') === '1',
                    ],
                ],
                'confirm' => in_array($s['con_power_confirm'] ?? 'kill', ['kill', 'stop', 'all', 'none'], true) ? $s['con_power_confirm'] : 'kill',
                'head' => ['desc' => ($s['con_head_desc'] ?? '1') === '1', 'id' => ($s['con_head_id'] ?? '0') === '1', 'show' => ($s['con_head_show'] ?? '1') === '1'],
                'cardIcons' => ($s['con_card_icons'] ?? '0') === '1',
                'cardBar' => ($s['con_card_bar'] ?? '1') === '1',
                'graphStyle' => in_array($s['con_graph_style'] ?? 'same', ['area', 'line', 'bars'], true) ? $s['con_graph_style'] : null,
                'graphHeight' => max(0, min(160, (int) ($s['con_graph_height'] ?? 0))),
                'graphRange' => in_array((int) ($s['con_graph_range'] ?? 0), [60, 120, 300, 600], true) ? (int) $s['con_graph_range'] : null,
                'graphGrid' => ($s['con_graph_grid'] ?? '0') === '1',
                'graphDisk' => ($s['con_graph_disk'] ?? '0') === '1',
                'width' => max(220, min(460, (int) $s['con_side_width'])),
                'loader' => $s['console_loader'] === '1' ? [
                    'style' => in_array($s['console_loader_style'], ['ring', 'dots', 'bars', 'pulse', 'orbit', 'terminal'], true) ? $s['console_loader_style'] : 'ring',
                    'text' => mb_substr($s['console_loader_text'], 0, 80),
                    'size' => max(20, min(90, (int) $s['console_loader_size'])),
                    'color' => $s['console_loader_custom'] === '1' ? $s['console_loader_color'] : '',
                    'logo' => $s['console_loader_logo'] === '1',
                ] : null,
                'look' => $this->consoleLook($s),
                'prompt' => $s['console_prompt_custom'] === '1' ? [
                    'user' => $this->plainLabel($s['console_prompt_user'], 'container', 24),
                    'host' => $this->plainLabel($s['console_prompt_host'], 'pterodactyl', 40),
                    'color' => $s['console_prompt_color'],
                    'daemon' => $this->plainLabel($s['console_daemon_label'], 'Pterodactyl Daemon', 40),
                    'daemonColor' => $s['console_daemon_color'],
                ] : null,
            ],
            'tickets' => $s['tickets_enabled'] === '1' ? [
                'requireServer' => $s['tickets_require_server'] === '1',
                'images' => $s['tickets_images'] === '1',
                'maxImages' => max(1, min(8, (int) $s['tickets_max_images'])),
                'rating' => $s['tickets_rating'] === '1',
                'intro' => mb_substr($s['tickets_intro'], 0, 200),
            ] : null,
            'freeServers' => $s['free_servers'] === '1' ? [
                'title' => $s['free_title'] !== '' ? mb_substr($s['free_title'], 0, 40) : 'Free Servers',
                'sidebar' => ($s['free_sidebar'] ?? '1') === '1',
                'mode' => 'renew',
                // 1.64.0: the look of the timer (Theme Editor -> Addons -> Free Servers -> Look).
                'timerStyle' => in_array($s['free_timer_style'] ?? 'button', ['button', 'progress', 'ring'], true) ? $s['free_timer_style'] : 'button',
                'accent' => preg_match('/^#[0-9a-f]{6}$/i', (string) ($s['free_accent'] ?? '')) ? (string) $s['free_accent'] : '#22c55e',
                'renewLabel' => $this->plainLabel((string) ($s['free_renew_label'] ?? ''), 'Renew', 20),
                'badge' => ($s['free_badge'] ?? '1') === '1' ? $this->plainLabel((string) ($s['free_badge_text'] ?? ''), 'Free', 16) : '',
                'notice' => ($s['free_notice'] ?? '1') === '1',
                'noticeText' => mb_substr(trim(strip_tags((string) ($s['free_notice_text'] ?? ''))), 0, 200),
                'resources' => $s['free_resource_mode'] === 'pool' ? 'pool' : 'fixed',
            ] : null,
            'website' => $s['home_enabled'] === '1' && $s['bm_enabled'] === '1' ? ['enabled' => true] : null,
            // 1.8.33 Custom Routes: public addresses of the dashboard, sign in, sign up and website (null = off).
            'routes' => CustomRoutes::clientConfig(),
            // Proxmox VPS & Dedicated (Theme Editor -> Addons): null = off, nothing of it is shown.
            'proxmox' => ($s['proxmox_enabled'] ?? '0') === '1' ? [
                'title' => mb_substr(trim((string) ($s['proxmox_title'] ?? '')), 0, 40),
                'sidebar' => ($s['proxmox_sidebar'] ?? '1') === '1',
            ] : null,
            // Google AdSense (Theme Editor -> Addons): null = off or no Publisher ID.
            'ads' => Ads::publicConfig($s),
            // AI Assistant (Theme Editor -> Addons): null = off. The key and the prompt stay on the server.
            'ai' => ($s['ai_enabled'] ?? '0') === '1' ? [
                'name' => $this->plainLabel((string) ($s['ai_name'] ?? ''), 'Nexora AI', 40),
                'welcome' => mb_substr(trim((string) ($s['ai_welcome'] ?? '')), 0, 400),
                'avatar' => (string) ($s['ai_avatar'] ?? ''),
                'color' => preg_match('/^#[0-9a-f]{6}$/i', (string) ($s['ai_color'] ?? '')) ? (string) $s['ai_color'] : '#8b5cf6',
                'position' => ($s['ai_position'] ?? 'right') === 'left' ? 'left' : 'right',
                'suggestions' => array_slice(array_values(array_filter(array_map(fn ($l) => mb_substr(trim($l), 0, 120), preg_split('/\r?\n/', (string) ($s['ai_suggestions'] ?? '')) ?: []))), 0, 6),
                'server' => ($s['ai_server_context'] ?? '1') === '1',
                'logs' => ($s['ai_server_context'] ?? '1') === '1' && ($s['ai_logs'] ?? '1') === '1',
                'tickets' => ($s['tickets_enabled'] ?? '0') === '1',
            ] : null,
            // Community Forum (Theme Editor -> Addons, settings in Admin -> Forum): null = off.
            'forum' => ($s['forum_enabled'] ?? '0') === '1' ? \Pterodactyl\Nexora\Forum::publicConfig() + [
                'sidebar' => ($s['forum_sidebar'] ?? '1') === '1',
            ] : null,
            'billingModule' => $s['bm_enabled'] === '1' ? [
                'title' => $s['bm_title'] !== '' ? mb_substr($s['bm_title'], 0, 40) : 'Billing',
                'currency' => $s['bm_currency'] !== '' ? $s['bm_currency'] : 'EUR',
                'dashboard' => ($s['bm_dashboard_button'] ?? '1') === '1',
                'referrals' => ($s['bm_ref_enabled'] ?? '0') === '1',
                'requireAddress' => ($s['bm_require_address'] ?? '0') === '1',
                'company' => ($s['register_company'] ?? '0') === '1',
            ] : null,
            'gdrive' => $ready('gdrive') ? ['auto' => ($s['gdrive_auto'] ?? '1') === '1'] : null,
            'billing' => $s['billing_enabled'] === '1' ? [
                'upgrade' => $s['billing_upgrade'] === '1',
                'store' => preg_match('#^https?://#i', $s['billing_store_url']) ? $s['billing_store_url'] : '',
                'name' => $s['billing_name'],
            ] : null,
            // 1.8.29 Log Doctor (Theme Editor → Addons → Log Doctor): problems explained in the console, shared logs.
            'logDoctor' => ($s['logdoctor_enabled'] ?? '1') === '1' ? [
                'actions' => ($s['logdoctor_actions'] ?? '1') === '1',
                'share' => ($s['logdoctor_share'] ?? '1') === '1',
                'days' => max(1, min(30, (int) ($s['logdoctor_days'] ?? '7'))),
            ] : null,
            'pages' => [
                'activity' => $s['activity_page'] === '1',
                // 1.8.29: Admin → Activity as the Nexora activity centre.
                'adminActivity' => ($s['activity_admin'] ?? '1') === '1',
                'activityIp' => $s['activity_ip'] === '1',
                'databases' => $s['db_page'] === '1',
                'files' => $s['files_page'] === '1',
                // 1.8.40 Nexora Code (the IDE on /files/edit and /files/new); null = the panel's editor.
                'ide' => ($s['files_ide'] ?? '1') === '1' ? ['font' => max(12, min(16, (int) ($s['files_ide_font'] ?? '13')))] : null,
                'filesView' => ($s['files_view'] ?? 'list') === 'grid' ? 'grid' : 'list',
                'server' => $s['server_pages'] === '1' ? [
                    'backups' => $s['sp_backups'] === '1',
                    'schedules' => $s['sp_schedules'] === '1',
                    'network' => $s['sp_network'] === '1',
                    'startup' => $s['sp_startup'] === '1',
                    'settings' => $s['sp_settings'] === '1',
                    'users' => $s['sp_users'] === '1',
                ] : null,
                'dbHost' => $s['db_public_host'],
                'phpmyadmin' => preg_match('#^https?://#i', $s['db_phpmyadmin']) ? $s['db_phpmyadmin'] : '',
                'dbFormats' => array_values(array_intersect(array_map('trim', explode(',', strtolower($s['db_formats']))), ['jdbc', 'url', 'yaml', 'cli', 'php', 'node', 'python', 'env', 'fivem'])),
                'dbFivem' => ($s['db_fivem'] ?? '1') !== '0',
            ],
            'sidebarLinks' => [
                'title' => $s['sidebar_links_title'] !== '' ? $s['sidebar_links_title'] : 'Links',
                'place' => in_array($s['sidebar_links_place'], ['group', 'navigation', 'bottom'], true) ? $s['sidebar_links_place'] : 'group',
                'server' => $s['sidebar_links_server'] === '1',
                'items' => $this->sidebarLinks(),
            ],
            'sidebarStyle' => $s['sidebar_style'] === 'attached' ? 'attached' : 'floating',
            'adminNav' => $s['admin_in_sidebar'] === '1',
            'adminStats' => $s['admin_stats'] === '1',
            'adminNodes' => ($s['admin_nodes'] ?? '1') === '1',
            'adminServers' => ($s['admin_servers'] ?? '1') === '1',
            // 1.8.33: the Nexora table on Admin → Servers (off: the panel's own list with egg logos).
            'adminServerTable' => ($s['admin_server_table'] ?? '1') === '1',
            'adminServerBar' => ($s['admin_server_bar'] ?? '1') === '1',
            'adminLocations' => ($s['admin_locations'] ?? '1') === '1',
            // 1.8.48: Theme Editor -> Admin Area.
            'admin' => [
                'strip' => ($s['admin_strip'] ?? '1') === '1',
                'period' => in_array((string) ($s['admin_period'] ?? '30'), ['7', '30', '90'], true) ? (int) $s['admin_period'] : 30,
                'revenue' => ($s['admin_ov_revenue'] ?? '1') === '1' && ($s['bm_enabled'] ?? '0') === '1',
                'growth' => ($s['admin_ov_growth'] ?? '1') === '1',
                'eggs' => ($s['admin_ov_eggs'] ?? '1') === '1',
                'nodes' => ($s['admin_ov_nodes'] ?? '1') === '1',
                'system' => ($s['admin_ov_system'] ?? '1') === '1',
            ],
            'sidebarCollapse' => in_array($s['sidebar_collapse'], ['off', 'expanded', 'collapsed', 'icons'], true) ? $s['sidebar_collapse'] : 'expanded',
            'auth' => [
                'image' => $s['login_image'] !== '' ? $s['login_image'] : '/nexora/auth-bg.webp',
                // Sign In background video (Background: YouTube video): the 11 character id, '' = none.
                'video' => ($s['auth_background'] ?? '') === 'video' ? self::youtubeId((string) ($s['auth_youtube'] ?? '')) : '',
                'videoStart' => max(0, min(600, (int) ($s['auth_youtube_start'] ?? 0))),
                'videoZoom' => max(100, min(160, (int) ($s['auth_youtube_zoom'] ?? 115))),
                'videoMobile' => ($s['auth_youtube_mobile'] ?? '0') === '1',
                'register' => $s['register_enabled'] === '1',
                // Sign up form (1.55.0): first / last name, country (sets the language), minimum password strength.
                'signup' => [
                    'names' => in_array($s['register_names'] ?? 'required', ['required', 'optional', 'off'], true) ? ($s['register_names'] ?? 'required') : 'required',
                    'country' => ($s['register_country'] ?? '1') === '1',
                    'countryLang' => ($s['register_country'] ?? '1') === '1' && ($s['register_country_lang'] ?? '1') === '1',
                    'strength' => PasswordStrength::LEVELS[$s['register_password'] ?? 'good'] ?? 3,
                    // 1.8.27: confirm the e-mail first; the password is chosen on the page the link opens.
                    'verify' => ($s['register_verify'] ?? '0') === '1',
                    // 1.8.47: billing address (off / optional / required) and company + VAT ID fields.
                    'address' => in_array($s['register_address'] ?? 'off', ['off', 'optional', 'required'], true) ? ($s['register_address'] ?? 'off') : 'off',
                    'company' => ($s['register_company'] ?? '0') === '1',
                ],
                'google' => $ready('google'),
                'discord' => $ready('discord'),
                'github' => $ready('github'),
                // 1.8.6
                'apple' => SocialProviders::readyIn('apple', $s),
                'microsoft' => SocialProviders::readyIn('microsoft', $s),
                'gitlab' => SocialProviders::readyIn('gitlab', $s),
                'facebook' => SocialProviders::readyIn('facebook', $s),
                'whmcs' => $ready('whmcs') && preg_match('#^https?://#i', $s['whmcs_url']) ? ($s['whmcs_name'] !== '' ? mb_substr($s['whmcs_name'], 0, 40) : 'WHMCS') : false,
                'layout' => in_array($s['auth_layout'], ['split', 'split-reverse', 'float', 'float-reverse', 'center', 'minimal', 'panel', 'glass', 'banner', 'spotlight', 'frame', 'hero', 'duo'], true) ? $s['auth_layout'] : 'split',
                'background' => in_array($s['auth_background'], ['image', 'video', 'gradient', 'none'], true) ? $s['auth_background'] : 'image',
                'overlay' => (int) $s['auth_overlay'],
                'blur' => (int) $s['auth_blur'],
                'glow' => $s['auth_glow'] === '1',
                'glowPosition' => in_array($glowPos = $s['auth_glow_position'] ?? 'auto', ['auto', 'left', 'right', 'sides', 'top', 'bottom', 'around', 'behind'], true) ? $glowPos : 'auto',
                'glowStrength' => max(5, min(100, (int) ($s['auth_glow_strength'] ?? 60))),
                'glowSize' => max(30, min(150, (int) ($s['auth_glow_size'] ?? 75))),
                'glowColor' => ($s['auth_glow_custom'] ?? '0') === '1' && preg_match('/^#[0-9a-fA-F]{6}$/', (string) ($s['auth_glow_color'] ?? '')) ? $s['auth_glow_color'] : '',
                'glowAnimate' => ($s['auth_glow_animate'] ?? '0') === '1',
                'cardGlow' => ($s['auth_card_glow'] ?? '0') === '1',
                'buttonGlow' => ($s['auth_button_glow'] ?? '1') === '1',
                'radius' => max(0, min(48, (int) ($s['auth_radius'] ?? 24))),
                'gap' => max(0, min(48, (int) ($s['auth_gap'] ?? 16))),
                'formWidth' => max(340, min(560, (int) ($s['auth_form_width'] ?? 448))),
                'formStyle' => in_array($s['auth_form_style'], ['clean', 'card', 'glass'], true) ? $s['auth_form_style'] : 'clean',
                'icons' => $s['auth_input_icons'] === '1',
                'switchers' => $s['auth_switchers'] === '1',
                'socialPosition' => $s['auth_social_position'] === 'bottom' ? 'bottom' : 'top',
                'loginTitle' => $s['auth_login_title'],
                'loginSubtitle' => $s['auth_login_subtitle'],
                'registerTitle' => $s['auth_register_title'],
                'registerSubtitle' => $s['auth_register_subtitle'],
                'headline' => $s['auth_headline'],
                'tagline' => $s['auth_tagline'],
                // 1.8.7: form look, image side extras, notice, links and sign in helpers.
                'inputStyle' => in_array($s['auth_input_style'] ?? 'soft', ['soft', 'outline', 'filled', 'underline'], true) ? ($s['auth_input_style'] ?? 'soft') : 'soft',
                'buttonStyle' => in_array($s['auth_button_style'] ?? 'solid', ['solid', 'gradient', 'outline', 'pill'], true) ? ($s['auth_button_style'] ?? 'solid') : 'solid',
                'align' => ($s['auth_align'] ?? 'left') === 'center' ? 'center' : 'left',
                'logoSize' => max(28, min(96, (int) ($s['auth_logo_size'] ?? 48))),
                'titleSize' => max(22, min(44, (int) ($s['auth_title_size'] ?? 32))),
                'fieldRadius' => max(0, min(26, (int) ($s['auth_field_radius'] ?? 14))),
                'features' => self::authFeatures((string) ($s['auth_features'] ?? '')),
                'stats' => ($s['auth_stats'] ?? '0') === '1' ? self::authStats($s) : null,
                'quote' => trim((string) ($s['auth_quote'] ?? '')) !== ''
                    ? ['text' => mb_substr(trim((string) $s['auth_quote']), 0, 200), 'author' => mb_substr(trim((string) ($s['auth_quote_author'] ?? '')), 0, 60)]
                    : null,
                'notice' => trim((string) ($s['auth_notice'] ?? '')) !== ''
                    ? ['text' => mb_substr(trim((string) $s['auth_notice']), 0, 200), 'type' => in_array($s['auth_notice_type'] ?? 'info', ['info', 'success', 'warning', 'danger'], true) ? ($s['auth_notice_type'] ?? 'info') : 'info']
                    : null,
                'links' => self::authLinks((string) ($s['auth_links'] ?? '')),
                'remember' => ($s['auth_remember'] ?? '1') === '1',
                'capslock' => ($s['auth_capslock'] ?? '1') === '1',
                // 1.8.27: the Nexora "I am not a robot" box (replaces Turnstile while it is on).
                'formCaptcha' => $this->formCaptcha(),
                'turnstile' => $this->turnstileReady()
                    ? ['siteKey' => $s['turnstile_site_key'], 'theme' => $s['turnstile_theme'], 'size' => $s['turnstile_size']]
                    : null,
            ],
            'preloader' => $this->preloaderConfig($s),
            'errorPage' => [
                'style' => in_array($s['error_style'] ?? 'orbit', ['orbit', 'glitch', 'minimal'], true) ? $s['error_style'] : 'orbit',
                'title' => mb_substr((string) ($s['error_title'] ?? ''), 0, 80),
                'text' => mb_substr((string) ($s['error_text'] ?? ''), 0, 300),
                'button' => mb_substr((string) ($s['error_button'] ?? ''), 0, 40),
                'support' => preg_match('#^(https?://|/)\S*$#i', (string) ($s['error_support_url'] ?? '')) && ! preg_match('/["\'<>]/', (string) $s['error_support_url']) ? (string) $s['error_support_url'] : '',
                'supportLabel' => mb_substr((string) ($s['error_support_label'] ?? ''), 0, 40),
            ],
            'credits' => [
                'pterodactyl' => $s['watermark_pterodactyl'] === '1',
                'nexora' => $s['watermark_nexora'] === '1',
                'beta' => $s['watermark_beta'] === '1',
                'version' => self::version(),
            ],
        ];

        // Second, independent enforcement layer: when this panel is not licensed, the addon configuration is
        // stripped here, so the addons stop working even if the page-level lock were removed. Fail-open.
        return Integrity::guard($nxCfg);
    }

    /** Promo cards: JSON list of {title, text, link, icon, style, color, button}. */
    private function cleanCards(mixed $raw): ?string
    {
        $list = is_string($raw) ? json_decode($raw, true) : $raw;
        if (! is_array($list)) {
            return null;
        }

        $out = [];
        foreach (array_slice(array_values($list), 0, 8) as $card) {
            if (! is_array($card)) {
                continue;
            }
            $str = static fn (string $k, int $max): string => mb_substr(trim((string) (is_scalar($card[$k] ?? null) ? $card[$k] : '')), 0, $max);
            $link = $str('link', 300);
            $icon = strtolower($str('icon', 40));
            $color = $str('color', 7);
            $out[] = [
                'title' => $str('title', 40),
                'text' => $str('text', 140),
                'link' => preg_match('#^(https?://|/)#i', $link) && ! preg_match('/\s/', $link) ? $link : '',
                'icon' => preg_match('/^[a-z0-9-]{1,40}$/', $icon) ? $icon : 'link',
                'style' => in_array($card['style'] ?? '', ['solid', 'soft', 'outline', 'glass'], true) ? $card['style'] : 'outline',
                'color' => preg_match('/^#[0-9a-fA-F]{6}$/', $color) ? strtolower($color) : '',
                'button' => $str('button', 20),
            ];
        }

        return (string) json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    }

    /**
     * Brand Studio presets saved by the admin: JSON list of {id, name, created, values}.
     * Only real, non-secret settings are kept and every value is validated like a normal save.
     */
    private function cleanMyPresets(mixed $raw): ?string
    {
        $list = is_string($raw) ? json_decode($raw, true) : $raw;
        if (! is_array($list)) {
            return null;
        }
        $fields = NexoraSchema::fields();
        $out = [];
        foreach (array_slice(array_values($list), 0, 40) as $preset) {
            if (! is_array($preset) || ! is_array($preset['values'] ?? null)) {
                continue;
            }
            $values = [];
            foreach ($preset['values'] as $key => $value) {
                $key = (string) $key;
                $field = $fields[$key] ?? null;
                if ($field === null || $this->isSecret($key) || in_array($field['type'], ['mypresets', 'announcements', 'eggpicker', 'locationpicker'], true)) {
                    continue;
                }
                $clean = $this->clean($field, $value);
                if ($clean !== null) {
                    $values[$key] = $clean;
                }
            }
            if ($values === []) {
                continue;
            }
            $name = trim((string) preg_replace('/[\x00-\x1f\x7f]+/u', '', (string) ($preset['name'] ?? '')));
            $out[] = [
                'id' => preg_match('/^[a-z0-9]{4,20}$/', (string) ($preset['id'] ?? '')) ? (string) $preset['id'] : substr(md5((string) json_encode($values) . count($out)), 0, 10),
                'name' => mb_substr($name !== '' ? $name : 'My preset', 0, 40),
                'created' => preg_match('/^\d{4}-\d{2}-\d{2}/', (string) ($preset['created'] ?? '')) ? mb_substr((string) $preset['created'], 0, 25) : date('Y-m-d'),
                'values' => $values,
            ];
        }

        return (string) json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    }

    /** Announcements: JSON list, see NexoraSchema "announce". */
    private function cleanAnnouncements(mixed $raw): ?string
    {
        $list = is_string($raw) ? json_decode($raw, true) : $raw;
        if (! is_array($list)) {
            return null;
        }
        $out = [];
        foreach (array_slice(array_values($list), 0, 20) as $a) {
            if (! is_array($a)) {
                continue;
            }
            $str = static fn (string $k, int $max): string => mb_substr(trim((string) (is_scalar($a[$k] ?? null) ? $a[$k] : '')), 0, $max);
            $date = static fn (string $k): string => preg_match('/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/', (string) ($a[$k] ?? '')) ? (string) $a[$k] : '';
            $url = $str('url', 300);
            $icon = strtolower($str('icon', 40));
            $color = $str('color', 7);
            $id = preg_match('/^[a-z0-9]{1,16}$/', (string) ($a['id'] ?? '')) ? (string) $a['id'] : substr(md5((string) json_encode($a)), 0, 10);
            $title = $str('title', 100);
            $message = $str('message', 1000);
            if ($title === '' && $message === '') {
                continue;
            }
            $out[] = [
                'id' => $id,
                'enabled' => ! isset($a['enabled']) || (bool) $a['enabled'],
                'title' => $title,
                'message' => $message,
                'type' => in_array($a['type'] ?? '', ['info', 'success', 'warning', 'danger', 'promo'], true) ? $a['type'] : 'info',
                'style' => in_array($a['style'] ?? '', ['banner', 'card', 'glass', 'minimal'], true) ? $a['style'] : 'card',
                'icon' => preg_match('/^[a-z0-9-]{1,40}$/', $icon) ? $icon : '',
                'color' => preg_match('/^#[0-9a-fA-F]{6}$/', $color) ? strtolower($color) : '',
                'target' => in_array($a['target'] ?? '', ['panel', 'dashboard', 'servers', 'nodes'], true) ? $a['target'] : 'panel',
                'nodes' => array_values(array_slice(array_unique(array_filter(array_map('intval', is_array($a['nodes'] ?? null) ? $a['nodes'] : []), fn (int $n): bool => $n > 0)), 0, 100)),
                'button' => $str('button', 30),
                'url' => preg_match('#^(https?://|/)\S*$#i', $url) && ! preg_match('/["\'<>]/', $url) ? $url : '',
                'dismissible' => ! isset($a['dismissible']) || (bool) $a['dismissible'],
                'starts' => $date('starts'),
                'ends' => $date('ends'),
            ];
        }

        return (string) json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    }

    /** @return list<array<string, mixed>> enabled announcements inside their dates */
    public function announcements(): array
    {
        $list = json_decode($this->get('announcements', '[]'), true);
        if (! is_array($list)) {
            return [];
        }
        $now = now();
        $out = [];
        foreach ($list as $a) {
            if (! is_array($a) || empty($a['enabled'])) {
                continue;
            }
            try {
                if (($a['starts'] ?? '') !== '' && $now->lt(\Illuminate\Support\Carbon::parse($a['starts']))) {
                    continue;
                }
                if (($a['ends'] ?? '') !== '' && $now->gt(\Illuminate\Support\Carbon::parse($a['ends']))) {
                    continue;
                }
            } catch (Throwable) {
            }
            unset($a['enabled']);
            // The id changes with the text, so an edited announcement shows again after it was dismissed.
            $a['key'] = $a['id'] . '-' . substr(md5(($a['title'] ?? '') . ($a['message'] ?? '')), 0, 6);
            $out[] = $a;
        }

        return $out;
    }

    /** Sidebar links: JSON list of {label, url, icon, color, badge, newtab}. */
    private function cleanLinks(mixed $raw): ?string
    {
        $list = is_string($raw) ? json_decode($raw, true) : $raw;
        if (! is_array($list)) {
            return null;
        }

        $out = [];
        foreach (array_slice(array_values($list), 0, 12) as $link) {
            if (! is_array($link)) {
                continue;
            }
            $str = static fn (string $k, int $max): string => mb_substr(trim((string) (is_scalar($link[$k] ?? null) ? $link[$k] : '')), 0, $max);
            $url = $str('url', 300);
            $icon = strtolower($str('icon', 40));
            $color = $str('color', 7);
            $label = $str('label', 32);
            if ($label === '') {
                continue;
            }
            $out[] = [
                'label' => $label,
                'url' => preg_match('#^(https?://|/|mailto:)#i', $url) && ! preg_match('/[\s"\'<>]/', $url) ? $url : '',
                'icon' => preg_match('/^[a-z0-9-]{1,40}$/', $icon) ? $icon : 'link',
                'color' => preg_match('/^#[0-9a-fA-F]{6}$/', $color) ? strtolower($color) : '',
                'badge' => $str('badge', 12),
                'newtab' => ! isset($link['newtab']) || (bool) $link['newtab'],
            ];
        }

        return (string) json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    }

    /** @return list<array<string, mixed>> */
    public function sidebarLinks(): array
    {
        $links = json_decode($this->get('sidebar_links', '[]'), true);

        return is_array($links) ? array_values(array_filter($links, fn ($l): bool => is_array($l) && ($l['url'] ?? '') !== '')) : [];
    }

    /** @return list<array<string, string>> */
    public function promoCards(): array
    {
        $cards = json_decode($this->get('promo_cards'), true);

        return is_array($cards) ? array_values(array_filter($cards, 'is_array')) : [];
    }

    /** "3,1,7" (or an array of ids) -> "1,3,7" */
    private function cleanIdList(mixed $raw): string
    {
        $parts = is_array($raw) ? $raw : explode(',', is_scalar($raw) ? (string) $raw : '');
        $ids = array_values(array_unique(array_filter(array_map('intval', $parts), fn (int $id): bool => $id > 0)));
        sort($ids);

        return implode(',', array_slice($ids, 0, 500));
    }

    /** 1.8.27: the Nexora "I am not a robot" box in the Sign In / Sign Up form (on by default). */
    public function formCaptcha(): bool
    {
        return $this->get('captcha_signin', '1') === '1';
    }

    /** True when Turnstile is on and both keys are set. 1.8.27: the Nexora form check replaces it while that is on. */
    public function turnstileReady(): bool
    {
        return ! $this->formCaptcha() && $this->bool('turnstile_enabled') && $this->get('turnstile_site_key') !== '' && $this->get('turnstile_client_secret') !== '';
    }

    /** Installed theme version (storage/nexora/VERSION, written by the installer). */
    public static function version(): string
    {
        // 1.8.38: read once per request (it is asked for on every page, several times).
        static $version = null;
        if ($version === null) {
            $raw = trim((string) @file_get_contents(storage_path('nexora/VERSION')));
            $version = preg_match('/^[0-9A-Za-z.\-+]{1,20}$/', $raw) ? $raw : 'dev';
        }

        return $version;
    }

    /** @return list<int> egg ids the plugin installer is shown on */
    public function pluginEggs(): array
    {
        return array_values(array_filter(array_map('intval', explode(',', $this->get('plugin_installer_eggs')))));
    }

    /** True when the plugin installer is enabled for servers of this egg. */
    public function pluginsFor(int $eggId): bool
    {
        return $this->bool('plugin_installer') && in_array($eggId, $this->pluginEggs(), true);
    }

    /** @return list<int> Minecraft (Java) eggs for Players Manager and Server Properties */
    public function minecraftEggs(): array
    {
        return array_values(array_filter(array_map('intval', explode(',', $this->get('minecraft_eggs')))));
    }

    public function playersFor(int $eggId): bool
    {
        return $this->bool('player_manager') && in_array($eggId, $this->minecraftEggs(), true);
    }

    public function propertiesFor(int $eggId): bool
    {
        return $this->bool('server_properties') && in_array($eggId, $this->minecraftEggs(), true);
    }

    public function modsFor(int $eggId): bool
    {
        $eggs = array_values(array_filter(array_map('intval', explode(',', $this->get('mod_installer_eggs')))));

        return $this->bool('mod_installer') && in_array($eggId, $eggs, true);
    }

    public function softwareFor(int $eggId): bool
    {
        $eggs = array_values(array_filter(array_map('intval', explode(',', $this->get('software_eggs')))));

        return $this->bool('software_installer') && in_array($eggId, $eggs, true);
    }

    /** Recycle Bin: deleted files of servers on these eggs wait in a bin for a few days instead of vanishing. */
    public function recycleFor(int $eggId): bool
    {
        return $this->bool('recycle_bin') && in_array($eggId, $this->idList('recycle_eggs'), true);
    }

    /** 1.8.40 Storage Hosting addon: servers of these eggs are storage boxes (SFTP and web upload, no console). */
    public function storageFor(int $eggId): bool
    {
        return $this->bool('storage_enabled') && in_array($eggId, $this->idList('storage_eggs'), true);
    }

    /** @return array{title: string, upload: bool, share: bool, guides: bool, note: string} */
    public function storageOptions(): array
    {
        return [
            'title' => $this->plainLabel($this->get('storage_title'), 'Storage', 40),
            'upload' => $this->get('storage_upload', '1') === '1',
            'share' => $this->get('storage_share', '1') === '1',
            'guides' => $this->get('storage_guides', '1') === '1',
            'note' => mb_substr(trim(strip_tags($this->get('storage_note'))), 0, 300),
        ];
    }

    /** How many days a deleted file waits in the Recycle Bin (1 - 60). */
    public function recycleDays(): int
    {
        return max(1, min(60, (int) $this->get('recycle_days', '7')));
    }

    /** World Installer: Minecraft servers on this egg get the World Installer page. */
    public function worldFor(int $eggId): bool
    {
        return $this->bool('world_installer') && in_array($eggId, $this->idList('world_eggs'), true);
    }

    /**
     * The admin's world library: one world per line, "Name | https://link-to.zip | Description | Image URL".
     *
     * @return list<array{id: int, name: string, url: string, description: string, image: string}>
     */
    public function worldLibrary(): array
    {
        $out = [];
        foreach (preg_split('/\R/', $this->get('world_library')) ?: [] as $line) {
            $parts = array_map('trim', explode('|', $line));
            if (count($parts) < 2 || $parts[0] === '' || ! preg_match('#^https?://\S+$#i', $parts[1])) {
                continue;
            }
            $image = $parts[3] ?? '';
            $out[] = [
                'id' => count($out),
                'name' => mb_substr($parts[0], 0, 80),
                'url' => mb_substr($parts[1], 0, 500),
                'description' => mb_substr($parts[2] ?? '', 0, 220),
                'image' => preg_match('#^(https?://|/)\S+$#i', $image) ? mb_substr($image, 0, 500) : '',
            ];
        }

        return $out;
    }

    /** Server Transfer addon: servers on one of the chosen eggs (or every server) get the page. */
    public function transferFor(int $eggId): bool
    {
        if (! $this->bool('transfer_enabled')) {
            return false;
        }
        $eggs = $this->idList('transfer_eggs');

        return $eggs === [] || in_array($eggId, $eggs, true);
    }

    /** Allowed SFTP ports of Server Transfer: [] = any. @return list<int> */
    public function transferPorts(): array
    {
        $ports = array_values(array_unique(array_filter(
            array_map('intval', preg_split('/[\s,;]+/', $this->get('transfer_ports')) ?: []),
            static fn (int $p): bool => $p >= 1 && $p <= 65535,
        )));

        return $ports;
    }

    /** Egg Switcher: servers on this egg may be switched to another egg. */
    public function eggSwitchFor(int $eggId): bool
    {
        return $this->bool('egg_switch') && in_array($eggId, $this->idList('egg_switch_from'), true);
    }

    /** @return list<int> */
    public function idList(string $key): array
    {
        return array_values(array_filter(array_map('intval', explode(',', $this->get($key)))));
    }

    public function fivemFor(int $eggId): bool
    {
        $eggs = array_values(array_filter(array_map('intval', explode(',', $this->get('fivem_eggs')))));

        return $this->bool('fivem_artifacts') && in_array($eggId, $eggs, true);
    }

    /** Rust Mods addon (uMod / Oxide / Carbon, wipes) for servers of this egg. */
    public function rustFor(int $eggId): bool
    {
        $eggs = array_values(array_filter(array_map('intval', explode(',', $this->get('rust_eggs')))));

        return $this->bool('rust_mods') && in_array($eggId, $eggs, true);
    }

    /** Rust Wipes addon (wipe now + wipe schedules) for servers of this egg. */
    public function rustWipesFor(int $eggId): bool
    {
        return $this->bool('rust_wipe') && in_array($eggId, $this->idList('rust_eggs'), true);
    }

    /** Rust Players addon (online players, inventory, moderation) for servers of this egg. */
    public function rustPlayersFor(int $eggId): bool
    {
        return $this->bool('rust_players') && in_array($eggId, $this->idList('rust_eggs'), true);
    }

    /** Any Rust addon (Mods, Wipes, Players) for servers of this egg. */
    public function rustAnyFor(int $eggId): bool
    {
        return $this->rustFor($eggId) || $this->rustWipesFor($eggId) || $this->rustPlayersFor($eggId);
    }

    /** DayZ Mods addon (Steam Workshop mods, load order, keys) for servers of this egg. */
    public function dayzFor(int $eggId): bool
    {
        return $this->bool('dayz_mods') && in_array($eggId, $this->idList('dayz_eggs'), true);
    }

    /** True when the Hytale plugin installer is enabled for servers of this egg. */
    public function hytaleFor(int $eggId): bool
    {
        $eggs = array_values(array_filter(array_map('intval', explode(',', $this->get('hytale_eggs')))));

        return $this->bool('hytale_plugins') && in_array($eggId, $eggs, true);
    }

    /** @return list<string> enabled Hytale sources (CurseForge only with an API key) */
    public function hytaleSources(): array
    {
        $out = [];
        if ($this->bool('hytale_source_modtale')) {
            $out[] = 'modtale';
        }
        if ($this->bool('hytale_source_curseforge') && $this->get('hytale_curseforge_client_secret') !== '') {
            $out[] = 'curseforge';
        }

        return $out;
    }

    public function mapFor(int $eggId): bool
    {
        return $this->bool('map_viewer') && in_array($eggId, $this->minecraftEggs(), true);
    }

    /** @return list<string> enabled plugin sources */
    public function pluginSources(): array
    {
        return array_values(array_filter(['modrinth', 'hangar', 'spigot'], fn (string $s): bool => $this->bool('plugin_source_' . $s)));
    }

    /** YouTube video id from an id or a link (watch?v=, youtu.be/, shorts/, embed/, live/); '' when there is none. */
    public static function youtubeId(string $value): string
    {
        $value = trim($value);
        if (preg_match('/^[A-Za-z0-9_-]{11}$/', $value)) {
            return $value;
        }
        if (preg_match('~(?:youtube(?:-nocookie)?\.com/(?:watch\?(?:.*&)?v=|shorts/|embed/|live/|v/)|youtu\.be/)([A-Za-z0-9_-]{11})~i', $value, $m)) {
            return $m[1];
        }

        return '';
    }

    private function isSecret(string $key): bool
    {
        return str_ends_with($key, '_client_secret');
    }

    private function cleanImage(mixed $raw): ?string
    {
        $value = is_string($raw) ? trim($raw) : '';
        if ($value === '') {
            return '';
        }

        return str_starts_with($value, self::UPLOAD_PREFIX) && ! str_contains($value, '..') && strlen($value) < 255
            ? $value
            : null;
    }

    public const array LANGUAGE_CODES = ['en', 'sr', 'hr', 'de', 'es', 'fr', 'ru', 'it', 'pt', 'pl', 'tr', 'nl', 'ro', 'bg', 'uk', 'cs', 'hu', 'zh', 'zh-tw', 'hi', 'bn', 'ta', 'te', 'ur', 'ar', 'he', 'fa', 'ja', 'ko', 'id', 'ms', 'th', 'vi', 'fil', 'el', 'sv', 'no', 'da', 'fi', 'sk', 'sl'];

    /** The list that was saved before the extra languages existed: treated as "never changed", so the new ones show up. */
    private const string OLD_LANGUAGE_DEFAULT = 'en,sr,hr,de,es,fr,ru,it,pt,pl,tr,nl,ro,bg,uk,cs,hu';

    private function cleanLanguages(string $value): ?string
    {
        $codes = array_values(array_unique(array_intersect(array_map('trim', explode(',', strtolower($value))), self::LANGUAGE_CODES)));

        return $codes === [] ? null : implode(',', $codes);
    }

    /** @return list<string> languages users can pick, the default always included */
    /** Languages the admin switched on (Theme Editor -> Dashboard -> Languages). @return list<string> */
    public function enabledLanguages(): array
    {
        return $this->languageList($this->all());
    }

    /** The panel's default theme language. */
    public function defaultLanguage(): string
    {
        $s = $this->all();

        return in_array($s['default_language'] ?? 'en', self::LANGUAGE_CODES, true) ? $s['default_language'] : 'en';
    }

    private function languageList(array $s): array
    {
        $saved = (string) ($s['languages_enabled'] ?? '');
        $list = $saved === self::OLD_LANGUAGE_DEFAULT
            ? self::LANGUAGE_CODES
            : array_values(array_intersect(array_map('trim', explode(',', $saved)), self::LANGUAGE_CODES));
        if ($list === []) {
            $list = self::LANGUAGE_CODES;
        }
        $default = in_array($s['default_language'] ?? 'en', self::LANGUAGE_CODES, true) ? $s['default_language'] : 'en';
        if (! in_array($default, $list, true)) {
            array_unshift($list, $default);
        }

        return $list;
    }

    /** A short label without spaces or control characters; falls back when nothing usable is left. */
    private function plainLabel(string $value, string $fallback, int $max): string
    {
        $clean = trim((string) preg_replace('/[\x00-\x1f\x7f]+/u', '', $value));

        return $clean === '' ? $fallback : mb_substr($clean, 0, $max);
    }

    /**
     * Validates one value like save() does (null = invalid). Used for the demo account's sandbox theme.
     *
     * @param  array<string, mixed>  $field
     */
    /**
     * Console look (Theme Editor → Console) for the React console.
     *
     * @param  array<string, string>  $s
     * @return array<string, mixed>
     */
    private function consoleLook(array $s): array
    {
        $pick = static fn (string $key, array $allowed, string $fallback): string => in_array($s[$key] ?? '', $allowed, true) ? $s[$key] : $fallback;
        $keywords = [];
        foreach (preg_split('/\R/', (string) ($s['con_keywords'] ?? '')) ?: [] as $line) {
            if (preg_match('/^\s*(.+?)\s*=\s*(#[0-9a-fA-F]{6})\s*$/', $line, $m) && mb_strlen($m[1]) <= 80) {
                $keywords[] = ['text' => $m[1], 'color' => strtolower($m[2])];
            }
            if (count($keywords) >= 30) {
                break;
            }
        }
        $quick = [];
        if (($s['con_quick'] ?? '0') === '1') {
            foreach (preg_split('/\R/', (string) ($s['con_quick_list'] ?? '')) ?: [] as $line) {
                if (preg_match('/^\s*(?:\[([a-z0-9_-]{1,24})\]\s*)?(.{1,32}?)\s*=\s*(.{1,200})$/i', $line, $m)) {
                    $quick[] = ['game' => strtolower($m[1]), 'label' => trim($m[2]), 'command' => trim($m[3])];
                }
                if (count($quick) >= 24) {
                    break;
                }
            }
        }

        return [
            'theme' => array_key_exists($s['con_theme'] ?? '', ConsoleThemes::THEMES) ? $s['con_theme'] : 'nexora',
            'light' => ConsoleThemes::isLight($s),
            'size' => max(10, min(20, (int) ($s['con_font_size'] ?? 13))),
            'window' => $pick('con_window', ['modern', 'mac', 'minimal', 'retro'], 'modern'),
            'title' => mb_substr(trim((string) ($s['con_title'] ?? '')), 0, 80),
            'border' => $pick('con_border', ['subtle', 'accent', 'glow', 'none'], 'subtle'),
            'shadow' => ($s['con_shadow'] ?? '0') === '1',
            'image' => ($s['con_bg_image'] ?? '') !== '',
            'scanlines' => ($s['con_scanlines'] ?? '0') === '1',
            'ligatures' => ($s['con_ligatures'] ?? '1') === '1',
            'height' => $pick('con_height', ['fill', '420', '560', '720'], 'fill'),
            'timestamps' => ($s['con_timestamps'] ?? '0') === '1' ? $pick('con_time_format', ['hms', 'hm', 'hms12'], 'hms') : null,
            'lineNumbers' => ($s['con_line_numbers'] ?? '0') === '1',
            'zebra' => ($s['con_zebra'] ?? '0') === '1',
            'highlight' => ($s['con_highlight'] ?? '1') === '1',
            'wrap' => ($s['con_wrap'] ?? '1') === '1',
            'tags' => $pick('con_tags', ['badge', 'text', 'none'], 'badge'),
            'maxLines' => (int) $pick('con_max_lines', ['300', '1000', '2500', '5000'], '1000'),
            'keywords' => $keywords,
            'input' => $pick('con_input_style', ['separate', 'inside', 'minimal'], 'separate'),
            'caret' => $pick('con_caret', ['chevron', 'dollar', 'hash', 'arrow', 'lambda', 'angle', 'slash'], 'chevron'),
            'placeholder' => mb_substr(trim((string) ($s['con_placeholder'] ?? '')), 0, 100),
            'send' => ($s['con_send_button'] ?? '1') === '1',
            'historyButton' => ($s['con_history_button'] ?? '1') === '1',
            'quick' => $quick,
            'quickConfirm' => ($s['con_quick_confirm'] ?? '0') === '1',
            'filters' => ($s['con_filters'] ?? '1') === '1',
            'search' => ($s['con_search'] ?? '1') === '1',
            'tools' => ($s['con_tools'] ?? '1') === '1',
            'sizeButtons' => ($s['con_size_buttons'] ?? '1') === '1',
            'fullscreen' => ($s['con_fullscreen'] ?? '1') === '1',
        ];
    }

    public function cleanValue(array $field, mixed $raw): ?string
    {
        return $this->clean($field, $raw);
    }

    /** @param  array<string, mixed>  $field */
    private function clean(array $field, mixed $raw): ?string
    {
        $type = $field['type'];
        $value = is_scalar($raw) ? (string) $raw : '';

        return match ($type) {
            'toggle' => ($raw === true || $value === '1' || $value === 'true') ? '1' : '0',
            'color' => preg_match('/^#[0-9a-fA-F]{6}$/', $value) ? strtolower($value) : null,
            // Ranges with a fractional step (e.g. 0.5) keep their decimals, all others are whole numbers.
            'range' => fmod((float) ($field['step'] ?? 1), 1.0) !== 0.0
                ? (string) (round(max((float) $field['min'], min((float) $field['max'], (float) $value)) / (float) $field['step']) * (float) $field['step'])
                : (string) max((int) $field['min'], min((int) $field['max'], (int) $value)),
            'select', 'choice' => array_key_exists($value, $field['options']) ? $value : null,
            'presets' => array_key_exists($value, NexoraSchema::presets()) || $value === 'Custom' ? $value : null,
            'looks' => $value === '' || array_key_exists($value, NexoraSchema::looks()) ? $value : null,
            'brandstyle' => array_key_exists($value, NexoraSchema::brandPresets()) ? $value : null,
            'image' => $this->cleanImage($raw),
            'textarea' => mb_substr($value, 0, 30000),
            'eggpicker' => $this->cleanIdList($raw),
            'locationpicker' => $this->cleanIdList($raw),
            'cards' => $this->cleanCards($raw),
            'ovlayout' => $this->cleanOvLayout($raw),
            'links' => $this->cleanLinks($raw),
            'announcements' => $this->cleanAnnouncements($raw),
            'mypresets' => $this->cleanMyPresets($raw),
            'adplaces' => (string) json_encode(Ads::places($raw), JSON_UNESCAPED_SLASHES),
            'adpages' => implode(',', Ads::pages($raw)),
            'preloaderpages' => implode(',', self::preloaderPages($raw)),
            'languages' => $this->cleanLanguages($value),
            'animrules' => NexoraMotion::cleanRules($raw),
            'kbarticles' => HelpCenter::cleanArticles($raw),
            default => mb_substr(trim($value), 0, 500),
        };
    }
}
