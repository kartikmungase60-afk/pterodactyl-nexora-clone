<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:ee0f54d97e
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Redis;
use Illuminate\Support\Facades\Schema;
use Throwable;

/**
 * System Status (Admin -> Overview, 1.58.0): everything the panel needs to run well, checked in one place.
 * Every check says what it found, whether that is fine, and - when it is not - what it means and how to fix it.
 *
 * state: ok (fine), warn (works, but should be changed), bad (something is broken), info (just information)
 */
final class SystemStatus
{
    private const string CRON_KEY = 'nexora:status:cron';
    private const string QUEUE_KEY = 'nexora:status:queue';
    private const string QUEUE_SENT_KEY = 'nexora:status:queue-sent';

    /** @var list<array<string, mixed>> */
    private array $checks = [];

    /* ------------------------------------------------------------------ heartbeats (from the scheduler) */

    public static function cronBeat(): void
    {
        try {
            Cache::forever(self::CRON_KEY, time());
        } catch (Throwable) {
        }
    }

    public static function sendQueueBeat(): void
    {
        try {
            Cache::forever(self::QUEUE_SENT_KEY, time());
            dispatch(new \Pterodactyl\Jobs\Nexora\QueueHeartbeat());
        } catch (Throwable) {
        }
    }

    /* ------------------------------------------------------------------ report */

    /** @return array{checks: list<array<string, mixed>>, summary: array<string, int>, server: array<string, mixed>, generated: string} */
    public function report(): array
    {
        $this->php();
        $this->panel();
        $this->database();
        $this->services();
        $this->storage();
        $this->nodes();

        $summary = ['ok' => 0, 'warn' => 0, 'bad' => 0, 'info' => 0];
        foreach ($this->checks as $c) {
            $summary[$c['state']]++;
        }

        return ['checks' => $this->checks, 'summary' => $summary, 'server' => $this->machine(), 'generated' => now()->toIso8601String()];
    }

    private function add(string $group, string $id, string $label, string $value, string $state, string $help = '', string $fix = ''): void
    {
        $this->checks[] = compact('group', 'id', 'label', 'value', 'state', 'help', 'fix');
    }

    /** "256M" -> bytes; -1 = unlimited. */
    private static function bytes(string $v): int
    {
        $v = trim($v);
        if ($v === '' || $v === '-1') {
            return -1;
        }
        $n = (float) $v;

        return (int) match (strtolower(substr($v, -1))) {
            'g' => $n * 1024 ** 3,
            'm' => $n * 1024 ** 2,
            'k' => $n * 1024,
            default => $n,
        };
    }

    private static function size(int|float $bytes): string
    {
        if ($bytes < 0) {
            return 'Unlimited';
        }
        $units = ['B', 'KB', 'MB', 'GB', 'TB'];
        $i = $bytes > 0 ? min(4, (int) floor(log($bytes, 1024))) : 0;

        return round($bytes / 1024 ** $i, $i >= 3 ? 1 : 0) . ' ' . $units[$i];
    }

    private static function phpVersionShort(): string
    {
        return PHP_MAJOR_VERSION . '.' . PHP_MINOR_VERSION;
    }

    /* ------------------------------------------------------------------ PHP */

