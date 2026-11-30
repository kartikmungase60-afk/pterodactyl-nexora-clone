<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. See LICENSE.txt.
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;
use Throwable;

/**
 * Nexora Captcha (1.67.0, Theme Editor -> Addons -> Nexora Captcha): the theme's own "I am not a robot" check.
 *
 * How a visitor gets through:
 *   1. The page asks the browser for a small proof of work (SHA-256 with N leading zero bits, done in the
 *      background while the page is open): costs a real visitor a moment, costs a bot farm a lot of CPU.
 *   2. The visitor ticks "I am not a robot". The browser sends how it got there: real mouse / touch / keys,
 *      the time it took, automation flags (navigator.webdriver, headless), a hidden field bots fill in.
 *   3. Clear bot -> refused (and counted). Unsure -> a picture step: "select every circle" in a 3 x 3 grid that
 *      is drawn on the server (PNG with noise; the answer never leaves the server).
 *   4. Passed -> a signed cookie that is valid for the time set by the admin (then the check comes again).
 *
 * Too many requests from one address (the limit set by the admin) do not get a plain "Too many requests":
 * the visitor gets the captcha again. Too many failed checks -> the address is blocked for a while.
 * Scripts (curl, python, headless browsers...) can be blocked right away.
 */
final class Captcha
{
    public const string COOKIE = 'nx_captcha';

    /** Leading zero bits of the proof of work per level. */
    private const array BITS = ['easy' => 14, 'normal' => 17, 'strict' => 19];

    /** Shapes of the picture step. */
    public const array SHAPES = ['circle', 'square', 'triangle', 'star'];

    /** User agents of scripts, scanners and automated browsers. */
    private const string BOT_UA = '~(curl/|wget/|python-|python/|aiohttp|httpx|go-http-client|java/|libwww|lwp::|scrapy|httpclient|node-fetch|axios/|undici|guzzle|'
        . 'php/|ruby|perl|headlesschrome|phantomjs|selenium|puppeteer|playwright|webdriver|sqlmap|nikto|nmap|masscan|zgrab|nuclei|dirbuster|gobuster|ffuf|wpscan|'
        . 'acunetix|netsparker|semrush|ahrefs|mj12bot|dotbot|petalbot|bytespider|gptbot|ccbot|claudebot|amazonbot|dataforseo|httrack)~i';

    /** Search engines that may read the website (/home) when the admin allows it. */
    private const string SEARCH_UA = '~(googlebot|bingbot|duckduckbot|yandexbot|baiduspider|applebot|slurp|qwantify|seznambot)~i';

    /** @param array<string, string> $s */
    private function __construct(private array $s) {}

    public static function make(?array $settings = null): self
    {
        return new self($settings ?? app(NexoraSettings::class)->all());
    }

    /* ------------------------------------------------------------------ settings */

    public function get(string $key, string $default = ''): string
    {
        return (string) ($this->s[$key] ?? $default);
    }

    public function on(string $key, bool $default = false): bool
    {
        return ($this->s[$key] ?? ($default ? '1' : '0')) === '1';
    }

    public function enabled(): bool
    {
        return $this->on('captcha_enabled');
    }

    /** 1.8.27: the "I am not a robot" check inside the Sign In and Sign Up forms (on by default, works without the page check). */
    public function signinEnabled(): bool
    {
        return $this->on('captcha_signin', true);
    }

    /**
     * A passed check of the sign in form: a one-time token for the next login / sign up of this browser (10 minutes).
     *
     * 1.8.30: bound to the browser (and to the network only when "Pass Only Valid for the Same IP" is on). Before it
     * was bound to the exact IP address, so a phone that switched between IPv4 and IPv6 (or between two Cloudflare
     * edges) between the tick and "Sign in" got "Please confirm that you are not a robot" although the tick was green.
     */
    public static function issueFormToken(Request $request): string
    {
        $token = Str::random(48);
        try {
            Cache::put('nexora:cap:form:' . $token, self::bindKey($request), 600);
        } catch (Throwable) {
            // without a cache the form check can not be kept
        }

        return $token;
    }

