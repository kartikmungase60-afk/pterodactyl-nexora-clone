<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:16eca0405c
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
 * Hytale plugin repositories: Modtale (modtale.net, open API) and CurseForge (official
 * Hytale platform, needs an API key). Results use the same shape as PluginSources, so the
 * Plugins page renders them without caring where they come from.
 *
 * Hytale servers load .jar plugins and .zip asset / data packs from the "mods" folder.
 */
final class HytaleSources
{
    public const array SOURCES = ['modtale', 'curseforge'];

    /** Content types users can browse: plugin (.jar) and the pack kinds (.zip). */
    public const array TYPES = ['plugin', 'data', 'art'];

    private const string MODTALE = 'https://api.modtale.net/api/v1';

    private const string CURSEFORGE = 'https://api.curseforge.com';

    /** Exact hosts a file may come from. */
    private const array DOWNLOAD_HOSTS = [
        'api.modtale.net',
        'cdn.modtale.net',
        'edge.forgecdn.net',
        'mediafilez.forgecdn.net',
        'media.forgecdn.net',
    ];

    /** Host suffixes for signed storage links (Modtale keeps files on Cloudflare R2). */
    private const array DOWNLOAD_SUFFIXES = ['.r2.cloudflarestorage.com', '.r2.dev', '.forgecdn.net'];

    private const int PAGE_SIZE = 20;

    private string $curseKey = '';

    private string $curseGame = '';

    private bool $packs = true;

    public function configure(string $curseKey, string $curseGame, bool $packs): self
    {
        $this->curseKey = trim($curseKey);
        $this->curseGame = preg_match('/^\d{1,9}$/', trim($curseGame)) ? trim($curseGame) : '';
        $this->packs = $packs;

        return $this;
    }

    // ------------------------------------------------------------------ search

    /** @return array{items: list<array<string, mixed>>, total: int, page: int, pages: int} */
    public function search(string $source, string $query, string $sort, int $page, string $type = 'plugin'): array
    {
        $page = max(1, min($page, 50));
        $type = in_array($type, self::TYPES, true) ? $type : 'plugin';
        if ($type !== 'plugin' && ! $this->packs) {
            $type = 'plugin';
        }
        $key = 'nexora:hytale:search:' . md5(json_encode([$source, $query, $sort, $page, $type, $this->packs, $this->curseGame]));

        return Cache::remember($key, now()->addMinutes(10), fn (): array => match ($source) {
            'modtale' => $this->searchModtale($query, $sort, $page, $type),
            'curseforge' => $this->searchCurseForge($query, $sort, $page),
            default => throw new RuntimeException('Unknown Hytale source.'),
        });
    }

    private function searchModtale(string $query, string $sort, int $page, string $type): array
    {
        $params = [
            'page' => $page - 1,
            'size' => self::PAGE_SIZE,
            'sort' => $query === '' && $sort === 'relevance' ? 'downloads' : (in_array($sort, ['downloads', 'updated'], true) ? $sort : 'relevance'),
            'classification' => strtoupper($type),
        ];
        if ($query !== '') {
            $params['search'] = $query;
        }

        $data = $this->json($this->client()->get(self::MODTALE . '/projects', $params));
        $list = $data['content'] ?? [];

        $items = [];
        foreach (is_array($list) ? $list : [] as $p) {
            if (! is_array($p)) {
                continue;
            }
            $id = (string) ($p['id'] ?? '');
            $slug = (string) ($p['slug'] ?? '');
            $versions = [];
            foreach (array_slice((array) ($p['versions'] ?? []), 0, 1) as $v) {
                $versions = $this->gameVersions($v['gameVersions'] ?? [], 2);
            }
            $items[] = $this->item('modtale', $id, [
                'slug' => $slug,
                'name' => (string) ($p['title'] ?? $slug),
                'description' => (string) ($p['description'] ?? ''),
                'author' => (string) ($p['author'] ?? ''),
                'downloads' => (int) ($p['downloadCount'] ?? 0),
                'icon' => $this->https((string) ($p['imageUrl'] ?? '')),
                'url' => 'https://modtale.net/project/' . rawurlencode($slug !== '' ? $slug : $id),
                'updated' => (string) ($p['updatedAt'] ?? ''),
                'versions' => $versions,
                'loaders' => [$this->typeLabel(strtolower((string) ($p['classification'] ?? $type)))],
            ]);
        }

        $total = (int) ($data['totalElements'] ?? $data['page']['totalElements'] ?? count($items));

        return $this->page($items, $total, $page);
    }

