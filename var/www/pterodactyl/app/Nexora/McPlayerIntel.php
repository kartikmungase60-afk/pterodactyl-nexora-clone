<?php
/* nxw:NXW-DF8D8908298B */

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. See LICENSE.txt.
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Support\Facades\Cache;
use Throwable;

/**
 * 1.8.31 Players Manager: IP addresses, clients and live positions of the players.
 *
 * Two sources:
 *   1. The server logs (every server software): "Steve[/203.0.113.9:51234] logged in with entity id 12 at
 *      ([world]10.5, 64.0, -20.5)" in logs/latest.log and the older logs/*.log.gz -> IP history and the position
 *      where they joined. Bedrock players (Floodgate) are seen too.
 *   2. Nexora Bridge (optional plugin for Spigot / Paper / Purpur, installed with one click from the panel):
 *      plugins/NexoraBridge/live.json (online players every 2 seconds: live position, world, IP, client brand,
 *      plugin channels, protocol version, Bedrock device, ping) and history.tsv.
 *
 * The client (Lunar, Badlion, Feather, LabyMod, Forge, NeoForge, Fabric, Quilt, OptiFine, vanilla, Bedrock...) comes
 * from what the game sends the server when it joins (its "brand" and the plugin channels it opens). Only the bridge
 * can see that; without it the panel shows "Install Nexora Bridge".
 */
final class McPlayerIntel
{
    public const string BRIDGE_DIR = '/plugins/NexoraBridge';

    /** How many older logs are read (logs/*.log.gz, newest first). */
    private const int OLD_LOGS = 14;

    public function __construct(private WingsFiles $files) {}

    /* ------------------------------------------------------------------ server software */

    /** Bukkit family (Spigot, Paper, Purpur, ...): the bridge can be installed. */
    public function bukkit(): bool
    {
        try {
            $names = array_column($this->files->list('/'), 'name');
        } catch (Throwable) {
            return false;
        }

        return (bool) array_intersect($names, ['bukkit.yml', 'spigot.yml', 'paper.yml', 'purpur.yml', 'pufferfish.yml'])
            || (in_array('plugins', $names, true) && in_array('config', $names, true) && $this->has('/config/paper-global.yml'));
    }

    private function has(string $path): bool
    {
        try {
            return $this->files->read($path, 2_000_000) !== '';
        } catch (Throwable) {
            return false;
        }
    }

    /** @return array{installed: bool, running: bool, age: ?int, software: string} */
    public function bridgeState(?array $live): array
    {
        $installed = $live !== null;
        if (! $installed) {
            try {
                foreach ($this->files->list('/plugins') as $f) {
                    if ($f['file'] && preg_match('/^NexoraBridge.*\.jar$/i', $f['name'])) {
                        $installed = true;
                        break;
                    }
                }
            } catch (Throwable) {
            }
        }
        $age = $live !== null ? (int) max(0, intdiv((int) (microtime(true) * 1000) - (int) ($live['time'] ?? 0), 1000)) : null;

        return [
            'installed' => $installed,
            'running' => $live !== null && empty($live['stopped']) && $age !== null && $age < 30,
            'age' => $age,
            'software' => (string) ($live['software'] ?? ''),
        ];
    }

    /* ------------------------------------------------------------------ bridge */

    /** live.json of the bridge, null without it. */
    public function live(): ?array
    {
        try {
            $raw = $this->files->read(self::BRIDGE_DIR . '/live.json', 4_000_000);
        } catch (Throwable) {
            return null;
        }
        $json = $raw !== '' ? json_decode($raw, true) : null;

        return is_array($json) && isset($json['players']) && is_array($json['players']) ? $json : null;
    }

    /**
     * history.tsv of the bridge.
     *
     * @return list<array{uuid: string, name: string, ip: string, first: int, last: int, joins: int, client: string, protocol: int, device: string}>
     */
    public function bridgeHistory(): array
    {
        try {
            $raw = $this->files->read(self::BRIDGE_DIR . '/history.tsv', 16_000_000);
        } catch (Throwable) {
            return [];
        }
        $out = [];
        foreach (explode("\n", $raw) as $line) {
            if ($line === '' || $line[0] === '#') {
                continue;
            }
            $c = explode("\t", $line);
            if (count($c) < 9 || filter_var($c[2], FILTER_VALIDATE_IP) === false) {
                continue;
            }
            $out[] = [
                'uuid' => strtolower($c[0]), 'name' => $c[1], 'ip' => $c[2], 'first' => intdiv((int) $c[3], 1000), 'last' => intdiv((int) $c[4], 1000),
                'joins' => (int) $c[5], 'client' => $c[6], 'protocol' => (int) $c[7], 'device' => $c[8],
            ];
        }

        return $out;
    }