    /** Uses up a form token: true when it was issued to this browser and not used yet. */
    public static function useFormToken(Request $request, string $token): bool
    {
        if (! preg_match('/^[A-Za-z0-9]{48}$/', $token)) {
            return false;
        }
        try {
            $bound = Cache::pull('nexora:cap:form:' . $token);
        } catch (Throwable) {
            return false;
        }

        return is_string($bound) && hash_equals($bound, self::bindKey($request));
    }

    /** What a check and a form token are bound to: the browser, plus the network when the admin wants that. */
    public static function bindKey(Request $request): string
    {
        $bind = false;
        try {
            $bind = (app(NexoraSettings::class)->all()['captcha_ip_bind'] ?? '0') === '1';
        } catch (Throwable) {
            $bind = false;
        }

        return sha1(self::uaHash($request) . '|' . ($bind ? self::network(self::clientIp($request)) : ''));
    }

    /* ------------------------------------------------------------------ the visitor's address */

    /** Cloudflare's edge ranges (https://www.cloudflare.com/ips/). */
    private const array CLOUDFLARE = [
        '173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22', '141.101.64.0/18', '108.162.192.0/18',
        '190.93.240.0/20', '188.114.96.0/20', '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13',
        '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22',
        '2400:cb00::/32', '2606:4700::/32', '2803:f800::/32', '2405:b500::/32', '2405:8100::/32', '2a06:98c0::/29', '2c0f:f248::/32',
    ];

    /**
     * 1.8.30: the real address of the visitor. Panels behind Cloudflare or a local proxy (nginx, Caddy, Traefik) without
     * Laravel's trusted proxies saw the address of the proxy: every visitor shared one counter and one block, and the
     * address changed between two requests of the same visitor (another Cloudflare edge), so the check "expired" and
     * the page reloaded again and again. The forwarded header is only believed when the request really comes from
     * Cloudflare or from the server itself / the local network.
     */
    public static function clientIp(Request $request): string
    {
        $cached = $request->attributes->get('nx_client_ip');
        if (is_string($cached) && $cached !== '') {
            return $cached;
        }
        $ip = (string) $request->ip();
        $remote = (string) ($request->server('REMOTE_ADDR') ?: $ip);
        $out = $ip;
        $cf = trim((string) $request->header('CF-Connecting-IP', ''));
        if ($cf !== '' && filter_var($cf, FILTER_VALIDATE_IP) && (self::isCloudflare($remote) || self::isCloudflare($ip) || self::isPrivate($remote))) {
            $out = $cf;
        } elseif (self::isPrivate($ip)) {
            $candidates = [trim((string) $request->header('X-Real-IP', ''))];
            foreach (explode(',', (string) $request->header('X-Forwarded-For', '')) as $part) {
                $candidates[] = trim($part);
            }
            foreach ($candidates as $c) {
                if ($c !== '' && filter_var($c, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
                    $out = $c;
                    break;
                }
            }
        }
        $request->attributes->set('nx_client_ip', $out);

        return $out;
    }

    private static function isCloudflare(string $ip): bool
    {
        if ($ip === '' || ! filter_var($ip, FILTER_VALIDATE_IP)) {
            return false;
        }
        foreach (self::CLOUDFLARE as $range) {
            if (self::inCidr($ip, $range)) {
                return true;
            }
        }

        return false;
    }

    private static function isPrivate(string $ip): bool
    {
        return $ip !== '' && filter_var($ip, FILTER_VALIDATE_IP) !== false
            && filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) === false;
    }

    /** The network of an address: /24 for IPv4, /48 for IPv6 (mobile networks change the last part all the time). */
    public static function network(string $ip): string
    {
        $bin = @inet_pton($ip);
        if ($bin === false) {
            return $ip;
        }
        if (strlen($bin) === 4) {
            return inet_ntop(substr($bin, 0, 3) . "\0") . '/24';
        }

        return (string) inet_ntop(substr($bin, 0, 6) . str_repeat("\0", 10)) . '/48';
    }

    /** Minutes a passed check is valid (0 = only when something looks wrong: then 6 hours). */
    public function interval(): int
    {
        return max(0, min(10080, (int) $this->get('captcha_interval', '60')));
    }