    private function searchCurseForge(string $query, string $sort, int $page): array
    {
        $game = $this->curseGameId();
        $params = [
            'gameId' => $game,
            'pageSize' => self::PAGE_SIZE,
            'index' => ($page - 1) * self::PAGE_SIZE,
            'sortOrder' => 'desc',
            // 2 = popularity, 3 = last updated, 6 = total downloads
            'sortField' => $sort === 'updated' ? 3 : ($sort === 'downloads' || $query === '' ? 6 : 2),
        ];
        if ($query !== '') {
            $params['searchFilter'] = $query;
        }
        $class = $this->curseClass($game);
        if ($class !== null) {
            $params['classId'] = $class;
        }

        $data = $this->json($this->curse()->get(self::CURSEFORGE . '/v1/mods/search', $params));

        $items = [];
        foreach ((array) ($data['data'] ?? []) as $m) {
            if (! is_array($m)) {
                continue;
            }
            $distribution = $m['allowModDistribution'] ?? true;
            $items[] = $this->item('curseforge', (string) ($m['id'] ?? ''), [
                'slug' => (string) ($m['slug'] ?? ''),
                'name' => (string) ($m['name'] ?? ''),
                'description' => (string) ($m['summary'] ?? ''),
                'author' => (string) ($m['authors'][0]['name'] ?? ''),
                'downloads' => (int) ($m['downloadCount'] ?? 0),
                'icon' => $this->https((string) ($m['logo']['thumbnailUrl'] ?? $m['logo']['url'] ?? '')),
                'url' => (string) ($m['links']['websiteUrl'] ?? ('https://www.curseforge.com/hytale/mods/' . ($m['slug'] ?? ''))),
                'updated' => (string) ($m['dateModified'] ?? ''),
                'versions' => [],
                'installable' => $distribution !== false,
                'reason' => $distribution === false ? 'Download on CurseForge' : '',
            ]);
        }

        $total = min(10000, (int) ($data['pagination']['totalCount'] ?? count($items)));

        return $this->page($items, $total, $page);
    }

    // ---------------------------------------------------------------- versions

    /** @return list<array{id: string, name: string, date: string, game_versions: list<string>, channel: string, file: string, size: int, url: string, external: string}> */
    public function versions(string $source, string $project): array
    {
        $key = 'nexora:hytale:versions:' . md5(json_encode([$source, $project, $this->packs]));

        return Cache::remember($key, now()->addMinutes(5), fn (): array => match ($source) {
            'modtale' => $this->modtaleVersions($project),
            'curseforge' => $this->curseVersions($project),
            default => throw new RuntimeException('Unknown Hytale source.'),
        });
    }

    private function modtaleVersions(string $project): array
    {
        $data = $this->json($this->client()->get(self::MODTALE . '/projects/' . rawurlencode($project) . '/versions'));

        $out = [];
        foreach ((array) ($data['versions'] ?? []) as $v) {
            if (! is_array($v)) {
                continue;
            }
            $number = (string) ($v['versionNumber'] ?? '');
            if ($number === '') {
                continue;
            }
            $file = basename((string) parse_url((string) ($v['fileUrl'] ?? ''), PHP_URL_PATH));
            if (! $this->allowedFile($file)) {
                // Unknown file name: Modtale still serves it; the type is checked after the download.
                $file = '';
            }
            $out[] = [
                'id' => (string) ($v['id'] ?? $number),
                'name' => $number,
                'date' => (string) ($v['releaseDate'] ?? ''),
                'game_versions' => $this->gameVersions($v['gameVersions'] ?? [], 4),
                'channel' => strtolower((string) ($v['channel'] ?? 'release')),
                'file' => $file,
                'size' => 0,
                // Resolved to a short-lived signed link when the version is installed.
                'url' => self::MODTALE . '/projects/' . rawurlencode($project) . '/versions/' . rawurlencode($number) . '/download-url',
                'external' => '',
            ];
        }
        usort($out, fn (array $a, array $b): int => strcmp($b['date'], $a['date']));

        return array_slice($out, 0, 40);
    }

    private function curseVersions(string $project): array
    {
        if (! ctype_digit($project)) {
            throw new RuntimeException('Unknown CurseForge project.');
        }
        $data = $this->json($this->curse()->get(self::CURSEFORGE . '/v1/mods/' . $project . '/files', ['index' => 0, 'pageSize' => 50]));

        $out = [];
        foreach ((array) ($data['data'] ?? []) as $f) {
            if (! is_array($f) || ($f['isAvailable'] ?? true) === false) {
                continue;
            }
            $name = (string) ($f['fileName'] ?? '');
            if (! $this->allowedFile($name)) {
                continue;
            }
            $url = (string) ($f['downloadUrl'] ?? '');
            $out[] = [
                'id' => (string) ($f['id'] ?? ''),
                'name' => (string) ($f['displayName'] ?? $name),
                'date' => (string) ($f['fileDate'] ?? ''),
                'game_versions' => $this->gameVersions($f['gameVersions'] ?? [], 4),
                'channel' => [1 => 'release', 2 => 'beta', 3 => 'alpha'][(int) ($f['releaseType'] ?? 1)] ?? 'release',
                'file' => $name,
                'size' => (int) ($f['fileLength'] ?? 0),
                'url' => $url,
                'external' => $url === '' ? 'https://www.curseforge.com/hytale/mods/' . $project . '/files/' . ($f['id'] ?? '') : '',
            ];
        }
        usort($out, fn (array $a, array $b): int => strcmp($b['date'], $a['date']));

        return $out;
    }

