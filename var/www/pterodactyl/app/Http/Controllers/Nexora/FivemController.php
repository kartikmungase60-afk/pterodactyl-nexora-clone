<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:5fe7c7d9a2
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Pterodactyl\Nexora\NexoraSettings;
use Pterodactyl\Nexora\WingsFiles;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;
use RuntimeException;
use Throwable;

/**
 * FiveM Manager addon (formerly FiveM Artifacts): lists the FXServer builds (Recommended / Latest /
 * Optional / Critical) from the Cfx.re changelog API and updates a server to one of them, and manages
 * the game build, txAdmin and the server cache.
 *
 *   GET  /nexora/api/servers/{server}/fivem
 *   POST /nexora/api/servers/{server}/fivem/update      {channel} or {build}
 *   GET  /nexora/api/servers/{server}/fivem/manager     game build, txAdmin, cache (the tiles on top)
 *   POST /nexora/api/servers/{server}/fivem/game-build  {build}     sv_enforceGameBuild in server.cfg
 *   POST /nexora/api/servers/{server}/fivem/txadmin     {enabled}   the egg's TXADMIN_ENABLE variable
 *   POST /nexora/api/servers/{server}/fivem/cache       clears the cache folder (server stopped)
 *
 * Updating puts the build's download link in the egg's Download URL variable and reinstalls
 * the server: the egg's install script downloads and unpacks FXServer with real tar (so the
 * symlinks in the artifact survive), keeps resources, server.cfg and txData.
 */
class FivemController extends Controller
{
    private const string API = 'https://changelogs-live.fivem.net/api/changelog/versions/linux/server';

    private const array CHANNELS = [
        'recommended' => ['Recommended', 'The build Cfx.re recommends for live servers.'],
        'latest' => ['Latest', 'The newest build: newest features and fixes, can have new bugs.'],
        'optional' => ['Optional', 'A newer build that is tested but not yet recommended.'],
        'critical' => ['Critical', 'The oldest build that is still allowed to run.'],
    ];

    /** Directory listing of every Linux build (needs a non-browser user agent, browsers get a redirect). */
    private const string LISTING = 'https://runtime.fivem.net/artifacts/fivem/build_proot_linux/master/';

    /** Builds shown at most (newest first). */
    private const int MAX_BUILDS = 400;

    /** Only artifacts from the official server can be installed. */
    private const string ALLOWED_URL = '#^https://runtime\.fivem\.net/artifacts/fivem/build_proot_linux/master/\d+-[0-9a-f]{40}/fx\.tar\.xz$#';

    /** Game builds (sv_enforceGameBuild) with the update they belong to. */
    private const array GAME_BUILDS = [
        'fivem' => [
            '1604' => 'Default (Arena War era)', '2060' => 'Los Santos Summer Special', '2189' => 'Cayo Perico Heist',
            '2372' => 'Los Santos Tuners', '2545' => 'The Contract', '2612' => 'The Contract (update)', '2699' => 'The Criminal Enterprises',
            '2802' => 'Los Santos Drug Wars', '2944' => 'San Andreas Mercenaries', '3095' => 'The Chop Shop', '3258' => 'Bottom Dollar Bounties',
            '3323' => 'Bottom Dollar Bounties (update)', '3407' => 'Agents of Sabotage', '3570' => 'Money Fronts',
        ],
        'redm' => ['1311' => 'Default', '1355' => 'Update 1355', '1436' => 'Blood Money', '1491' => 'Update 1491'],
    ];

    public function __construct(private NexoraSettings $settings) {}