    public function level(): string
    {
        $l = $this->get('captcha_level', 'normal');

        return array_key_exists($l, self::BITS) ? $l : 'normal';
    }

    public function rateLimit(): int
    {
        return max(0, min(5000, (int) $this->get('captcha_rate', '120')));
    }

    /* ------------------------------------------------------------------ who / where */

    /** website | auth | panel */
    public static function area(Request $request): string
    {
        $p = trim($request->path(), '/');
        if ($p === 'home' || str_starts_with($p, 'home/') || $p === 'cookie-policy' || $p === 'help' || str_starts_with($p, 'help/')) {
            return 'website';
        }
        if ($p === 'auth' || str_starts_with($p, 'auth/') || str_starts_with($p, 'api/auth/')) {
            return 'auth';
        }
        // 1.8.33 Custom Routes: the website on "/" and the sign in / sign up pages on their own addresses.
        try {
            $routes = CustomRoutes::config();
            if ($routes['enabled']) {
                if ($p === '' && $request->isMethod('GET') && ! CustomRoutes::dashboardQuery($request) && $request->user() === null && CustomRoutes::homeAtRoot()) {
                    return 'website';
                }
                if ('/' . $p === $routes['login'] || '/' . $p === $routes['register']) {
                    return 'auth';
                }
            }
        } catch (\Throwable) {
            // panel
        }

        return 'panel';
    }

    /** Requests the captcha never touches: Wings, API keys, payments, the captcha itself, license and app files. */
    public static function excluded(Request $request): bool
    {
        $p = trim($request->path(), '/');
        foreach (['api/remote', 'api/application', 'api/nexora-bot', 'nexora-captcha', 'nexora/billing/webhook', 'nexora/billing/ipn', 'elyron/billing',
            'check-licence', 'check-license', 'nexora-license-state', 'control', 'dmca', 'nexora-sw.js', 'nexora-app.webmanifest', 'ads.txt',
            'robots.txt', 'favicon.ico', 'sanctum', 'up', 'auth/social/apple/callback'] as $skip) {
            if ($p === $skip || str_starts_with($p, $skip . '/')) {
                return true;
            }
        }
        // Programs using an API key (mobile apps, bots of the admin...) are not browsers.
        $auth = (string) $request->header('Authorization', '');

        return $auth !== '' && stripos($auth, 'Bearer ') === 0;
    }

    /** Addresses and user agents the admin always lets through (one per line: IP, CIDR or a word of the user agent). */
    public function allowed(Request $request): bool
    {
        $list = trim($this->get('captcha_allow'));
        if ($list === '') {
            return false;
        }
        $ip = self::clientIp($request);
        $ua = strtolower((string) $request->userAgent());
        foreach (preg_split('/[\r\n,]+/', $list) ?: [] as $line) {
            $line = trim($line);
            if ($line === '' || str_starts_with($line, '#')) {
                continue;
            }
            if (filter_var($line, FILTER_VALIDATE_IP) ? $line === $ip : (str_contains($line, '/') && self::inCidr($ip, $line))) {
                return true;
            }
            if (! str_contains($line, '/') && ! filter_var($line, FILTER_VALIDATE_IP) && strlen($line) >= 3 && str_contains($ua, strtolower($line))) {
                return true;
            }
        }

        return false;
    }

    public static function inCidr(string $ip, string $cidr): bool
    {
        [$net, $bits] = array_pad(explode('/', $cidr, 2), 2, '');
        $a = @inet_pton($ip);
        $b = @inet_pton($net);
        if ($a === false || $b === false || strlen($a) !== strlen($b) || ! ctype_digit($bits)) {
            return false;
        }
        $bits = (int) $bits;
        $bytes = intdiv($bits, 8);
        if (strncmp($a, $b, $bytes) !== 0) {
            return false;
        }
        $rest = $bits % 8;

        return $rest === 0 || (ord($a[$bytes]) >> (8 - $rest)) === (ord($b[$bytes]) >> (8 - $rest));
    }

