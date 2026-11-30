<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:39e457fd6a
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;
use Pterodactyl\Nexora\NexoraSettings;
use Pterodactyl\Nexora\WingsFiles;
use RuntimeException;
use Throwable;

/**
 * DayZ Mods addon (Theme Editor → Addons → DayZ Mods): /server/<id>/dayz
 *
 *   GET  /nexora/api/servers/{server}/dayz            the mods of the server (load order), workshop details, folders
 *   GET  /nexora/api/servers/{server}/dayz/search     Steam Workshop search (needs a Steam Web API key)
 *   GET  /nexora/api/servers/{server}/dayz/lookup     {ids} workshop details + required items
 *   POST /nexora/api/servers/{server}/dayz/save       {mods: [{entry, kind, enabled}]}
 *   POST /nexora/api/servers/{server}/dayz/keys       copies the .bikey files of the mods into keys/
 *
 * The mods live in the egg's variables, like "@1559212036;@1564026768" (-mod=) and the server-side
 * ones in SERVERMODS (-serverMod=). The egg downloads workshop mods on start. Disabled mods are
 * remembered in .nexora/dayz.json on the server, so they can be turned on again later.
 */
class DayzController extends Controller
{
    private const int APP_ID = 221100;

    private const int MAX_MODS = 120;

    private const string STATE_FILE = '/.nexora/dayz.json';

    private const string ENTRY = '/^@?[A-Za-z0-9_\-. ]{1,64}$/';

    public function __construct(private NexoraSettings $settings) {}

    public function index(Request $request, string $server): JsonResponse
    {
        [$model, $p] = $this->resolve($request, $server);
        $files = new WingsFiles($model);
        $vars = $this->variables($model);
        $admin = (bool) $request->user()?->root_admin;

        // Folders in the server root (@mods) and the keys folder.
        $folders = [];
        $keys = 0;
        if ($this->allows($p, 'file.read')) {
            try {
                foreach ($files->list('/') as $item) {
                    if (! $item['file']) {
                        $folders[strtolower($item['name'])] = $item['name'];
                    }
                }
                foreach ($files->list('/keys') as $item) {
                    if ($item['file'] && str_ends_with(strtolower($item['name']), '.bikey')) {
                        $keys++;
                    }
                }
            } catch (Throwable) {
                // shown as "unknown"
            }
        }

        $mods = [];
        $position = 0;
        foreach (['client', 'server'] as $kind) {
            foreach ($this->entries((string) ($vars[$kind]['value'] ?? '')) as $entry) {
                $mods[] = ['entry' => $entry, 'kind' => $kind, 'enabled' => true, 'position' => $position++];
            }
        }
        $state = $this->state($files);
        foreach ($state['disabled'] as $d) {
            if (! $this->hasEntry($mods, $d['entry'])) {
                $mods[] = ['entry' => $d['entry'], 'kind' => $d['kind'], 'enabled' => false, 'position' => $position++];
            }
        }

        $ids = array_values(array_filter(array_map(fn (array $m): ?string => $this->idOf($m['entry']), $mods)));
        $details = $this->details($ids);
        foreach ($mods as &$mod) {
            $id = $this->idOf($mod['entry']);
            $mod['id'] = $id;
            $mod['details'] = $id !== null ? ($details[$id] ?? null) : null;
            $folder = $this->folderFor($mod['entry'], $id, $mod['details']['title'] ?? '', $folders);
            $mod['folder'] = $folder;
        }
        unset($mod);

        $editable = [
            'client' => $vars['client'] !== null && ($vars['client']['editable'] || $admin),
            'server' => $vars['server'] !== null && ($vars['server']['editable'] || $admin),
        ];

        return new JsonResponse([
            'mods' => $mods,
            'variables' => [
                'client' => $vars['client'] !== null ? ['name' => $vars['client']['name'], 'max' => $vars['client']['max']] : null,
                'server' => $vars['server'] !== null ? ['name' => $vars['server']['name'], 'max' => $vars['server']['max']] : null,
            ],
            'format' => $this->format(),
            'keys' => $keys,
            'state' => $files->state(),
            'steam_key' => $this->steamKey() !== '',
            'can' => [
                'edit' => $this->allows($p, 'startup.update') && ($editable['client'] || $editable['server']),
                'client' => $this->allows($p, 'startup.update') && $editable['client'],
                'server' => $this->allows($p, 'startup.update') && $editable['server'] && $this->settings->get('dayz_server_mods', '1') !== '0',
                'keys' => $this->settings->get('dayz_keys', '1') !== '0' && $this->allows($p, 'file.read') && $this->allows($p, 'file.create'),
                'restart' => $this->allows($p, 'control.restart'),
                'files' => $this->allows($p, 'file.read'),
            ],
        ]);
    }

