<?php
/* nxw:NXW-DF8D8908298B */

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:e10cc8f970
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Http\Client\Pool;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use RuntimeException;

/**
 * uMod (umod.org): the Oxide / Carbon plugin catalogue for Rust.
 *
 *   search()  one page of plugins (search, sort), already in the shape the page shows
 *   latest()  newest version of installed plugins, matched by their file name (Kits.cs → "Kits")
 *   source()  the .cs file of one plugin
 */
final class UmodSources
{
    private const string BASE = 'https://umod.org';

    public const array SORTS = [
        'downloads' => ['downloads', 'desc'],
        'updated' => ['latest_release_at', 'desc'],
        'newest' => ['created_at', 'desc'],
        'watchers' => ['watchers', 'desc'],
        'title' => ['title', 'asc'],
    ];

    /** @return array{items: list<array<string, mixed>>, page: int, pages: int, total: int} */
    public function search(string $query, string $sort, int $page): array
    {
        [$by, $dir] = self::SORTS[$sort] ?? self::SORTS['downloads'];
        $page = max(1, min(200, $page));
        $key = 'nexora:umod:search:' . md5(strtolower($query) . '|' . $by . '|' . $dir . '|' . $page);

        return Cache::remember($key, now()->addMinutes(10), function () use ($query, $by, $dir, $page): array {
            $response = $this->http()->get(self::BASE . '/plugins/search.json', [
                'query' => $query,
                'page' => $page,
                'sort' => $by,
                'sortdir' => $dir,
                'categories' => ['rust'],
            ]);
            if (! $response->ok()) {
                throw new RuntimeException('uMod answered ' . $response->status() . '. Try again in a minute.');
            }
            $json = $response->json();
            if (! is_array($json) || ! is_array($json['data'] ?? null)) {
                throw new RuntimeException('uMod sent an answer the panel does not understand.');
            }

            return [
                'items' => array_values(array_filter(array_map(fn ($r): ?array => $this->item($r), $json['data']))),
                'page' => (int) ($json['current_page'] ?? $page),
                'pages' => max(1, (int) ($json['last_page'] ?? 1)),
                'total' => (int) ($json['total'] ?? 0),
            ];
        });
    }

    /**
     * Latest uMod release of each plugin name (file name without .cs). Plugins that are not on
     * uMod (bought on other sites, own plugins) are simply missing from the result.
     *
     * @param  list<string>  $names
     * @return array<string, array<string, mixed>> name => item
     */
    public function latest(array $names): array
    {
        $out = [];
        $missing = [];
        foreach (array_slice(array_values(array_unique($names)), 0, 80) as $name) {
            if (! self::validName($name)) {
                continue;
            }
            $cached = Cache::get('nexora:umod:plugin:' . strtolower($name));
            if (is_array($cached)) {
                if ($cached !== []) {
                    $out[$name] = $cached;
                }
            } else {
                $missing[] = $name;
            }
        }
        foreach (array_chunk($missing, 8) as $chunk) {
            $responses = Http::pool(fn (Pool $pool) => array_map(
                fn (string $name) => $pool->as($name)->withHeaders($this->headers())->timeout(12)->get(self::BASE . '/plugins/search.json', [
                    'query' => $name, 'page' => 1, 'sort' => 'downloads', 'sortdir' => 'desc', 'categories' => ['rust'],
                ]),
                $chunk
            ));
            foreach ($chunk as $name) {
                $response = $responses[$name] ?? null;
                if (! $response instanceof \Illuminate\Http\Client\Response || ! $response->ok()) {
                    continue; // not cached: asked again next time
                }
                $match = [];
                foreach ((array) ($response->json('data') ?? []) as $row) {
                    if (is_array($row) && strcasecmp((string) ($row['name'] ?? ''), $name) === 0) {
                        $match = (array) $this->item($row);
                        break;
                    }
                }
                Cache::put('nexora:umod:plugin:' . strtolower($name), $match, now()->addMinutes($match === [] ? 360 : 30));
                if ($match !== []) {
                    $out[$name] = $match;
                }
            }
        }

        return $out;
    }

