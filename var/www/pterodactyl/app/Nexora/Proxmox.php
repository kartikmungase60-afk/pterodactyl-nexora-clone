<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:1f4b09aa2c
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use Throwable;

/**
 * Proxmox VE API client (Theme Editor -> Addons -> Proxmox VPS & Dedicated).
 *
 * Authenticates with an API token (Datacenter -> Permissions -> API Tokens), sent as
 *   Authorization: PVEAPIToken=USER@REALM!TOKENID=SECRET
 * The token never leaves the panel: users only talk to the Nexora endpoints, which check ownership first.
 *
 * Every call throws ProxmoxException with a readable message when Proxmox is not reachable or answers
 * with an error, so controllers can show it as it is.
 */
final class Proxmox
{
    /** @var array<string, string> */
    private array $override = [];

    public function __construct(private NexoraSettings $settings) {}

    public static function make(): self
    {
        return new self(app(NexoraSettings::class));
    }

    /** Copy that uses the given (unsaved) values: the Theme Editor's "Test connection" button. */
    public function with(array $values): self
    {
        $copy = clone $this;
        foreach ($values as $k => $v) {
            if (is_string($v) && $v !== '' && $v !== NexoraSettings::MASK) {
                $copy->override[(string) $k] = $v;
            }
        }

        return $copy;
    }

    private function setting(string $key, string $default = ''): string
    {
        return $this->override[$key] ?? $this->settings->get($key, $default);
    }

    public function enabled(): bool
    {
        return $this->settings->bool('proxmox_enabled');
    }

    public function configured(): bool
    {
        return $this->base() !== '' && $this->setting('proxmox_token_id') !== '' && $this->setting('proxmox_token_client_secret') !== '';
    }

    /** https://host:8006 (no trailing slash, no /api2/json). */
    public function base(): string
    {
        $url = trim($this->setting('proxmox_url'));
        if ($url === '') {
            return '';
        }
        if (! preg_match('#^https?://#i', $url)) {
            $url = 'https://' . $url;
        }
        $url = (string) preg_replace('#/api2/json/?$#', '', rtrim($url, '/'));
        // Proxmox always listens on 8006 unless it is behind a proxy: add it when no port was given
        // and the address is a bare IP (a domain may well be a reverse proxy on 443).
        $host = (string) parse_url($url, PHP_URL_HOST);
        if (parse_url($url, PHP_URL_PORT) === null && filter_var($host, FILTER_VALIDATE_IP)) {
            $url .= ':8006';
        }

        return $url;
    }

    /** Address of the Proxmox web interface, for administrators only. */
    public function webUrl(): string
    {
        return $this->base();
    }

    private function client(): PendingRequest
    {
        if (! $this->configured()) {
            throw new ProxmoxException('Proxmox is not set up yet: enter the address and API token in Theme Editor -> Addons -> Proxmox.');
        }
        $token = trim($this->setting('proxmox_token_id')) . '=' . trim($this->setting('proxmox_token_client_secret'));
        $request = Http::baseUrl($this->base() . '/api2/json')
            ->timeout(25)
            ->connectTimeout(8)
            ->acceptJson()
            ->withHeaders(['Authorization' => 'PVEAPIToken=' . $token, 'User-Agent' => 'Nexora-Panel-Proxmox/1.0']);
        if ($this->setting('proxmox_verify_tls', '1') !== '1') {
            $request = $request->withoutVerifying();
        }

        return $request;
    }

