<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:5a76a72465
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Pterodactyl\Nexora\NexoraSettings;
use Pterodactyl\Nexora\MinecraftPing;
use Pterodactyl\Nexora\McPlayerIntel;
use Pterodactyl\Nexora\McWorldMap;
use Pterodactyl\Nexora\Nbt;
use Pterodactyl\Nexora\Properties;
use Pterodactyl\Nexora\WingsFiles;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;
use RuntimeException;
use Throwable;

/**
 * Nexora Minecraft addons:
 *   Players Manager  – /server/<id>/players     (online players, inventories, moderation)
 *   Server Properties – /server/<id>/properties (server.properties editor + MOTD)
 *   MOTD (API only)   – used by the MOTD editor on the Properties page
 *   Map Viewer        – /server/<id>/map        (Dynmap / BlueMap / squaremap / Pl3xMap)
 */
class MinecraftController extends Controller
{
    /** Keys the panel / egg manage itself: shown, never written. */
    private const array LOCKED = ['server-port', 'server-ip', 'query.port', 'rcon.port'];

    private const array SECRET = ['rcon.password', 'management-server-secret'];

    public function __construct(private NexoraSettings $settings) {}

    // ------------------------------------------------------------------ players

    public function players(Request $request, string $server): JsonResponse
    {
        [$model, $permissions] = $this->resolve($request, $server, 'players');
        $this->require($permissions, 'file.read');

        return $this->attempt(function () use ($model, $permissions): array {
            $files = new WingsFiles($model);
            $json = fn (string $file): array => $this->jsonFile($files, $file);

            $cache = $json('/usercache.json');
            $ops = $json('/ops.json');
            $bans = $json('/banned-players.json');
            $ipBans = $json('/banned-ips.json');
            $whitelist = $json('/whitelist.json');
            $props = Properties::parse($files->read('/server.properties', 512_000));
            $level = $this->levelName($props);

            $ping = $this->ping($model);
            $onlineNames = array_map(fn ($p) => strtolower($p['name']), $ping['sample'] ?? []);

            $lastPlayed = [];
            try {
                foreach ($files->list('/' . $level . '/playerdata') as $f) {
                    if ($f['file'] && preg_match('/^([0-9a-f-]{36})\.dat$/i', $f['name'], $m)) {
                        $lastPlayed[strtolower($m[1])] = $f['modified'];
                    }
                }
            } catch (Throwable) {
                // world not generated yet
            }

            $players = [];
            $add = function (string $uuid, string $name) use (&$players): void {
                $key = $uuid !== '' ? strtolower($uuid) : 'name:' . strtolower($name);
                if (! isset($players[$key])) {
                    $players[$key] = ['uuid' => strtolower($uuid), 'name' => $name, 'online' => false, 'op' => 0, 'banned' => null, 'whitelisted' => false, 'last_played' => ''];
                } elseif ($players[$key]['name'] === '' && $name !== '') {
                    $players[$key]['name'] = $name;
                }

                return;
            };
            foreach ($cache as $p) {
                $add((string) ($p['uuid'] ?? ''), (string) ($p['name'] ?? ''));
            }
            foreach ($ops as $p) {
                $add((string) ($p['uuid'] ?? ''), (string) ($p['name'] ?? ''));
                $players[strtolower((string) ($p['uuid'] ?? '')) ?: 'name:' . strtolower((string) ($p['name'] ?? ''))]['op'] = (int) ($p['level'] ?? 4);
            }
            foreach ($bans as $p) {
                $add((string) ($p['uuid'] ?? ''), (string) ($p['name'] ?? ''));
                $players[strtolower((string) ($p['uuid'] ?? '')) ?: 'name:' . strtolower((string) ($p['name'] ?? ''))]['banned'] = [
                    'reason' => (string) ($p['reason'] ?? ''), 'source' => (string) ($p['source'] ?? ''),
                    'created' => (string) ($p['created'] ?? ''), 'expires' => (string) ($p['expires'] ?? ''),
                ];
            }
            foreach ($whitelist as $p) {
                $add((string) ($p['uuid'] ?? ''), (string) ($p['name'] ?? ''));
                $players[strtolower((string) ($p['uuid'] ?? '')) ?: 'name:' . strtolower((string) ($p['name'] ?? ''))]['whitelisted'] = true;
            }
            foreach ($ping['sample'] ?? [] as $p) {
                $add((string) $p['id'], (string) $p['name']);
            }
            foreach ($lastPlayed as $uuid => $time) {
                $add($uuid, '');
            }
            foreach ($players as $key => &$p) {
                $p['online'] = $p['name'] !== '' && in_array(strtolower($p['name']), $onlineNames, true);
                $p['last_played'] = $lastPlayed[$p['uuid']] ?? '';
                $p['has_data'] = isset($lastPlayed[$p['uuid']]);
            }
            unset($p);

            // 1.8.31: IP addresses and clients (logs + Nexora Bridge), live positions (Nexora Bridge).
            $showIps = $this->settings->bool('player_ips');
            $intel = new McPlayerIntel($files);
            $live = $intel->live();
            $liveBy = [];
            foreach ($live['players'] ?? [] as $lp) {
                if (is_array($lp) && isset($lp['uuid'])) {
                    $liveBy[strtolower((string) $lp['uuid'])] = $lp;
                    $add((string) $lp['uuid'], (string) ($lp['name'] ?? ''));
                    $key = strtolower((string) $lp['uuid']);
                    $players[$key]['online'] = true;
                    $players[$key] += ['last_played' => $lastPlayed[$key] ?? '', 'has_data' => isset($lastPlayed[$key])];
                    $onlineNames[] = strtolower((string) ($lp['name'] ?? ''));
                }
            }
            $history = [];
            if ($showIps) {
                $uuidByName = [];
                foreach ($players as $p) {
                    if ($p['uuid'] !== '' && $p['name'] !== '') {
                        $uuidByName[strtolower($p['name'])] = $p['uuid'];
                    }
                }
                $history = $intel->history($uuidByName);
            }
            foreach ($players as $key => &$p) {
                $p['online'] = $p['online'] || ($p['name'] !== '' && in_array(strtolower($p['name']), $onlineNames, true));
                $lp = $liveBy[$p['uuid']] ?? null;
                $h = $history[$p['uuid'] !== '' ? $p['uuid'] : 'name:' . strtolower($p['name'])] ?? $history['name:' . strtolower($p['name'])] ?? null;
                $client = $lp !== null
                    ? McPlayerIntel::client((string) ($lp['brand'] ?? ''), is_array($lp['channels'] ?? null) ? $lp['channels'] : [], (string) ($lp['bedrock'] ?? ''))
                    : ($h !== null && ($h['client'] !== '' || $h['bedrock']) ? McPlayerIntel::client($h['client'], [], $h['bedrock'] ? ($h['device'] ?: 'Bedrock') : '') : null);
                $p['ip'] = $showIps ? (string) ($lp['ip'] ?? ($h['ips'][0]['ip'] ?? '')) : '';
                $p['client'] = $client;
                $p['live'] = $lp !== null ? ['world' => (string) ($lp['world'] ?? ''), 'env' => (string) ($lp['env'] ?? ''), 'pos' => [(float) ($lp['x'] ?? 0), (float) ($lp['y'] ?? 0), (float) ($lp['z'] ?? 0)], 'ping' => (int) ($lp['ping'] ?? -1)] : null;
            }
            unset($p);

            $list = array_values($players);
            usort($list, fn ($a, $b) => [$b['online'], $b['last_played'], strtolower($a['name'])] <=> [$a['online'], $a['last_played'], strtolower($b['name'])]);

            return [
                'server' => $ping,
                'players' => $list,
                'ip_bans' => array_map(fn ($b) => [
                    'ip' => (string) ($b['ip'] ?? ''), 'reason' => (string) ($b['reason'] ?? ''),
                    'created' => (string) ($b['created'] ?? ''), 'expires' => (string) ($b['expires'] ?? ''),
                ], $ipBans),
                'whitelist_enabled' => ($props['white-list'] ?? 'false') === 'true',
                'online_mode' => ($props['online-mode'] ?? 'true') === 'true',
                'level' => $level,
                'bridge' => $intel->bridgeState($live) + ['possible' => $live !== null || $intel->bukkit()],
                'can' => [
                    'actions' => $this->settings->bool('player_actions') && $this->allows($permissions, 'control.console'),
                    'ips' => $showIps,
                    'chunks' => $this->settings->bool('player_chunks'),
                    'bridge' => $this->allows($permissions, 'file.create') && $this->allows($permissions, 'file.update'),
                ],
            ];
        });
    }