    // ---------------------------------------------------------------- download

    /**
     * Downloads a plugin / pack and returns [bytes, file name from the server or ''].
     *
     * @return array{0: string, 1: string}
     */
    public function download(string $url, int $maxBytes): array
    {
        // Modtale: ask for a signed one-time link first.
        if (str_starts_with($url, self::MODTALE . '/projects/') && str_ends_with($url, '/download-url')) {
            $data = $this->json($this->client()->get($url));
            $path = (string) ($data['downloadUrl'] ?? '');
            if ($path === '') {
                throw new RuntimeException('Modtale did not return a download link.');
            }
            $url = str_starts_with($path, 'https://') ? $path : self::MODTALE . '/' . ltrim($path, '/');
        }
        $this->assertAllowed($url);

        $name = '';
        $response = $this->client()
            ->accept('*/*')
            ->timeout(180)
            ->withOptions([
                'allow_redirects' => [
                    'max' => 5,
                    'protocols' => ['https'],
                    'on_redirect' => function (RequestInterface $request, ResponseInterface $response, UriInterface $uri): void {
                        $this->assertAllowed((string) $uri);
                    },
                ],
                'on_headers' => function (ResponseInterface $response) use ($maxBytes, &$name): void {
                    $length = (int) $response->getHeaderLine('Content-Length');
                    if ($length > $maxBytes) {
                        throw new RuntimeException('The file is larger than the allowed ' . intdiv($maxBytes, 1048576) . ' MB.');
                    }
                    if (preg_match('/filename\*?=(?:UTF-8\'\')?"?([^";]+)"?/i', $response->getHeaderLine('Content-Disposition'), $m)) {
                        $name = rawurldecode(trim($m[1]));
                    }
                },
            ])
            ->get($url);

        if (! $response->successful()) {
            throw new RuntimeException('The download failed (HTTP ' . $response->status() . ').');
        }
        $body = $response->body();
        if (strlen($body) > $maxBytes) {
            throw new RuntimeException('The file is larger than the allowed ' . intdiv($maxBytes, 1048576) . ' MB.');
        }
        // Plugins (.jar) and packs (.zip) are both zip files.
        if (strlen($body) < 4 || ! str_starts_with($body, "PK\x03\x04")) {
            throw new RuntimeException('The download is not a Hytale plugin or pack (the site may need a manual download).');
        }

        return [$body, $this->allowedFile($name) ? $name : ''];
    }

    /** .jar plugins always, .zip packs when packs are allowed. */
    public function allowedFile(string $name): bool
    {
        $lower = strtolower($name);

        return str_ends_with($lower, '.jar') || ($this->packs && str_ends_with($lower, '.zip'));
    }

    private function assertAllowed(string $url): void
    {
        $parts = parse_url($url);
        $host = strtolower((string) ($parts['host'] ?? ''));
        $ok = in_array($host, self::DOWNLOAD_HOSTS, true);
        foreach (self::DOWNLOAD_SUFFIXES as $suffix) {
            $ok = $ok || ($host !== '' && str_ends_with($host, $suffix));
        }
        if (($parts['scheme'] ?? '') !== 'https' || ! $ok) {
            throw new RuntimeException('This file is hosted on another site (' . ($host ?: 'unknown') . ') and must be downloaded manually.');
        }
    }

    // --------------------------------------------------------------- CurseForge

    /** Hytale's game id on CurseForge: from the Theme Editor, or looked up once and cached. */
    private function curseGameId(): int
    {
        if ($this->curseGame !== '') {
            return (int) $this->curseGame;
        }

        $id = Cache::remember('nexora:hytale:cf-game:' . md5($this->curseKey), now()->addDays(7), function (): int {
            for ($index = 0; $index < 500; $index += 50) {
                $data = $this->json($this->curse()->get(self::CURSEFORGE . '/v1/games', ['index' => $index, 'pageSize' => 50]));
                foreach ((array) ($data['data'] ?? []) as $g) {
                    if (is_array($g) && (strtolower((string) ($g['slug'] ?? '')) === 'hytale' || strtolower((string) ($g['name'] ?? '')) === 'hytale')) {
                        return (int) $g['id'];
                    }
                }
                if (count((array) ($data['data'] ?? [])) < 50) {
                    break;
                }
            }

            return 0;
        });

        if ($id <= 0) {
            Cache::forget('nexora:hytale:cf-game:' . md5($this->curseKey));
            throw new RuntimeException('Hytale was not found on CurseForge with this API key. Enter the Game ID in the Theme Editor.');
        }

        return $id;
    }