    /** A script or automated browser by its user agent (null: looks like a browser). */
    public function botReason(Request $request): ?string
    {
        $ua = (string) $request->userAgent();
        if (trim($ua) === '' || strlen($ua) < 12) {
            return 'no-browser';
        }
        if (preg_match(self::SEARCH_UA, $ua)) {
            return self::area($request) === 'website' && $this->on('captcha_search', true) ? null : 'search-engine';
        }
        if (preg_match(self::BOT_UA, $ua)) {
            return 'script';
        }

        return null;
    }

    public function isSearchEngine(Request $request): bool
    {
        return (bool) preg_match(self::SEARCH_UA, (string) $request->userAgent());
    }

    /* ------------------------------------------------------------------ blocking and counting */

    private static function ipKey(Request $request): string
    {
        return sha1(self::clientIp($request));
    }

    /** Blocked until (unix time), 0 = not blocked. One cache read together with the "check again" mark. */
    public function state(Request $request): array
    {
        $k = self::ipKey($request);
        try {
            $v = Cache::many(['nexora:cap:ban:' . $k, 'nexora:cap:flag:' . $k]);
        } catch (Throwable) {
            return ['ban' => 0, 'flag' => 0];
        }

        return ['ban' => (int) ($v['nexora:cap:ban:' . $k] ?? 0), 'flag' => (int) ($v['nexora:cap:flag:' . $k] ?? 0)];
    }

    /**
     * Counts the request; over the limit per minute -> the address must pass the captcha again.
     *
     * 1.8.30: signed-in users get four times the limit. The panel itself sends many requests (live usage of every
     * server card, notifications, the console), so a user with many servers hit the limit just by having the
     * dashboard open, and the page reloaded into the captcha in the middle of their work.
     */
    public function count(Request $request, bool $signedIn = false): void
    {
        $limit = $this->rateLimit();
        if ($limit <= 0) {
            return;
        }
        if ($signedIn) {
            $limit *= 4;
        }
        $k = 'nexora:cap:rate:' . self::ipKey($request) . ':' . intdiv(time(), 60);
        try {
            Cache::add($k, 0, 120);
            $n = (int) Cache::increment($k);
            if ($n === $limit + 1) {
                Cache::put('nexora:cap:flag:' . self::ipKey($request), time(), 6 * 3600);
            }
        } catch (Throwable) {
            // no cache: no counting
        }
    }

    public function fail(Request $request): int
    {
        $k = 'nexora:cap:fails:' . self::ipKey($request);
        try {
            Cache::add($k, 0, 3600);
            $n = (int) Cache::increment($k);
            $max = max(2, min(50, (int) $this->get('captcha_fails', '6')));
            if ($n >= $max) {
                $minutes = max(1, min(10080, (int) $this->get('captcha_ban', '30')));
                Cache::put('nexora:cap:ban:' . self::ipKey($request), time() + $minutes * 60, $minutes * 60);
                Cache::forget($k);
            }

            return $n;
        } catch (Throwable) {
            return 0;
        }
    }

    public function ban(Request $request, int $minutes): void
    {
        try {
            Cache::put('nexora:cap:ban:' . self::ipKey($request), time() + $minutes * 60, $minutes * 60);
        } catch (Throwable) {
            // ignore
        }
    }

    /* ------------------------------------------------------------------ the pass (cookie) */

    private static function uaHash(Request $request): string
    {
        return substr(sha1((string) $request->userAgent()), 0, 12);
    }

    private static function sign(string $data): string
    {
        return hash_hmac('sha256', $data, 'nexora-captcha|' . (string) config('app.key'));
    }

    public function passValue(Request $request): string
    {
        $life = $this->interval() > 0 ? $this->interval() * 60 : 6 * 3600;
        $data = base64_encode((string) json_encode([
            'i' => time(),
            'e' => time() + $life,
            'u' => self::uaHash($request),
            // 1.8.30: the network, not the exact address (IPv6 privacy addresses and mobile networks change it often).
            'a' => $this->on('captcha_ip_bind') ? substr(sha1(self::network(self::clientIp($request))), 0, 12) : '',
        ]));

        return $data . '.' . self::sign($data);
    }

    public function passMinutes(): int
    {
        return $this->interval() > 0 ? $this->interval() : 360;
    }

