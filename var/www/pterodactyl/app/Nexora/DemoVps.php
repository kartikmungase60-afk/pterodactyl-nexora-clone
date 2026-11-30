<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:ae3ecc48d9
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Pterodactyl\Models\User;
use Throwable;

/**
 * Demo VPS (1.59.0): a simulated Proxmox VPS for the demo account (Admin -> Users -> Demo Account -> Demo VPS).
 *
 * Nothing here touches Proxmox. Every visitor gets their own copy in their session: power buttons, the
 * live graphs, history charts (which slowly grow, like a busy server), snapshots, reinstall, password,
 * rename and the activity log all work, but only as a simulation. The numbers come from smooth functions
 * of the time, so the live view and the history fit together and look like a real machine.
 */
final class DemoVps
{
    /** The id in the address (/?vps=demovps0): 8 characters like a real one. */
    public const string ID = 'demovps0';

    private const string SESSION = 'nexora_demo_vps';

    private const int MEMORY_MB = 8192;
    private const int DISK_GB = 80;
    private const int CORES = 4;

    private const array TEMPLATES = [
        9001 => ['Ubuntu 24.04 LTS', 'ubuntu'],
        9002 => ['Debian 12 (Bookworm)', 'debian'],
        9003 => ['Rocky Linux 9', 'rocky'],
        9004 => ['AlmaLinux 9', 'almalinux'],
        9005 => ['Windows Server 2022', 'windows'],
    ];

    /** Reinstall steps: [step, seconds from the start]. */
    private const array REINSTALL = [['stopping', 0], ['destroying', 4], ['cloning', 8], ['configure', 22], ['resizing', 26], ['start', 30], ['booting', 33]];
    private const int REINSTALL_SECONDS = 42;

    /* ------------------------------------------------------------------ who sees it */

    /** The demo account, with the Demo VPS switched on. */
    public static function active(?User $user): bool
    {
        try {
            return $user !== null && Demo::enabled() && Demo::isDemoAccount($user) && (bool) (Demo::config()['vps'] ?? false);
        } catch (Throwable) {
            return false;
        }
    }

    /** The demo account, or an administrator checking how it looks. */
    public static function allowed(?User $user): bool
    {
        try {
            return self::active($user) || ($user !== null && $user->root_admin && (bool) (Demo::config()['vps'] ?? false));
        } catch (Throwable) {
            return false;
        }
    }

    public static function is(string $id): bool
    {
        return $id === self::ID;
    }

    /* ------------------------------------------------------------------ state (per visitor) */

    /** @return array<string, mixed> */
    private static function state(): array
    {
        $s = session(self::SESSION);
        if (is_array($s) && ($s['v'] ?? 0) === 1) {
            return self::settle($s);
        }
        $now = time();
        $cfg = Demo::config();
        $s = [
            'v' => 1,
            'created' => $now - 214 * 86400 - 4 * 3600,
            'boot' => $now - (3 * 86400 + 5 * 3600 + 17 * 60),
            'running' => true,
            'stopAt' => null,
            'rebootAt' => null,
            'stoppedAt' => null,
            'name' => trim((string) ($cfg['vps_name'] ?? '')) !== '' ? (string) $cfg['vps_name'] : 'Demo VPS',
            'description' => 'Simulated server for the demo - nothing here is real.',
            'template' => 9001,
            'password' => self::randomPassword(),
            'reinstall' => null,
            'snaps' => [
                ['name' => 'before_update', 'description' => 'Before the kernel update', 'time' => $now - 9 * 86400, 'parent' => ''],
                ['name' => 'fresh_install', 'description' => 'Clean system', 'time' => $now - 213 * 86400, 'parent' => ''],
            ],
            'log' => [],
            'seq' => 0,
        ];
        foreach ([
            [214 * 86400 + 4 * 3600, 'server:create', 'Cloned from Ubuntu 24.04 LTS'],
            [214 * 86400 + 4 * 3600 - 70, 'server:ready', 'VM 104 is ready'],
            [213 * 86400, 'server:snapshot.create', 'fresh_install'],
            [61 * 86400, 'server:password', 'Changed by the guest agent'],
            [9 * 86400, 'server:snapshot.create', 'before_update'],
            [9 * 86400 - 900, 'server:power.reboot', ''],
            [3 * 86400 + 5 * 3600 + 18 * 60, 'server:power.start', ''],
        ] as [$ago, $event, $detail]) {
            $s['log'][] = ['id' => ++$s['seq'], 'event' => $event, 'detail' => $detail, 'at' => $now - $ago, 'user' => $event === 'server:ready' ? 'System' : 'demo'];
        }
        // Newest first, like the real activity log.
        usort($s['log'], static fn ($a, $b) => $b['at'] <=> $a['at']);
        self::save($s);

        return $s;
    }