    /** The "Mods" class of the game (plugins live there), null when the game has none. */
    private function curseClass(int $game): ?int
    {
        try {
            $id = Cache::remember('nexora:hytale:cf-class:' . $game, now()->addDays(7), function () use ($game): int {
                $data = $this->json($this->curse()->get(self::CURSEFORGE . '/v1/categories', ['gameId' => $game, 'classesOnly' => 'true']));
                $fallback = 0;
                foreach ((array) ($data['data'] ?? []) as $c) {
                    $slug = strtolower((string) ($c['slug'] ?? ''));
                    if (in_array($slug, ['mods', 'plugins', 'server-plugins'], true)) {
                        return (int) $c['id'];
                    }
                    if ($fallback === 0 && str_contains($slug, 'mod')) {
                        $fallback = (int) $c['id'];
                    }
                }

                return $fallback;
            });
        } catch (Throwable) {
            return null;
        }

        return $id > 0 ? $id : null;
    }

    private function curse(): PendingRequest
    {
        if ($this->curseKey === '') {
            throw new RuntimeException('CurseForge needs an API key (Theme Editor → Addons → Hytale Plugins).');
        }

        return $this->client()->withHeaders(['x-api-key' => $this->curseKey]);
    }

    // ----------------------------------------------------------------- helpers

    public function slug(string $name): string
    {
        $slug = trim((string) preg_replace('/[^A-Za-z0-9._+-]+/', '-', $name), '-.');

        return $slug === '' ? 'plugin' : mb_substr($slug, 0, 80);
    }

    private function typeLabel(string $type): string
    {
        return ['plugin' => 'Plugin', 'data' => 'Data pack', 'art' => 'Art pack', 'modpack' => 'Modpack', 'save' => 'World'][$type] ?? ucfirst($type);
    }

    /** @param  array<string, mixed>  $data */
    private function item(string $source, string $id, array $data): array
    {
        return array_merge(['source' => $source, 'id' => $id, 'installable' => true, 'reason' => ''], $data);
    }

    /** @return array{items: list<array<string, mixed>>, total: int, page: int, pages: int} */
    private function page(array $items, int $total, int $page): array
    {
        return [
            'items' => array_values(array_filter($items, fn (array $i): bool => $i['id'] !== '')),
            'total' => $total,
            'page' => $page,
            'pages' => max(1, min(50, (int) ceil($total / self::PAGE_SIZE))),
        ];
    }

    /**
     * Hytale versions are dated builds ("2026.01.17-4b0f30090"); keep the readable date part.
     *
     * @return list<string>
     */
    private function gameVersions(mixed $list, int $count): array
    {
        $out = [];
        foreach (is_array($list) ? $list : [] as $v) {
            $v = trim((string) $v);
            if ($v === '') {
                continue;
            }
            $out[] = preg_match('/^(\d{4}\.\d{2}\.\d{2})-[0-9a-f]+$/i', $v, $m) ? $m[1] : mb_substr($v, 0, 24);
        }
        $out = array_values(array_unique($out));
        rsort($out);

        return array_slice($out, 0, $count);
    }

    private function https(string $url): string
    {
        return preg_match('#^https://[^\s"\'<>]+$#', $url) ? $url : '';
    }

    private function client(): PendingRequest
    {
        $version = trim((string) @file_get_contents(storage_path('nexora/VERSION'))) ?: 'dev';

        return Http::withHeaders([
            'User-Agent' => 'Nexora-Theme/' . $version . ' (Pterodactyl Hytale plugin installer; ' . parse_url((string) config('app.url'), PHP_URL_HOST) . ')',
            'Accept' => 'application/json',
        ])->timeout(15)->connectTimeout(8);
    }

    private function json(mixed $response): array
    {
        if ($response->status() === 401 || $response->status() === 403) {
            throw new RuntimeException('The plugin site refused the request (HTTP ' . $response->status() . '). Check the API key in the Theme Editor.');
        }
        if (! $response->successful()) {
            throw new RuntimeException('The plugin site did not answer (HTTP ' . $response->status() . '). Try again later.');
        }
        $data = $response->json();

        return is_array($data) ? $data : [];
    }
}
