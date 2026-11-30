<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:a7ee80f0b2
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Pterodactyl\Models\Server;
use Throwable;

/**
 * Asks a game server how many players are online, the way a game's own server list does.
 *
 *   minecraft  Minecraft Java "server list ping" (Paper, Fabric, Forge, proxies...)
 *   bedrock    Minecraft Bedrock / RakNet "unconnected ping"
 *   source     Steam A2S_INFO (Rust, ARK, Garry's Mod, Counter-Strike, Valheim, 7 Days, DayZ...)
 *   fivem      FiveM / RedM dynamic.json
 *
 * The node is tried on every address that can reach it (IP alias, allocation IP, node FQDN),
 * and the address + protocol that answered is remembered, so a check normally costs one
 * small packet. When nothing answers, that is remembered for a few minutes as well, so a
 * game that has no player query never slows down the scheduler.
 */
final class GameQuery
{
    /** Minecraft Java software (the egg "kinds" of EggKinds). */
    private const array JAVA = [
        'aspaper', 'purpur', 'folia', 'pufferfish', 'leaves', 'leaf', 'divinemc', 'canvas', 'pluto', 'paper', 'spigot', 'bukkit',
        'sponge', 'arclight', 'youer', 'magma', 'mohist', 'neoforge', 'forge', 'legacyfabric', 'fabric', 'quilt', 'velocityctd',
        'velocity', 'waterfall', 'bungeecord', 'limbo', 'vanilla', 'java',
    ];

    /** Games that answer the Steam server query (A2S_INFO). */
    private const array SOURCE = ['rust', 'gmod', 'ark', 'cs', 'valheim', 'zomboid', 'space', 'steam'];

    /** Egg variables that hold the query port of Steam games. */
    private const array QUERY_VARS = ['QUERY_PORT', 'SERVER_QUERY_PORT', 'QUERYPORT', 'STEAM_QUERY_PORT', 'QPORT'];

    /** Total time one server may spend on probing when nothing is remembered. */
    private const float PROBE_BUDGET = 4.0;

    private const float TIMEOUT = 1.2;

    /**
     * @return array{players: int|null, method: string, target: string}
     *                                                                 players null = nobody answered
     */
    public static function players(Server $server, string $kind): array
    {
        $none = ['players' => null, 'method' => 'none', 'target' => ''];
        $protocols = self::protocolsFor($kind);
        if ($protocols === []) {
            return $none;
        }

        $key = 'nexora:gq:' . $server->id;
        $remembered = Cache::get($key);
        if (is_array($remembered) && ($remembered['method'] ?? '') === 'none') {
            return $none; // nothing answered a few minutes ago: do not try again yet
        }
        if (is_array($remembered) && isset($remembered['method'], $remembered['host'], $remembered['port'])) {
            $players = self::ask((string) $remembered['method'], (string) $remembered['host'], (int) $remembered['port']);
            if ($players !== null) {
                Cache::put($key, $remembered, now()->addHours(6));

                return ['players' => $players, 'method' => (string) $remembered['method'], 'target' => $remembered['host'] . ':' . $remembered['port']];
            }
        }

        $started = microtime(true);
        foreach (self::candidates($server, $protocols) as [$method, $host, $port]) {
            if (microtime(true) - $started > self::PROBE_BUDGET) {
                break;
            }
            $players = self::ask($method, $host, $port);
            if ($players !== null) {
                Cache::put($key, ['method' => $method, 'host' => $host, 'port' => $port], now()->addHours(6));

                return ['players' => $players, 'method' => $method, 'target' => $host . ':' . $port];
            }
        }
        Cache::put($key, ['method' => 'none'], now()->addMinutes(10));

        return $none;
    }

    /** Forget what answered last time (after the admin changed the allocation, for example). */
    public static function forget(int $serverId): void
    {
        Cache::forget('nexora:gq:' . $serverId);
    }

    /**
     * 1.8.29 Server Watchdog: does the game answer right now?
     *   known     an address + protocol answered before (only then a silence means something)
     *   answered  it answered this time
     * A remembered target is asked directly and is kept on a failure, so a frozen server keeps being
     * checked on the same address instead of being "forgotten" after the first miss.
     *
     * @return array{known: bool, answered: bool, players: int|null}
     */
    public static function check(Server $server, string $kind): array
    {
        $remembered = Cache::get('nexora:gq:' . $server->id);
        if (is_array($remembered) && isset($remembered['method'], $remembered['host'], $remembered['port']) && $remembered['method'] !== 'none') {
            $players = self::ask((string) $remembered['method'], (string) $remembered['host'], (int) $remembered['port']);
            if ($players !== null) {
                Cache::put('nexora:gq:' . $server->id, $remembered, now()->addHours(6));
            }

            return ['known' => true, 'answered' => $players !== null, 'players' => $players];
        }
        $result = self::players($server, $kind);

        return ['known' => $result['players'] !== null, 'answered' => $result['players'] !== null, 'players' => $result['players']];
    }

