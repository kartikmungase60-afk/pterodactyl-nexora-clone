<?php
/* nxw:NXW-DF8D8908298B */

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:3621a68d0f
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Http\Request;
use Throwable;

/**
 * 1.8.33 Custom Routes (Theme Editor → Addons → Custom Routes).
 *
 * Gives the most visited pages their own address:
 *   the website (All-in-One Website)   /home        →  /
 *   the panel dashboard                /            →  /dashboard
 *   sign in                            /auth/login  →  /login
 *   sign up                            /auth/register → /register
 *
 * Only the address changes: inside the panel the router keeps its own paths (nexora/routes/history.ts maps them
 * both ways), so every page, link and addon keeps working. The old addresses send the browser to the new ones.
 * The panel's API (POST /auth/login, /api/...) is never touched.
 */
final class CustomRoutes
{
    /** First path segments that belong to the panel or the theme and can not be taken. */
    private const array RESERVED = [
        'api', 'auth', 'daemon', 'server', 'account', 'panel', 'admin', 'nexora', 'home', 'status', 'logs', 'r',
        'locales', 'extensions', 'assets', 'build', 'storage', 'favicons', 'themes', 'sanctum', 'control', 'elyron',
        'check-licence', 'check-license', 'nexora-captcha', 'nexora-license-state', 'nexora-app.webmanifest', 'nexora-sw.js',
        'cookie-policy', 'sftp', 'js', 'css', 'fonts', 'vendor', 'help',
    ];

    /** Query keys of pages the panel shows on "/" (tickets, free servers, billing...): they belong to the dashboard. */
    public const array DASHBOARD_KEYS = ['tickets', 'free', 'billing', 'website', 'mails', 'roles', 'forum', 'vps', 'notifications', 'scope'];

    private const string SESSION_KEY = 'nexora.routes.signed_in';

    /** @var array{enabled: bool, dashboard: string, login: string, register: string, home_root: bool, signed_in: bool, old: bool}|null */
    private static ?array $config = null;

    /** @return array{enabled: bool, dashboard: string, login: string, register: string, home_root: bool, signed_in: bool, old: bool} */
    public static function config(?NexoraSettings $settings = null): array
    {
        if ($settings === null && self::$config !== null) {
            return self::$config;
        }
        try {
            $s = $settings ?? app(NexoraSettings::class);
            $dashboard = self::path($s->get('routes_dashboard', '/dashboard'), '/dashboard');
            $login = self::path($s->get('routes_login', '/login'), '/login', '/auth/login');
            $register = self::path($s->get('routes_register', '/register'), '/register', '/auth/register');
            // Two pages can not share one address: the later one goes back to its default.
            if ($login === $dashboard) {
                $login = '/auth/login';
            }
            if ($register === $dashboard || $register === $login) {
                $register = '/auth/register';
            }
            $config = [
                'enabled' => $s->bool('routes_enabled'),
                'dashboard' => $dashboard,
                'login' => $login,
                'register' => $register,
                'home_root' => $s->get('routes_home_root', '1') === '1',
                'signed_in' => $s->get('routes_signed_in', '0') === '1',
                'old' => $s->get('routes_redirect_old', '1') === '1',
            ];
        } catch (Throwable) {
            $config = ['enabled' => false, 'dashboard' => '/', 'login' => '/auth/login', 'register' => '/auth/register', 'home_root' => false, 'signed_in' => false, 'old' => false];
        }
        if ($settings === null) {
            self::$config = $config;
        }

        return $config;
    }