    public function show(Request $request, string $server): JsonResponse
    {
        [$model, $canUpdate] = $this->resolve($request, $server);

        $variable = $this->variable($model);
        $current = $variable['value'] !== '' ? $this->buildOf($variable['value']) : '';

        try {
            $data = $this->changelog();
        } catch (Throwable $e) {
            return new JsonResponse([
                'error' => 'The FiveM build list could not be loaded: ' . mb_substr($e->getMessage(), 0, 160),
                'current' => ['build' => $current, 'url' => $variable['value']],
                'channels' => [],
                'builds' => [],
                'can_update' => false,
            ]);
        }

        $support = is_array($data['support_policy'] ?? null) ? $data['support_policy'] : [];
        $eol = is_array($data['support_policy_eol'] ?? null) ? $data['support_policy_eol'] : [];

        $channels = [];
        foreach ($this->enabledChannels() as $id) {
            $url = (string) ($data[$id . '_download'] ?? '');
            if (! preg_match(self::ALLOWED_URL, $url)) {
                continue;
            }
            $build = (string) ($data[$id] ?? $this->buildOf($url));
            $channels[] = [
                'id' => $id,
                'label' => self::CHANNELS[$id][0],
                'text' => self::CHANNELS[$id][1],
                'build' => $build,
                'txadmin' => (string) ($data[$id . '_txadmin'] ?? ''),
                'current' => $current !== '' && $current === $build,
                'supported_until' => $this->dateFor($support, $build),
            ];
        }

        $builds = [];
        $listingError = '';
        if ($this->settings->get('fivem_all_builds', '1') === '1') {
            try {
                $builds = $this->allBuilds($data, $current);
            } catch (Throwable $e) {
                $listingError = 'The full build list could not be loaded, only the main builds are shown.';
            }
        }
        if ($builds === []) {
            $builds = $this->channelBuilds($data, $current);
        }

        $status = 'unknown';
        if ($current !== '') {
            $status = 'supported';
            $critical = (int) ($data['critical'] ?? 0);
            if ($critical > 0 && (int) $current < $critical) {
                $status = 'unsupported';
            } elseif ($this->dateFor($eol, $current) !== '') {
                $status = 'eol';
            }
        }

        return new JsonResponse([
            'current' => [
                'build' => $current,
                'status' => $status,
                'supported_until' => $current !== '' ? $this->dateFor($support, $current) : '',
                'eol' => $current !== '' ? $this->dateFor($eol, $current) : '',
            ],
            'channels' => $channels,
            'builds' => $builds,
            'listing_error' => $listingError,
            'can_update' => $canUpdate && $variable['exists'],
            'missing_variable' => ! $variable['exists'] ? $this->variableName() : '',
            'server_status' => \Pterodactyl\Nexora\ServerStatus::of($model),
            'clean' => $this->settings->bool('fivem_clean'),
            'clear_cache' => $this->settings->bool('fivem_clear_cache'),
        ]);
    }

    public function update(Request $request, string $server): JsonResponse
    {
        [$model, $canUpdate] = $this->resolve($request, $server);
        abort_unless($canUpdate, 403, 'You are not allowed to update this server.');
        abort_if(in_array(\Pterodactyl\Nexora\ServerStatus::of($model), ['installing', 'restoring_backup', 'suspended'], true), 409, 'The server is busy or suspended.');

        $channel = (string) $request->input('channel', '');
        $wanted = (string) $request->input('build', '');
        abort_unless(in_array($channel, $this->enabledChannels(), true) || preg_match('/^\d{3,7}$/', $wanted), 422, 'Choose a build.');

        $variable = $this->variable($model);
        abort_unless($variable['exists'], 422, 'This egg has no "' . $this->variableName() . '" variable, so the build cannot be changed. Ask an administrator.');

        try {
            $data = $this->changelog(true);
        } catch (Throwable $e) {
            abort(502, 'The FiveM build list could not be loaded. Try again in a minute.');
        }
        if ($wanted !== '') {
            $url = '';
            foreach (array_keys(self::CHANNELS) as $id) {
                if ((string) ($data[$id] ?? '') === $wanted) {
                    $url = (string) ($data[$id . '_download'] ?? '');
                    $channel = $id;
                    break;
                }
            }
            if ($url === '') {
                $channel = 'build';
                try {
                    $url = $this->listing()[$wanted]['url'] ?? '';
                } catch (Throwable) {
                    abort(502, 'The FiveM build list could not be loaded. Try again in a minute.');
                }
            }
            abort_if($url === '', 422, 'Build ' . $wanted . ' was not found.');
            $critical = (int) ($data['critical'] ?? 0);
            abort_if($critical > 0 && (int) $wanted < $critical, 422, 'Build ' . $wanted . ' is older than the critical build ' . $critical . ', so it would not start.');
        } else {
            $url = (string) ($data[$channel . '_download'] ?? '');
        }
        abort_unless((bool) preg_match(self::ALLOWED_URL, $url), 502, 'Cfx.re did not return a valid download for this build.');
        $build = $this->buildOf($url);

        // Old files first: a fresh artifact folder and an empty cache.
        $files = new WingsFiles($model);
        $remove = [];
        if ($this->settings->bool('fivem_clean')) {
            $remove[] = 'alpine';
        }
        if ($this->settings->bool('fivem_clear_cache')) {
            $remove[] = 'cache';
        }
        if ($remove !== []) {
            try {
                $files->delete('/', $remove);
            } catch (Throwable $e) {
                // The server may not have these folders yet; never block the update for it.
                report($e);
            }
        }

        DB::table('server_variables')->updateOrInsert(
            ['server_id' => $model->id, 'variable_id' => $variable['id']],
            ['variable_value' => $url, 'updated_at' => now()]
        );

        try {
            $this->reinstall($model);
        } catch (Throwable $e) {
            report($e);
            abort(500, 'The build was set but the reinstall could not be started: ' . mb_substr($e->getMessage(), 0, 160));
        }

        $this->log($request, $model, $build, $channel);

        return new JsonResponse(['build' => $build, 'channel' => $channel]);
    }

