<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:79ca46038a
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Http\Client\PendingRequest;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Psr\Http\Message\RequestInterface;
use Psr\Http\Message\ResponseInterface;
use Psr\Http\Message\UriInterface;
use RuntimeException;
use Throwable;

/**
 * Minecraft plugin repositories: Modrinth, Hangar (PaperMC) and SpigotMC (through Spiget).
 * Everything is normalised to one shape, so the Plugins page does not care where a
 * plugin comes from. Downloads are only allowed from the repositories' own hosts.
 */
final class PluginSources
{
    public const array SOURCES = ['modrinth', 'hangar', 'spigot'];

    private const array LOADERS = ['paper', 'spigot', 'bukkit', 'purpur', 'folia'];

    public const array MOD_LOADERS = ['fabric', 'forge', 'neoforge', 'quilt'];

    /** Hosts a plugin jar may be downloaded from (redirects included). */
    private const array DOWNLOAD_HOSTS = [
        'cdn.modrinth.com',
        'staging-cdn.modrinth.com',
        'hangarcdn.papermc.io',
        'hangar.papermc.io',
        'api.spiget.org',
        'cdn.spiget.org',
    ];

    private const int PAGE_SIZE = 20;

    // ------------------------------------------------------------------ search

    /**
     * @return array{items: list<array<string, mixed>>, total: int, page: int, pages: int}
     */
    public function search(string $source, string $query, string $version, string $sort, int $page, string $kind = 'plugins', string $loader = ''): array
    {
        $page = max(1, min($page, 50));
        $kind = $kind === 'mods' ? 'mods' : 'plugins';
        if ($kind === 'mods' && $source !== 'modrinth') {
            throw new RuntimeException('Mods can only be installed from Modrinth.');
        }
        $key = 'nexora:' . $kind . ':search:' . md5(json_encode([$source, $query, $version, $sort, $page, $loader]));

        return Cache::remember($key, now()->addMinutes(10), fn (): array => match ($source) {
            'modrinth' => $this->searchModrinth($query, $version, $sort, $page, $kind, $loader),
            'hangar' => $this->searchHangar($query, $version, $sort, $page),
            'spigot' => $this->searchSpigot($query, $sort, $page),
            default => throw new RuntimeException('Unknown plugin source.'),
        });
    }

    /** @return list<string> */
    private function loadersFor(string $kind, string $loader): array
    {
        if ($kind !== 'mods') {
            return self::LOADERS;
        }

        return in_array($loader, self::MOD_LOADERS, true) ? [$loader] : self::MOD_LOADERS;
    }

    private function searchModrinth(string $query, string $version, string $sort, int $page, string $kind = 'plugins', string $loader = ''): array
    {
        $type = $kind === 'mods' ? 'mod' : 'plugin';
        $facets = [['project_type:' . $type], array_map(fn (string $l): string => 'categories:' . $l, $this->loadersFor($kind, $loader))];
        if ($kind === 'mods') {
            // Server-side mods only: skip client-only cosmetics.
            $facets[] = ['server_side:required', 'server_side:optional'];
        }
        if ($version !== '') {
            $facets[] = ['versions:' . $version];
        }

        $data = $this->json($this->modrinthClient()->get($this->modrinthApi() . '/search', [
            'query' => $query,
            'facets' => json_encode($facets),
            'index' => $sort === 'downloads' || $query === '' ? 'downloads' : ($sort === 'updated' ? 'updated' : 'relevance'),
            'limit' => self::PAGE_SIZE,
            'offset' => ($page - 1) * self::PAGE_SIZE,
        ]));

        $items = [];
        foreach ($data['hits'] ?? [] as $hit) {
            $items[] = $this->item('modrinth', (string) ($hit['project_id'] ?? ''), [
                'slug' => (string) ($hit['slug'] ?? ''),
                'name' => (string) ($hit['title'] ?? ''),
                'description' => (string) ($hit['description'] ?? ''),
                'author' => (string) ($hit['author'] ?? ''),
                'downloads' => (int) ($hit['downloads'] ?? 0),
                'icon' => (string) ($hit['icon_url'] ?? ''),
                'url' => 'https://modrinth.com/' . $type . '/' . ($hit['slug'] ?? $hit['project_id'] ?? ''),
                'loaders' => array_values(array_intersect((array) ($hit['categories'] ?? []), $kind === 'mods' ? self::MOD_LOADERS : self::LOADERS)),
                'updated' => (string) ($hit['date_modified'] ?? ''),
                'versions' => $this->lastVersions($hit['versions'] ?? []),
            ]);
        }

        return $this->page($items, (int) ($data['total_hits'] ?? count($items)), $page);
    }