    /**
     * 1.8.31: how a player connects: every IP address they used (logs + Nexora Bridge), other accounts on the same
     * addresses, and with the bridge the client, version, Bedrock device, ping and live position.
     */
    public function connection(Request $request, string $server, string $player): JsonResponse
    {
        [$model, $permissions] = $this->resolve($request, $server, 'players');
        $this->require($permissions, 'file.read');
        abort_unless($this->settings->bool('player_ips'), 403, 'IP addresses are turned off in the Theme Editor.');
        abort_unless((bool) preg_match('/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|name:\.?[A-Za-z0-9_]{1,32})$/i', $player), 422, 'Invalid player.');

        return $this->attempt(function () use ($model, $player): array {
            $files = new WingsFiles($model);
            $intel = new McPlayerIntel($files);
            $names = [];
            $uuidByName = [];
            foreach ($this->jsonFile($files, '/usercache.json') as $p) {
                $u = strtolower((string) ($p['uuid'] ?? ''));
                $n = (string) ($p['name'] ?? '');
                if ($u !== '' && $n !== '') {
                    $names[$u] = $n;
                    $uuidByName[strtolower($n)] = $u;
                }
            }
            $key = strtolower($player);
            $history = $intel->history($uuidByName);
            $mine = $history[$key] ?? ['ips' => [], 'client' => '', 'protocol' => 0, 'device' => '', 'bedrock' => false, 'last_login' => null];

            // Other accounts that used the same addresses (not proxies / local addresses).
            $alts = [];
            $ips = array_column(array_filter($mine['ips'], static fn ($i) => ! $i['proxy']), 'ip');
            foreach ($history as $other => $h) {
                if ($other === $key) {
                    continue;
                }
                $shared = array_values(array_intersect($ips, array_column($h['ips'], 'ip')));
                if ($shared !== []) {
                    $alts[] = [
                        'key' => $other,
                        'uuid' => str_starts_with($other, 'name:') ? '' : $other,
                        'name' => $names[$other] ?? (str_starts_with($other, 'name:') ? substr($other, 5) : ''),
                        'shared' => $shared,
                        'last' => max(array_column($h['ips'], 'last')),
                    ];
                }
            }
            usort($alts, static fn ($a, $b) => $b['last'] <=> $a['last']);

            $live = null;
            foreach ($intel->live()['players'] ?? [] as $lp) {
                if (is_array($lp) && strtolower((string) ($lp['uuid'] ?? '')) === $key) {
                    $live = $lp;
                }
            }
            $client = $live !== null
                ? McPlayerIntel::client((string) ($live['brand'] ?? ''), is_array($live['channels'] ?? null) ? $live['channels'] : [], (string) ($live['bedrock'] ?? ''))
                : ($mine['client'] !== '' || $mine['bedrock'] ? McPlayerIntel::client($mine['client'], [], $mine['bedrock'] ? ($mine['device'] ?: 'Bedrock') : '') : null);
            $protocol = (int) ($live['protocol'] ?? $mine['protocol']);

            return [
                'ips' => array_slice($mine['ips'], 0, 50),
                'alts' => array_slice($alts, 0, 30),
                'client' => $client,
                'brand' => (string) ($live['brand'] ?? ''),
                'channels' => array_slice(is_array($live['channels'] ?? null) ? array_map('strval', $live['channels']) : [], 0, 40),
                'version' => McPlayerIntel::protocolName($protocol),
                'ping' => $live !== null ? (int) ($live['ping'] ?? -1) : null,
                'joined' => $live !== null && (int) ($live['joined'] ?? 0) > 0 ? intdiv((int) $live['joined'], 1000) : null,
                'live' => $live !== null ? [
                    'world' => (string) ($live['world'] ?? ''), 'env' => (string) ($live['env'] ?? ''),
                    'pos' => [(float) ($live['x'] ?? 0), (float) ($live['y'] ?? 0), (float) ($live['z'] ?? 0)], 'yaw' => (int) ($live['yaw'] ?? 0),
                ] : null,
                'last_login' => $mine['last_login'],
                'bridge' => $intel->bridgeState($intel->live()),
            ];
        });
    }