    /** A clean, free path: "/name" or "/name/name" (a-z, 0-9, - and _), else the default. */
    public static function path(string $raw, string $default, string $keep = ''): string
    {
        $p = strtolower(trim($raw));
        if ($p === '' || $p === '/') {
            return $keep !== '' ? $keep : ($default === '/dashboard' ? '/' : $default);
        }
        $p = '/' . trim($p, '/');
        if ($keep !== '' && $p === $keep) {
            return $keep;
        }
        if (! preg_match('#^/[a-z0-9][a-z0-9_-]{0,31}(/[a-z0-9][a-z0-9_-]{0,31})?$#', $p)) {
            return $default;
        }
        $first = explode('/', ltrim($p, '/'))[0];
        // The panel's page route skips everything that starts with api, auth or daemon (/authorize would be a 404).
        if (in_array($first, self::RESERVED, true) || preg_match('/^(api|auth|daemon)/', $first)) {
            return $default;
        }

        return $p;
    }

    public static function enabled(): bool
    {
        return self::config()['enabled'];
    }

    /** True when the website is served on "/" (the addon is on and the All-in-One Website is on). */
    public static function homeAtRoot(): bool
    {
        $c = self::config();
        if (! $c['enabled'] || ! $c['home_root'] || $c['dashboard'] === '/') {
            return false;
        }
        try {
            return app(Website::class)->enabled();
        } catch (Throwable) {
            return false;
        }
    }

    /** Public address of a page: dashboard, login, register or home. */
    public static function url(string $page): string
    {
        $c = self::config();
        if (! $c['enabled']) {
            return match ($page) {
                'login' => '/auth/login',
                'register' => '/auth/register',
                'home' => '/home',
                default => '/',
            };
        }

        return match ($page) {
            'login' => $c['login'],
            'register' => $c['register'],
            'home' => self::homeAtRoot() ? '/' : '/home',
            default => $c['dashboard'],
        };
    }

    /** For the browser (NexoraConfig.routes): null while the addon is off. */
    public static function clientConfig(?NexoraSettings $settings = null): ?array
    {
        $c = self::config($settings);
        if (! $c['enabled']) {
            return null;
        }

        return [
            'dashboard' => $c['dashboard'],
            'login' => $c['login'],
            'register' => $c['register'],
            'home' => $settings === null ? self::url('home') : ($c['home_root'] ? '/' : '/home'),
        ];
    }

    /* ------------------------------------------------------------- after sign in */

    /** Called on every sign in: the next "/" right after it opens the dashboard, not the website. */
    public static function rememberSignIn(): void
    {
        try {
            if (self::enabled() && app()->bound('session')) {
                session()->put(self::SESSION_KEY, time());
            }
        } catch (Throwable) {
            // no session (API key request)
        }
    }

    /** True once, within two minutes of signing in. */
    public static function justSignedIn(Request $request): bool
    {
        try {
            if (! $request->hasSession()) {
                return false;
            }
            $at = (int) $request->session()->pull(self::SESSION_KEY, 0);

            return $at > 0 && time() - $at <= 120;
        } catch (Throwable) {
            return false;
        }
    }

    /** The request came from one of the sign in / sign up pages of this panel. */
    public static function fromAuthPage(Request $request): bool
    {
        $referer = (string) $request->headers->get('referer', '');
        if ($referer === '') {
            return false;
        }
        $host = parse_url($referer, PHP_URL_HOST);
        if (! is_string($host) || strcasecmp($host, $request->getHost()) !== 0) {
            return false;
        }
        $path = '/' . trim((string) parse_url($referer, PHP_URL_PATH), '/');
        $c = self::config();

        return $path === $c['login'] || $path === $c['register'] || str_starts_with($path, '/auth/') || str_starts_with($path, $c['login'] . '/');
    }

    /** "/?tickets=1" and the like: a page of the dashboard, not the website. */
    public static function dashboardQuery(Request $request): bool
    {
        foreach (self::DASHBOARD_KEYS as $key) {
            if ($request->query->has($key)) {
                return true;
            }
        }

        return false;
    }

    /** The path with the query string of the request. */
    public static function withQuery(string $path, Request $request): string
    {
        $q = (string) $request->getQueryString();

        return $q === '' ? $path : $path . '?' . $q;
    }
}
