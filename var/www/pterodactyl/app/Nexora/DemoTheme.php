<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:4bbe9623b1
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Support\Facades\DB;
use Pterodactyl\Models\User;
use Throwable;

/**
 * The demo account in the Theme Editor (Admin → Users → Demo Account → Theme Editor).
 *
 *   sandbox  every visitor gets their own copy of the theme: what they change and save is only
 *            shown to them (kept in their session) and is gone at the next demo reset.
 *   shared   visitors change the real theme of the panel, like an admin would, but only the look
 *            (colours, layout, styles - no texts, links, uploads, addons, SEO or CSS). At every demo
 *            reset the theme goes back to the snapshot taken when the admin saved the demo settings.
 *
 * Secrets, addon settings, uploads, Custom CSS and the SEO / sign up switches are never open to
 * the demo account in either mode.
 */
final class DemoTheme
{
    private const string SESSION = 'nexora_demo_theme';

    private const string KEY_SNAPSHOT = 'demo_theme_snapshot';

    /** Sections the demo account can open in the editor. */
    private const array SECTIONS = ['studio', 'brand', 'theme', 'layout', 'sidebar', 'server', 'console', 'background', 'look', 'preloader', 'errors', 'announce', 'dashboard', 'auth', 'animations', 'help'];

    /** Never, whatever the section. */
    private const array DENY = [
        'register_enabled', 'admin_in_sidebar', 'admin_stats', 'logo_dark', 'logo_light', 'seo_favicon', 'bg_image', 'login_image',
        'custom_css', 'error_support_url', 'discord_link', 'show_discord',
    ];

    /** Shared mode: only the look, nothing that shows text or links to the real users. */
    private const array SHARED_TYPES = ['toggle', 'color', 'range', 'select', 'choice', 'ovlayout', 'presets', 'looks', 'brandstyle', 'languages'];

    /** @var array<string, list<string>> */
    private static array $allowed = [];

    /** @var array<string, string>|null */
    private static ?array $overlay = null;

    public static function enabled(): bool
    {
        try {
            return Demo::enabled() && (bool) (Demo::config()['editor'] ?? false);
        } catch (Throwable) {
            return false;
        }
    }

    public static function mode(): string
    {
        return (Demo::config()['editor_mode'] ?? 'sandbox') === 'shared' ? 'shared' : 'sandbox';
    }

    /** May this user open the editor as the demo account? */
    public static function editorAllowed(?User $user): bool
    {
        return $user !== null && Demo::isDemoAccount($user) && self::enabled();
    }

    /** @return list<string> settings the demo account may change in this mode */
    public static function allowedKeys(?string $mode = null): array
    {
        $mode ??= self::mode();
        if (isset(self::$allowed[$mode])) {
            return self::$allowed[$mode];
        }
        $keys = [];
        foreach (NexoraSchema::sections() as $section) {
            if (! in_array($section['id'], self::SECTIONS, true) || ($mode === 'shared' && $section['id'] === 'announce')) {
                continue;
            }
            foreach ($section['fields'] as $field) {
                $key = $field['key'] ?? null;
                if ($key === null || in_array($key, self::DENY, true) || str_ends_with($key, '_client_secret') || ($field['type'] ?? '') === 'image') {
                    continue;
                }
                if ($mode === 'shared' && ! in_array($field['type'] ?? '', self::SHARED_TYPES, true)) {
                    continue;
                }
                if ($mode === 'shared' && $key === 'custom_presets') {
                    continue;
                }
                $keys[] = $key;
            }
        }

        return self::$allowed[$mode] = array_values(array_unique($keys));
    }

    /** @return list<string> */
    public static function sections(): array
    {
        return self::mode() === 'shared' ? array_values(array_diff(self::SECTIONS, ['announce'])) : self::SECTIONS;
    }

    /**
     * Sandbox values of the visitor (empty for everyone else). Read by NexoraSettings on every
     * request, so it must never throw and never ask NexoraSettings itself.
     *
     * @return array<string, string>
     */
    public static function overlay(): array
    {
        if (self::$overlay !== null) {
            return self::$overlay;
        }
        try {
            if (app()->runningInConsole() || ! app()->bound('session') || ! app('session')->isStarted()) {
                return [];
            }
            $user = auth()->user();
            if (! $user instanceof User || ! self::editorAllowed($user) || self::mode() !== 'sandbox') {
                return self::$overlay = [];
            }
            $data = session()->get(self::SESSION);
            if (! is_array($data) || (int) ($data['period'] ?? -1) !== Demo::lastReset() || ! is_array($data['values'] ?? null)) {
                return self::$overlay = [];
            }

            return self::$overlay = array_map('strval', array_intersect_key($data['values'], array_flip(self::allowedKeys('sandbox'))));
        } catch (Throwable) {
            return [];
        }
    }

    /** Is the visitor looking at their own sandbox theme? */
    public static function active(): bool
    {
        return self::overlay() !== [];
    }