    // ------------------------------------------------------------------ manager (tiles)

    public function manager(Request $request, string $server): JsonResponse
    {
        [$model, $canUpdate, $p] = $this->resolve($request, $server);
        $files = new WingsFiles($model);
        $state = $files->state();

        $variable = $this->variable($model);
        $installed = $variable['value'] !== '' ? $this->buildOf($variable['value']) : '';

        $game = $this->gameKind($model);
        $cfg = $this->allows($p, 'file.read') ? $this->cfgFile($model, $files) : null;
        $build = $this->gameBuildInfo($model, $cfg);

        $tx = $this->txadminInfo($model);
        $cache = $this->allows($p, 'file.read') ? $this->cacheInfo($model, $files, $cfg) : ['paths' => [], 'items' => 0];

        $options = [];
        foreach (self::GAME_BUILDS[$game] as $number => $label) {
            $options[] = ['build' => (string) $number, 'label' => $label];
        }

        return new JsonResponse([
            'state' => $state,
            'installed' => ['build' => $installed, 'url' => $variable['value']],
            'game' => $game,
            'game_build' => [
                'value' => $build['value'],
                'source' => $build['source'],
                'file' => $build['file'],
                'variable' => $build['variable'],
                'options' => $options,
                'can' => $this->settings->get('fivem_game_build', '1') !== '0' && $build['editable'] && $this->allows($p, $build['variable'] !== '' ? 'startup.update' : 'file.update'),
                'enabled' => $this->settings->get('fivem_game_build', '1') !== '0',
            ],
            'txadmin' => $tx + [
                'can' => $this->settings->get('fivem_txadmin', '1') !== '0' && $tx['exists'] && $this->allows($p, 'startup.update') && ($tx['editable'] || (bool) $request->user()?->root_admin),
                'shown' => $this->settings->get('fivem_txadmin', '1') !== '0',
            ],
            'cache' => $cache + [
                'can' => $this->settings->get('fivem_cache', '1') !== '0' && $this->allows($p, 'file.delete') && $cache['paths'] !== [],
                'shown' => $this->settings->get('fivem_cache', '1') !== '0',
            ],
            'can_update' => $canUpdate && $variable['exists'],
            'can_restart' => $this->allows($p, 'control.restart'),
        ]);
    }

    public function setGameBuild(Request $request, string $server): JsonResponse
    {
        [$model, , $p] = $this->resolve($request, $server);
        abort_if($this->settings->get('fivem_game_build', '1') === '0', 403, 'Changing the game build is turned off.');
        $data = $request->validate(['build' => ['required', 'string', 'regex:/^\d{3,5}$/']]);

        $files = new WingsFiles($model);
        $cfg = $this->cfgFile($model, $files);
        $info = $this->gameBuildInfo($model, $cfg);
        abort_unless($info['editable'], 422, 'The game build is set in the startup command of this egg, so it can not be changed here.');

        if ($info['variable'] !== '') {
            abort_unless($this->allows($p, 'startup.update'), 403, 'You are not allowed to change the startup of this server.');
            $id = DB::table('egg_variables')->where('egg_id', $model->egg_id)->where('env_variable', $info['variable'])->value('id');
            abort_if($id === null, 422, 'The game build variable was not found.');
            DB::table('server_variables')->updateOrInsert(
                ['server_id' => $model->id, 'variable_id' => $id],
                ['variable_value' => $data['build'], 'updated_at' => now(), 'created_at' => now()]
            );
        } else {
            abort_unless($this->allows($p, 'file.read') && $this->allows($p, 'file.update'), 403, 'You are not allowed to change files of this server.');
            abort_if($cfg === null, 422, 'No server.cfg was found (looked in txData/<profile>/server.cfg and server.cfg).');
            $content = $this->writeGameBuild($cfg['content'], $data['build']);
            try {
                $files->write('/' . $cfg['path'], $content);
            } catch (Throwable $e) {
                abort(502, $e->getMessage());
            }
        }
        $this->activity($model, 'server:fivem.game-build', ['build' => $data['build']]);

        return new JsonResponse(['build' => $data['build']]);
    }