    /* ------------------------------------------------------------------ logs */

    /**
     * Logins found in the logs (newest last). Cached per log file, latest.log for 30 seconds.
     *
     * @return list<array{name: string, ip: string, time: int, world: string, x: ?float, y: ?float, z: ?float, bedrock: bool}>
     */
    public function logins(): array
    {
        try {
            $list = $this->files->list('/logs');
        } catch (Throwable) {
            return [];
        }
        $gz = [];
        $latest = null;
        foreach ($list as $f) {
            if (! $f['file']) {
                continue;
            }
            if ($f['name'] === 'latest.log') {
                $latest = $f;
            } elseif (preg_match('/^(\d{4}-\d{2}-\d{2})-\d+\.log(\.gz)?$/', $f['name'])) {
                $gz[] = $f;
            }
        }
        usort($gz, static fn ($a, $b) => strcmp($b['name'], $a['name']));
        $gz = array_slice($gz, 0, self::OLD_LOGS);

        $all = [];
        foreach (array_reverse($gz) as $f) {
            $key = 'nexora:mclog:' . sha1($this->files->serverKey() . $f['name'] . $f['size']);
            $rows = $this->cached($key, 86400, function () use ($f): array {
                if ($f['size'] > 20_000_000) {
                    return [];
                }
                $raw = $this->files->read('/logs/' . $f['name'], 20_000_000);
                $text = str_ends_with($f['name'], '.gz') ? (@gzdecode($raw, 60_000_000) ?: '') : $raw;
                preg_match('/^(\d{4}-\d{2}-\d{2})/', $f['name'], $m);

                return $this->parse($text, (string) ($m[1] ?? ''), null);
            });
            array_push($all, ...$rows);
        }
        if ($latest !== null) {
            $key = 'nexora:mclog:' . sha1($this->files->serverKey() . 'latest' . $latest['size'] . $latest['modified']);
            $rows = $this->cached($key, 600, function () use ($latest): array {
                $modified = strtotime($latest['modified']) ?: time();
                if ($latest['size'] > 8_000_000) {
                    // very long session: the last lines from Wings
                    try {
                        $text = implode("\n", $this->files->logs(500));
                    } catch (Throwable) {
                        $text = '';
                    }
                } else {
                    $text = $this->files->read('/logs/latest.log', 8_000_000);
                }

                return $this->parse($text, date('Y-m-d', $modified), $modified);
            });
            array_push($all, ...$rows);
        }

        return $all;
    }

    /** @return list<array{name: string, ip: string, time: int, world: string, x: ?float, y: ?float, z: ?float, bedrock: bool}> */
    private function parse(string $text, string $date, ?int $endsAt): array
    {
        if ($text === '' || ! preg_match_all('/^\[?(?:[^\]\n]*?)(\d{2}):(\d{2}):(\d{2})[^\n]*?:\s(\.?[A-Za-z0-9_*.\-]{1,32})\[\/(\[[^\]\s]+\](?::\d+)?|[^\]\s]+)\] logged in with entity id \d+(?: at \((?:\[([^\]]*)\])?\s*(-?[\d.]+),\s*(-?[\d.]+),\s*(-?[\d.]+)\))?/m', $text, $m, PREG_SET_ORDER)) {
            return [];
        }
        $bedrock = [];
        if (preg_match_all('/Floodgate player (?:logged in as|who is logged in as) (\.?[A-Za-z0-9_*.\-]{1,32})/i', $text, $fm)) {
            $bedrock = array_flip(array_map('strtolower', $fm[1]));
        }
        $base = $date !== '' ? (strtotime($date . ' 00:00:00') ?: 0) : 0;
        $out = [];
        $prev = -1;
        $dayShift = 0;
        foreach ($m as $row) {
            $secs = (int) $row[1] * 3600 + (int) $row[2] * 60 + (int) $row[3];
            if ($secs < $prev) {
                $dayShift += 86400; // the log went past midnight
            }
            $prev = $secs;
            $out[] = [
                'name' => $row[4],
                'ip' => self::address($row[5]),
                'time' => $base + $dayShift + $secs,
                'world' => (string) ($row[6] ?? ''),
                'x' => isset($row[7]) && $row[7] !== '' ? (float) $row[7] : null,
                'y' => isset($row[8]) && $row[8] !== '' ? (float) $row[8] : null,
                'z' => isset($row[9]) && $row[9] !== '' ? (float) $row[9] : null,
                'bedrock' => isset($bedrock[strtolower($row[4])]),
            ];
        }
        // latest.log: "today" is the day of its last change; lines from before midnight belong to the day before.
        if ($endsAt !== null && $out !== []) {
            $shift = end($out)['time'] - $endsAt;
            if ($shift > 3600) {
                foreach ($out as &$o) {
                    $o['time'] -= 86400;
                }
                unset($o);
            }
        }

        return array_values(array_filter($out, static fn ($o) => $o['ip'] !== ''));
    }