    private function php(): void
    {
        $v = PHP_VERSION;
        $short = self::phpVersionShort();
        $state = version_compare($v, '8.2.0', '>=') ? 'ok' : (version_compare($v, '8.1.0', '>=') ? 'warn' : 'bad');
        $this->add('php', 'php_version', 'PHP version', $v, $state,
            $state === 'ok' ? '' : 'The panel and the theme need PHP 8.2 or newer. Older versions get no security fixes and some features do not work.',
            $state === 'ok' ? '' : "sudo apt install php8.3 php8.3-{cli,fpm,gd,mysql,mbstring,bcmath,xml,curl,zip,intl}\n# then point nginx to php8.3-fpm and restart it");

        $required = ['bcmath', 'curl', 'gd', 'mbstring', 'openssl', 'pdo_mysql', 'tokenizer', 'xml', 'zip', 'fileinfo', 'ctype', 'json', 'dom'];
        $missing = array_values(array_filter($required, static fn (string $e): bool => ! extension_loaded($e)));
        $this->add('php', 'php_ext', 'Required PHP extensions', $missing === [] ? 'All ' . count($required) . ' installed' : 'Missing: ' . implode(', ', $missing),
            $missing === [] ? 'ok' : 'bad',
            $missing === [] ? '' : 'Pages or features that use these extensions fail with errors (images, payments, downloads).',
            $missing === [] ? '' : 'sudo apt install ' . implode(' ', array_map(static fn ($e) => 'php' . $short . '-' . str_replace(['pdo_mysql', 'tokenizer', 'fileinfo', 'ctype', 'json', 'dom'], ['mysql', 'common', 'common', 'common', 'common', 'xml'], $e), $missing)) . "\nsudo systemctl restart php{$short}-fpm");

        $optional = ['intl' => 'nicer number and date formats', 'redis' => 'faster Redis connection (phpredis)', 'sodium' => 'modern encryption'];
        $miss = array_keys(array_filter($optional, static fn ($why, string $e): bool => ! extension_loaded($e), ARRAY_FILTER_USE_BOTH));
        $this->add('php', 'php_ext_opt', 'Recommended extensions', $miss === [] ? 'All installed' : 'Not installed: ' . implode(', ', $miss), $miss === [] ? 'ok' : 'info',
            $miss === [] ? '' : 'Not required. ' . implode('; ', array_map(static fn ($e) => $e . ': ' . $optional[$e], $miss)) . '.',
            $miss === [] ? '' : 'sudo apt install ' . implode(' ', array_map(static fn ($e) => 'php' . $short . '-' . $e, $miss)));

        $mem = self::bytes((string) ini_get('memory_limit'));
        $this->add('php', 'memory_limit', 'PHP memory limit', self::size($mem), $mem === -1 || $mem >= 256 * 1048576 ? 'ok' : ($mem >= 128 * 1048576 ? 'warn' : 'bad'),
            $mem === -1 || $mem >= 256 * 1048576 ? '' : 'Big pages (server lists, invoices as PDF, backups to Google Drive) can stop with "Allowed memory size exhausted".',
            $mem === -1 || $mem >= 256 * 1048576 ? '' : "sudo sed -i 's/^memory_limit.*/memory_limit = 512M/' /etc/php/{$short}/fpm/php.ini\nsudo systemctl restart php{$short}-fpm");

        $upload = min(self::bytes((string) ini_get('upload_max_filesize')), self::bytes((string) ini_get('post_max_size')) === -1 ? PHP_INT_MAX : self::bytes((string) ini_get('post_max_size')));
        $this->add('php', 'upload', 'Upload size limit', self::size($upload), $upload === -1 || $upload >= 100 * 1048576 ? 'ok' : 'warn',
            $upload === -1 || $upload >= 100 * 1048576 ? '' : 'Uploading files bigger than this (plugins, worlds, images) fails. upload_max_filesize and post_max_size both count; nginx needs client_max_body_size too.',
            $upload === -1 || $upload >= 100 * 1048576 ? '' : "sudo sed -i -e 's/^upload_max_filesize.*/upload_max_filesize = 100M/' -e 's/^post_max_size.*/post_max_size = 100M/' /etc/php/{$short}/fpm/php.ini\nsudo systemctl restart php{$short}-fpm");

        $exec = (int) ini_get('max_execution_time');
        $this->add('php', 'max_execution_time', 'Max execution time', $exec === 0 ? 'Unlimited' : $exec . ' s', $exec === 0 || $exec >= 60 ? 'ok' : 'warn',
            $exec === 0 || $exec >= 60 ? '' : 'Long actions (installing modpacks, transfers, PDFs) can be stopped before they finish.',
            $exec === 0 || $exec >= 60 ? '' : "sudo sed -i 's/^max_execution_time.*/max_execution_time = 120/' /etc/php/{$short}/fpm/php.ini\nsudo systemctl restart php{$short}-fpm");

        $opcache = function_exists('opcache_get_status') && is_array(@opcache_get_status(false)) && (bool) (@opcache_get_status(false)['opcache_enabled'] ?? false);
        $this->add('php', 'opcache', 'OPcache', $opcache ? 'Enabled' : 'Disabled', $opcache ? 'ok' : 'warn',
            $opcache ? '' : 'Without OPcache PHP compiles every file on every request - the panel is noticeably slower.',
            $opcache ? '' : "sudo apt install php{$short}-opcache\nsudo systemctl restart php{$short}-fpm");

        $tz = (string) config('app.timezone', 'UTC');
        $this->add('php', 'timezone', 'Panel time zone', $tz . ' · ' . now()->format('H:i'), 'info',
            'Schedules, invoices and wipe times use this. Change APP_TIMEZONE in .env if it is not your time zone.');
    }