    private function searchHangar(string $query, string $version, string $sort, int $page): array
    {
        $params = [
            'limit' => self::PAGE_SIZE,
            'offset' => ($page - 1) * self::PAGE_SIZE,
            'platform' => 'PAPER',
        ];
        if ($query !== '') {
            $params['query'] = $query;
            $params['q'] = $query;
        }
        if ($query === '' || $sort === 'downloads') {
            $params['sort'] = '-downloads';
        } elseif ($sort === 'updated') {
            $params['sort'] = '-updated';
        }
        if ($version !== '') {
            $params['version'] = $version;
        }

        $data = $this->json($this->client()->get('https://hangar.papermc.io/api/v1/projects', $params));

        $items = [];
        foreach ($data['result'] ?? [] as $p) {
            $owner = (string) ($p['namespace']['owner'] ?? '');
            $slug = (string) ($p['namespace']['slug'] ?? $p['name'] ?? '');
            $items[] = $this->item('hangar', $slug, [
                'slug' => $slug,
                'name' => (string) ($p['name'] ?? $slug),
                'description' => (string) ($p['description'] ?? ''),
                'author' => $owner,
                'downloads' => (int) ($p['stats']['downloads'] ?? 0),
                'icon' => (string) ($p['avatarUrl'] ?? ''),
                'url' => 'https://hangar.papermc.io/' . rawurlencode($owner) . '/' . rawurlencode($slug),
                'updated' => (string) ($p['lastUpdated'] ?? ''),
                'versions' => [],
            ]);
        }

        return $this->page($items, (int) ($data['pagination']['count'] ?? count($items)), $page);
    }

    private function searchSpigot(string $query, string $sort, int $page): array
    {
        $fields = 'id,name,tag,file,external,premium,downloads,icon,author,testedVersions,updateDate';
        $params = ['size' => self::PAGE_SIZE, 'page' => $page, 'fields' => $fields];
        if ($query === '' || $sort === 'downloads') {
            $params['sort'] = '-downloads';
        } elseif ($sort === 'updated') {
            $params['sort'] = '-updateDate';
        }

        $url = $query === ''
            ? 'https://api.spiget.org/v2/resources'
            : 'https://api.spiget.org/v2/search/resources/' . rawurlencode($query);
        if ($query !== '') {
            $params['field'] = 'name';
        }

        $response = $this->client()->get($url, $params);
        if ($response->status() === 404) {
            return $this->page([], 0, $page);
        }
        $data = $this->json($response);

        $items = [];
        foreach (is_array($data) ? $data : [] as $r) {
            $external = (bool) ($r['external'] ?? false);
            $premium = (bool) ($r['premium'] ?? false);
            $type = (string) ($r['file']['type'] ?? '');
            $icon = (string) ($r['icon']['url'] ?? '');
            $items[] = $this->item('spigot', (string) ($r['id'] ?? ''), [
                'slug' => (string) ($r['id'] ?? ''),
                'name' => (string) ($r['name'] ?? ''),
                'description' => (string) ($r['tag'] ?? ''),
                'author' => '',
                'downloads' => (int) ($r['downloads'] ?? 0),
                'icon' => $icon !== '' ? 'https://www.spigotmc.org/' . ltrim($icon, '/') : '',
                'url' => 'https://www.spigotmc.org/resources/' . ($r['id'] ?? ''),
                'updated' => isset($r['updateDate']) ? gmdate('c', (int) $r['updateDate']) : '',
                'versions' => $this->lastVersions($r['testedVersions'] ?? []),
                'installable' => ! $external && ! $premium && ($type === '' || $type === '.jar'),
                'reason' => $premium ? 'Premium plugin' : ($external || ($type !== '' && $type !== '.jar') ? 'Download on SpigotMC' : ''),
            ]);
        }

        // Spiget does not return a total; assume more pages while a page is full.
        $total = ($page - 1) * self::PAGE_SIZE + count($items) + (count($items) === self::PAGE_SIZE ? 1 : 0);

        return $this->page($items, $total, $page);
    }

    // ---------------------------------------------------------------- versions

    /**
     * Versions of one project, newest first, already filtered to the server's game version
     * when one is given.
     *
     * @return list<array{id: string, name: string, date: string, game_versions: list<string>, channel: string, file: string, size: int, url: string, external: string}>
     */
    public function versions(string $source, string $project, string $version, string $kind = 'plugins', string $loader = ''): array
    {
        $kind = $kind === 'mods' ? 'mods' : 'plugins';
        if ($kind === 'mods' && $source !== 'modrinth') {
            throw new RuntimeException('Mods can only be installed from Modrinth.');
        }
        $key = 'nexora:' . $kind . ':versions:' . md5(json_encode([$source, $project, $version, $loader]));

        return Cache::remember($key, now()->addMinutes(5), fn (): array => match ($source) {
            'modrinth' => $this->modrinthVersions($project, $version, $kind, $loader),
            'hangar' => $this->hangarVersions($project, $version),
            'spigot' => $this->spigotVersions($project),
            default => throw new RuntimeException('Unknown plugin source.'),
        });
    }