    /** The plugin's C# source (Name.cs). */
    public function source(string $name, int $maxBytes): string
    {
        if (! self::validName($name)) {
            throw new RuntimeException('That is not a uMod plugin name.');
        }
        $response = $this->http()->accept('*/*')->timeout(30)->get(self::BASE . '/plugins/' . $name . '.cs');
        if ($response->status() === 404) {
            throw new RuntimeException($name . ' is not on uMod (or it was removed).');
        }
        if (! $response->ok()) {
            throw new RuntimeException('uMod answered ' . $response->status() . ' for ' . $name . '.cs.');
        }
        $body = $response->body();
        if (strlen($body) > $maxBytes) {
            throw new RuntimeException($name . '.cs is larger than the allowed ' . round($maxBytes / 1048576, 1) . ' MB.');
        }
        if (! str_contains($body, 'Oxide.Plugins') && ! preg_match('/\[\s*Info\s*\(/', $body)) {
            throw new RuntimeException('uMod did not send a plugin file for ' . $name . '.');
        }

        return $body;
    }

    public static function validName(string $name): bool
    {
        return (bool) preg_match('/^[A-Za-z0-9_]{1,64}$/', $name);
    }

    /**
     * [Info("Title", "Author", "1.2.3")] of a plugin file.
     *
     * @return array{title: string, author: string, version: string}
     */
    public static function info(string $source): array
    {
        if (preg_match('/\[\s*Info\s*\(\s*"((?:[^"\\\\]|\\\\.)*)"\s*,\s*"((?:[^"\\\\]|\\\\.)*)"\s*,\s*"?([0-9][0-9A-Za-z.\-+]*)"?/', $source, $m)) {
            return ['title' => stripcslashes($m[1]), 'author' => stripcslashes($m[2]), 'version' => $m[3]];
        }

        return ['title' => '', 'author' => '', 'version' => ''];
    }

    /** -1, 0 or 1 like version_compare, tolerant of "v" prefixes. */
    public static function compare(string $a, string $b): int
    {
        return version_compare(ltrim($a, 'vV'), ltrim($b, 'vV'));
    }

    /** @param array<string, mixed> $row */
    private function item(mixed $row): ?array
    {
        if (! is_array($row) || ! self::validName((string) ($row['name'] ?? ''))) {
            return null;
        }
        $url = (string) ($row['url'] ?? '');
        $icon = (string) ($row['icon_url'] ?? '');

        return [
            'name' => (string) $row['name'],
            'title' => mb_substr((string) ($row['title'] ?? $row['name']), 0, 80),
            'description' => mb_substr(trim(strip_tags((string) ($row['description'] ?? ''))), 0, 220),
            'author' => mb_substr((string) ($row['author'] ?? ''), 0, 60),
            'version' => mb_substr((string) ($row['latest_release_version'] ?? ''), 0, 24),
            'updated' => (string) ($row['latest_release_at_atom'] ?? ''),
            'downloads' => (int) ($row['downloads'] ?? 0),
            'downloads_short' => (string) ($row['downloads_shortened'] ?? ''),
            'icon' => str_starts_with($icon, 'https://') ? $icon : '',
            'url' => str_starts_with($url, 'https://umod.org/') ? $url : '',
            'tags' => array_values(array_slice(array_filter(explode(',', (string) ($row['tags_all'] ?? '')), fn (string $t): bool => $t !== 'rust' && $t !== 'imported'), 0, 4)),
            // Only "download" plugins can be installed; paid / external ones link to their page.
            'installable' => ($row['distribution'] ?? 'download') === 'download',
        ];
    }

    private function http(): \Illuminate\Http\Client\PendingRequest
    {
        return Http::withHeaders($this->headers())->timeout(15)->acceptJson();
    }

    /** @return array<string, string> */
    private function headers(): array
    {
        return ['User-Agent' => 'Nexora-Panel-Theme (+https://pteromarket.com)', 'Accept' => 'application/json'];
    }
}