    /** @return list<string> */
    public static function protocolsFor(string $kind): array
    {
        return match (true) {
            in_array($kind, self::JAVA, true) => ['minecraft'],
            $kind === 'bedrock' => ['bedrock'],
            in_array($kind, ['fivem', 'redm'], true) => ['fivem'],
            in_array($kind, self::SOURCE, true) => ['source'],
            // Unknown software: the two most common queries.
            $kind === 'server' => ['minecraft', 'source'],
            default => [],
        };
    }

    /** Human name of a method, for the panel and the admin command. */
    public static function label(string $method): string
    {
        return match ($method) {
            'minecraft' => 'Minecraft server list ping',
            'bedrock' => 'Bedrock (RakNet) ping',
            'source' => 'Steam server query (A2S)',
            'fivem' => 'FiveM players endpoint',
            'network' => 'Network traffic',
            default => 'Not checked',
        };
    }

    /**
     * Every protocol / address / port to try, best guesses first.
     *
     * @param  list<string>  $protocols
     * @return list<array{0: string, 1: string, 2: int}>
     */
    public static function candidates(Server $server, array $protocols): array
    {
        $allocation = $server->allocation;
        if ($allocation === null) {
            return [];
        }
        $port = (int) $allocation->port;
        $hosts = self::hosts($server);
        if ($hosts === []) {
            return [];
        }

        $queryPorts = [];
        if (in_array('source', $protocols, true)) {
            foreach (self::variables($server) as $name => $value) {
                if (in_array(strtoupper($name), self::QUERY_VARS, true) && ctype_digit(trim($value)) && (int) $value > 0 && (int) $value < 65536) {
                    $queryPorts[] = (int) trim($value);
                }
            }
            // Same port (Rust staging, CS2), or the next one (Valheim, Conan...).
            $queryPorts[] = $port;
            $queryPorts[] = $port + 1;
            $queryPorts = array_values(array_unique($queryPorts));
        }

        $out = [];
        foreach ($protocols as $protocol) {
            $ports = $protocol === 'source' ? $queryPorts : [$port];
            foreach ($hosts as $host) {
                foreach ($ports as $p) {
                    $out[] = [$protocol, $host, $p];
                }
            }
        }

        return $out;
    }

    /** @return list<string> addresses the node can be reached on, best first */
    public static function hosts(Server $server): array
    {
        $allocation = $server->allocation;
        $list = [];
        $wild = static fn (string $ip): bool => $ip === '' || $ip === '0.0.0.0' || $ip === '::' || $ip === '[::]';
        if ($allocation !== null) {
            $alias = trim((string) ($allocation->ip_alias ?? ''));
            $ip = trim((string) ($allocation->ip ?? ''));
            if (! $wild($alias)) {
                $list[] = $alias;
            }
            if (! $wild($ip) && ! str_starts_with($ip, '127.')) {
                $list[] = $ip;
            }
            $fqdn = trim((string) ($server->node?->fqdn ?? ''));
            if ($fqdn !== '') {
                $list[] = $fqdn;
            }
            // Bound to the node's loopback: only reachable when the panel runs on the node.
            if (str_starts_with($ip, '127.')) {
                $list[] = $ip;
            }
        }

        return array_values(array_unique(array_filter($list, static fn (string $h): bool => (bool) preg_match('/^[A-Za-z0-9.\-:\[\]]{1,253}$/', $h))));
    }

    /** @return array<string, string> env variable => value of the server */
    private static function variables(Server $server): array
    {
        try {
            return DB::table('server_variables as sv')
                ->join('egg_variables as ev', 'ev.id', '=', 'sv.variable_id')
                ->where('sv.server_id', $server->id)
                ->pluck('sv.variable_value', 'ev.env_variable')
                ->map(static fn ($v): string => (string) $v)
                ->all();
        } catch (Throwable) {
            return [];
        }
    }

    /** One query; null when the server did not answer. */
    public static function ask(string $method, string $host, int $port): ?int
    {
        if ($port < 1 || $port > 65535) {
            return null;
        }
        try {
            return match ($method) {
                'minecraft' => self::minecraft($host, $port),
                'bedrock' => self::bedrock($host, $port),
                'source' => self::source($host, $port),
                'fivem' => self::fivem($host, $port),
                default => null,
            };
        } catch (Throwable) {
            return null;
        }
    }