    private function modrinthVersions(string $project, string $version, string $kind = 'plugins', string $loader = ''): array
    {
        $params = ['loaders' => json_encode($this->loadersFor($kind, $loader))];
        if ($version !== '') {
            $params['game_versions'] = json_encode([$version]);
        }
        $data = $this->json($this->modrinthClient()->get($this->modrinthApi() . '/project/' . rawurlencode($project) . '/version', $params));

        $out = [];
        foreach (is_array($data) ? $data : [] as $v) {
            $files = $v['files'] ?? [];
            $file = null;
            foreach ($files as $f) {
                if (($f['primary'] ?? false) && str_ends_with(strtolower((string) ($f['filename'] ?? '')), '.jar')) {
                    $file = $f;
                    break;
                }
            }
            foreach ($file === null ? $files : [] as $f) {
                if (str_ends_with(strtolower((string) ($f['filename'] ?? '')), '.jar')) {
                    $file = $f;
                    break;
                }
            }
            if ($file === null) {
                continue;
            }
            $out[] = [
                'id' => (string) ($v['id'] ?? ''),
                'name' => (string) ($v['version_number'] ?? $v['name'] ?? ''),
                'date' => (string) ($v['date_published'] ?? ''),
                'game_versions' => $this->lastVersions($v['game_versions'] ?? [], 6),
                'channel' => (string) ($v['version_type'] ?? 'release'),
                'file' => (string) ($file['filename'] ?? ''),
                'size' => (int) ($file['size'] ?? 0),
                'url' => (string) ($file['url'] ?? ''),
                'external' => '',
            ];
            if (count($out) >= 30) {
                break;
            }
        }

        return $out;
    }

    private function hangarVersions(string $project, string $version): array
    {
        $params = ['limit' => 25, 'offset' => 0, 'platform' => 'PAPER'];
        if ($version !== '') {
            $params['platformVersion'] = $version;
        }

        $response = $this->client()->get('https://hangar.papermc.io/api/v1/projects/' . rawurlencode($project) . '/versions', $params);
        $data = $this->json($response);

        $out = [];
        foreach ($data['result'] ?? [] as $v) {
            $download = $v['downloads']['PAPER'] ?? null;
            if (! is_array($download)) {
                continue;
            }
            $name = (string) ($v['name'] ?? '');
            $out[] = [
                'id' => $name,
                'name' => $name,
                'date' => (string) ($v['createdAt'] ?? ''),
                'game_versions' => $this->lastVersions($v['platformDependencies']['PAPER'] ?? [], 6),
                'channel' => strtolower((string) ($v['channel']['name'] ?? 'release')),
                'file' => (string) ($download['fileInfo']['name'] ?? ''),
                'size' => (int) ($download['fileInfo']['sizeBytes'] ?? 0),
                'url' => (string) ($download['downloadUrl'] ?? ''),
                'external' => (string) ($download['externalUrl'] ?? ''),
            ];
        }

        return $out;
    }

    private function spigotVersions(string $project): array
    {
        if (! ctype_digit($project)) {
            throw new RuntimeException('Unknown SpigotMC resource.');
        }
        $r = $this->json($this->client()->get('https://api.spiget.org/v2/resources/' . $project, [
            'fields' => 'id,name,file,external,premium,version,updateDate,testedVersions',
        ]));
        $latest = [];
        try {
            $latest = $this->json($this->client()->get('https://api.spiget.org/v2/resources/' . $project . '/versions/latest'));
        } catch (Throwable) {
            // Version name is cosmetic.
        }

        $external = (bool) ($r['external'] ?? false) || (bool) ($r['premium'] ?? false)
            || (($r['file']['type'] ?? '.jar') !== '.jar' && ($r['file']['type'] ?? '') !== '');

        return [[
            'id' => 'latest',
            'name' => (string) ($latest['name'] ?? 'Latest'),
            'date' => isset($r['updateDate']) ? gmdate('c', (int) $r['updateDate']) : '',
            'game_versions' => $this->lastVersions($r['testedVersions'] ?? [], 6),
            'channel' => 'release',
            'file' => $this->slug((string) ($r['name'] ?? 'plugin')) . '.jar',
            'size' => 0,
            'url' => $external ? '' : 'https://api.spiget.org/v2/resources/' . $project . '/download',
            'external' => $external ? 'https://www.spigotmc.org/resources/' . $project : '',
        ]];
    }

    // ---------------------------------------------------------------- download