    public function setTxadmin(Request $request, string $server): JsonResponse
    {
        [$model, , $p] = $this->resolve($request, $server);
        abort_if($this->settings->get('fivem_txadmin', '1') === '0', 403, 'The txAdmin switch is turned off.');
        abort_unless($this->allows($p, 'startup.update'), 403, 'You are not allowed to change the startup of this server.');
        $data = $request->validate(['enabled' => ['required', 'boolean']]);

        $tx = $this->txadminInfo($model);
        abort_unless($tx['exists'], 422, 'This egg has no "' . $tx['variable'] . '" variable.');
        abort_unless($tx['editable'] || (bool) $request->user()?->root_admin, 403, 'The txAdmin variable of this egg can not be changed by users.');

        $row = DB::table('egg_variables')->where('egg_id', $model->egg_id)->where('env_variable', $tx['variable'])->first();
        $rules = is_string($row->rules ?? null) ? $row->rules : (string) json_encode($row->rules ?? '');
        $words = preg_match('/in:([^|"]+)/', $rules, $m) ? array_map('trim', explode(',', $m[1])) : [];
        $on = in_array('true', $words, true) ? 'true' : '1';
        $off = in_array('false', $words, true) ? 'false' : '0';
        $value = $data['enabled'] ? $on : $off;

        DB::table('server_variables')->updateOrInsert(
            ['server_id' => $model->id, 'variable_id' => $row->id],
            ['variable_value' => $value, 'updated_at' => now(), 'created_at' => now()]
        );
        $this->activity($model, 'server:startup.edit', ['variable' => $tx['variable'], 'value' => $value, 'nexora' => 'fivem-manager']);

        return new JsonResponse(['enabled' => (bool) $data['enabled']]);
    }

    public function clearCache(Request $request, string $server): JsonResponse
    {
        [$model, , $p] = $this->resolve($request, $server);
        abort_if($this->settings->get('fivem_cache', '1') === '0', 403, 'Clearing the cache is turned off.');
        abort_unless($this->allows($p, 'file.delete'), 403, 'You are not allowed to delete files of this server.');

        $files = new WingsFiles($model);
        $state = $files->state();
        abort_unless(in_array($state, ['offline'], true), 409, 'Stop the server first.');

        $cache = $this->cacheInfo($model, $files, $this->cfgFile($model, $files));
        abort_if($cache['paths'] === [], 422, 'This server has no cache folder.');
        $removed = [];
        foreach ($cache['paths'] as $path) {
            $parent = str_contains($path, '/') ? '/' . substr($path, 0, (int) strrpos($path, '/')) : '/';
            try {
                $files->delete($parent, [basename($path)]);
                $removed[] = $path;
            } catch (Throwable $e) {
                abort(502, $e->getMessage());
            }
        }
        $this->activity($model, 'server:fivem.cache-clear', ['paths' => $removed]);

        return new JsonResponse(['removed' => $removed]);
    }

    /** @param list<string> $permissions */
    private function allows(array $permissions, string $permission): bool
    {
        return in_array('*', $permissions, true) || in_array($permission, $permissions, true);
    }

    private function gameKind(Server $server): string
    {
        $egg = strtolower((string) DB::table('eggs')->where('id', $server->egg_id)->value('name'));
        $startup = strtolower((string) ($server->startup ?? ''));

        return str_contains($egg, 'redm') || str_contains($startup, 'gamename rdr3') ? 'redm' : 'fivem';
    }

    /** txData profile name: +set serverProfile default in the startup command. */
    private function profile(Server $server): string
    {
        $startup = (string) ($server->startup ?? '');
        if (preg_match('/serverProfile\s+"?([A-Za-z0-9_.-]{1,48})"?/', $startup, $m) && ! str_contains($m[1], '{{') && ! str_contains($m[1], '..')) {
            return $m[1];
        }

        return 'default';
    }