    /** @return mixed the "data" member of the answer */
    public function call(string $method, string $path, array $params = []): mixed
    {
        $path = '/' . ltrim($path, '/');
        try {
            $client = $this->client();
            /** @var Response $res */
            $res = match ($method) {
                'GET' => $client->get($path, $params),
                'DELETE' => $client->delete($path . ($params ? '?' . http_build_query($params) : '')),
                'PUT' => $client->asForm()->put($path, $params),
                default => $client->asForm()->post($path, $params),
            };
        } catch (ProxmoxException $e) {
            throw $e;
        } catch (Throwable $e) {
            throw new ProxmoxException('Proxmox is not reachable: ' . $this->short($e->getMessage()));
        }

        if ($res->status() === 401) {
            throw new ProxmoxException('Proxmox refused the API token (401). Check the token ID and secret.');
        }
        if ($res->status() === 403) {
            throw new ProxmoxException('The API token has no permission for this (403). Give the token (or uncheck "Privilege Separation") the needed roles, e.g. PVEVMAdmin + PVEDatastoreUser + PVEAuditor on /.');
        }
        if ($res->failed()) {
            $json = $res->json();
            $detail = '';
            if (is_array($json)) {
                $detail = is_array($json['errors'] ?? null) ? implode(' ', array_map(static fn ($v, $k) => "$k: $v", $json['errors'], array_keys($json['errors']))) : (string) ($json['message'] ?? '');
            }
            $reason = trim($detail !== '' ? $detail : (string) $res->reason());

            throw new ProxmoxException('Proxmox: ' . $this->short($reason !== '' ? $reason : 'error ' . $res->status()));
        }

        $json = $res->json();

        return is_array($json) ? ($json['data'] ?? null) : null;
    }

    public function get(string $path, array $params = []): mixed
    {
        return $this->call('GET', $path, $params);
    }

    public function post(string $path, array $params = []): mixed
    {
        return $this->call('POST', $path, $params);
    }

    public function put(string $path, array $params = []): mixed
    {
        return $this->call('PUT', $path, $params);
    }

    public function delete(string $path, array $params = []): mixed
    {
        return $this->call('DELETE', $path, $params);
    }

    private function short(string $text): string
    {
        $text = trim((string) preg_replace('/\s+/', ' ', strip_tags($text)));

        return mb_strlen($text) > 220 ? mb_substr($text, 0, 217) . '...' : $text;
    }

    /* ------------------------------------------------------------ inventory */

    /** @return list<array<string, mixed>> */
    public function nodes(): array
    {
        $out = [];
        foreach ((array) $this->get('/nodes') as $n) {
            if (! is_array($n) || ! isset($n['node'])) {
                continue;
            }
            $out[] = [
                'node' => (string) $n['node'],
                'online' => ($n['status'] ?? '') === 'online',
                'cpu' => round((float) ($n['cpu'] ?? 0) * 100, 1),
                'cores' => (int) ($n['maxcpu'] ?? 0),
                'memory' => (int) ($n['mem'] ?? 0),
                'memoryMax' => (int) ($n['maxmem'] ?? 0),
                'disk' => (int) ($n['disk'] ?? 0),
                'diskMax' => (int) ($n['maxdisk'] ?? 0),
                'uptime' => (int) ($n['uptime'] ?? 0),
            ];
        }
        usort($out, static fn ($a, $b) => strcmp($a['node'], $b['node']));

        return $out;
    }