    /**
     * The pass as sent by the browser. The panel's EncryptCookies may or may not have run before this point
     * (web pages vs. the client API), so an encrypted value is opened here too.
     */
    private static function cookieValue(Request $request): string
    {
        $raw = (string) ($request->cookies->get(self::COOKIE) ?? '');
        if ($raw === '' || preg_match('~^[A-Za-z0-9+/=]+\.[0-9a-f]{64}$~', $raw)) {
            return $raw;
        }
        try {
            $plain = \Illuminate\Support\Facades\Crypt::decryptString($raw);
        } catch (Throwable) {
            return '';
        }
        // Laravel puts "<hash>|" in front of the value of an encrypted cookie.
        $bar = strpos($plain, '|');

        return $bar !== false && $bar === 40 ? substr($plain, $bar + 1) : $plain;
    }

    /** Is the visitor's pass valid (signed, not expired, same browser, newer than a "check again" mark)? */
    public function passed(Request $request, int $flag = 0): bool
    {
        $raw = self::cookieValue($request);
        if ($raw === '' || strlen($raw) > 600 || ! str_contains($raw, '.')) {
            return false;
        }
        [$data, $sig] = explode('.', $raw, 2);
        if (! hash_equals(self::sign($data), $sig)) {
            return false;
        }
        $p = json_decode((string) base64_decode($data, true), true);
        if (! is_array($p) || (int) ($p['e'] ?? 0) < time() || ($p['u'] ?? '') !== self::uaHash($request)) {
            return false;
        }
        // The admin shortened the time: older passes end sooner too.
        $life = $this->interval() > 0 ? $this->interval() * 60 : 6 * 3600;
        if ((int) ($p['i'] ?? 0) + $life < time() || (int) ($p['i'] ?? 0) < $flag) {
            return false;
        }

        if (($p['a'] ?? '') === '' || ! $this->on('captcha_ip_bind')) {
            return true;
        }

        return hash_equals((string) $p['a'], substr(sha1(self::network(self::clientIp($request))), 0, 12));
    }

    /* ------------------------------------------------------------------ challenge */

    /** A new check for this visitor (kept 10 minutes on the server). */
    public function challenge(Request $request): array
    {
        $id = Str::random(32);
        $c = [
            'ip' => self::bindKey($request),
            'ua' => self::uaHash($request),
            'salt' => Str::random(24),
            'bits' => self::BITS[$this->level()],
            't' => microtime(true),
            'image' => null,
            'images' => 0,
        ];
        try {
            Cache::put('nexora:cap:ch:' . $id, $c, 600);
        } catch (Throwable) {
            // without a cache the check can not be kept: verify() will ask again
        }

        return ['id' => $id, 'salt' => $c['salt'], 'bits' => $c['bits']];
    }

    /** Is this request from the browser the check was made for? (1.8.30: not the exact IP, see bindKey()) */
    public static function sameVisitor(array $c, Request $request): bool
    {
        return hash_equals((string) ($c['ua'] ?? ''), self::uaHash($request)) && hash_equals((string) ($c['ip'] ?? ''), self::bindKey($request));
    }

    public function load(string $id): ?array
    {
        if (! preg_match('/^[A-Za-z0-9]{32}$/', $id)) {
            return null;
        }
        try {
            $c = Cache::get('nexora:cap:ch:' . $id);
        } catch (Throwable) {
            return null;
        }

        return is_array($c) ? $c : null;
    }

    public function store(string $id, array $c): void
    {
        try {
            Cache::put('nexora:cap:ch:' . $id, $c, 600);
        } catch (Throwable) {
            // ignore
        }
    }

    public function forget(string $id): void
    {
        try {
            Cache::forget('nexora:cap:ch:' . $id);
        } catch (Throwable) {
            // ignore
        }
    }

    public static function powOk(string $salt, string $nonce, int $bits): bool
    {
        if (! preg_match('/^[0-9]{1,12}$/', $nonce)) {
            return false;
        }
        $hash = hash('sha256', $salt . $nonce, true);
        $full = intdiv($bits, 8);
        for ($i = 0; $i < $full; $i++) {
            if ($hash[$i] !== "\0") {
                return false;
            }
        }
        $rest = $bits % 8;

        return $rest === 0 || (ord($hash[$full]) >> (8 - $rest)) === 0;
    }