    /**
     * The server.cfg FXServer runs: the admin's path, txData/<profile>/server.cfg (txAdmin) or server.cfg.
     *
     * @return array{path: string, content: string}|null
     */
    private function cfgFile(Server $server, WingsFiles $files): ?array
    {
        $custom = trim($this->settings->get('fivem_cfg', ''), " \t/");
        $candidates = [];
        if ($custom !== '' && ! str_contains($custom, '..') && preg_match('#^[A-Za-z0-9._/-]+$#', $custom)) {
            $candidates[] = $custom;
        }
        array_push($candidates, 'txData/' . $this->profile($server) . '/server.cfg', 'server.cfg', 'server-data/server.cfg');
        foreach (array_unique($candidates) as $path) {
            try {
                $content = $files->read('/' . $path, 1_048_576);
            } catch (Throwable) {
                continue;
            }
            if ($content !== '') {
                return ['path' => $path, 'content' => $content];
            }
        }

        return null;
    }

    /**
     * Where sv_enforceGameBuild comes from: the startup command (a number or an egg variable) or server.cfg.
     *
     * @param array{path: string, content: string}|null $cfg
     * @return array{value: string, source: string, file: string, variable: string, editable: bool}
     */
    private function gameBuildInfo(Server $server, ?array $cfg): array
    {
        $startup = (string) ($server->startup ?? '');
        if (preg_match('/sv_enforceGameBuild\s+"?(\{\{\s*([A-Z0-9_]+)\s*\}\}|\d+)/i', $startup, $m)) {
            if (! empty($m[2])) {
                $id = DB::table('egg_variables')->where('egg_id', $server->egg_id)->where('env_variable', $m[2])->first();
                $value = $id !== null ? (string) (DB::table('server_variables')->where('server_id', $server->id)->where('variable_id', $id->id)->value('variable_value') ?? $id->default_value ?? '') : '';

                return ['value' => $value, 'source' => 'variable', 'file' => '', 'variable' => $id !== null ? $m[2] : '', 'editable' => $id !== null];
            }

            return ['value' => $m[1], 'source' => 'startup', 'file' => '', 'variable' => '', 'editable' => false];
        }
        $value = '';
        if ($cfg !== null && preg_match('/^[ \t]*(?:\+?set[sr]?[ \t]+)?sv_enforceGameBuild[ \t]+"?(\d+)"?/mi', $cfg['content'], $m)) {
            $value = $m[1];
        }

        return ['value' => $value, 'source' => 'cfg', 'file' => $cfg['path'] ?? '', 'variable' => '', 'editable' => $cfg !== null];
    }

    /** server.cfg with sv_enforceGameBuild set to $build (the line is replaced, or added once). */
    private function writeGameBuild(string $content, string $build): string
    {
        $line = 'set sv_enforceGameBuild ' . $build;
        $pattern = '/^[ \t]*(?:\+?set[sr]?[ \t]+)?sv_enforceGameBuild[ \t]+"?\d*"?[^\r\n]*/mi';
        if (preg_match($pattern, $content)) {
            $done = false;

            return (string) preg_replace_callback($pattern, function () use (&$done, $line): string {
                if ($done) {
                    return '# ' . $line . ' (duplicate removed by Nexora)';
                }
                $done = true;

                return $line;
            }, $content);
        }
        $eol = str_contains($content, "\r\n") ? "\r\n" : "\n";

        return rtrim($content) . $eol . $eol . '# Game build (Nexora: FiveM Manager)' . $eol . $line . $eol;
    }