    /* ------------------------------------------------------------------ panel */

    private function panel(): void
    {
        $panel = (string) config('app.version', '');
        $this->add('panel', 'panel_version', 'Panel version', $panel !== '' ? $panel : 'Unknown', 'info', '');
        $this->add('panel', 'laravel', 'Laravel', app()->version(), 'info', '');

        $theme = trim((string) @file_get_contents(storage_path('nexora/VERSION')));
        $this->add('panel', 'theme_version', 'Nexora theme', $theme !== '' ? 'v' . $theme : 'Unknown', 'info', '');

        $debug = (bool) config('app.debug');
        $this->add('panel', 'debug', 'Debug mode (APP_DEBUG)', $debug ? 'On' : 'Off', $debug ? 'bad' : 'ok',
            $debug ? 'Error pages show passwords, keys and file paths to everyone who causes an error. Never leave it on in production.' : '',
            $debug ? "cd /var/www/pterodactyl\nsudo sed -i 's/^APP_DEBUG=.*/APP_DEBUG=false/' .env\nphp artisan config:clear" : '');

        $env = (string) config('app.env');
        $this->add('panel', 'env', 'Environment (APP_ENV)', $env, $env === 'production' ? 'ok' : 'warn',
            $env === 'production' ? '' : 'Only "production" is meant for a live panel.', $env === 'production' ? '' : "cd /var/www/pterodactyl\nsudo sed -i 's/^APP_ENV=.*/APP_ENV=production/' .env\nphp artisan config:clear");

        $url = (string) config('app.url');
        $https = str_starts_with(strtolower($url), 'https://');
        $this->add('panel', 'https', 'Panel address (APP_URL)', $url !== '' ? $url : 'Not set', $https ? 'ok' : 'warn',
            $https ? '' : 'Without HTTPS, passwords and sessions travel unencrypted, and Google / Discord sign in, Stripe and PayPal webhooks refuse plain http.',
            $https ? '' : "sudo certbot --nginx -d " . (parse_url($url, PHP_URL_HOST) ?: 'panel.example.com') . "\n# then set APP_URL=https://... in .env and run: php artisan config:clear");

        $down = app()->isDownForMaintenance();
        $this->add('panel', 'maintenance', 'Maintenance mode', $down ? 'On' : 'Off', $down ? 'bad' : 'ok',
            $down ? 'Users see the maintenance page. It stays on if an update stopped half-way.' : '', $down ? "cd /var/www/pterodactyl && php artisan up" : '');

        // Theme / panel database updates that were not run yet.
        try {
            $files = app('migrator')->getMigrationFiles([database_path('migrations')]);
            $ran = DB::table('migrations')->pluck('migration')->all();
            $pending = array_values(array_diff(array_keys($files), $ran));
            $this->add('panel', 'migrations', 'Database updates', $pending === [] ? 'Up to date' : count($pending) . ' not run', $pending === [] ? 'ok' : 'bad',
                $pending === [] ? '' : 'New features save into tables that do not exist yet and fail: ' . implode(', ', array_slice($pending, 0, 3)) . (count($pending) > 3 ? '…' : '') . '.',
                $pending === [] ? '' : "cd /var/www/pterodactyl && php artisan migrate --force");
        } catch (Throwable) {
            // migrator not available: skip
        }

        $cached = file_exists(base_path('bootstrap/cache/routes-v7.php')) || file_exists(base_path('bootstrap/cache/routes.php'));
        $this->add('panel', 'route_cache', 'Route cache', $cached ? 'On' : 'Off', $cached ? 'warn' : 'ok',
            $cached ? 'With cached routes the theme\'s background features (notifications for new / suspended servers, mail templates) are not loaded. The panel does not need a route cache.' : '',
            $cached ? "cd /var/www/pterodactyl && php artisan route:clear" : '');
    }

    /* ------------------------------------------------------------------ database */