    /** "/203.0.113.9:51234", "/[2001:db8::1]:51234" or "/2001:db8:0:0:0:0:0:1:51234" -> the address. */
    public static function address(string $raw): string
    {
        $raw = ltrim($raw, '/');
        if (preg_match('/^\[([^\]]+)\](?::\d+)?$/', $raw, $m)) {
            $raw = $m[1];
        } elseif (substr_count($raw, ':') === 1) {
            $raw = explode(':', $raw)[0];
        } elseif (substr_count($raw, ':') > 1 && preg_match('/^(.*):\d+$/', $raw, $m) && filter_var($m[1], FILTER_VALIDATE_IP)) {
            $raw = $m[1];
        }
        $raw = (string) preg_replace('/%.*$/', '', $raw); // zone id

        return filter_var($raw, FILTER_VALIDATE_IP) !== false ? $raw : '';
    }

    /* ------------------------------------------------------------------ joined up */

    /**
     * Every player's connection history (logs + bridge), keyed by lower-case name and by uuid.
     *
     * @param  array<string, string>  $uuidByName  lower-case name => uuid (usercache)
     * @return array<string, array{ips: list<array{ip: string, first: int, last: int, joins: int, proxy: bool}>, client: string, protocol: int, device: string, bedrock: bool, last_login: ?array}>
     */
    public function history(array $uuidByName): array
    {
        $byKey = [];
        $keyOf = static function (string $uuid, string $name) use ($uuidByName): string {
            $uuid = strtolower($uuid);
            if ($uuid !== '') {
                return $uuid;
            }

            return $uuidByName[strtolower($name)] ?? 'name:' . strtolower($name);
        };
        $touch = static function (array &$byKey, string $key, string $ip, int $first, int $last, int $joins): void {
            $byKey[$key] ??= ['ips' => [], 'client' => '', 'protocol' => 0, 'device' => '', 'bedrock' => false, 'last_login' => null];
            $e = &$byKey[$key]['ips'][$ip];
            $e ??= ['ip' => $ip, 'first' => $first, 'last' => $last, 'joins' => 0, 'proxy' => self::isLocal($ip)];
            $e['first'] = min($e['first'], $first);
            $e['last'] = max($e['last'], $last);
            $e['joins'] += $joins;
        };

        foreach ($this->logins() as $l) {
            $key = $keyOf('', $l['name']);
            $touch($byKey, $key, $l['ip'], $l['time'], $l['time'], 1);
            if ($l['bedrock']) {
                $byKey[$key]['bedrock'] = true;
            }
            if ($l['x'] !== null && ($byKey[$key]['last_login']['time'] ?? 0) <= $l['time']) {
                $byKey[$key]['last_login'] = ['time' => $l['time'], 'world' => $l['world'], 'pos' => [$l['x'], $l['y'], $l['z']]];
            }
        }
        foreach ($this->bridgeHistory() as $h) {
            $key = $keyOf($h['uuid'], $h['name']);
            // the bridge counts joins itself; the logs may have counted the same joins already
            $touch($byKey, $key, $h['ip'], $h['first'] ?: $h['last'], $h['last'], 0);
            $e = &$byKey[$key]['ips'][$h['ip']];
            $e['joins'] = max($e['joins'], $h['joins']);
            unset($e);
            if ($h['client'] !== '') {
                $byKey[$key]['client'] = $h['client'];
            }
            if ($h['protocol'] > 0) {
                $byKey[$key]['protocol'] = $h['protocol'];
            }
            if ($h['device'] !== '') {
                $byKey[$key]['device'] = $h['device'];
                $byKey[$key]['bedrock'] = true;
            }
        }
        foreach ($byKey as &$p) {
            $ips = array_values($p['ips']);
            usort($ips, static fn ($a, $b) => $b['last'] <=> $a['last']);
            $p['ips'] = $ips;
        }
        unset($p);

        return $byKey;
    }