    /** @return array{exists: bool, variable: string, enabled: bool, editable: bool, port: int, port_source: string, allocated: bool, url: string} */
    private function txadminInfo(Server $server): array
    {
        $name = trim($this->settings->get('fivem_txadmin_variable', 'TXADMIN_ENABLE'));
        $name = preg_match('/^[A-Z0-9_]{1,64}$/i', $name) ? $name : 'TXADMIN_ENABLE';
        $row = DB::table('egg_variables')->where('egg_id', $server->egg_id)->where('env_variable', $name)->first();
        $enabled = false;
        if ($row !== null) {
            $value = (string) (DB::table('server_variables')->where('server_id', $server->id)->where('variable_id', $row->id)->value('variable_value') ?? $row->default_value ?? '');
            $enabled = in_array(strtolower(trim($value)), ['1', 'true', 'yes', 'on'], true);
        }

        // Port: TXADMIN_PORT variable, then +set txAdminPort in the startup command, then the txAdmin default.
        $port = 40120;
        $source = 'default';
        $startup = (string) ($server->startup ?? '');
        $portVar = DB::table('egg_variables')->where('egg_id', $server->egg_id)->whereIn('env_variable', ['TXADMIN_PORT', 'TXHOST_TXA_PORT', 'TX_PORT'])->first();
        if ($portVar !== null) {
            $v = (string) (DB::table('server_variables')->where('server_id', $server->id)->where('variable_id', $portVar->id)->value('variable_value') ?? $portVar->default_value ?? '');
            if (ctype_digit($v) && (int) $v > 0 && (int) $v < 65536) {
                $port = (int) $v;
                $source = (string) $portVar->env_variable;
            }
        } elseif (preg_match('/txAdminPort\s+"?(\d{2,5})/i', $startup, $m)) {
            $port = (int) $m[1];
            $source = 'startup';
        }

        $allocation = DB::table('allocations')->where('server_id', $server->id)->where('port', $port)->first();
        $url = '';
        if ($allocation !== null) {
            $host = (string) ($allocation->ip_alias ?: $allocation->ip);
            if ($host === '0.0.0.0' || $host === '') {
                $host = (string) ($server->node?->fqdn ?? '');
            }
            $url = $host !== '' ? 'http://' . (str_contains($host, ':') ? '[' . $host . ']' : $host) . ':' . $port : '';
        }

        return [
            'exists' => $row !== null,
            'variable' => $name,
            'enabled' => $enabled,
            'editable' => (bool) ($row->user_editable ?? false),
            'port' => $port,
            'port_source' => $source,
            'allocated' => $allocation !== null,
            'url' => $url,
        ];
    }

    /**
     * Cache folders FXServer uses: txData/<profile>/cache (txAdmin) and cache next to server.cfg.
     *
     * @param array{path: string, content: string}|null $cfg
     * @return array{paths: list<string>, items: int}
     */
    private function cacheInfo(Server $server, WingsFiles $files, ?array $cfg): array
    {
        $dirs = ['txData/' . $this->profile($server), ''];
        if ($cfg !== null && str_contains($cfg['path'], '/')) {
            array_unshift($dirs, substr($cfg['path'], 0, (int) strrpos($cfg['path'], '/')));
        }
        $paths = [];
        $items = 0;
        foreach (array_unique($dirs) as $dir) {
            try {
                foreach ($files->list('/' . $dir) as $item) {
                    if (! $item['file'] && strtolower($item['name']) === 'cache') {
                        $path = ltrim($dir . '/' . $item['name'], '/');
                        $paths[] = $path;
                        try {
                            $items += count($files->list('/' . $path));
                        } catch (Throwable) {
                            // count is a nice-to-have
                        }
                    }
                }
            } catch (Throwable) {
                continue;
            }
        }

        return ['paths' => array_values(array_unique($paths)), 'items' => $items];
    }

    /** @param array<string, mixed> $props */
    private function activity(Server $server, string $event, array $props): void
    {
        try {
            if (class_exists('\Pterodactyl\Facades\Activity')) {
                \Pterodactyl\Facades\Activity::event($event)->subject($server)->property(['nexora' => 'fivem-manager'] + $props)->log();
            }
        } catch (Throwable) {
            // activity is best effort
        }
    }

    // ------------------------------------------------------------------ helpers

    /** @return array{0: Server, 1: bool, 2: list<string>} the server, whether the user may update it, and the permissions */
    private function resolve(Request $request, string $identifier): array
    {
        /** @var User $user */
        $user = $request->user();
        /** @var Server|null $server */
        $server = Server::query()->where('uuidShort', $identifier)->orWhere('uuid', $identifier)->first();
        abort_if($server === null, 404, 'Server not found.');
        // 1.79.0: access first. Before, the "addon not enabled" / "server is suspended" answers came before the access
        // check, so anyone signed in could find out which servers exist and their state from the error message.
        abort_unless($user->root_admin || (int) $server->owner_id === (int) $user->id || DashboardController::permissionsFor((int) $user->id, (int) $server->id) !== null, 404, 'Server not found.');
        abort_unless($this->settings->fivemFor((int) $server->egg_id), 404, 'FiveM Manager is not enabled for this server.');

        if ($user->root_admin || (int) $server->owner_id === (int) $user->id) {
            return [$server, true, ['*']];
        }
        $permissions = DashboardController::permissionsFor((int) $user->id, (int) $server->id);
        abort_if($permissions === null, 404, 'Server not found.');

        $can = $this->settings->bool('fivem_subusers') && (in_array('*', $permissions, true) || in_array('settings.reinstall', $permissions, true));

        return [$server, $can, array_values($permissions)];
    }