    private function database(): void
    {
        try {
            $started = microtime(true);
            $version = (string) (DB::selectOne('select version() as v')->v ?? '');
            $ms = (int) round((microtime(true) - $started) * 1000);
            $maria = stripos($version, 'mariadb') !== false;
            $num = preg_replace('/^(\d+\.\d+(\.\d+)?).*/', '$1', $version);
            $old = $maria ? version_compare((string) $num, '10.6', '<') : version_compare((string) $num, '8.0', '<');
            $this->add('database', 'db_version', 'Database', ($maria ? 'MariaDB ' : 'MySQL ') . $num, $old ? 'warn' : 'ok',
                $old ? 'This database version is out of support. MariaDB 10.6+ or MySQL 8+ is recommended.' : '');
            $this->add('database', 'db_latency', 'Database response', $ms . ' ms', $ms < 50 ? 'ok' : ($ms < 250 ? 'warn' : 'bad'),
                $ms < 50 ? '' : 'Every page asks the database many times; a slow database makes the whole panel slow.');
        } catch (Throwable $e) {
            $this->add('database', 'db', 'Database', 'Not reachable', 'bad', 'The panel can not reach its database: ' . mb_substr($e->getMessage(), 0, 160),
                "sudo systemctl status mariadb\n# check DB_HOST, DB_USERNAME and DB_PASSWORD in /var/www/pterodactyl/.env");
        }

        try {
            $size = (float) (DB::selectOne('select sum(data_length + index_length) as s from information_schema.tables where table_schema = database()')->s ?? 0);
            $this->add('database', 'db_size', 'Database size', self::size($size), 'info', '');
        } catch (Throwable) {
        }

        try {
            if (Schema::hasTable('failed_jobs')) {
                $failed = DB::table('failed_jobs')->where('failed_at', '>=', now()->subDay())->count();
                $this->add('database', 'failed_jobs', 'Failed jobs (24 h)', (string) $failed, $failed === 0 ? 'ok' : ($failed < 10 ? 'warn' : 'bad'),
                    $failed === 0 ? '' : 'Background jobs (e-mails, installs, backups) failed. The reason is in the failed_jobs table.',
                    $failed === 0 ? '' : "cd /var/www/pterodactyl\nphp artisan queue:failed     # see why\nphp artisan queue:retry all  # try them again");
            }
        } catch (Throwable) {
        }
    }

    /* ------------------------------------------------------------------ cache, queue, cron, mail */

    private function services(): void
    {
        $cache = (string) config('cache.default');
        $this->add('services', 'cache', 'Cache driver', $cache, in_array($cache, ['redis', 'memcached'], true) ? 'ok' : ($cache === 'array' ? 'bad' : 'warn'),
            in_array($cache, ['redis', 'memcached'], true) ? '' : ($cache === 'array' ? 'Nothing is kept between requests: limits, sessions and status checks do not work.' : 'Redis is recommended for the cache - faster, and needed for reliable rate limits.'),
            in_array($cache, ['redis', 'memcached'], true) ? '' : "sudo apt install redis-server\ncd /var/www/pterodactyl && php artisan p:environment:setup   # choose redis");

        if ($cache === 'redis' || config('queue.default') === 'redis' || config('session.driver') === 'redis') {
            try {
                $started = microtime(true);
                Redis::connection()->ping();
                $ms = (int) round((microtime(true) - $started) * 1000);
                $this->add('services', 'redis', 'Redis', 'Connected · ' . $ms . ' ms', 'ok', '');
            } catch (Throwable $e) {
                $this->add('services', 'redis', 'Redis', 'Not reachable', 'bad', 'Cache, sessions or the queue use Redis, but it does not answer: ' . mb_substr($e->getMessage(), 0, 120),
                    "sudo systemctl enable --now redis-server");
            }
        }

        $queue = (string) config('queue.default');
        $this->add('services', 'queue_driver', 'Queue driver', $queue, $queue === 'sync' ? 'warn' : 'ok',
            $queue === 'sync' ? 'Jobs run during the page request, so pages that send e-mails or start installs are slow.' : '');

        // Cron: the scheduler writes the time every minute.
        $cron = (int) (Cache::get(self::CRON_KEY) ?? 0);
        $age = $cron > 0 ? time() - $cron : null;
        $cronOk = $age !== null && $age < 180;
        $this->add('services', 'cron', 'Cron (schedules)', $age === null ? 'Never ran' : ($cronOk ? 'Ran ' . max(0, $age) . ' s ago' : 'Last run ' . self::ago($age) . ' ago'),
            $cronOk ? 'ok' : 'bad',
            $cronOk ? '' : 'Server schedules, invoices, renewals, free server timers, wipes and automatic backups only run from the cron. ' . ($age === null ? 'It has not run since this check was added - wait 2 minutes after the update.' : ''),
            $cronOk ? '' : "sudo crontab -e\n# add this line:\n* * * * * php /var/www/pterodactyl/artisan schedule:run >> /dev/null 2>&1");

        // Queue worker: a tiny job sent every 5 minutes by the cron writes the time it ran.
        if ($queue !== 'sync') {
            $sent = (int) (Cache::get(self::QUEUE_SENT_KEY) ?? 0);
            $done = (int) (Cache::get(self::QUEUE_KEY) ?? 0);
            if ($sent === 0) {
                $this->add('services', 'worker', 'Queue worker (pteroq)', 'Not checked yet', 'info', 'Checked as soon as the cron runs (a few minutes after the update).');
            } else {
                $late = $done < $sent && time() - $sent > 120;
                $this->add('services', 'worker', 'Queue worker (pteroq)', $late ? 'Not working' : 'Working · last job ' . self::ago(max(0, time() - $done)) . ' ago',
                    $late ? 'bad' : 'ok',
                    $late ? 'Jobs wait and never run: no e-mails, server installs and backups hang. The pteroq service is stopped or crashed.' : '',
                    $late ? "sudo systemctl enable --now pteroq.service\nsudo systemctl status pteroq.service" : '');
            }
            try {
                $waiting = Queue::size();
                if ($waiting > 50) {
                    $this->add('services', 'queue_size', 'Jobs waiting', (string) $waiting, 'warn', 'Many jobs are waiting - the worker is slow or stuck.', "sudo systemctl restart pteroq.service");
                }
            } catch (Throwable) {
            }
        }

        $mailer = (string) config('mail.default', config('mail.driver', ''));
        $from = (string) config('mail.from.address', '');
        $noMail = in_array($mailer, ['log', 'array', ''], true);
        $this->add('services', 'mail', 'E-mail', $noMail ? 'Not set up (' . ($mailer ?: 'none') . ')' : $mailer . ($from !== '' ? ' · ' . $from : ''),
            $noMail ? 'warn' : ($from === '' ? 'warn' : 'ok'),
            $noMail ? 'E-mails (password reset, invoices, notifications) are not sent anywhere.' : ($from === '' ? 'No sender address: many mail servers reject the e-mails.' : ''),
            $noMail || $from === '' ? "cd /var/www/pterodactyl && php artisan p:environment:mail" : '');
    }

