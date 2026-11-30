<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:de33bc623c
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Http\Client\PendingRequest;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use RuntimeException;

/**
 * Minecraft maps (worlds) from CurseForge, for the World Installer addon.
 * Uses the official CurseForge API (needs the free API key from console.curseforge.com):
 * game 432 = Minecraft, class 17 = Worlds.
 */
final class WorldSources
{
    private const string API = 'https://api.curseforge.com';
    private const int GAME = 432;
    private const int CLASS_WORLDS = 17;
    public const int PAGE_SIZE = 20;

    private const array SORTS = ['popular' => 2, 'updated' => 3, 'downloads' => 6, 'name' => 4, 'featured' => 1];

    public function __construct(private string $key) {}

    public function configured(): bool
    {
        return $this->key !== '';
    }

    /**
     * @return array{items: list<array<string, mixed>>, total: int, page: int, pages: int}
     */
    public function search(string $query, string $sort, int $page): array
    {
        $page = max(1, min(50, $page));
        $params = [
            'gameId' => self::GAME,
            'classId' => self::CLASS_WORLDS,
            'sortField' => self::SORTS[$sort] ?? self::SORTS['popular'],
            'sortOrder' => $sort === 'name' ? 'asc' : 'desc',
            'pageSize' => self::PAGE_SIZE,
            'index' => ($page - 1) * self::PAGE_SIZE,
        ];
        if (trim($query) !== '') {
            $params['searchFilter'] = mb_substr(trim($query), 0, 80);
        }

        $data = Cache::remember('nexora:wsrc:s:' . md5(json_encode($params) . $this->key), now()->addMinutes(10), fn (): array => $this->json($this->client()->get(self::API . '/v1/mods/search', $params)));

        $items = [];
        foreach ((array) ($data['data'] ?? []) as $m) {
            $m = (array) $m;
            $id = (string) ($m['id'] ?? '');
            if ($id === '') {
                continue;
            }
            $items[] = [
                'id' => $id,
                'name' => (string) ($m['name'] ?? ''),
                'summary' => mb_substr((string) ($m['summary'] ?? ''), 0, 220),
                'author' => (string) (((array) (((array) ($m['authors'] ?? []))[0] ?? []))['name'] ?? ''),
                'downloads' => (int) ($m['downloadCount'] ?? 0),
                'image' => (string) (((array) ($m['logo'] ?? []))['thumbnailUrl'] ?? ''),
                'url' => (string) (((array) ($m['links'] ?? []))['websiteUrl'] ?? ''),
                'updated' => (string) ($m['dateModified'] ?? ''),
            ];
        }
        $total = (int) (((array) ($data['pagination'] ?? []))['totalCount'] ?? count($items));

        return ['items' => $items, 'total' => $total, 'page' => $page, 'pages' => max(1, min(50, (int) ceil($total / self::PAGE_SIZE)))];
    }

    /**
     * The files (versions) of a map, newest first.
     *
     * @return list<array<string, mixed>>
     */
    public function files(string $project): array
    {
        $project = $this->id($project);
        $data = Cache::remember('nexora:wsrc:f:' . $project . ':' . md5($this->key), now()->addMinutes(10), fn (): array => $this->json($this->client()->get(self::API . '/v1/mods/' . $project . '/files', ['index' => 0, 'pageSize' => 30])));

        $out = [];
        foreach ((array) ($data['data'] ?? []) as $f) {
            $out[] = $this->file((array) $f);
        }

        return $out;
    }

    /**
     * One file with its download link, asked from CurseForge again (never trusted from the browser).
     *
     * @return array<string, mixed>
     */
    public function fileWithLink(string $project, string $file): array
    {
        $project = $this->id($project);
        $file = $this->id($file);
        $data = $this->json($this->client()->get(self::API . '/v1/mods/' . $project . '/files/' . $file));
        $f = (array) ($data['data'] ?? []);
        if ($f === []) {
            throw new RuntimeException('That file was not found on CurseForge.');
        }

        return $this->file($f) + ['url' => (string) ($f['downloadUrl'] ?? '')];
    }

    /** @return array<string, mixed> */
    public function project(string $project): array
    {
        $data = $this->json($this->client()->get(self::API . '/v1/mods/' . $this->id($project)));
        $m = (array) ($data['data'] ?? []);

        return ['name' => (string) ($m['name'] ?? 'World'), 'url' => (string) (((array) ($m['links'] ?? []))['websiteUrl'] ?? '')];
    }

    // ----------------------------------------------------------------- helpers

    /** @param  array<string, mixed>  $f */
    private function file(array $f): array
    {
        $versions = array_values(array_filter(array_map('strval', (array) ($f['gameVersions'] ?? [])), static fn (string $v): bool => (bool) preg_match('/^\d+\.\d+/', $v)));

        return [
            'id' => (string) ($f['id'] ?? ''),
            'name' => (string) ($f['displayName'] ?? $f['fileName'] ?? ''),
            'file' => (string) ($f['fileName'] ?? ''),
            'size' => (int) ($f['fileLength'] ?? 0),
            'date' => (string) ($f['fileDate'] ?? ''),
            'versions' => array_slice($versions, 0, 6),
            // Some authors turn off third party downloads: those can only be downloaded on CurseForge.
            'downloadable' => (string) ($f['downloadUrl'] ?? '') !== '',
        ];
    }

    private function id(string $value): string
    {
        if (! preg_match('/^\d{1,12}$/', $value)) {
            throw new RuntimeException('Unknown CurseForge project.');
        }

        return $value;
    }

    private function client(): PendingRequest
    {
        if ($this->key === '') {
            throw new RuntimeException('CurseForge needs an API key (Theme Editor → Addons → Worlds).');
        }

        return Http::withHeaders(['x-api-key' => $this->key])->acceptJson()->timeout(20);
    }

    /** @return array<string, mixed> */
    private function json(mixed $response): array
    {
        if ($response->status() === 401 || $response->status() === 403) {
            throw new RuntimeException('CurseForge refused the request (HTTP ' . $response->status() . '). Check the API key in the Theme Editor.');
        }
        if (! $response->successful()) {
            throw new RuntimeException('CurseForge did not answer (HTTP ' . $response->status() . '). Try again later.');
        }
        $data = $response->json();

        return is_array($data) ? $data : [];
    }
}