    /**
     * How the visitor got to the tick: 'bot' (refuse), 'unsure' (picture step) or 'human'.
     *
     * @param array<string, mixed> $sig
     */
    public function judge(array $c, array $sig, string $honeypot): string
    {
        if ($honeypot !== '' || ! empty($sig['wd']) || ! empty($sig['hl'])) {
            return 'bot';
        }
        $soft = 0;
        // 1.8.30: a very fast tick is no longer refused (password managers and a fast double tap did that, and every
        // refusal counted as a failed check): it gets the picture step instead.
        $elapsed = microtime(true) - (float) $c['t'];
        if ($elapsed < 0.6) {
            $soft += 2;
        }
        // 1.8.30: window size 0 x 0 happens in real in-app browsers (Instagram, Discord, Telegram on iOS):
        // only a hint now, it used to be a hard "bot".
        if (! empty($sig['oz'])) {
            $soft++;
        }
        $moves = (int) ($sig['mv'] ?? 0);
        $touch = ! empty($sig['tc']);
        $keys = ! empty($sig['kb']);
        $trusted = ! empty($sig['tr']);
        $dt = (int) ($sig['dt'] ?? 0);
        if (! $trusted) {
            $soft += 2;
        }
        if ($moves < 3 && ! $touch && ! $keys) {
            $soft++;
        }
        if ($dt > 0 && $dt < 900) {
            $soft++;
        }
        if ((int) ($sig['lg'] ?? 1) === 0 || (int) ($sig['sw'] ?? 1) <= 0) {
            $soft++;
        }
        if (! empty($sig['st'])) { // perfectly straight mouse path: replayed or synthetic
            $soft++;
        }

        $level = $this->level();
        if ($level === 'strict' || $soft >= ($level === 'easy' ? 3 : 1)) {
            return 'unsure';
        }

        return 'human';
    }

    /* ------------------------------------------------------------------ picture step */

    /** A new 3 x 3 grid: which shape to pick and which tiles have it. */
    public function newImage(array &$c): array
    {
        $target = self::SHAPES[random_int(0, count(self::SHAPES) - 1)];
        $count = random_int(2, 4);
        $tiles = range(0, 8);
        shuffle($tiles);
        $answer = array_slice($tiles, 0, $count);
        sort($answer);
        $others = array_values(array_diff(self::SHAPES, [$target]));
        $grid = [];
        for ($i = 0; $i < 9; $i++) {
            $grid[$i] = in_array($i, $answer, true) ? $target : $others[random_int(0, count($others) - 1)];
        }
        $c['image'] = ['target' => $target, 'answer' => $answer, 'grid' => $grid, 'seed' => random_int(1, PHP_INT_MAX)];
        $c['images'] = (int) ($c['images'] ?? 0) + 1;

        return ['target' => $target];
    }

    /** The picture: PNG with GD, else SVG. @return array{0: string, 1: string} body, content type */
    public static function render(array $image): array
    {
        mt_srand((int) $image['seed']);
        $grid = $image['grid'];
        if (function_exists('imagecreatetruecolor') && function_exists('imagepng')) {
            return [self::png($grid), 'image/png'];
        }

        return [self::svg($grid), 'image/svg+xml'];
    }

    private static function points(string $shape, float $cx, float $cy, float $r, float $rot): array
    {
        $pts = [];
        $n = match ($shape) { 'square' => 4, 'triangle' => 3, default => 10 };
        for ($i = 0; $i < $n; $i++) {
            $a = $rot + ($shape === 'square' ? M_PI / 4 : -M_PI / 2) + $i * 2 * M_PI / $n;
            $rr = $shape === 'star' ? ($i % 2 === 0 ? $r : $r * 0.45) : $r;
            $pts[] = [$cx + cos($a) * $rr, $cy + sin($a) * $rr];
        }

        return $pts;
    }