    /** @param array<string, mixed> $s */
    private static function save(array $s): void
    {
        session([self::SESSION => $s]);
    }

    /** Finishes what was planned (a shutdown that is done, a reboot, a reinstall). @param array<string, mixed> $s */
    private static function settle(array $s): array
    {
        $now = time();
        $changed = false;
        if ($s['stopAt'] !== null && $now >= $s['stopAt']) {
            $s['running'] = false;
            $s['stoppedAt'] = $s['stopAt'];
            $s['stopAt'] = null;
            $changed = true;
        }
        if ($s['rebootAt'] !== null && $now >= $s['rebootAt']) {
            $s['boot'] = $s['rebootAt'];
            $s['rebootAt'] = null;
            $changed = true;
        }
        if (is_array($s['reinstall']) && $now >= $s['reinstall']['start'] + self::REINSTALL_SECONDS) {
            $s['template'] = $s['reinstall']['template'];
            $s['running'] = true;
            $s['stoppedAt'] = null;
            $s['boot'] = $s['reinstall']['start'] + self::REINSTALL_SECONDS;
            $s['snaps'] = [];
            $s['reinstall'] = null;
            self::addLog($s, 'server:ready', 'Reinstalled with ' . self::TEMPLATES[$s['template']][0], 'System');
            $changed = true;
        }
        if ($changed) {
            self::save($s);
        }

        return $s;
    }

    /** @param array<string, mixed> $s */
    private static function addLog(array &$s, string $event, string $detail = '', string $user = 'demo'): void
    {
        array_unshift($s['log'], ['id' => ++$s['seq'], 'event' => $event, 'detail' => $detail, 'at' => time(), 'user' => $user]);
        $s['log'] = array_slice($s['log'], 0, 50);
    }

    private static function randomPassword(): string
    {
        $chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        $out = '';
        for ($i = 0; $i < 14; $i++) {
            $out .= $chars[random_int(0, strlen($chars) - 1)];
        }

        return $out;
    }

    /* ------------------------------------------------------------------ simulated numbers */

    /** Smooth pseudo noise between -1 and 1, the same for the same time. */
    private static function noise(float $t, float $speed): float
    {
        $x = $t / $speed;
        $i = floor($x);
        $f = $x - $i;
        $h = static fn (float $n): float => fmod(abs(sin($n * 12.9898 + 78.233) * 43758.5453), 1.0) * 2 - 1;
        $u = $f * $f * (3 - 2 * $f);

        return $h($i) * (1 - $u) + $h($i + 1) * $u;
    }

    /** 0.45 .. 1: the server gets busier the longer it exists (the "growth" in the charts). */
    private static function growth(array $s, int $t): float
    {
        return 0.45 + 0.55 * min(1.0, max(0.0, ($t - $s['created']) / (200 * 86400)));
    }

    /** Daily rhythm: quiet at night, busy in the evening (panel time). */
    private static function daily(int $t): float
    {
        $hour = ((int) date('G', $t)) + ((int) date('i', $t)) / 60;

        return 0.75 + 0.35 * sin(($hour - 13) / 24 * 2 * M_PI);
    }

    private static function cpu(array $s, int $t, ?int $boot = null): float
    {
        $v = (11 + 7 * self::noise($t, 900) + 4 * self::noise($t, 97) + 2.5 * self::noise($t, 13)) * self::daily($t) * self::growth($s, $t);
        if ($boot !== null && $t - $boot < 60) {
            $v += 55 * exp(-($t - $boot) / 14);
        }

        return round(max(0.4, min(97, $v)), 2);
    }

    private static function memory(array $s, int $t, ?int $boot = null): int
    {
        $gb = (2.3 + 0.45 * self::noise($t, 2400) + 0.12 * self::noise($t, 61)) * self::growth($s, $t) * (0.85 + 0.15 * self::daily($t));
        if ($boot !== null && $t - $boot < 180) {
            $gb *= 0.45 + 0.55 * (($t - $boot) / 180);
        }

        return (int) (max(0.35, $gb) * 1073741824);
    }