    /**
     * Keeps only what the demo account may change.
     *
     * @param  array<string, mixed>  $values
     * @return array<string, mixed>
     */
    public static function filter(array $values, ?string $mode = null): array
    {
        return array_intersect_key($values, array_flip(self::allowedKeys($mode)));
    }

    /**
     * Saves the visitor's editor values (sandbox: their session; shared: the real theme).
     *
     * @param  array<string, mixed>  $values
     */
    public static function save(array $values, NexoraSettings $settings): void
    {
        if (self::mode() === 'shared') {
            self::ensureSnapshot();
            $settings->save(self::filter($values, 'shared'));

            return;
        }

        $fields = NexoraSchema::fields();
        $clean = [];
        $probe = clone $settings;
        foreach (self::filter($values, 'sandbox') as $key => $raw) {
            // Validated exactly like a real save, through previewConfig's cleaner.
            $value = $probe->cleanValue($fields[$key], $raw);
            if ($value !== null) {
                $clean[$key] = $value;
            }
        }
        $data = session()->get(self::SESSION);
        $old = is_array($data) && (int) ($data['period'] ?? -1) === Demo::lastReset() && is_array($data['values'] ?? null) ? $data['values'] : [];
        session()->put(self::SESSION, ['period' => Demo::lastReset(), 'values' => array_merge($old, $clean)]);
        self::$overlay = null;
    }

    /** Sandbox: back to the admin's theme. */
    public static function clear(): void
    {
        try {
            session()->forget(self::SESSION);
        } catch (Throwable) {
            // no session
        }
        self::$overlay = null;
    }

    /* ------------------------------------------------------------------ shared mode */

    /** The admin's theme, taken when the demo settings are saved (shared mode only). */
    public static function takeSnapshot(): void
    {
        $keys = self::allowedKeys('shared');
        $stored = DB::table('nexora_settings')->whereIn('key', $keys)->pluck('value', 'key')->all();
        self::write(['taken_at' => time(), 'values' => $stored, 'keys' => $keys]);
    }

    public static function ensureSnapshot(): void
    {
        if (self::read() === null) {
            self::takeSnapshot();
        }
    }

    /** Admin saved the theme: that is the theme the demo goes back to from now on. */
    public static function adminSaved(): void
    {
        try {
            if (self::enabled() && self::mode() === 'shared') {
                self::takeSnapshot();
            }
        } catch (Throwable) {
            // best effort
        }
    }

    /**
     * Values the admin should see in the editor in shared mode: their own theme, not what
     * visitors changed since the last reset.
     *
     * @return array<string, string>
     */
    public static function adminValues(): array
    {
        $snap = self::read();
        if ($snap === null || self::mode() !== 'shared' || ! self::enabled()) {
            return [];
        }
        $defaults = NexoraSchema::defaults();
        $out = [];
        foreach ((array) ($snap['keys'] ?? []) as $key) {
            $out[$key] = array_key_exists($key, (array) $snap['values']) ? (string) $snap['values'][$key] : (string) ($defaults[$key] ?? '');
        }

        return $out;
    }

    /** Demo reset: puts the snapshot back (shared mode). */
    public static function restore(): void
    {
        if (! self::enabled() || self::mode() !== 'shared') {
            return;
        }
        $snap = self::read();
        if ($snap === null) {
            return;
        }
        $values = (array) ($snap['values'] ?? []);
        $keys = array_values(array_unique(array_merge((array) ($snap['keys'] ?? []), self::allowedKeys('shared'))));
        foreach ($keys as $key) {
            if (array_key_exists($key, $values)) {
                DB::table('nexora_settings')->updateOrInsert(['key' => $key], ['value' => (string) $values[$key], 'updated_at' => now(), 'created_at' => now()]);
            } else {
                DB::table('nexora_settings')->where('key', $key)->delete();
            }
        }
    }

    /** @return array<string, mixed>|null */
    private static function read(): ?array
    {
        try {
            $raw = DB::table('nexora_settings')->where('key', self::KEY_SNAPSHOT)->value('value');
        } catch (Throwable) {
            return null;
        }
        $data = is_string($raw) && $raw !== '' ? json_decode($raw, true) : null;

        return is_array($data) ? $data : null;
    }

    /** @param array<string, mixed> $data */
    private static function write(array $data): void
    {
        DB::table('nexora_settings')->updateOrInsert(
            ['key' => self::KEY_SNAPSHOT],
            ['value' => json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), 'updated_at' => now(), 'created_at' => now()]
        );
    }

    /**
     * For the editor page and window.NexoraConfig.
     *
     * @return array<string, mixed>
     */
    public static function publicInfo(): array
    {
        $next = Demo::nextReset();

        return [
            'mode' => self::mode(),
            'sandbox' => self::mode() === 'sandbox',
            'resetAt' => ($next > time() ? $next : time() + 10) * 1000,
            'interval' => (int) Demo::config()['interval'],
        ];
    }
}