    /**
     * 1.8.31: the chunks around a player (or any block position): top-down colours, player time and likely builds,
     * with the online players, the respawn point and the last death on it. Read from the region files.
     */
    public function chunks(Request $request, string $server, string $uuid): JsonResponse
    {
        [$model, $permissions] = $this->resolve($request, $server, 'players');
        $this->require($permissions, 'file.read');
        abort_unless($this->settings->bool('player_chunks'), 403, 'The chunk map is turned off in the Theme Editor.');
        abort_unless((bool) preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i', $uuid), 422, 'Invalid player.');
        $data = $request->validate([
            'radius' => ['nullable', 'integer', 'between:1,' . McWorldMap::MAX_RADIUS],
            'x' => ['nullable', 'integer', 'between:-30000000,30000000'],
            'z' => ['nullable', 'integer', 'between:-30000000,30000000'],
            'dimension' => ['nullable', 'string', 'regex:/^[a-z0-9_.-]+:[a-z0-9_.\/-]+$/'],
        ]);

        return $this->attempt(function () use ($model, $uuid, $data): array {
            @set_time_limit(60);
            $files = new WingsFiles($model);
            $props = Properties::parse($files->read('/server.properties', 512_000));
            $level = $this->levelName($props);
            $intel = new McPlayerIntel($files);
            $live = $intel->live();
            $uuid = strtolower($uuid);

            // Where the player is: live (bridge), else their saved data.
            $me = null;
            $online = [];
            foreach ($live['players'] ?? [] as $lp) {
                if (! is_array($lp)) {
                    continue;
                }
                $entry = [
                    'uuid' => strtolower((string) ($lp['uuid'] ?? '')), 'name' => (string) ($lp['name'] ?? ''),
                    'x' => (float) ($lp['x'] ?? 0), 'y' => (float) ($lp['y'] ?? 0), 'z' => (float) ($lp['z'] ?? 0), 'yaw' => (int) ($lp['yaw'] ?? 0),
                    'dimension' => self::envDimension((string) ($lp['env'] ?? ''), (string) ($lp['world'] ?? ''), $level), 'world' => (string) ($lp['world'] ?? ''),
                ];
                $online[] = $entry;
                if ($entry['uuid'] === $uuid) {
                    $me = $entry + ['source' => 'live'];
                }
            }
            $respawn = null;
            $death = null;
            $raw = '';
            try {
                $raw = $files->read('/' . $level . '/playerdata/' . $uuid . '.dat', 8 * 1024 * 1024);
            } catch (Throwable) {
            }
            if ($raw !== '') {
                try {
                    $nbt = Nbt::decode($raw);
                    $pos = is_array($nbt['Pos'] ?? null) ? $nbt['Pos'] : [0, 64, 0];
                    $dimension = $nbt['Dimension'] ?? 'minecraft:overworld';
                    if (is_int($dimension)) {
                        $dimension = [-1 => 'minecraft:the_nether', 0 => 'minecraft:overworld', 1 => 'minecraft:the_end'][$dimension] ?? 'minecraft:overworld';
                    }
                    $me ??= ['uuid' => $uuid, 'name' => '', 'x' => (float) $pos[0], 'y' => (float) $pos[1], 'z' => (float) $pos[2], 'yaw' => 0, 'dimension' => (string) $dimension, 'world' => null, 'source' => 'saved'];
                    if (is_array($nbt['respawn'] ?? null) && is_array($nbt['respawn']['pos'] ?? null)) {
                        $respawn = ['pos' => array_map('intval', $nbt['respawn']['pos']), 'dimension' => (string) ($nbt['respawn']['dimension'] ?? 'minecraft:overworld')];
                    } elseif (isset($nbt['SpawnX'], $nbt['SpawnZ'])) {
                        $respawn = ['pos' => [(int) $nbt['SpawnX'], (int) ($nbt['SpawnY'] ?? 64), (int) $nbt['SpawnZ']], 'dimension' => (string) ($nbt['SpawnDimension'] ?? 'minecraft:overworld')];
                    }
                    if (is_array($nbt['LastDeathLocation']['pos'] ?? null)) {
                        $death = ['pos' => array_map('intval', $nbt['LastDeathLocation']['pos']), 'dimension' => (string) ($nbt['LastDeathLocation']['dimension'] ?? 'minecraft:overworld')];
                    }
                } catch (Throwable) {
                }
            }
            if ($me === null) {
                throw new RuntimeException('This player has no saved position yet (they have to join the server once).');
            }

            $dimension = (string) ($data['dimension'] ?? $me['dimension']);
            $x = isset($data['x']) ? (int) $data['x'] : (int) floor($me['x']);
            $z = isset($data['z']) ? (int) $data['z'] : (int) floor($me['z']);
            $sameDim = $dimension === $me['dimension'];
            $scanTop = $dimension === 'minecraft:the_nether' ? (int) min(120, max(10, ($sameDim ? $me['y'] : 64) + 6)) : null;

            $map = (new McWorldMap($files, $level))->area($dimension, $x, $z, (int) ($data['radius'] ?? 6), $sameDim ? $me['world'] : null, $scanTop);
            $map['player'] = $me;
            $map['players'] = array_values(array_filter($online, static fn ($o) => $o['dimension'] === $dimension && $o['uuid'] !== $uuid));
            $map['respawn'] = $respawn !== null && $respawn['dimension'] === $dimension ? $respawn : null;
            $map['death'] = $death !== null && $death['dimension'] === $dimension ? $death : null;

            return $map;
        });
    }

    /** Bukkit environment of a world (bridge) -> Minecraft dimension id. */
    private static function envDimension(string $env, string $world, string $level): string
    {
        return match (strtoupper($env)) {
            'NETHER' => 'minecraft:the_nether',
            'THE_END' => 'minecraft:the_end',
            default => match (true) {
                $world === $level . '_nether' => 'minecraft:the_nether',
                $world === $level . '_the_end' => 'minecraft:the_end',
                default => 'minecraft:overworld',
            },
        };
    }

    /** 1.8.31: puts the Nexora Bridge plugin into plugins/ (Spigot, Paper, Purpur). Loaded at the next restart. */
    public function installBridge(Request $request, string $server): JsonResponse
    {
        [$model, $permissions] = $this->resolve($request, $server, 'players');
        $this->require($permissions, 'file.create');
        $this->require($permissions, 'file.update');

        return $this->attempt(function () use ($model): array {
            $files = new WingsFiles($model);
            $intel = new McPlayerIntel($files);
            if (! $intel->bukkit()) {
                throw new RuntimeException('Nexora Bridge is a plugin for Spigot, Paper and Purpur. This server does not run one of them (no bukkit.yml / spigot.yml).');
            }
            $jar = base_path('resources/nexora/minecraft/NexoraBridge.jar');
            $bytes = is_file($jar) ? (string) file_get_contents($jar) : '';
            if ($bytes === '') {
                throw new RuntimeException('NexoraBridge.jar is missing from the panel (resources/nexora/minecraft). Run the theme installer again.');
            }
            $files->write('/plugins/NexoraBridge.jar', $bytes);

            return ['installed' => true, 'restart' => true];
        });
    }

    public function player(Request $request, string $server, string $uuid): JsonResponse
    {
        [$model, $permissions] = $this->resolve($request, $server, 'players');
        $this->require($permissions, 'file.read');
        abort_unless((bool) preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i', $uuid), 422, 'Invalid player.');

        return $this->attempt(function () use ($model, $uuid): array {
            $files = new WingsFiles($model);
            $props = Properties::parse($files->read('/server.properties', 512_000));
            $level = $this->levelName($props);
            $raw = $files->read('/' . $level . '/playerdata/' . strtolower($uuid) . '.dat', 8 * 1024 * 1024);
            if ($raw === '') {
                throw new RuntimeException('No saved data for this player yet (they have to join the server once).');
            }
            $nbt = Nbt::decode($raw);

            $inventory = [];
            $armor = [];
            $offhand = null;
            foreach ($nbt['Inventory'] ?? [] as $item) {
                $slot = (int) ($item['Slot'] ?? -1);
                $it = $this->item($item);
                if ($it === null) {
                    continue;
                }
                if ($slot >= 0 && $slot <= 35) {
                    $inventory[$slot] = $it;
                } elseif ($slot >= 100 && $slot <= 103) {
                    $armor[$slot - 100] = $it;
                } elseif ($slot === -106) {
                    $offhand = $it;
                }
            }
            // 1.21.5+: armour and off hand live in "equipment".
            $equipment = is_array($nbt['equipment'] ?? null) ? $nbt['equipment'] : [];
            foreach (['feet' => 0, 'legs' => 1, 'chest' => 2, 'head' => 3] as $k => $i) {
                if (isset($equipment[$k]) && is_array($equipment[$k]) && ($it = $this->item($equipment[$k]))) {
                    $armor[$i] = $it;
                }
            }
            if (isset($equipment['offhand']) && is_array($equipment['offhand'])) {
                $offhand = $this->item($equipment['offhand']) ?? $offhand;
            }

            $ender = [];
            foreach ($nbt['EnderItems'] ?? [] as $item) {
                $slot = (int) ($item['Slot'] ?? -1);
                if ($slot >= 0 && $slot <= 26 && ($it = $this->item($item))) {
                    $ender[$slot] = $it;
                }
            }

            $pos = array_map(fn ($v) => round((float) $v, 1), array_slice(is_array($nbt['Pos'] ?? null) ? $nbt['Pos'] : [], 0, 3));
            $dimension = $nbt['Dimension'] ?? 'minecraft:overworld';
            if (is_int($dimension)) {
                $dimension = [-1 => 'minecraft:the_nether', 0 => 'minecraft:overworld', 1 => 'minecraft:the_end'][$dimension] ?? 'minecraft:overworld';
            }
            $modes = ['survival', 'creative', 'adventure', 'spectator'];

            // Respawn point (1.21.5+: "respawn" compound, older: SpawnX/Y/Z) and where they last died.
            $respawn = null;
            if (is_array($nbt['respawn'] ?? null) && is_array($nbt['respawn']['pos'] ?? null)) {
                $respawn = ['pos' => array_map('intval', array_slice($nbt['respawn']['pos'], 0, 3)), 'dimension' => (string) ($nbt['respawn']['dimension'] ?? 'minecraft:overworld')];
            } elseif (isset($nbt['SpawnX'], $nbt['SpawnY'], $nbt['SpawnZ'])) {
                $respawn = ['pos' => [(int) $nbt['SpawnX'], (int) $nbt['SpawnY'], (int) $nbt['SpawnZ']], 'dimension' => (string) ($nbt['SpawnDimension'] ?? 'minecraft:overworld')];
            }
            $death = null;
            if (is_array($nbt['LastDeathLocation'] ?? null) && is_array($nbt['LastDeathLocation']['pos'] ?? null)) {
                $death = ['pos' => array_map('intval', array_slice($nbt['LastDeathLocation']['pos'], 0, 3)), 'dimension' => (string) ($nbt['LastDeathLocation']['dimension'] ?? 'minecraft:overworld')];
            }

            return [
                'uuid' => strtolower($uuid),
                'stats' => $this->playerStats($files, $level, strtolower($uuid)),
                'xp_total' => (int) ($nbt['XpTotal'] ?? 0),
                'respawn' => $respawn,
                'last_death' => $death,
                'health' => round((float) ($nbt['Health'] ?? 20), 1),
                'food' => (int) ($nbt['foodLevel'] ?? 20),
                'saturation' => round((float) ($nbt['foodSaturationLevel'] ?? 0), 1),
                'xp_level' => (int) ($nbt['XpLevel'] ?? 0),
                'xp_progress' => round((float) ($nbt['XpP'] ?? 0), 3),
                'gamemode' => $modes[(int) ($nbt['playerGameType'] ?? 0)] ?? 'survival',
                'position' => $pos,
                'dimension' => (string) $dimension,
                'selected_slot' => (int) ($nbt['SelectedItemSlot'] ?? 0),
                'score' => (int) ($nbt['Score'] ?? 0),
                'inventory' => (object) $inventory,
                'armor' => (object) $armor,
                'offhand' => $offhand,
                'ender' => (object) $ender,
            ];
        });
    }

    public function action(Request $request, string $server): JsonResponse
    {
        [$model, $permissions] = $this->resolve($request, $server, 'players');
        abort_unless($this->settings->bool('player_actions'), 403, 'Moderation is turned off.');
        $this->require($permissions, 'control.console');

        $data = $request->validate([
            'action' => ['required', 'string', 'in:kick,ban,pardon,kill,op,deop,whitelist-add,whitelist-remove,whitelist-on,whitelist-off,ban-ip,pardon-ip,gamemode,message,say,clear,heal,feed,starve,xp-set,xp-add,teleport'],
            'player' => ['nullable', 'string', 'max:40'],
            'ip' => ['nullable', 'string', 'max:64'],
            'reason' => ['nullable', 'string', 'max:200'],
            'value' => ['nullable', 'string', 'max:200'],
            'x' => ['nullable', 'numeric', 'between:-30000000,30000000'],
            'y' => ['nullable', 'numeric', 'between:-2048,2048'],
            'z' => ['nullable', 'numeric', 'between:-30000000,30000000'],
            'dimension' => ['nullable', 'string', 'regex:/^[a-z0-9_.-]+:[a-z0-9_.\/-]+$/'],
        ]);

        $name = (string) ($data['player'] ?? '');
        $needsName = ! in_array($data['action'], ['whitelist-on', 'whitelist-off', 'say', 'pardon-ip'], true)
            && ! ($data['action'] === 'ban-ip' && ($data['ip'] ?? '') !== '');
        if ($needsName) {
            abort_unless((bool) preg_match('/^\.?[A-Za-z0-9_]{1,32}$/', $name), 422, 'Invalid player name.');
        }
        $text = trim((string) preg_replace('/[\x00-\x1F\x7F]+/u', ' ', (string) ($data['reason'] ?? $data['value'] ?? '')));
        $ip = (string) ($data['ip'] ?? '');
        if (in_array($data['action'], ['pardon-ip'], true) || ($data['action'] === 'ban-ip' && $ip !== '')) {
            abort_unless(filter_var($ip, FILTER_VALIDATE_IP) !== false, 422, 'Invalid IP address.');
        }

        $command = match ($data['action']) {
            'kick' => trim("kick {$name} {$text}"),
            'ban' => trim("ban {$name} {$text}"),
            'pardon' => "pardon {$name}",
            'kill' => "kill {$name}",
            'op' => "op {$name}",
            'deop' => "deop {$name}",
            'whitelist-add' => "whitelist add {$name}",
            'whitelist-remove' => "whitelist remove {$name}",
            'whitelist-on' => 'whitelist on',
            'whitelist-off' => 'whitelist off',
            'ban-ip' => trim('ban-ip ' . ($ip !== '' ? $ip : $name) . " {$text}"),
            'pardon-ip' => "pardon-ip {$ip}",
            'gamemode' => 'gamemode ' . (in_array($data['value'] ?? '', ['survival', 'creative', 'adventure', 'spectator'], true) ? $data['value'] : 'survival') . " {$name}",
            'message' => "tell {$name} {$text}",
            'say' => "say {$text}",
            'clear' => "clear {$name}",
            'heal' => "effect give {$name} minecraft:instant_health 1 10 true",
            'feed' => "effect give {$name} minecraft:saturation 1 20 true",
            'starve' => "effect give {$name} minecraft:hunger 30 250 true",
            'xp-set' => "xp set {$name} " . max(0, min(24791, (int) ($data['value'] ?? 0))) . ' levels',
            'xp-add' => "xp add {$name} " . max(-24791, min(24791, (int) ($data['value'] ?? 0))) . ' levels',
            'teleport' => sprintf('execute in %s run tp %s %s %s %s', (string) ($data['dimension'] ?? 'minecraft:overworld'), $name,
                $this->coord($data['x'] ?? null), $this->coord($data['y'] ?? null), $this->coord($data['z'] ?? null)),
        };
        abort_if(in_array($data['action'], ['message', 'say'], true) && $text === '', 422, 'Write a message first.');

        // 1.62.0: the whitelist switch is stored in server.properties itself, so it stays the way the user set it
        // (also while the server is offline, where a console command does nothing) and the switch always shows
        // the real state. The console command only applies it to a running server right away.
        if (in_array($data['action'], ['whitelist-on', 'whitelist-off'], true)) {
            $on = $data['action'] === 'whitelist-on';

            return $this->attempt(function () use ($model, $command, $on): array {
                $files = new WingsFiles($model);
                $text = $files->read('/server.properties', 512_000);
                if ($text !== '') {
                    $files->write('/server.properties', Properties::update($text, ['white-list' => $on ? 'true' : 'false']));
                }
                $sent = true;
                try {
                    $files->command($command);
                } catch (Throwable) {
                    $sent = false; // offline: the file is enough, the server reads it when it starts
                }

                return ['sent' => $command, 'whitelist' => $on, 'live' => $sent];
            });
        }

        return $this->attempt(function () use ($model, $command): array {
            (new WingsFiles($model))->command($command);

            return ['sent' => $command];
        });
    }

    /**
     * The interesting numbers from <world>/stats/<uuid>.json.
     *
     * @return array<string, mixed>|null
     */
    private function playerStats(WingsFiles $files, string $level, string $uuid): ?array
    {
        try {
            $json = json_decode($files->read('/' . $level . '/stats/' . $uuid . '.json', 4 * 1024 * 1024), true);
        } catch (Throwable) {
            return null;
        }
        if (! is_array($json) || ! is_array($json['stats'] ?? null)) {
            return null;
        }
        $stats = $json['stats'];
        $custom = is_array($stats['minecraft:custom'] ?? null) ? $stats['minecraft:custom'] : [];
        $n = fn (string $key): int => (int) ($custom['minecraft:' . $key] ?? 0);

        $distances = [
            'walk' => 'Walked', 'sprint' => 'Sprinted', 'crouch' => 'Crouched', 'swim' => 'Swum', 'fall' => 'Fallen', 'climb' => 'Climbed',
            'fly' => 'Flown', 'aviate' => 'By elytra', 'walk_on_water' => 'Walked on water', 'walk_under_water' => 'Walked under water',
            'horse' => 'By horse', 'boat' => 'By boat', 'minecart' => 'By minecart', 'pig' => 'By pig', 'strider' => 'By strider',
        ];
        $travel = [];
        foreach ($distances as $key => $label) {
            $cm = $n($key . '_one_cm');
            if ($cm > 0) {
                $travel[] = ['label' => $label, 'blocks' => (int) round($cm / 100)];
            }
        }
        usort($travel, fn ($a, $b) => $b['blocks'] <=> $a['blocks']);

        $top = function (string $section, int $limit = 12) use ($stats): array {
            $list = is_array($stats['minecraft:' . $section] ?? null) ? $stats['minecraft:' . $section] : [];
            arsort($list);
            $out = [];
            foreach (array_slice($list, 0, $limit, true) as $id => $count) {
                $out[] = ['id' => (string) $id, 'count' => (int) $count];
            }

            return ['total' => (int) array_sum(array_map('intval', $list)), 'top' => $out];
        };

        return [
            'play_time' => $n('play_time') ?: $n('play_one_minute'),
            'player_kills' => $n('player_kills'),
            'deaths' => $n('deaths'),
            'mob_kills' => $n('mob_kills'),
            'jumps' => $n('jump'),
            'damage_dealt' => round($n('damage_dealt') / 10, 1),
            'damage_taken' => round($n('damage_taken') / 10, 1),
            'travel' => $travel,
            'mined' => $top('mined'),
            'killed' => $top('killed', 8),
            'crafted' => $top('crafted', 8),
        ];
    }

    private function coord(mixed $v): string
    {
        abort_unless(is_numeric($v), 422, 'Enter X, Y and Z.');

        return rtrim(rtrim(number_format((float) $v, 2, '.', ''), '0'), '.');
    }

    /** Danger zone: deletes the saved player data (inventory, position, stats, advancements). */
    public function deletePlayer(Request $request, string $server, string $uuid): JsonResponse
    {
        [$model, $permissions] = $this->resolve($request, $server, 'players');
        abort_unless($this->settings->bool('player_actions'), 403, 'Moderation is turned off.');
        $this->require($permissions, 'file.delete');
        abort_unless((bool) preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i', $uuid), 422, 'Invalid player.');
        $uuid = strtolower($uuid);

        return $this->attempt(function () use ($model, $uuid): array {
            $files = new WingsFiles($model);
            $level = $this->levelName(Properties::parse($files->read('/server.properties', 512_000)));
            $files->delete('/' . $level . '/playerdata', [$uuid . '.dat', $uuid . '.dat_old']);
            $files->delete('/' . $level . '/stats', [$uuid . '.json']);
            $files->delete('/' . $level . '/advancements', [$uuid . '.json']);

            return ['deleted' => true];
        });
    }

    // --------------------------------------------------------------- properties

    public function properties(Request $request, string $server): JsonResponse
    {
        [$model, $permissions] = $this->resolve($request, $server, 'properties');
        $this->require($permissions, 'file.read');

        return $this->attempt(function () use ($model, $permissions): array {
            $text = (new WingsFiles($model))->read('/server.properties', 512_000);
            $values = Properties::parse($text);
            foreach (self::SECRET as $key) {
                if (isset($values[$key]) && $values[$key] !== '') {
                    $values[$key] = '********';
                }
            }

            return [
                'exists' => $text !== '',
                'values' => (object) $values,
                'locked' => self::LOCKED,
                'can' => [
                    'save' => $this->allows($permissions, 'file.update'),
                    'restart' => $this->allows($permissions, 'control.restart'),
                    'cracked' => $this->settings->bool('properties_cracked'),
                    'raw' => $this->settings->bool('properties_raw'),
                ],
            ];
        });
    }

    public function saveProperties(Request $request, string $server): JsonResponse
    {
        [$model, $permissions] = $this->resolve($request, $server, 'properties');
        $this->require($permissions, 'file.update');
        $values = $request->input('values');
        abort_unless(is_array($values) && count($values) <= 300, 422, 'Nothing to save.');

        $clean = [];
        foreach ($values as $key => $value) {
            $key = (string) $key;
            if (! preg_match('/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/', $key) || in_array($key, self::LOCKED, true)) {
                continue;
            }
            if (! is_scalar($value) && $value !== null) {
                continue;
            }
            $value = is_bool($value) ? ($value ? 'true' : 'false') : (string) $value;
            if (in_array($key, self::SECRET, true) && $value === '********') {
                continue;
            }
            if ($key === 'online-mode' && ! $this->settings->bool('properties_cracked')) {
                continue;
            }
            $clean[$key] = mb_substr($value, 0, $key === 'motd' ? 1000 : 4000);
        }

        return $this->attempt(function () use ($model, $clean): array {
            $files = new WingsFiles($model);
            $text = $files->read('/server.properties', 512_000);
            $files->write('/server.properties', Properties::update($text, $clean));

            return ['saved' => count($clean)];
        });
    }

    // --------------------------------------------------------------------- motd

    public function motd(Request $request, string $server): JsonResponse
    {
        [$model, $permissions] = $this->resolve($request, $server, 'motd');
        $this->require($permissions, 'file.read');

        return $this->attempt(function () use ($model, $permissions): array {
            $files = new WingsFiles($model);
            $text = $files->read('/server.properties', 512_000);
            $values = Properties::parse($text);
            $icon = '';
            if ($this->settings->bool('motd_icon')) {
                try {
                    $png = $files->read('/server-icon.png', 512_000);
                    if (str_starts_with($png, "\x89PNG")) {
                        $icon = 'data:image/png;base64,' . base64_encode($png);
                    }
                } catch (Throwable) {
                    $icon = '';
                }
            }

            return [
                'exists' => $text !== '',
                'motd' => $values['motd'] ?? 'A Minecraft Server',
                'max_players' => (int) ($values['max-players'] ?? 20),
                'icon' => $icon,
                'online' => $this->ping($model),
                'can' => [
                    'save' => $this->allows($permissions, 'file.update'),
                    'icon' => $this->settings->bool('motd_icon') && $this->allows($permissions, 'file.create'),
                    'hex' => $this->settings->bool('motd_hex'),
                    'restart' => $this->allows($permissions, 'control.restart'),
                ],
            ];
        });
    }

    public function saveMotd(Request $request, string $server): JsonResponse
    {
        [$model, $permissions] = $this->resolve($request, $server, 'motd');
        $this->require($permissions, 'file.update');
        $motd = $request->input('motd');
        abort_unless(is_string($motd), 422, 'The MOTD is missing.');
        $motd = mb_substr(str_replace("\r", '', $motd), 0, 1000);
        abort_if(substr_count($motd, "\n") > 1, 422, 'The MOTD can have at most two lines.');

        return $this->attempt(function () use ($model, $motd): array {
            $files = new WingsFiles($model);
            $text = $files->read('/server.properties', 512_000);
            abort_if($text === '', 422, 'server.properties does not exist yet. Start the server once first.');
            $files->write('/server.properties', Properties::update($text, ['motd' => $motd]));

            return ['saved' => true];
        });
    }

    public function uploadIcon(Request $request, string $server): JsonResponse
    {
        [$model, $permissions] = $this->resolve($request, $server, 'motd');
        $this->require($permissions, 'file.create');
        abort_unless($this->settings->bool('motd_icon'), 403, 'Icon upload is turned off.');
        $file = $request->file('icon');
        abort_unless($file !== null && $file->isValid() && $file->getSize() <= 5 * 1048576, 422, 'Upload a PNG, JPG or WebP image (max 5 MB).');
        abort_unless(function_exists('imagecreatefromstring'), 422, 'The PHP GD extension is required to resize the icon.');

        $raw = (string) file_get_contents($file->getRealPath());
        $info = @getimagesizefromstring($raw);
        abort_unless(is_array($info) && in_array($info[2], [IMAGETYPE_PNG, IMAGETYPE_JPEG, IMAGETYPE_WEBP, IMAGETYPE_GIF], true), 422, 'Upload a PNG, JPG or WebP image.');
        abort_if($info[0] * $info[1] > 40_000_000, 422, 'The image is too large.');

        $src = @imagecreatefromstring($raw);
        abort_unless($src !== false, 422, 'The image could not be read.');
        // Center crop to a square, then scale to 64x64.
        $w = imagesx($src);
        $h = imagesy($src);
        $side = min($w, $h);
        $dst = imagecreatetruecolor(64, 64);
        imagealphablending($dst, false);
        imagesavealpha($dst, true);
        imagefill($dst, 0, 0, imagecolorallocatealpha($dst, 0, 0, 0, 127));
        imagecopyresampled($dst, $src, 0, 0, intdiv($w - $side, 2), intdiv($h - $side, 2), 64, 64, $side, $side);
        ob_start();
        imagepng($dst, null, 9);
        $png = (string) ob_get_clean();
        imagedestroy($src);
        imagedestroy($dst);

        return $this->attempt(function () use ($model, $png): array {
            (new WingsFiles($model))->write('/server-icon.png', $png);

            return ['icon' => 'data:image/png;base64,' . base64_encode($png)];
        });
    }

    public function deleteIcon(Request $request, string $server): JsonResponse
    {
        [$model, $permissions] = $this->resolve($request, $server, 'motd');
        $this->require($permissions, 'file.delete');

        return $this->attempt(function () use ($model): array {
            (new WingsFiles($model))->delete('/', ['server-icon.png']);

            return ['icon' => ''];
        });
    }

    // ---------------------------------------------------------------------- map

    /** Map plugins/mods with a built-in web server: name => config files (first match wins). */
    private const array MAPS = [
        'BlueMap' => ['/plugins/BlueMap/webserver.conf', '/config/bluemap/webserver.conf', '/bluemap/webserver.conf'],
        'Dynmap' => ['/plugins/dynmap/configuration.txt', '/dynmap/configuration.txt', '/config/dynmap/configuration.txt'],
        'squaremap' => ['/plugins/squaremap/config.yml', '/config/squaremap/config.yml', '/squaremap/config.yml'],
        'Pl3xMap' => ['/plugins/Pl3xMap/config.yml', '/config/pl3xmap/config.yml', '/pl3xmap/config.yml'],
    ];

    private const array MAP_PORTS = ['BlueMap' => 8100, 'Dynmap' => 8123, 'squaremap' => 8080, 'Pl3xMap' => 8080];

    public function map(Request $request, string $server): JsonResponse
    {
        [$model, $permissions] = $this->resolve($request, $server, 'map');
        $this->require($permissions, 'file.read');

        return $this->attempt(function () use ($model, $permissions): array {
            $files = new WingsFiles($model);
            $found = null;
            foreach (self::MAPS as $name => $paths) {
                foreach ($paths as $path) {
                    try {
                        $text = $files->read($path, 256_000);
                    } catch (Throwable) {
                        $text = '';
                    }
                    if ($text !== '') {
                        $found = ['name' => $name, 'port' => $this->mapPort($name, $text), 'config' => $path];
                        break 2;
                    }
                }
            }

            $ports = [];
            try {
                foreach ($model->allocations ?? [] as $a) {
                    $ports[] = (int) $a->port;
                }
            } catch (Throwable) {
                $ports = [];
            }

            $custom = '';
            try {
                $custom = (string) (\Illuminate\Support\Facades\DB::table('nexora_server_maps')->where('server_id', $model->id)->value('url') ?? '');
            } catch (Throwable) {
                $custom = '';
            }

            $auto = $found !== null ? $this->mapUrl($model, $found['port']) : '';

            return [
                'plugin' => $found,
                'allocated' => $found !== null && in_array($found['port'], $ports, true),
                'ports' => $ports,
                'auto_url' => $auto,
                'custom_url' => $custom,
                'url' => $custom !== '' ? $custom : $auto,
                'can' => [
                    'custom' => $this->settings->bool('map_custom_url') && $this->allows($permissions, 'file.update'),
                ],
            ];
        });
    }

    public function saveMap(Request $request, string $server): JsonResponse
    {
        [$model, $permissions] = $this->resolve($request, $server, 'map');
        $this->require($permissions, 'file.update');
        abort_unless($this->settings->bool('map_custom_url'), 403, 'Custom map addresses are turned off.');
        $url = trim((string) $request->input('url', ''));
        if ($url !== '') {
            abort_unless(mb_strlen($url) <= 500 && filter_var($url, FILTER_VALIDATE_URL) && preg_match('#^https?://#i', $url), 422, 'Enter a full http:// or https:// address.');
        }

        $table = \Illuminate\Support\Facades\DB::table('nexora_server_maps');
        if ($url === '') {
            $table->where('server_id', $model->id)->delete();
        } else {
            $table->updateOrInsert(['server_id' => $model->id], ['url' => $url, 'updated_at' => now(), 'created_at' => now()]);
        }

        return new JsonResponse(['url' => $url]);
    }

    private function mapPort(string $name, string $text): int
    {
        $default = self::MAP_PORTS[$name];
        $text = str_replace("\r", '', $text);
        if ($name === 'Dynmap' && preg_match('/^\s*webserver-port\s*:\s*(\d{2,5})/m', $text, $m)) {
            return (int) $m[1];
        }
        if ($name === 'BlueMap' && preg_match('/^\s*port\s*[:=]\s*(\d{2,5})/m', $text, $m)) {
            return (int) $m[1];
        }
        if (in_array($name, ['squaremap', 'Pl3xMap'], true)) {
            $pos = stripos($text, 'internal-webserver');
            $part = $pos === false ? $text : substr($text, $pos, 600);
            if (preg_match('/^\s*port\s*:\s*(\d{2,5})/m', $part, $m)) {
                return (int) $m[1];
            }
        }

        return $default;
    }

    private function mapUrl(Server $server, int $port): string
    {
        $host = '';
        try {
            $allocation = $server->allocation;
            if ($this->settings->get('map_host', 'allocation') === 'allocation' && $allocation !== null) {
                $host = (string) ($allocation->ip_alias ?: $allocation->ip);
            }
            if ($host === '' || $host === '0.0.0.0' || $host === '::' || str_starts_with($host, '127.')) {
                $host = (string) ($server->node?->fqdn ?? '');
            }
        } catch (Throwable) {
            $host = '';
        }
        $template = trim($this->settings->get('map_url_template'));
        if ($template !== '') {
            return strtr($template, [
                '{host}' => $host,
                '{port}' => (string) $port,
                '{uuid}' => (string) $server->uuid,
                '{short}' => (string) $server->uuidShort,
            ]);
        }
        if ($host === '') {
            return '';
        }
        if (str_contains($host, ':') && ! str_starts_with($host, '[')) {
            $host = '[' . $host . ']';
        }

        return 'http://' . $host . ':' . $port . '/';
    }

    // ------------------------------------------------------------------ helpers

    /** @return array{0: Server, 1: list<string>} */
    private function resolve(Request $request, string $identifier, string $addon): array
    {
        /** @var User $user */
        $user = $request->user();
        /** @var Server|null $server */
        $server = Server::query()->where('uuidShort', $identifier)->orWhere('uuid', $identifier)->first();
        abort_if($server === null, 404, 'Server not found.');

        $owner = (int) $server->owner_id === (int) $user->id;
        $permissions = ($owner || $user->root_admin) ? ['*'] : DashboardController::permissionsFor((int) $user->id, (int) $server->id);
        abort_if($permissions === null, 404, 'Server not found.');

        $egg = (int) $server->egg_id;
        $enabled = match ($addon) {
            'players' => $this->settings->playersFor($egg),
            // The MOTD / icon endpoints serve the MOTD editor on the Server Properties page.
            'map' => $this->settings->mapFor($egg),
            default => $this->settings->propertiesFor($egg),
        };
        abort_unless($enabled, 404, 'This addon is not available for this server.');
        abort_if(in_array(\Pterodactyl\Nexora\ServerStatus::of($server), ['suspended', 'installing', 'install_failed', 'restoring_backup'], true), 409,
            'The server is ' . str_replace('_', ' ', \Pterodactyl\Nexora\ServerStatus::of($server)) . '.');

        return [$server, $permissions];
    }

    /** @param list<string> $permissions */
    private function allows(array $permissions, string $permission): bool
    {
        return in_array('*', $permissions, true) || in_array($permission, $permissions, true);
    }

    /** @param list<string> $permissions */
    private function require(array $permissions, string $permission): void
    {
        abort_unless($this->allows($permissions, $permission), 403, 'You do not have permission for this.');
    }

    /** @return list<array<string, mixed>> */
    private function jsonFile(WingsFiles $files, string $path): array
    {
        try {
            $data = json_decode($files->read($path, 2 * 1024 * 1024), true);
        } catch (Throwable) {
            return [];
        }

        return is_array($data) ? array_values(array_filter($data, 'is_array')) : [];
    }

    /** @param array<string, string> $props */
    private function levelName(array $props): string
    {
        $level = trim($props['level-name'] ?? 'world');

        return $level !== '' && ! str_contains($level, '..') && preg_match('#^[A-Za-z0-9 _./-]+$#', $level) ? trim($level, '/') : 'world';
    }

    /** @return array<string, mixed>|null */
    private function ping(Server $server): ?array
    {
        try {
            $allocation = $server->allocation;
            if ($allocation === null) {
                return null;
            }
            $host = (string) ($allocation->ip_alias ?: $allocation->ip);
            if ($host === '' || $host === '0.0.0.0' || $host === '::' || str_starts_with($host, '127.')) {
                $host = (string) ($server->node?->fqdn ?? '');
            }
            if ($host === '') {
                return null;
            }

            return MinecraftPing::query($host, (int) $allocation->port);
        } catch (Throwable) {
            return null;
        }
    }

    /** @param array<string, mixed> $item */
    private function item(array $item): ?array
    {
        $id = (string) ($item['id'] ?? '');
        if ($id === '' || $id === 'minecraft:air') {
            return null;
        }
        $count = (int) ($item['count'] ?? $item['Count'] ?? 1);
        $components = is_array($item['components'] ?? null) ? $item['components'] : [];
        $tag = is_array($item['tag'] ?? null) ? $item['tag'] : [];

        $enchants = [];
        $levels = $components['minecraft:enchantments']['levels'] ?? $components['minecraft:enchantments'] ?? null;
        if (is_array($levels)) {
            foreach ($levels as $k => $v) {
                if (is_string($k) && is_int($v)) {
                    $enchants[] = ['id' => $k, 'level' => $v];
                }
            }
        }
        foreach (['Enchantments', 'StoredEnchantments'] as $k) {
            foreach (is_array($tag[$k] ?? null) ? $tag[$k] : [] as $e) {
                if (is_array($e) && isset($e['id'])) {
                    $enchants[] = ['id' => (string) $e['id'], 'level' => (int) ($e['lvl'] ?? 1)];
                }
            }
        }

        $name = '';
        $custom = $components['minecraft:custom_name'] ?? ($tag['display']['Name'] ?? null);
        if (is_string($custom)) {
            $decoded = json_decode($custom, true);
            $name = is_array($decoded) ? (string) ($decoded['text'] ?? '') : (is_string($decoded) ? $decoded : $custom);
        } elseif (is_array($custom)) {
            $name = (string) ($custom['text'] ?? '');
        }

        return [
            'id' => $id,
            'count' => max(1, $count),
            'name' => mb_substr($name, 0, 80),
            'enchantments' => array_slice($enchants, 0, 20),
            'damage' => (int) ($components['minecraft:damage'] ?? $tag['Damage'] ?? 0),
        ];
    }

    private function attempt(callable $fn): JsonResponse
    {
        try {
            return new JsonResponse($fn());
        } catch (\Symfony\Component\HttpKernel\Exception\HttpExceptionInterface $e) {
            throw $e;
        } catch (RuntimeException $e) {
            return new JsonResponse(['message' => $e->getMessage()], 422);
        } catch (Throwable $e) {
            report($e);

            return new JsonResponse(['message' => 'Something went wrong: ' . mb_substr($e->getMessage(), 0, 200)], 500);
        }
    }
}