    /** @return list<string> */
    private function enabledChannels(): array
    {
        $wanted = array_map('trim', explode(',', strtolower($this->settings->get('fivem_channels', 'recommended,latest,optional,critical'))));
        $out = array_values(array_filter(array_keys(self::CHANNELS), fn (string $c): bool => in_array($c, $wanted, true)));

        return $out === [] ? ['recommended'] : $out;
    }

    /** @return array<string, mixed> */
    private function changelog(bool $fresh = false): array
    {
        $key = 'nexora:fivem:changelog';
        if ($fresh) {
            Cache::forget($key);
        }

        return Cache::remember($key, now()->addMinutes(10), function (): array {
            $response = Http::timeout(15)->acceptJson()->withUserAgent('Nexora-Panel-Theme')->get(self::API);
            $response->throw();
            $json = $response->json();
            if (! is_array($json) || ! isset($json['recommended_download'])) {
                throw new RuntimeException('unexpected response');
            }

            return $json;
        });
    }

    /**
     * Every build Cfx.re publishes, newest first, down to the critical build (older ones are not allowed to start).
     *
     * @param array<string, mixed> $data changelog
     * @return list<array<string, mixed>>
     */
    private function allBuilds(array $data, string $current): array
    {
        $listing = $this->listing();
        $critical = (int) ($data['critical'] ?? 0);
        $tags = $this->tagsByBuild($data);
        $eol = is_array($data['support_policy_eol'] ?? null) ? $data['support_policy_eol'] : [];

        // Channel builds always appear, even if the listing is a little behind.
        foreach (array_keys(self::CHANNELS) as $id) {
            $url = (string) ($data[$id . '_download'] ?? '');
            $b = (string) ($data[$id] ?? '');
            if ($b !== '' && ! isset($listing[$b]) && preg_match(self::ALLOWED_URL, $url)) {
                $listing[$b] = ['url' => $url, 'date' => ''];
            }
        }
        krsort($listing, SORT_NUMERIC);

        $out = [];
        foreach ($listing as $build => $info) {
            $build = (string) $build;
            if ($critical > 0 && (int) $build < $critical) {
                continue;
            }
            $out[] = [
                'build' => $build,
                'url' => $info['url'],
                'date' => $info['date'],
                'tags' => $tags[$build] ?? [],
                'current' => $current === $build,
                'eol' => $this->dateFor($eol, $build),
            ];
            if (count($out) >= self::MAX_BUILDS) {
                break;
            }
        }

        return $out;
    }

    /**
     * Only the channel builds (used when the full list is off or cannot be loaded).
     *
     * @param array<string, mixed> $data
     * @return list<array<string, mixed>>
     */
    private function channelBuilds(array $data, string $current): array
    {
        $tags = $this->tagsByBuild($data);
        $eol = is_array($data['support_policy_eol'] ?? null) ? $data['support_policy_eol'] : [];
        $out = [];
        foreach ($this->enabledChannels() as $id) {
            $url = (string) ($data[$id . '_download'] ?? '');
            $b = (string) ($data[$id] ?? $this->buildOf($url));
            if (isset($out[$b]) || ! preg_match(self::ALLOWED_URL, $url)) {
                continue;
            }
            $out[$b] = ['build' => $b, 'url' => $url, 'date' => '', 'tags' => $tags[$b] ?? [], 'current' => $current === $b, 'eol' => $this->dateFor($eol, $b)];
        }
        krsort($out, SORT_NUMERIC);

        return array_values($out);
    }

    /**
     * @param array<string, mixed> $data
     * @return array<string, list<string>> build => channel ids
     */
    private function tagsByBuild(array $data): array
    {
        $tags = [];
        foreach ($this->enabledChannels() as $id) {
            $b = (string) ($data[$id] ?? '');
            if ($b !== '') {
                $tags[$b][] = $id;
            }
        }

        return $tags;
    }