    public function search(Request $request, string $server): JsonResponse
    {
        $this->resolve($request, $server);
        $key = $this->steamKey();
        abort_if($key === '', 422, 'Workshop search needs a Steam Web API key (Theme Editor → Addons → DayZ Mods). You can still add mods by their link or ID.');
        $data = $request->validate([
            'q' => ['nullable', 'string', 'max:80'],
            'sort' => ['nullable', 'string', 'in:popular,trend,newest,updated'],
            'page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);
        $q = trim((string) ($data['q'] ?? ''));
        $sort = (string) ($data['sort'] ?? 'popular');
        $page = (int) ($data['page'] ?? 1);
        // EPublishedFileQueryType: 1 newest, 3 trend, 11 text search, 12 most subscribed, 21 last updated
        $type = $q !== '' && $sort === 'popular' ? 11 : match ($sort) {
            'trend' => 3,
            'newest' => 1,
            'updated' => 21,
            default => 12,
        };

        $cacheKey = 'nexora:dayz:search:' . md5($q . '|' . $sort . '|' . $page);

        try {
            $result = Cache::remember($cacheKey, now()->addMinutes(15), function () use ($key, $q, $type, $page): array {
                $query = [
                    'key' => $key, 'appid' => self::APP_ID, 'query_type' => $type, 'numperpage' => 24, 'page' => $page,
                    'return_previews' => 'true', 'return_short_description' => 'true', 'return_tags' => 'true', 'filetype' => 0,
                    'return_vote_data' => 'true',
                ];
                if ($q !== '') {
                    $query['search_text'] = $q;
                }
                $response = Http::timeout(15)->acceptJson()->get('https://api.steampowered.com/IPublishedFileService/QueryFiles/v1/', $query);
                if ($response->status() === 403 || $response->status() === 401) {
                    throw new RuntimeException('Steam did not accept the Web API key.');
                }
                $response->throw();
                $body = (array) ($response->json('response') ?? []);
                $items = [];
                foreach ((array) ($body['publishedfiledetails'] ?? []) as $f) {
                    if (! is_array($f) || (int) ($f['result'] ?? 1) !== 1) {
                        continue;
                    }
                    $items[] = $this->card($f);
                }
                $total = (int) ($body['total'] ?? count($items));

                return ['items' => $items, 'total' => $total, 'page' => $page, 'pages' => max(1, min(100, (int) ceil($total / 24)))];
            });
        } catch (RuntimeException $e) {
            abort(422, $e->getMessage());
        } catch (Throwable) {
            abort(502, 'The Steam Workshop could not be reached. Try again later.');
        }

        return new JsonResponse($result);
    }

    public function lookup(Request $request, string $server): JsonResponse
    {
        $this->resolve($request, $server);
        $raw = (string) $request->query('ids', '');
        $ids = array_slice(array_values(array_unique(array_filter(array_map(fn (string $s): ?string => $this->parseId($s), preg_split('/[\s,;]+/', $raw) ?: [])))), 0, 30);
        abort_if($ids === [], 422, 'Paste a Steam Workshop link or ID.');

        $details = $this->details($ids, true);
        $out = [];
        foreach ($ids as $id) {
            $d = $details[$id] ?? null;
            if ($d === null) {
                continue;
            }
            $out[] = $d;
        }
        abort_if($out === [], 404, 'No DayZ workshop item was found for that link.');

        // Required items (dependencies) that are not in the list yet.
        $children = [];
        foreach ($out as $d) {
            foreach ($d['requires'] ?? [] as $child) {
                if (! in_array($child, $ids, true)) {
                    $children[] = $child;
                }
            }
        }
        $children = array_values(array_unique($children));
        $required = $children !== [] ? array_values(array_filter(array_map(fn (string $id) => $this->details([$id])[$id] ?? null, $children))) : [];

        return new JsonResponse(['items' => $out, 'required' => $required]);
    }

    public function save(Request $request, string $server): JsonResponse
    {
        [$model, $p] = $this->resolve($request, $server);
        abort_unless($this->allows($p, 'startup.update'), 403, 'You are not allowed to change the startup of this server.');
        $data = $request->validate([
            'mods' => ['present', 'array', 'max:' . self::MAX_MODS],
            'mods.*.entry' => ['required', 'string', 'max:64', 'regex:' . self::ENTRY],
            'mods.*.kind' => ['required', 'string', 'in:client,server'],
            'mods.*.enabled' => ['required', 'boolean'],
        ]);
        $vars = $this->variables($model);
        $admin = (bool) $request->user()?->root_admin;

        $lists = ['client' => [], 'server' => []];
        $disabled = [];
        $seen = [];
        foreach ($data['mods'] as $mod) {
            $entry = trim((string) $mod['entry']);
            $key = strtolower(ltrim($entry, '@'));
            if (isset($seen[$key])) {
                continue;
            }
            $seen[$key] = true;
            if (! $mod['enabled']) {
                $disabled[] = ['entry' => $entry, 'kind' => $mod['kind']];
                continue;
            }
            $lists[$mod['kind']][] = $entry;
        }

        foreach (['client', 'server'] as $kind) {
            $var = $vars[$kind];
            $value = implode(';', $lists[$kind]);
            if ($var === null) {
                abort_if($lists[$kind] !== [], 422, $kind === 'server'
                    ? 'This egg has no server mods variable (SERVERMODS), so mods can not be server-side here.'
                    : 'This egg has no mods variable (CLIENT_MODS). An administrator can set it in Theme Editor → Addons → DayZ Mods.');
                continue;
            }
            if ($value === (string) $var['value']) {
                continue;
            }
            abort_unless($var['editable'] || $admin, 403, 'The ' . $var['name'] . ' variable of this egg can not be changed by users.');
            abort_if($kind === 'server' && $this->settings->get('dayz_server_mods', '1') === '0' && $lists['server'] !== [], 403, 'Server mods are turned off.');
            abort_if($var['max'] > 0 && mb_strlen($value) > $var['max'], 422, 'The ' . $var['name'] . ' variable of this egg allows ' . $var['max'] . ' characters, the list is ' . mb_strlen($value) . '. Ask an administrator to raise the limit.');
            DB::table('server_variables')->updateOrInsert(
                ['server_id' => $model->id, 'variable_id' => $var['id']],
                ['variable_value' => $value, 'updated_at' => now(), 'created_at' => now()]
            );
        }

        $files = new WingsFiles($model);
        if ($this->allows($p, 'file.create') || $this->allows($p, 'file.update')) {
            try {
                $files->write(self::STATE_FILE, (string) json_encode(['disabled' => $disabled], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));
            } catch (Throwable) {
                // disabled mods are a convenience
            }
        }
        $this->log($model, 'server:dayz.mods', ['client' => count($lists['client']), 'server' => count($lists['server']), 'disabled' => count($disabled)]);

        return new JsonResponse(['client' => $lists['client'], 'server' => $lists['server'], 'disabled' => count($disabled), 'state' => $files->state()]);
    }

    public function keys(Request $request, string $server): JsonResponse
    {
        [$model, $p] = $this->resolve($request, $server);
        abort_if($this->settings->get('dayz_keys', '1') === '0', 403, 'Copying keys is turned off.');
        abort_unless($this->allows($p, 'file.read') && $this->allows($p, 'file.create'), 403, 'You are not allowed to add files to this server.');
        $files = new WingsFiles($model);
        $vars = $this->variables($model);

        $folders = [];
        try {
            foreach ($files->list('/') as $item) {
                if (! $item['file']) {
                    $folders[strtolower($item['name'])] = $item['name'];
                }
            }
        } catch (Throwable $e) {
            abort(502, $e->getMessage());
        }

        $existing = [];
        foreach ($files->list('/keys') as $item) {
            if ($item['file']) {
                $existing[strtolower($item['name'])] = (int) $item['size'];
            }
        }

        $copied = [];
        $missing = [];
        foreach (['client', 'server'] as $kind) {
            foreach ($this->entries((string) ($vars[$kind]['value'] ?? '')) as $entry) {
                $id = $this->idOf($entry);
                $folder = $this->folderFor($entry, $id, '', $folders);
                if ($folder === null) {
                    $missing[] = $entry;
                    continue;
                }
                foreach (['keys', 'Keys', 'key', 'Key'] as $sub) {
                    $list = [];
                    try {
                        $list = $files->list('/' . $folder . '/' . $sub);
                    } catch (Throwable) {
                        $list = [];
                    }
                    foreach ($list as $key) {
                        if (! $key['file'] || ! str_ends_with(strtolower($key['name']), '.bikey') || $key['size'] > 65536) {
                            continue;
                        }
                        if (($existing[strtolower($key['name'])] ?? -1) === (int) $key['size']) {
                            continue; // already there
                        }
                        try {
                            $content = $files->read('/' . $folder . '/' . $sub . '/' . $key['name'], 65536);
                            if ($content !== '') {
                                $files->write('/keys/' . $key['name'], $content);
                                $copied[] = $key['name'];
                                $existing[strtolower($key['name'])] = (int) $key['size'];
                            }
                        } catch (Throwable) {
                            // next key
                        }
                    }
                    if ($list !== []) {
                        break;
                    }
                }
            }
        }
        if ($copied !== []) {
            $this->log($model, 'server:dayz.keys', ['keys' => $copied]);
        }

        return new JsonResponse(['copied' => $copied, 'missing' => $missing]);
    }

    // ------------------------------------------------------------------ helpers

    /** @return array{0: Server, 1: list<string>} */
    private function resolve(Request $request, string $identifier): array
    {
        /** @var User $user */
        $user = $request->user();
        /** @var Server|null $server */
        $server = Server::query()->where('uuidShort', $identifier)->orWhere('uuid', $identifier)->first();
        abort_if($server === null, 404, 'Server not found.');
        $owner = (int) $server->owner_id === (int) $user->id;
        $permissions = ($owner || $user->root_admin) ? ['*'] : DashboardController::permissionsFor((int) $user->id, (int) $server->id);
        abort_if($permissions === null, 404, 'Server not found.');
        abort_unless($this->settings->dayzFor((int) $server->egg_id), 404, 'DayZ Mods is not enabled for this server.');
        abort_if(in_array(\Pterodactyl\Nexora\ServerStatus::of($server), ['suspended', 'installing', 'install_failed', 'restoring_backup'], true), 409,
            'The server is ' . str_replace('_', ' ', \Pterodactyl\Nexora\ServerStatus::of($server)) . '.');

        return [$server, array_values($permissions)];
    }

    /** @param list<string> $permissions */
    private function allows(array $permissions, string $permission): bool
    {
        return in_array('*', $permissions, true) || in_array($permission, $permissions, true);
    }

    private function steamKey(): string
    {
        return trim($this->settings->get('dayz_steam_client_secret', ''));
    }

    /** "@{id}" (default), "{id}" or "@{name}". */
    private function format(): string
    {
        $f = $this->settings->get('dayz_format', '@{id}');

        return in_array($f, ['@{id}', '{id}', '@{name}'], true) ? $f : '@{id}';
    }

    /**
     * The client and server mod variables of the egg.
     *
     * @return array{client: array{id: int, name: string, value: string, editable: bool, max: int}|null, server: array{id: int, name: string, value: string, editable: bool, max: int}|null}
     */
    private function variables(Server $server): array
    {
        $names = fn (string $key, string $default): array => array_values(array_filter(array_map(
            static fn (string $s): string => strtoupper(trim($s)),
            explode(',', $this->settings->get($key, $default) ?: $default)
        ), static fn (string $s): bool => (bool) preg_match('/^[A-Z0-9_]{1,64}$/', $s)));

        return [
            'client' => $this->variable($server, $names('dayz_variable', 'CLIENT_MODS,MODIFICATIONS,MODS,MOD_LIST')),
            'server' => $this->variable($server, $names('dayz_server_variable', 'SERVERMODS,SERVER_MODS')),
        ];
    }

    /**
     * @param list<string> $names in order of preference
     * @return array{id: int, name: string, value: string, editable: bool, max: int}|null
     */
    private function variable(Server $server, array $names): ?array
    {
        if ($names === []) {
            return null;
        }
        try {
            $rows = DB::table('egg_variables')->where('egg_id', $server->egg_id)->whereIn('env_variable', $names)->get()->keyBy('env_variable');
        } catch (Throwable) {
            return null;
        }
        foreach ($names as $name) {
            $row = $rows[$name] ?? null;
            if ($row === null) {
                continue;
            }
            $value = DB::table('server_variables')->where('server_id', $server->id)->where('variable_id', $row->id)->value('variable_value');
            $rules = is_string($row->rules ?? null) ? $row->rules : (string) json_encode($row->rules ?? '');

            return [
                'id' => (int) $row->id,
                'name' => (string) $row->env_variable,
                'value' => (string) ($value ?? $row->default_value ?? ''),
                'editable' => (bool) ($row->user_editable ?? false),
                'max' => preg_match('/max:(\d+)/', $rules, $m) ? (int) $m[1] : 0,
            ];
        }

        return null;
    }

    /** @return list<string> "@123;@456" → ["@123", "@456"] */
    private function entries(string $value): array
    {
        $out = [];
        foreach (preg_split('/\s*;\s*/', trim($value, " \t\"';")) ?: [] as $part) {
            $part = trim($part);
            if ($part !== '' && preg_match(self::ENTRY, $part)) {
                $out[] = $part;
            }
        }

        return $out;
    }

    /** @param list<array<string, mixed>> $mods */
    private function hasEntry(array $mods, string $entry): bool
    {
        $key = strtolower(ltrim($entry, '@'));
        foreach ($mods as $m) {
            if (strtolower(ltrim((string) $m['entry'], '@')) === $key) {
                return true;
            }
        }

        return false;
    }

    private function idOf(string $entry): ?string
    {
        return preg_match('/^@?(\d{6,12})$/', trim($entry), $m) ? $m[1] : null;
    }

    /** A workshop ID from an ID or a link (…/filedetails/?id=123). */
    private function parseId(string $value): ?string
    {
        $value = trim($value);
        if (preg_match('/[?&]id=(\d{6,12})/', $value, $m) || preg_match('/^@?(\d{6,12})$/', $value, $m)) {
            return $m[1];
        }

        return null;
    }

    /**
     * The folder of a mod in the server root: "@123", "123", the entry itself or "@<title>".
     *
     * @param array<string, string> $folders lower case => real name
     */
    private function folderFor(string $entry, ?string $id, string $title, array $folders): ?string
    {
        $candidates = [strtolower($entry), strtolower(ltrim($entry, '@')), strtolower('@' . ltrim($entry, '@'))];
        if ($id !== null) {
            array_push($candidates, '@' . $id, $id);
        }
        if ($title !== '') {
            $clean = strtolower((string) preg_replace('/[^A-Za-z0-9_\-. ]/', '', $title));
            array_push($candidates, '@' . $clean, '@' . str_replace(' ', '', $clean), '@' . str_replace(' ', '_', $clean));
        }
        foreach ($candidates as $c) {
            if (isset($folders[$c])) {
                return $folders[$c];
            }
        }

        return null;
    }

    /** @return array{disabled: list<array{entry: string, kind: string}>} */
    private function state(WingsFiles $files): array
    {
        try {
            $json = json_decode($files->read(self::STATE_FILE, 262_144), true);
        } catch (Throwable) {
            $json = null;
        }
        $disabled = [];
        foreach ((array) ($json['disabled'] ?? []) as $d) {
            if (is_array($d) && isset($d['entry']) && is_string($d['entry']) && preg_match(self::ENTRY, $d['entry'])) {
                $disabled[] = ['entry' => $d['entry'], 'kind' => ($d['kind'] ?? '') === 'server' ? 'server' : 'client'];
            }
        }

        return ['disabled' => $disabled];
    }

    /**
     * Workshop details (cached 6 hours). Required items come from IPublishedFileService/GetDetails when a key is set.
     *
     * @param list<string> $ids
     * @return array<string, array<string, mixed>>
     */
    private function details(array $ids, bool $withChildren = false): array
    {
        $out = [];
        $missing = [];
        foreach ($ids as $id) {
            $cached = Cache::get('nexora:dayz:item:' . $id);
            if (is_array($cached) && (! $withChildren || array_key_exists('requires', $cached))) {
                $out[$id] = $cached;
            } else {
                $missing[] = $id;
            }
        }
        if ($missing === []) {
            return $out;
        }

        $key = $this->steamKey();
        try {
            foreach (array_chunk($missing, 50) as $chunk) {
                if ($key !== '') {
                    $query = ['key' => $key, 'includechildren' => 'true', 'short_description' => 'true', 'includetags' => 'true'];
                    foreach ($chunk as $i => $id) {
                        $query['publishedfileids[' . $i . ']'] = $id;
                    }
                    $response = Http::timeout(15)->acceptJson()->get('https://api.steampowered.com/IPublishedFileService/GetDetails/v1/', $query);
                } else {
                    $form = ['itemcount' => count($chunk)];
                    foreach ($chunk as $i => $id) {
                        $form['publishedfileids[' . $i . ']'] = $id;
                    }
                    $response = Http::timeout(15)->asForm()->acceptJson()->post('https://api.steampowered.com/ISteamRemoteStorage/GetPublishedFileDetails/v1/', $form);
                }
                if (! $response->successful()) {
                    continue;
                }
                foreach ((array) ($response->json('response.publishedfiledetails') ?? []) as $f) {
                    if (! is_array($f) || (int) ($f['result'] ?? 0) !== 1) {
                        continue;
                    }
                    $app = (int) ($f['consumer_app_id'] ?? $f['consumer_appid'] ?? self::APP_ID);
                    if ($app !== self::APP_ID && $app !== 221080) {
                        continue; // not a DayZ item
                    }
                    $card = $this->card($f);
                    if ($key !== '') {
                        $card['requires'] = array_values(array_map(static fn ($c): string => (string) ($c['publishedfileid'] ?? ''), array_filter((array) ($f['children'] ?? []), 'is_array')));
                    }
                    Cache::put('nexora:dayz:item:' . $card['id'], $card, now()->addHours(6));
                    $out[$card['id']] = $card;
                }
            }
        } catch (Throwable) {
            // details are optional: the list still works with IDs only
        }

        return $out;
    }

    /** @param array<string, mixed> $f @return array<string, mixed> */
    private function card(array $f): array
    {
        $tags = [];
        foreach ((array) ($f['tags'] ?? []) as $t) {
            $tag = is_array($t) ? (string) ($t['tag'] ?? $t['display_name'] ?? '') : (string) $t;
            if ($tag !== '' && count($tags) < 4) {
                $tags[] = $tag;
            }
        }
        $description = (string) ($f['short_description'] ?? $f['file_description'] ?? $f['description'] ?? '');
        $description = trim((string) preg_replace('/\[[^\]]{1,40}\]/', '', $description));

        return [
            'id' => (string) ($f['publishedfileid'] ?? ''),
            'title' => mb_substr((string) ($f['title'] ?? ''), 0, 120),
            'preview' => (string) ($f['preview_url'] ?? ''),
            'size' => (int) ($f['file_size'] ?? 0),
            'updated' => isset($f['time_updated']) ? gmdate('Y-m-d\TH:i:s\Z', (int) $f['time_updated']) : null,
            'subscriptions' => (int) ($f['subscriptions'] ?? $f['lifetime_subscriptions'] ?? 0),
            'description' => mb_substr($description, 0, 220),
            'tags' => $tags,
            'url' => 'https://steamcommunity.com/sharedfiles/filedetails/?id=' . (string) ($f['publishedfileid'] ?? ''),
        ];
    }

    /** @param array<string, mixed> $props */
    private function log(Server $server, string $event, array $props): void
    {
        try {
            if (class_exists('\Pterodactyl\Facades\Activity')) {
                \Pterodactyl\Facades\Activity::event($event)->subject($server)->property(['nexora' => 'dayz-mods'] + $props)->log();
            }
        } catch (Throwable) {
            // activity is best effort
        }
    }
}