    /** Bytes per second. */
    private static function net(array $s, int $t, float $base, float $speed): float
    {
        return max(500.0, $base * (1 + 0.6 * self::noise($t, $speed) + 0.2 * self::noise($t, 19)) * self::daily($t) * self::growth($s, $t));
    }

    /** Used disk: grows slowly every day. */
    private static function diskUsed(array $s, int $t): int
    {
        $days = max(0, ($t - $s['created']) / 86400);

        return (int) ((6.2 + 0.12 * $days + 0.05 * self::noise($t, 7200)) * 1073741824);
    }

    private static function running(array $s): bool
    {
        return (bool) $s['running'] && ! is_array($s['reinstall']);
    }

    /* ------------------------------------------------------------------ API answers (same shapes as ProxmoxServers) */

    /** @return array<string, mixed> */
    private static function features(): array
    {
        $limit = 3;
        try {
            $limit = max(1, min(20, (int) app(NexoraSettings::class)->get('proxmox_snapshot_limit', '3')));
        } catch (Throwable) {
        }

        return ['power' => true, 'start' => true, 'reset' => true, 'snapshots' => true, 'snapshotLimit' => $limit, 'reinstall' => true, 'password' => true];
    }

    /** @return array<string, mixed> the Vps of the list and the page */
    public static function out(bool $withLive = false): array
    {
        $s = self::state();
        $cfg = Demo::config();
        [$label, $os] = self::TEMPLATES[$s['template']] ?? self::TEMPLATES[9001];
        $status = is_array($s['reinstall']) ? 'provisioning' : 'active';
        $step = '';
        $progress = 100;
        if (is_array($s['reinstall'])) {
            $elapsed = time() - $s['reinstall']['start'];
            foreach (self::REINSTALL as [$name, $from]) {
                if ($elapsed >= $from) {
                    $step = $name;
                }
            }
            $progress = (int) min(97, max(3, round($elapsed / self::REINSTALL_SECONDS * 100)));
        }
        $kind = ($cfg['vps_kind'] ?? 'vps') === 'dedicated' ? 'dedicated' : 'vps';

        $out = [
            'id' => self::ID,
            'uuid' => '00000000-0000-4000-8000-00000000d3e0',
            'name' => (string) $s['name'],
            'description' => (string) $s['description'],
            'kind' => $kind,
            'virt' => 'qemu',
            'node' => 'pve-demo',
            'vmid' => 104,
            'os' => $os,
            'osLabel' => $label,
            'hostname' => 'demo-vps',
            'username' => $os === 'windows' ? 'Administrator' : 'demo',
            'cores' => self::CORES,
            'memory' => self::MEMORY_MB,
            'disk' => self::DISK_GB,
            'bandwidth' => 4000,
            'ip' => '203.0.113.42',
            'gateway' => '203.0.113.1',
            'cidr' => 24,
            'ip6' => '2001:db8:42::10',
            'status' => $status,
            'step' => $step,
            'progress' => $progress,
            'error' => '',
            'hasPassword' => true,
            'features' => self::features(),
            'createdAt' => date(DATE_ATOM, (int) $s['created']),
            'suspendedAt' => null,
            'owner' => null,
            'adminId' => null,
            'demo' => true,
        ];
        if ($withLive) {
            $now = time();
            $run = self::running($s);
            $out['live'] = $status === 'active' ? [
                'state' => $run ? 'running' : 'stopped',
                'cpu' => $run ? self::cpu($s, $now, (int) $s['boot']) : 0,
                'memory' => $run ? self::memory($s, $now, (int) $s['boot']) : 0,
                'memoryMax' => self::MEMORY_MB * 1048576,
                'uptime' => $run ? max(0, $now - (int) $s['boot']) : 0,
            ] : null;
        }

        return $out;
    }