    private static function png(array $grid): string
    {
        $t = 104;
        $im = imagecreatetruecolor($t * 3, $t * 3);
        imageantialias($im, true);
        for ($i = 0; $i < 9; $i++) {
            $x0 = ($i % 3) * $t;
            $y0 = intdiv($i, 3) * $t;
            // tile background with a soft random tint and noise
            $bg = imagecolorallocate($im, mt_rand(18, 46), mt_rand(20, 50), mt_rand(32, 70));
            imagefilledrectangle($im, $x0, $y0, $x0 + $t - 1, $y0 + $t - 1, $bg);
            for ($k = 0; $k < 6; $k++) {
                $lc = imagecolorallocatealpha($im, mt_rand(60, 200), mt_rand(60, 200), mt_rand(60, 220), mt_rand(70, 105));
                imageline($im, $x0 + mt_rand(0, $t), $y0 + mt_rand(0, $t), $x0 + mt_rand(0, $t), $y0 + mt_rand(0, $t), $lc);
            }
            // a decoy shape, faint, of another kind
            $decoy = self::SHAPES[mt_rand(0, 3)];
            if ($decoy !== $grid[$i]) {
                $dc = imagecolorallocatealpha($im, mt_rand(90, 200), mt_rand(90, 200), mt_rand(90, 200), 112);
                self::shapePng($im, $decoy, $x0 + mt_rand(18, $t - 18), $y0 + mt_rand(18, $t - 18), mt_rand(9, 14), mt_rand(0, 628) / 100, $dc);
            }
            $col = imagecolorallocate($im, mt_rand(120, 255), mt_rand(110, 255), mt_rand(100, 255));
            self::shapePng($im, $grid[$i], $x0 + $t / 2 + mt_rand(-12, 12), $y0 + $t / 2 + mt_rand(-12, 12), mt_rand(22, 31), mt_rand(0, 628) / 100, $col);
            for ($k = 0; $k < 140; $k++) {
                $nc = imagecolorallocatealpha($im, mt_rand(0, 255), mt_rand(0, 255), mt_rand(0, 255), mt_rand(60, 110));
                imagesetpixel($im, $x0 + mt_rand(0, $t - 1), $y0 + mt_rand(0, $t - 1), $nc);
            }
        }
        $sep = imagecolorallocate($im, 8, 10, 18);
        for ($k = 1; $k < 3; $k++) {
            imagefilledrectangle($im, $k * $t - 2, 0, $k * $t + 1, $t * 3, $sep);
            imagefilledrectangle($im, 0, $k * $t - 2, $t * 3, $k * $t + 1, $sep);
        }
        ob_start();
        imagepng($im, null, 6);
        imagedestroy($im);

        return (string) ob_get_clean();
    }

    private static function shapePng(\GdImage $im, string $shape, float $cx, float $cy, float $r, float $rot, int $color): void
    {
        if ($shape === 'circle') {
            imagefilledellipse($im, (int) $cx, (int) $cy, (int) ($r * 2), (int) ($r * 2), $color);

            return;
        }
        $flat = [];
        foreach (self::points($shape, $cx, $cy, $r, $rot) as [$x, $y]) {
            $flat[] = (int) round($x);
            $flat[] = (int) round($y);
        }
        imagefilledpolygon($im, $flat, $color);
    }

    private static function svg(array $grid): string
    {
        $t = 104;
        $o = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 312 312" width="312" height="312">';
        for ($i = 0; $i < 9; $i++) {
            $x0 = ($i % 3) * $t;
            $y0 = intdiv($i, 3) * $t;
            $o .= sprintf('<rect x="%d" y="%d" width="%d" height="%d" fill="rgb(%d,%d,%d)"/>', $x0, $y0, $t, $t, mt_rand(18, 46), mt_rand(20, 50), mt_rand(32, 70));
            for ($k = 0; $k < 5; $k++) {
                $o .= sprintf('<path d="M%d %dL%d %d" stroke="rgba(%d,%d,%d,.25)"/>', $x0 + mt_rand(0, $t), $y0 + mt_rand(0, $t), $x0 + mt_rand(0, $t), $y0 + mt_rand(0, $t), mt_rand(60, 200), mt_rand(60, 200), mt_rand(60, 220));
            }
            $cx = $x0 + $t / 2 + mt_rand(-12, 12);
            $cy = $y0 + $t / 2 + mt_rand(-12, 12);
            $r = mt_rand(22, 31);
            $fill = sprintf('rgb(%d,%d,%d)', mt_rand(120, 255), mt_rand(110, 255), mt_rand(100, 255));
            if ($grid[$i] === 'circle') {
                // drawn as a path like the others, so the markup does not say which one is the circle
                $pts = [];
                for ($a = 0; $a < 24; $a++) {
                    $pts[] = round($cx + cos($a * M_PI / 12) * $r, 1) . ' ' . round($cy + sin($a * M_PI / 12) * $r, 1);
                }
            } else {
                $pts = array_map(fn ($p) => round($p[0], 1) . ' ' . round($p[1], 1), self::points($grid[$i], $cx, $cy, $r, mt_rand(0, 628) / 100));
            }
            $o .= '<path d="M' . implode('L', $pts) . 'Z" fill="' . $fill . '"/>';
        }

        return $o . '</svg>';
    }