    private static function isLocal(string $ip): bool
    {
        return filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) === false;
    }

    /**
     * What the client is, from its brand and plugin channels.
     *
     * @param  list<string>  $channels
     * @return array{name: string, key: string, detail: string}
     */
    public static function client(string $brand, array $channels, string $bedrockDevice = ''): array
    {
        if ($bedrockDevice !== '') {
            return ['name' => 'Bedrock Edition', 'key' => 'bedrock', 'detail' => $bedrockDevice];
        }
        $b = strtolower($brand);
        $ch = strtolower(implode(' ', $channels));
        $has = static fn (string ...$needles): bool => (bool) array_filter($needles, static fn ($n) => str_contains($b, $n) || str_contains($ch, $n));
        $version = '';
        if (preg_match('/(?:lunarclient|lunar)[:\s\/-]*v?([\w.\-]+)/i', $brand, $m)) {
            $version = $m[1];
        }
        $out = match (true) {
            $has('lunar', 'apollo:') => ['Lunar Client', 'lunar'],
            $has('badlion', 'blc|') => ['Badlion Client', 'badlion'],
            $has('feather') => ['Feather Client', 'feather'],
            $has('labymod', 'lmc') => ['LabyMod', 'labymod'],
            $has('cheatbreaker', 'cb-client') => ['CheatBreaker', 'cheatbreaker'],
            $has('essential') => ['Essential', 'essential'],
            $has('neoforge') => ['NeoForge', 'neoforge'],
            $has('forge', 'fml') => ['Forge', 'forge'],
            $has('quilt') => ['Quilt', 'quilt'],
            $has('fabric') => ['Fabric', 'fabric'],
            $has('optifine') => ['OptiFine', 'optifine'],
            $b === 'vanilla' => ['Vanilla', 'vanilla'],
            $brand !== '' => [mb_substr($brand, 0, 40), 'other'],
            default => ['Unknown', 'unknown'],
        };
        $mods = array_values(array_filter($channels, static fn ($c) => ! preg_match('/^(minecraft|bungeecord|velocity|fabric-screen-handler-api-v1|c):/i', $c)));

        return ['name' => $out[0], 'key' => $out[1], 'detail' => trim($version !== '' ? 'v' . $version : (count($mods) > 0 ? count($mods) . ' mod channel' . (count($mods) === 1 ? '' : 's') : ''))];
    }

    /** Protocol number (ViaVersion) -> Minecraft version. */
    public static function protocolName(int $protocol): string
    {
        if ($protocol <= 0) {
            return '';
        }
        $map = [
            4 => '1.7.2', 5 => '1.7.10', 47 => '1.8.x', 107 => '1.9', 110 => '1.9.4', 210 => '1.10.x', 315 => '1.11', 316 => '1.11.2', 335 => '1.12', 338 => '1.12.1', 340 => '1.12.2',
            393 => '1.13', 401 => '1.13.1', 404 => '1.13.2', 477 => '1.14', 480 => '1.14.1', 485 => '1.14.2', 490 => '1.14.3', 498 => '1.14.4', 573 => '1.15', 575 => '1.15.1', 578 => '1.15.2',
            735 => '1.16', 736 => '1.16.1', 751 => '1.16.2', 753 => '1.16.3', 754 => '1.16.4/5', 755 => '1.17', 756 => '1.17.1', 757 => '1.18/1.18.1', 758 => '1.18.2', 759 => '1.19',
            760 => '1.19.1/2', 761 => '1.19.3', 762 => '1.19.4', 763 => '1.20/1.20.1', 764 => '1.20.2', 765 => '1.20.3/4', 766 => '1.20.5/6', 767 => '1.21/1.21.1', 768 => '1.21.2/3',
            769 => '1.21.4', 770 => '1.21.5', 771 => '1.21.6', 772 => '1.21.7/8', 773 => '1.21.9/10', 774 => '1.21.11',
        ];
        if (isset($map[$protocol])) {
            return $map[$protocol];
        }
        $lower = array_filter(array_keys($map), static fn ($k) => $k < $protocol);

        return $lower === [] ? 'protocol ' . $protocol : 'newer than ' . $map[max($lower)];
    }

    /** @param callable(): array $fn */
    private function cached(string $key, int $seconds, callable $fn): array
    {
        try {
            $hit = Cache::get($key);
            if (is_array($hit)) {
                return $hit;
            }
        } catch (Throwable) {
        }
        try {
            $value = $fn();
        } catch (Throwable) {
            $value = [];
        }
        try {
            Cache::put($key, $value, $seconds);
        } catch (Throwable) {
        }

        return $value;
    }
}