    /** @return array<string, mixed> live numbers (like Proxmox status/current) */
    public static function status(): array
    {
        $s = self::state();
        if (is_array($s['reinstall'])) {
            return ['state' => 'unavailable', 'time' => time()];
        }
        $now = time();
        $run = self::running($s);
        $boot = (int) $s['boot'];
        // Counters since the boot: the integral of the rate, approximated in 30 second steps (cached per boot).
        $up = $run ? max(0, $now - $boot) : 0;
        $sum = static function (float $base, float $speed) use ($s, $boot, $up): int {
            $total = 0.0;
            $step = max(30, (int) ceil($up / 400));
            for ($t = $boot; $t < $boot + $up; $t += $step) {
                $total += self::net($s, (int) $t, $base, $speed) * min($step, $boot + $up - $t);
            }

            return (int) $total;
        };

        return [
            'state' => $run ? 'running' : 'stopped',
            'cpu' => $run ? self::cpu($s, $now, $boot) : 0,
            'cores' => self::CORES,
            'memory' => $run ? self::memory($s, $now, $boot) : 0,
            'memoryMax' => self::MEMORY_MB * 1048576,
            'disk' => self::diskUsed($s, $now),
            'diskMax' => self::DISK_GB * 1073741824,
            'netin' => $run ? $sum(180_000, 700) : 0,
            'netout' => $run ? $sum(420_000, 530) : 0,
            'diskread' => $run ? $sum(95_000, 1300) : 0,
            'diskwrite' => $run ? $sum(160_000, 900) : 0,
            'uptime' => $up,
            'load' => [],
            'cpuModel' => 'AMD EPYC 7543P (simulated)',
            'kernel' => '',
            'lock' => $s['stopAt'] !== null ? 'shutdown' : ($s['rebootAt'] !== null ? 'reboot' : ''),
            'agent' => true,
            'time' => $now,
        ];
    }

    /** @return list<array<string, mixed>> history points (like Proxmox rrddata) */
    public static function rrd(string $timeframe): array
    {
        $s = self::state();
        [$step, $count] = match ($timeframe) {
            'day' => [1200, 72],
            'week' => [8400, 72],
            'month' => [36000, 72],
            'year' => [438000, 72],
            default => [60, 70],
        };
        $now = time();
        $end = $now - $now % $step;
        $out = [];
        for ($i = $count - 1; $i >= 0; $i--) {
            $t = $end - $i * $step;
            $off = $t < $s['created'] || (! $s['running'] && $s['stoppedAt'] !== null && $t >= $s['stoppedAt'])
                || (is_array($s['reinstall']) && $t >= $s['reinstall']['start']);
            $boot = $t >= $s['boot'] ? (int) $s['boot'] : null;
            $out[] = [
                't' => $t,
                'cpu' => $off ? null : self::cpu($s, $t, $boot),
                'mem' => $off ? null : self::memory($s, $t, $boot),
                'memMax' => self::MEMORY_MB * 1048576,
                'netin' => $off ? null : round(self::net($s, $t, 180_000, 700), 2),
                'netout' => $off ? null : round(self::net($s, $t, 420_000, 530), 2),
                'read' => $off ? null : round(self::net($s, $t, 95_000, 1300), 2),
                'write' => $off ? null : round(self::net($s, $t, 160_000, 900), 2),
            ];
        }

        return $out;
    }

    /** start | shutdown | reboot | stop | reset - only in the simulation. */
    public static function power(string $action): ?string
    {
        $s = self::state();
        if (is_array($s['reinstall'])) {
            return 'The server is being reinstalled.';
        }
        $now = time();
        $run = self::running($s);
        switch ($action) {
            case 'start':
                if ($run) {
                    return 'The server is already running.';
                }
                $s['running'] = true;
                $s['boot'] = $now;
                $s['stoppedAt'] = null;
                break;
            case 'shutdown':
                if (! $run) {
                    return 'The server is not running.';
                }
                $s['stopAt'] = $now + 4; // a clean shutdown takes a moment
                break;
            case 'stop':
                if (! $run) {
                    return 'The server is not running.';
                }
                $s['running'] = false;
                $s['stoppedAt'] = $now;
                $s['stopAt'] = null;
                $s['rebootAt'] = null;
                break;
            case 'reboot':
                if (! $run) {
                    return 'The server is not running.';
                }
                $s['rebootAt'] = $now + 5;
                break;
            case 'reset':
                if (! $run) {
                    return 'The server is not running.';
                }
                $s['boot'] = $now;
                break;
            default:
                return 'Unknown action.';
        }
        self::addLog($s, 'server:power.' . $action);
        self::save($s);

        return null;
    }