    /* ------------------------------------------------------------------ the page */

    /** Everything the captcha page shows (also used by the Theme Editor preview). */
    public function pageConfig(Request $request, ?array $challenge, string $mode = 'check', int $blockedUntil = 0): array
    {
        $txt = fn (string $k, string $d, int $max = 200): string => mb_substr(trim($this->get($k, $d)) !== '' ? trim($this->get($k, $d)) : $d, 0, $max);
        $logo = $this->get('captcha_logo');
        if ($logo === '') {
            $logo = $this->get('logo_dark') !== '' ? $this->get('logo_dark') : '/nexora/logo.png';
        }
        $site = $this->get('site_name') !== '' ? $this->get('site_name') : (string) config('app.name', 'Pterodactyl');
        $accent = $this->on('captcha_accent_custom') && preg_match('/^#[0-9a-f]{6}$/i', $this->get('captcha_accent')) ? $this->get('captcha_accent') : '';
        $bgImage = $this->get('captcha_bg_image');

        return [
            'mode' => $mode,
            'challenge' => $challenge,
            'blockedMinutes' => $blockedUntil > 0 ? max(1, (int) ceil(($blockedUntil - time()) / 60)) : 0,
            'site' => $site,
            'brandText' => trim($this->get('site_name')),
            'logo' => $logo,
            'style' => in_array($this->get('captcha_style', 'card'), ['card', 'split', 'minimal'], true) ? $this->get('captcha_style', 'card') : 'card',
            'background' => in_array($this->get('captcha_bg', 'aurora'), ['theme', 'aurora', 'grid', 'image'], true) ? $this->get('captcha_bg', 'aurora') : 'aurora',
            'bgImage' => $bgImage !== '' ? $bgImage : '/nexora/auth-bg.webp',
            'accent' => $accent,
            'footer' => $this->on('captcha_footer', true),
            'level' => $this->level(),
            'texts' => [
                'title' => $txt('captcha_title', 'Checking that you are human'),
                'text' => $txt('captcha_text', 'This keeps {site} safe from bots and attacks. It only takes a second.', 300),
                'check' => $txt('captcha_check', 'I am not a robot', 60),
                'working' => 'Verifying…',
                'image' => $txt('captcha_image_text', 'Select every {shape}', 80),
                'imageHint' => 'Click the tiles, then press Verify.',
                'verify' => 'Verify',
                'other' => 'New picture',
                'success' => $txt('captcha_success', 'Verified! Taking you there…', 80),
                'wrong' => 'That was not right. Try the new picture.',
                'bot' => 'Your browser could not be verified. Turn off automation tools and try again.',
                'blockedTitle' => $txt('captcha_blocked_title', 'Access blocked', 80),
                'blockedText' => $txt('captcha_blocked_text', 'Too many failed checks from your network. Try again in {minutes} minutes.', 300),
                'scriptTitle' => 'Automated access is not allowed',
                'scriptText' => 'This page can only be opened in a normal web browser.',
                'footer' => 'Protected by Nexora Captcha',
                'privacy' => 'No tracking: only this check is stored, for a short time.',
                'shapes' => ['circle' => 'circle', 'square' => 'square', 'triangle' => 'triangle', 'star' => 'star'],
            ],
            'pass' => $this->passMinutes(),
        ];
    }
}
