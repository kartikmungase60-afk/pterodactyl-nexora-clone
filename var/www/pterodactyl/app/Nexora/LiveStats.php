<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. See LICENSE.txt.
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Pterodactyl\Models\Node;
use Pterodactyl\Models\Server;
use Throwable;

/**
 * 1.8.30: live state and usage of many servers with ONE request per node.
 *
 * Wings answers GET /api/servers with every server of the node and its utilization. The answer is kept for a few
 * seconds, so the dashboard (all cards of all users), the Discord bot and the status boards share it. Before, every
 * server card asked the panel for its own usage every 30 seconds (one request to the panel and one to Wings per card).
 *
 * A node that does not answer is remembered as "down" for 30 seconds, so a dead node does not slow every page down.
 */
final class LiveStats
{
    /** Seconds one node answer is reused. */
    private const int TTL = 8;

    /**
     * @param  iterable<Server>  $servers
     * @return array<string, array{state: string, cpu: float, memory: int, disk: int, rx: int, tx: int, uptime: int}> uuid => usage
     */
    public static function many(iterable $servers): array
    {
        $byNode = [];
        foreach ($servers as $server) {
            if (! $server instanceof Server) {
                continue;
            }
            $byNode[(int) $server->node_id][] = $server;
        }

        $out = [];
        foreach ($byNode as $list) {
            $node = $list[0]->node;
            if (! $node instanceof Node) {
                continue;
            }
            $all = self::node($node);
            if ($all === null) {
                continue;
            }
            foreach ($list as $server) {
                if (isset($all[$server->uuid])) {
                    $out[$server->uuid] = $all[$server->uuid];
                }
            }
        }

        return $out;
    }

    /** One server: from the node list, else asked directly. */
    public static function one(Server $server): ?array
    {
        $many = self::many([$server]);
        if (isset($many[$server->uuid])) {
            return $many[$server->uuid];
        }
        try {
            return (new WingsFiles($server))->details();
        } catch (Throwable) {
            return null;
        }
    }

    /**
     * Every server of a node, uuid => usage. null when the node does not answer.
     *
     * @return array<string, array{state: string, cpu: float, memory: int, disk: int, rx: int, tx: int, uptime: int}>|null
     */
    public static function node(Node $node): ?array
    {
        $key = 'nexora:live:node:' . $node->id;
        try {
            $cached = Cache::get($key);
        } catch (Throwable) {
            $cached = null;
        }
        if ($cached === 'down') {
            return null;
        }
        if (is_array($cached)) {
            return $cached;
        }

        try {
            $base = method_exists($node, 'getConnectionAddress')
                ? $node->getConnectionAddress()
                : sprintf('%s://%s:%s', $node->scheme ?? 'https', $node->fqdn, $node->daemonListen ?? $node->daemon_listen ?? 8080);
            $token = method_exists($node, 'getDecryptedKey') ? $node->getDecryptedKey() : decrypt($node->daemon_token);
            $json = Http::baseUrl(rtrim((string) $base, '/'))->withToken((string) $token)->acceptJson()
                ->timeout(6)->connectTimeout(3)
                ->withOptions(['verify' => app()->environment('production')])
                ->get('/api/servers')->throw()->json();
        } catch (Throwable) {
            self::remember($key, 'down', 30);

            return null;
        }

        $out = [];
        foreach (is_array($json) ? $json : [] as $item) {
            if (! is_array($item)) {
                continue;
            }
            $uuid = (string) ($item['configuration']['uuid'] ?? $item['uuid'] ?? '');
            if ($uuid !== '') {
                $out[$uuid] = self::fromWings($item);
            }
        }
        self::remember($key, $out, self::TTL);

        return $out;
    }

    /**
     * One server of a Wings answer.
     *
     * @param  array<string, mixed>  $item
     * @return array{state: string, cpu: float, memory: int, disk: int, rx: int, tx: int, uptime: int}
     */
    public static function fromWings(array $item): array
    {
        $u = is_array($item['utilization'] ?? null) ? $item['utilization'] : [];
        $net = is_array($u['network'] ?? null) ? $u['network'] : [];

        return [
            'state' => (string) ($item['state'] ?? $u['state'] ?? 'offline'),
            'cpu' => round((float) ($u['cpu_absolute'] ?? 0), 2),
            'memory' => (int) ($u['memory_bytes'] ?? 0),
            'disk' => (int) ($u['disk_bytes'] ?? 0),
            'rx' => (int) ($net['rx_bytes'] ?? $u['network_rx_bytes'] ?? 0),
            'tx' => (int) ($net['tx_bytes'] ?? $u['network_tx_bytes'] ?? 0),
            'uptime' => (int) ($u['uptime'] ?? 0),
        ];
    }

    private static function remember(string $key, mixed $value, int $seconds): void
    {
        try {
            Cache::put($key, $value, $seconds);
        } catch (Throwable) {
            // no cache: asked again next time
        }
    }
}