    /** @return array<string, mixed> */
    public static function credentials(): array
    {
        $s = self::state();
        $o = self::out();
        self::addLog($s, 'server:credentials', 'Login details viewed');
        self::save($s);

        return ['username' => $o['username'], 'password' => (string) $s['password'], 'ip' => $o['ip'], 'ssh' => 'ssh ' . $o['username'] . '@' . $o['ip'], 'windows' => $o['os'] === 'windows'];
    }

    public static function password(string $password): void
    {
        $s = self::state();
        $s['password'] = $password;
        self::addLog($s, 'server:password', 'Changed by the guest agent');
        self::save($s);
    }

    public static function rename(string $name, string $description): void
    {
        $s = self::state();
        $s['name'] = mb_substr($name, 0, 80);
        $s['description'] = mb_substr($description, 0, 255);
        self::addLog($s, 'server:rename', $s['name']);
        self::save($s);
    }

    /** @return array{snapshots: list<array<string, mixed>>, limit: int} */
    public static function snapshots(): array
    {
        $s = self::state();
        $list = array_map(static fn ($x) => [
            'name' => $x['name'], 'description' => $x['description'], 'time' => date(DATE_ATOM, (int) $x['time']), 'ram' => false, 'parent' => $x['parent'],
        ], $s['snaps']);

        return ['snapshots' => $list, 'limit' => self::features()['snapshotLimit']];
    }

    public static function createSnapshot(string $name, string $description): ?string
    {
        $s = self::state();
        if (count($s['snaps']) >= self::features()['snapshotLimit']) {
            return 'You can keep ' . self::features()['snapshotLimit'] . ' snapshot(s). Delete one first.';
        }
        foreach ($s['snaps'] as $x) {
            if ($x['name'] === $name) {
                return 'A snapshot with this name exists already.';
            }
        }
        array_unshift($s['snaps'], ['name' => $name, 'description' => $description, 'time' => time(), 'parent' => $s['snaps'][0]['name'] ?? '']);
        self::addLog($s, 'server:snapshot.create', $name);
        self::save($s);

        return null;
    }

    public static function snapshotAction(string $name, string $action): ?string
    {
        $s = self::state();
        $found = array_values(array_filter($s['snaps'], static fn ($x) => $x['name'] === $name));
        if ($found === []) {
            return 'Snapshot not found.';
        }
        if ($action === 'delete') {
            $s['snaps'] = array_values(array_filter($s['snaps'], static fn ($x) => $x['name'] !== $name));
        } else {
            // Going back to a snapshot restarts the machine in the simulation.
            $s['running'] = true;
            $s['stoppedAt'] = null;
            $s['boot'] = time() + 3;
        }
        self::addLog($s, 'server:snapshot.' . $action, $name);
        self::save($s);

        return null;
    }

    /** @return array{templates: list<array<string, mixed>>, current: int} */
    public static function templates(): array
    {
        $s = self::state();
        $list = [];
        foreach (self::TEMPLATES as $vmid => [$label, $os]) {
            $list[] = ['vmid' => $vmid, 'label' => $label, 'os' => $os];
        }

        return ['templates' => $list, 'current' => (int) $s['template']];
    }

    public static function reinstall(int $template, string $confirm): ?string
    {
        $s = self::state();
        if (! isset(self::TEMPLATES[$template])) {
            return 'Pick an operating system.';
        }
        if (trim(mb_strtolower($confirm)) !== 'demo-vps') {
            return 'Type the host name of the server to confirm.';
        }
        if (is_array($s['reinstall'])) {
            return 'The server is already being reinstalled.';
        }
        $s['reinstall'] = ['start' => time(), 'template' => $template];
        $s['stopAt'] = null;
        $s['rebootAt'] = null;
        self::addLog($s, 'server:reinstall', self::TEMPLATES[$template][0]);
        self::save($s);

        return null;
    }

    /** @return list<array<string, mixed>> */
    public static function activity(): array
    {
        $s = self::state();

        return array_map(static fn ($a) => [
            'id' => (int) $a['id'], 'event' => (string) $a['event'], 'detail' => (string) $a['detail'],
            'ip' => '', 'user' => (string) $a['user'], 'at' => date(DATE_ATOM, (int) $a['at']),
        ], $s['log']);
    }
}