    private static function ago(int $seconds): string
    {
        return match (true) {
            $seconds < 90 => $seconds . ' s',
            $seconds < 5400 => round($seconds / 60) . ' min',
            $seconds < 172800 => round($seconds / 3600) . ' h',
            default => round($seconds / 86400) . ' days',
        };
    }

    /* ------------------------------------------------------------------ storage */

    private function storage(): void
    {
        foreach (['storage' => storage_path(), 'bootstrap/cache' => base_path('bootstrap/cache'), 'public/nexora/uploads' => public_path('nexora/uploads')] as $name => $path) {
            if ($name === 'public/nexora/uploads' && ! is_dir($path)) {
                continue;
            }
            $ok = is_dir($path) && is_writable($path);
            $this->add('storage', 'write_' . $name, 'Writable: ' . $name, $ok ? 'Yes' : 'No', $ok ? 'ok' : 'bad',
                $ok ? '' : 'The panel can not save files here (logs, cache, uploads) and shows errors.',
                $ok ? '' : "cd /var/www/pterodactyl\nsudo chown -R www-data:www-data storage bootstrap/cache public/nexora\nsudo chmod -R 755 storage bootstrap/cache");
        }

        $free = @disk_free_space(base_path());
        $total = @disk_total_space(base_path());
        if ($free !== false && $total) {
            $pct = $free / $total * 100;
            $this->add('storage', 'disk', 'Free disk space (panel)', self::size($free) . ' of ' . self::size($total) . ' (' . round($pct) . '%)',
                $pct < 5 || $free < 1024 ** 3 ? 'bad' : ($pct < 15 ? 'warn' : 'ok'),
                $pct < 15 ? 'When the disk is full the database and the panel stop writing - logins, payments and backups fail.' : '',
                $pct < 15 ? "sudo du -sh /var/www/pterodactyl/storage/logs /var/log /var/lib/mysql 2>/dev/null\nsudo journalctl --vacuum-size=200M" : '');
        }

        $log = storage_path('logs');
        $size = 0;
        foreach (glob($log . '/*.log') ?: [] as $f) {
            $size += (int) @filesize($f);
        }
        $this->add('storage', 'logs', 'Panel log files', self::size($size), $size > 1024 ** 3 ? 'warn' : 'ok',
            $size > 1024 ** 3 ? 'The log files take a lot of space.' : '', $size > 1024 ** 3 ? "sudo find /var/www/pterodactyl/storage/logs -name '*.log' -mtime +7 -delete" : '');
    }