    /** Storages, bridges, templates and existing guests of one node. */
    public function nodeDetails(string $node): array
    {
        $node = self::safeNode($node);
        $storages = [];
        foreach ((array) $this->get("/nodes/$node/storage", ['enabled' => 1]) as $s) {
            if (! is_array($s)) {
                continue;
            }
            $content = explode(',', (string) ($s['content'] ?? ''));
            if (! array_intersect($content, ['images', 'rootdir'])) {
                continue;
            }
            $storages[] = [
                'id' => (string) $s['storage'],
                'type' => (string) ($s['type'] ?? ''),
                'used' => (int) ($s['used'] ?? 0),
                'total' => (int) ($s['total'] ?? 0),
                'vm' => in_array('images', $content, true),
                'ct' => in_array('rootdir', $content, true),
            ];
        }

        $bridges = [];
        try {
            foreach ((array) $this->get("/nodes/$node/network", ['type' => 'any_bridge']) as $b) {
                if (is_array($b) && isset($b['iface'])) {
                    $bridges[] = ['id' => (string) $b['iface'], 'cidr' => (string) ($b['cidr'] ?? ''), 'comment' => (string) ($b['comments'] ?? '')];
                }
            }
        } catch (ProxmoxException) {
            // Sys.Audit is missing on the token: the bridge can still be typed by hand.
        }
        usort($bridges, static fn ($a, $b) => strnatcmp($a['id'], $b['id']));

        $templates = [];
        $guests = [];
        foreach (['qemu', 'lxc'] as $virt) {
            try {
                $list = (array) $this->get("/nodes/$node/$virt");
            } catch (ProxmoxException $e) {
                if ($virt === 'qemu') {
                    throw $e;
                }
                $list = [];
            }
            foreach ($list as $vm) {
                if (! is_array($vm) || ! isset($vm['vmid'])) {
                    continue;
                }
                $row = [
                    'vmid' => (int) $vm['vmid'],
                    'name' => (string) ($vm['name'] ?? ''),
                    'virt' => $virt,
                    'status' => (string) ($vm['status'] ?? ''),
                    'cores' => (int) ($vm['cpus'] ?? $vm['maxcpu'] ?? 0),
                    'memory' => (int) ($vm['maxmem'] ?? 0),
                    'disk' => (int) ($vm['maxdisk'] ?? 0),
                    'os' => ProxmoxOs::guess((string) ($vm['name'] ?? '')),
                ];
                if (! empty($vm['template'])) {
                    if ($virt === 'qemu') {
                        $templates[] = $row;
                    }
                } else {
                    $guests[] = $row;
                }
            }
        }
        usort($templates, static fn ($a, $b) => strnatcasecmp($a['name'], $b['name']));
        usort($guests, static fn ($a, $b) => $a['vmid'] <=> $b['vmid']);

        return ['storages' => $storages, 'bridges' => $bridges, 'templates' => $templates, 'guests' => $guests];
    }

    public function nextId(): int
    {
        return (int) $this->get('/cluster/nextid');
    }

    /** Connection test with a readable result for the Theme Editor. */
    public function test(): array
    {
        try {
            $version = (array) $this->get('/version');
            $nodes = $this->nodes();
        } catch (ProxmoxException $e) {
            return ['ok' => false, 'message' => $e->getMessage()];
        }
        $online = array_values(array_filter($nodes, static fn ($n) => $n['online']));
        $names = implode(', ', array_map(static fn ($n) => $n['node'], $nodes));

        return [
            'ok' => true,
            'message' => sprintf('Connected to Proxmox VE %s. %d node(s)%s, %d online.', (string) ($version['version'] ?? '?'), count($nodes), $names !== '' ? " ($names)" : '', count($online)),
        ];
    }

    /* ------------------------------------------------------------ guests */

    public static function safeNode(string $node): string
    {
        if (! preg_match('/^[A-Za-z0-9][A-Za-z0-9.-]{0,62}$/', $node)) {
            throw new ProxmoxException('Invalid node name.');
        }

        return $node;
    }

    /** /nodes/{node}/{qemu|lxc}/{vmid} */
    public static function guestPath(string $node, string $virt, int $vmid): string
    {
        $virt = $virt === 'lxc' ? 'lxc' : 'qemu';

        return '/nodes/' . self::safeNode($node) . "/$virt/" . max(1, $vmid);
    }

    /** Status of a task (UPID): ['running' => bool, 'ok' => bool, 'exit' => string]. */
    public function task(string $node, string $upid): array
    {
        $s = (array) $this->get('/nodes/' . self::safeNode($node) . '/tasks/' . rawurlencode($upid) . '/status');
        $running = ($s['status'] ?? '') === 'running';
        $exit = (string) ($s['exitstatus'] ?? '');

        return ['running' => $running, 'ok' => ! $running && $exit === 'OK', 'exit' => $exit];
    }

    /** Last lines of a task log, for a failed provisioning. */
    public function taskLog(string $node, string $upid, int $lines = 6): string
    {
        try {
            $log = (array) $this->get('/nodes/' . self::safeNode($node) . '/tasks/' . rawurlencode($upid) . '/log', ['limit' => 500]);
        } catch (ProxmoxException) {
            return '';
        }
        $text = array_map(static fn ($l) => is_array($l) ? (string) ($l['t'] ?? '') : '', $log);
        $text = array_values(array_filter($text, static fn ($t) => trim($t) !== ''));

        return implode("\n", array_slice($text, -$lines));
    }
}