    /** Downloads a jar from an allowed host and returns its bytes. */
    public function download(string $url, int $maxBytes): string
    {
        $this->assertAllowed($url);

        $response = $this->client()
            ->accept('*/*')
            ->timeout(120)
            ->withOptions([
                'allow_redirects' => [
                    'max' => 5,
                    'protocols' => ['https'],
                    'on_redirect' => function (RequestInterface $request, ResponseInterface $response, UriInterface $uri): void {
                        $this->assertAllowed((string) $uri);
                    },
                ],
                'on_headers' => function (ResponseInterface $response) use ($maxBytes): void {
                    $length = (int) $response->getHeaderLine('Content-Length');
                    if ($length > $maxBytes) {
                        throw new RuntimeException('The plugin is larger than the allowed ' . intdiv($maxBytes, 1048576) . ' MB.');
                    }
                },
            ])
            ->get($url);

        if (! $response->successful()) {
            throw new RuntimeException('The download failed (HTTP ' . $response->status() . ').');
        }

        $body = $response->body();
        if (strlen($body) > $maxBytes) {
            throw new RuntimeException('The plugin is larger than the allowed ' . intdiv($maxBytes, 1048576) . ' MB.');
        }
        // A jar is a zip file.
        if (strlen($body) < 4 || ! str_starts_with($body, "PK\x03\x04")) {
            throw new RuntimeException('The download is not a plugin jar (the site may need a manual download).');
        }

        return $body;
    }

    private function assertAllowed(string $url): void
    {
        $parts = parse_url($url);
        $host = strtolower((string) ($parts['host'] ?? ''));
        if (($parts['scheme'] ?? '') !== 'https' || ! in_array($host, self::DOWNLOAD_HOSTS, true)) {
            throw new RuntimeException('This plugin is hosted on another site (' . ($host ?: 'unknown') . ') and must be downloaded manually.');
        }
    }

    // ----------------------------------------------------------------- helpers

    public function slug(string $name): string
    {
        $slug = trim((string) preg_replace('/[^A-Za-z0-9._+-]+/', '-', $name), '-.');

        return $slug === '' ? 'plugin' : mb_substr($slug, 0, 80);
    }

    /** @param  array<string, mixed>  $data */
    private function item(string $source, string $id, array $data): array
    {
        return array_merge([
            'source' => $source,
            'id' => $id,
            'installable' => true,
            'reason' => '',
        ], $data);
    }

    /** @return array{items: list<array<string, mixed>>, total: int, page: int, pages: int} */
    private function page(array $items, int $total, int $page): array
    {
        return [
            'items' => array_values(array_filter($items, fn (array $i): bool => $i['id'] !== '')),
            'total' => $total,
            'page' => $page,
            'pages' => max(1, (int) ceil($total / self::PAGE_SIZE)),
        ];
    }

    /**
     * The newest few release versions ("1.21.1", "1.20.6"...) from a version list.
     *
     * @return list<string>
     */
    private function lastVersions(mixed $list, int $count = 3): array
    {
        $versions = array_values(array_filter(
            array_map('strval', is_array($list) ? $list : []),
            fn (string $v): bool => (bool) preg_match('/^\d+\.\d+(\.\d+)?$/', $v)
        ));
        usort($versions, 'version_compare');

        return array_slice(array_reverse(array_values(array_unique($versions))), 0, $count);
    }

    private function client(): PendingRequest
    {
        $version = trim((string) @file_get_contents(storage_path('nexora/VERSION'))) ?: 'dev';

        return Http::withHeaders([
            'User-Agent' => 'Nexora-Theme/' . $version . ' (Pterodactyl plugin installer; ' . parse_url((string) config('app.url'), PHP_URL_HOST) . ')',
            'Accept' => 'application/json',
        ])->timeout(15)->connectTimeout(8);
    }

    /** Modrinth API address (Theme Editor → Addons → Plugin Manager → Modrinth API). */
    private function modrinthApi(): string
    {
        $url = rtrim(trim(app(NexoraSettings::class)->get('plugin_modrinth_api')), '/');

        return preg_match('#^https://[A-Za-z0-9.-]+(/[A-Za-z0-9._/-]*)?$#', $url) === 1 ? $url : 'https://api.modrinth.com/v2';
    }

    /** The normal client plus the admin's Modrinth token (sent only to Modrinth). */
    private function modrinthClient(): PendingRequest
    {
        $client = $this->client();
        $token = trim(app(NexoraSettings::class)->get('plugin_modrinth_client_secret'));

        return $token !== '' ? $client->withHeaders(['Authorization' => $token]) : $client;
    }

    private function json(mixed $response): array
    {
        if (! $response->successful()) {
            throw new RuntimeException('The plugin site did not answer (HTTP ' . $response->status() . '). Try again later.');
        }
        $data = $response->json();

        return is_array($data) ? $data : [];
    }
}