    /* ------------------------------------------------------------------ nodes */

    private function nodes(): void
    {
        try {
            $nodes = \Pterodactyl\Models\Node::query()->orderBy('name')->limit(12)->get();
        } catch (Throwable) {
            return;
        }
        if ($nodes->isEmpty()) {
            $this->add('nodes', 'nodes', 'Nodes', 'None yet', 'warn', 'Servers need at least one node with Wings.', '');

            return;
        }
        foreach ($nodes as $node) {
            $port = (int) ($node->daemonListen ?? $node->daemon_listen ?? 8080);
            $info = Cache::remember('nexora:node-status:' . $node->id, now()->addSeconds(30), static function () use ($node): array {
                $started = microtime(true);
                try {
                    if (class_exists('Pterodactyl\\Facades\\Daemon')) {
                        $data = \Pterodactyl\Facades\Daemon::node($node)->systemInformation();
                    } else {
                        $data = app('Pterodactyl\\Repositories\\Wings\\DaemonConfigurationRepository')->setNode($node)->getSystemInformation();
                    }

                    return ['online' => true, 'latency' => (int) round((microtime(true) - $started) * 1000), 'version' => (string) ((is_array($data) ? $data : [])['version'] ?? '')];
                } catch (Throwable $e) {
                    return ['online' => false, 'latency' => 0, 'error' => mb_substr($e->getMessage(), 0, 160)];
                }
            });
            $online = (bool) ($info['online'] ?? false);
            $maintenance = (bool) ($node->maintenance_mode ?? false);
            $this->add('nodes', 'node_' . $node->id, (string) $node->name,
                $online ? 'Online · Wings ' . ($info['version'] ?? '?') . ' · ' . (int) ($info['latency'] ?? 0) . ' ms' . ($maintenance ? ' · maintenance' : '') : 'Offline',
                $online ? ($maintenance ? 'warn' : 'ok') : 'bad',
                $online ? ($maintenance ? 'The node is in maintenance mode: its servers can not be used.' : '') : 'The panel can not reach Wings on ' . $node->fqdn . ':' . $port . '. Servers on this node can not be started or managed. ' . (string) ($info['error'] ?? ''),
                $online ? '' : "# on the node:\nsudo systemctl status wings\nsudo systemctl restart wings\n# also check that port " . $port . ' is open in the firewall');
        }
    }

    /* ------------------------------------------------------------------ the machine */

    /** @return array<string, mixed> */
    private function machine(): array
    {
        $load = function_exists('sys_getloadavg') ? (sys_getloadavg() ?: []) : [];
        $cpus = 0;
        $mem = ['total' => 0, 'available' => 0];
        $uptime = 0;
        try {
            if (is_readable('/proc/cpuinfo')) {
                $cpus = substr_count((string) file_get_contents('/proc/cpuinfo'), "\nprocessor") + (str_starts_with((string) file_get_contents('/proc/cpuinfo'), 'processor') ? 1 : 0);
            }
            if (is_readable('/proc/meminfo')) {
                $info = (string) file_get_contents('/proc/meminfo');
                if (preg_match('/MemTotal:\s+(\d+)/', $info, $m)) {
                    $mem['total'] = (int) $m[1] * 1024;
                }
                if (preg_match('/MemAvailable:\s+(\d+)/', $info, $m)) {
                    $mem['available'] = (int) $m[1] * 1024;
                }
            }
            if (is_readable('/proc/uptime')) {
                $uptime = (int) (float) file_get_contents('/proc/uptime');
            }
        } catch (Throwable) {
        }

        return [
            'os' => php_uname('s') . ' ' . php_uname('r'),
            'host' => gethostname() ?: '',
            'php' => PHP_VERSION . ' (' . PHP_SAPI . ')',
            'load' => array_map(static fn ($v) => round((float) $v, 2), array_slice($load, 0, 3)),
            'cpus' => $cpus,
            'memory_total' => $mem['total'],
            'memory_available' => $mem['available'],
            'uptime' => $uptime,
        ];
    }
}