    private static function minecraft(string $host, int $port): ?int
    {
        $ping = MinecraftPing::query(trim($host, '[]'), $port, self::TIMEOUT);

        return $ping === null ? null : max(0, (int) $ping['online']);
    }

    /** Steam A2S_INFO, with the challenge round trip newer servers ask for. */
    private static function source(string $host, int $port): ?int
    {
        $request = "\xFF\xFF\xFF\xFFTSource Engine Query\x00";
        $data = self::udp($host, $port, $request);
        if ($data !== null && strlen($data) >= 9 && $data[4] === 'A') {
            $data = self::udp($host, $port, $request . substr($data, 5, 4));
        }
        if ($data === null || strlen($data) < 6 || substr($data, 0, 4) !== "\xFF\xFF\xFF\xFF" || $data[4] !== 'I') {
            return null;
        }

        $pos = 6; // header + protocol byte
        $cstring = static function () use ($data, &$pos): ?string {
            $end = strpos($data, "\x00", $pos);
            if ($end === false) {
                return null;
            }
            $s = substr($data, $pos, $end - $pos);
            $pos = $end + 1;

            return $s;
        };
        for ($i = 0; $i < 4; $i++) { // name, map, folder, game
            if ($cstring() === null) {
                return null;
            }
        }
        if (strlen($data) < $pos + 5) {
            return null;
        }
        $appId = unpack('v', substr($data, $pos, 2))[1];
        $players = ord($data[$pos + 2]);
        $bots = ord($data[$pos + 4]);
        $pos += 2 + 3 + 3 + 1; // id, players/max/bots, type/env/visibility, vac
        if ($appId === 2400) {
            $pos += 3; // The Ship
        }
        if ($cstring() !== null && $pos < strlen($data)) { // version
            $edf = ord($data[$pos]);
            $pos++;
            if ($edf & 0x80) {
                $pos += 2;
            }
            if ($edf & 0x10) {
                $pos += 8;
            }
            if ($edf & 0x40) {
                $pos += 2;
                $cstring();
            }
            if ($edf & 0x20) {
                $keywords = (string) $cstring();
                // Rust: "cp" = current players (the byte above stops at 255).
                if (preg_match('/(?:^|,)cp(\d+)(?:,|$)/', $keywords, $m)) {
                    return (int) $m[1];
                }
            }
        }

        return max(0, $players - $bots);
    }

    /** Bedrock: RakNet unconnected ping, answered with "MCPE;motd;protocol;version;online;max;...". */
    private static function bedrock(string $host, int $port): ?int
    {
        $magic = "\x00\xff\xff\x00\xfe\xfe\xfe\xfe\xfd\xfd\xfd\xfd\x12\x34\x56\x78";
        $packet = "\x01" . pack('J', (int) (microtime(true) * 1000)) . $magic . pack('J', random_int(1, PHP_INT_MAX));
        $data = self::udp($host, $port, $packet);
        if ($data === null || strlen($data) < 35 || $data[0] !== "\x1c") {
            return null;
        }
        $len = unpack('n', substr($data, 33, 2))[1];
        $parts = explode(';', substr($data, 35, $len));

        return isset($parts[4]) && ctype_digit($parts[4]) ? (int) $parts[4] : null;
    }

    private static function fivem(string $host, int $port): ?int
    {
        $base = 'http://' . (str_contains($host, ':') && ! str_starts_with($host, '[') ? '[' . $host . ']' : $host) . ':' . $port;
        $response = Http::connectTimeout(self::TIMEOUT)->timeout(2)->acceptJson()->get($base . '/dynamic.json');
        if ($response->ok() && is_array($response->json()) && isset($response->json()['clients'])) {
            return max(0, (int) $response->json()['clients']);
        }
        $response = Http::connectTimeout(self::TIMEOUT)->timeout(2)->acceptJson()->get($base . '/players.json');

        return $response->ok() && is_array($response->json()) ? count($response->json()) : null;
    }

    private static function udp(string $host, int $port, string $payload): ?string
    {
        $target = str_contains($host, ':') && ! str_starts_with($host, '[') ? '[' . $host . ']' : $host;
        $socket = @stream_socket_client('udp://' . $target . ':' . $port, $errno, $errstr, self::TIMEOUT);
        if (! $socket) {
            return null;
        }
        try {
            stream_set_timeout($socket, 0, (int) (self::TIMEOUT * 1_000_000));
            if (@fwrite($socket, $payload) === false) {
                return null;
            }
            $data = @fread($socket, 4096);
            if ($data === false || $data === '') {
                return null;
            }

            return $data;
        } finally {
            fclose($socket);
        }
    }
}