    /**
     * Parses the artifact directory listing.
     *
     * @return array<string, array{url: string, date: string}> build => download + publish date (ISO, may be empty)
     */
    private function listing(bool $fresh = false): array
    {
        $key = 'nexora:fivem:listing';
        if ($fresh) {
            Cache::forget($key);
        }

        return Cache::remember($key, now()->addMinutes(20), function (): array {
            $response = Http::timeout(20)->withUserAgent('curl/8.5.0')->withHeaders(['Accept' => '*/*'])->get(self::LISTING);
            $response->throw();
            $html = (string) $response->body();

            if (! preg_match_all('#(\d{3,7})-([0-9a-f]{40})/fx\.tar\.xz#', $html, $m, PREG_SET_ORDER | PREG_OFFSET_CAPTURE)) {
                throw new RuntimeException('no builds in the listing');
            }
            $out = [];
            foreach ($m as $i => $hit) {
                $build = $hit[1][0];
                if (isset($out[$build])) {
                    continue;
                }
                // The publish date follows the link in the same row (never read into the next row).
                $start = $hit[0][1] + strlen($hit[0][0]);
                $end = isset($m[$i + 1]) ? $m[$i + 1][0][1] : $start + 700;
                $after = substr($html, $start, max(0, min(700, $end - $start)));
                $date = '';
                if (preg_match('#(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)#', $after, $d)) {
                    $ts = strtotime($d[1] . ' ' . $d[2] . ' UTC');
                    $date = $ts !== false ? gmdate('Y-m-d\TH:i:s\Z', $ts) : '';
                } elseif (preg_match('#>\s*([A-Z][a-z]{2,8}\.? \d{1,2},? \d{4}(?:,? \d{1,2}:\d{2}(?::\d{2})?)?)\s*<#', $after, $d)) {
                    $ts = strtotime($d[1] . ' UTC');
                    $date = $ts !== false ? gmdate('Y-m-d\TH:i:s\Z', $ts) : '';
                }
                $out[$build] = ['url' => self::LISTING . $build . '-' . $hit[2][0] . '/fx.tar.xz', 'date' => $date];
            }

            return $out;
        });
    }

    private function buildOf(string $url): string
    {
        return preg_match('#/(\d+)-[0-9a-f]{40}/#', $url, $m) ? $m[1] : '';
    }

    /** @param array<array-key, mixed> $map build => date */
    private function dateFor(array $map, string $build): string
    {
        $value = $map[$build] ?? '';

        return is_string($value) ? mb_substr($value, 0, 40) : '';
    }

    private function variableName(): string
    {
        $name = trim($this->settings->get('fivem_variable', 'DOWNLOAD_URL'));

        return preg_match('/^[A-Z0-9_]{1,64}$/i', $name) ? $name : 'DOWNLOAD_URL';
    }

    /** @return array{exists: bool, id: int, value: string} */
    private function variable(Server $server): array
    {
        try {
            $id = DB::table('egg_variables')->where('egg_id', $server->egg_id)->where('env_variable', $this->variableName())->value('id');
        } catch (Throwable) {
            $id = null;
        }
        if ($id === null) {
            return ['exists' => false, 'id' => 0, 'value' => ''];
        }
        $value = (string) (DB::table('server_variables')->where('server_id', $server->id)->where('variable_id', $id)->value('variable_value') ?? '');

        return ['exists' => true, 'id' => (int) $id, 'value' => $value];
    }

    /** Works with the panel's reinstall action (v2) and the older ReinstallServerService (v1). */
    private function reinstall(Server $server): void
    {
        $contract = '\Pterodactyl\Contracts\Servers\ReinstallsServers';
        $service = '\Pterodactyl\Services\Servers\ReinstallServerService';
        if (interface_exists($contract)) {
            app($contract)->reinstall($server);

            return;
        }
        if (class_exists($service)) {
            app($service)->handle($server);

            return;
        }
        throw new RuntimeException('this panel version has no reinstall service');
    }

    private function log(Request $request, Server $server, string $build, string $channel): void
    {
        try {
            if (class_exists('\Pterodactyl\Facades\Activity')) {
                \Pterodactyl\Facades\Activity::event('server:reinstall')
                    ->subject($server)
                    ->property(['nexora' => 'fivem-artifacts', 'build' => $build, 'channel' => $channel])
                    ->log();
            }
        } catch (Throwable) {
            // activity is best effort
        }
    }
}
