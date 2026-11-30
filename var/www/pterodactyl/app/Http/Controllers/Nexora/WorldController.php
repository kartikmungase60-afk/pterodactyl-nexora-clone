<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:18655cc0fb
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;
use Pterodactyl\Nexora\NexoraSettings;
use Pterodactyl\Nexora\WingsFiles;
use Pterodactyl\Nexora\WorldSources;
use RuntimeException;
use Throwable;

/**
 * World Manager addon (Theme Editor → Addons): installs a Minecraft world from a ZIP link onto the server.
 * The admin keeps a library of worlds and picks the eggs it is shown for; users can also paste their own
 * direct ZIP link when the admin allows it. The node downloads and unpacks the world itself (Wings), the
 * old world is kept as a backup folder or deleted, as chosen in the editor.
 *
 * Same step protocol as Versions Manager: install() makes a plan, the page runs step() for every step
 * and calls check() while a long step (stop, download) is pending.
 */
class WorldController extends Controller
{
    private const string ZIP = 'nexora-world.zip';

    public function __construct(private NexoraSettings $settings) {}

    /** The world library, the folder name of the world and what the user may do. */
    public function index(Request $request, string $server): JsonResponse
    {
        [$model, $can] = $this->resolve($request, $server);

        return $this->guard(function () use ($model, $can): array {
            return [
                'worlds' => array_map(
                    static fn (array $w): array => ['id' => $w['id'], 'name' => $w['name'], 'description' => $w['description'], 'image' => $w['image']],
                    $this->settings->worldLibrary()
                ),
                'level' => $this->level(new WingsFiles($model)),
                'can' => $can,
                'curseforge' => $this->sources()->configured(),
                'allow_url' => $this->settings->bool('world_custom_url'),
                'mode' => $this->settings->get('world_old') === 'delete' ? 'delete' : 'backup',
                'autostart' => $this->settings->bool('world_autostart'),
            ];
        });
    }

    /** Searches the maps (worlds) of CurseForge. */
    public function search(Request $request, string $server): JsonResponse
    {
        $this->resolve($request, $server);

        return $this->guard(fn (): array => $this->sources()->search(
            (string) $request->query('q', ''),
            (string) $request->query('sort', 'popular'),
            (int) $request->query('page', 1)
        ));
    }

    /** The files (versions) of one CurseForge map. */
    public function files(Request $request, string $server, string $project): JsonResponse
    {
        $this->resolve($request, $server);

        return $this->guard(fn (): array => ['files' => $this->sources()->files($project)]);
    }

    /** Builds the install plan for one world (CurseForge, library or a custom link). */
    public function install(Request $request, string $server): JsonResponse
    {
        [$model, $can] = $this->resolve($request, $server);
        abort_unless($can['install'], 403, 'You are not allowed to install worlds on this server.');
        $data = $request->validate([
            'world' => ['nullable', 'integer', 'min:0'],
            'project' => ['nullable', 'string', 'max:12'],
            'file' => ['nullable', 'string', 'max:12'],
            'url' => ['nullable', 'string', 'max:500'],
            'name' => ['nullable', 'string', 'max:80'],
        ]);

        return $this->guard(function () use ($model, $data): array {
            $name = '';
            $size = 0;
            if (isset($data['project'], $data['file'])) {
                $sources = $this->sources();
                $file = $sources->fileWithLink((string) $data['project'], (string) $data['file']);
                if ($file['url'] === '') {
                    $project = $sources->project((string) $data['project']);
                    throw new RuntimeException('The author of this map only allows downloads on CurseForge' . ($project['url'] !== '' ? ': ' . $project['url'] : '.'));
                }
                $this->checkUrl((string) $file['url']);
                $url = (string) $file['url'];
                $size = (int) $file['size'];
                $name = trim((string) ($data['name'] ?? '')) ?: $sources->project((string) $data['project'])['name'];
            } elseif (isset($data['world'])) {
                $url = '';
                foreach ($this->settings->worldLibrary() as $w) {
                    if ($w['id'] === (int) $data['world']) {
                        $url = $w['url'];
                        $name = $w['name'];
                    }
                }
                if ($url === '') {
                    throw new RuntimeException('That world is no longer in the library. Refresh and pick another.');
                }
            } else {
                if (! $this->settings->bool('world_custom_url')) {
                    throw new RuntimeException('Custom links are turned off.');
                }
                $url = trim((string) ($data['url'] ?? ''));
                $name = trim((string) ($data['name'] ?? '')) ?: 'Custom world';
                $this->checkUrl($url);
            }

            $files = new WingsFiles($model);
            $level = $this->level($files);
            $keep = $this->settings->get('world_old') !== 'delete';
            $stamp = date('Ymd-His');

            $steps = [
                ['type' => 'stop', 'label' => 'Stop the server'],
                ['type' => 'prepare', 'label' => $keep ? 'Keep the current world as a backup folder' : 'Remove the current world'],
                ['type' => 'download', 'label' => 'Download the world', 'size' => $size],
                ['type' => 'unzip', 'label' => 'Unpack the world'],
                ['type' => 'finish', 'label' => 'Check the world and clean up'],
            ];

            $plan = (string) Str::uuid();
            Cache::put('nexora:wd:' . $plan, [
                'server' => (int) $model->id,
                'steps' => $steps,
                'meta' => ['url' => $url, 'name' => $name, 'level' => $level, 'keep' => $keep, 'stamp' => $stamp, 'moved' => []],
            ], now()->addHours(2));

            return [
                'plan' => $plan,
                'steps' => array_map(static fn (array $s): array => ['type' => $s['type'], 'label' => $s['label'], 'size' => $s['size'] ?? 0], $steps),
            ];
        });
    }

    /** Runs one step. Long ones (stop, download) return "pending"; the page then calls check(). */
    public function step(Request $request, string $server): JsonResponse
    {
        [$model, $plan, $index, $step, $planId] = $this->planStep($request, $server);

        return $this->guard(function () use ($model, $plan, $index, $step, $planId): array {
            $files = new WingsFiles($model);
            $meta = $plan['meta'];
            $level = (string) $meta['level'];

            switch ($step['type']) {
                case 'stop':
                    if ($files->state() === 'offline') {
                        return ['state' => 'done'];
                    }
                    $files->power('stop');
                    $this->remember($planId, $index, ['started' => time()]);

                    return ['state' => 'pending', 'message' => 'Stopping the server…'];

                case 'prepare':
                    $moved = [];
                    $names = [];
                    foreach ($files->list('/') as $f) {
                        $names[$f['name']] = $f['file'];
                    }
                    // The world and its Nether / End folders (Paper, Spigot and Purpur keep them next to it).
                    foreach ([$level, $level . '_nether', $level . '_the_end'] as $folder) {
                        if (! isset($names[$folder]) || $names[$folder] === true) {
                            continue;
                        }
                        if ($meta['keep']) {
                            $backup = $folder . '_backup_' . $meta['stamp'];
                            $files->rename('/', $folder, $backup);
                            $moved[$folder] = $backup;
                        } else {
                            $files->delete('/', [$folder]);
                        }
                    }
                    $files->mkdir('/', $level);
                    $meta['moved'] = $moved;
                    Cache::put('nexora:wd:' . $planId, ['meta' => $meta] + $plan, now()->addHours(2));

                    return ['state' => 'done', 'message' => $moved === [] ? 'There was no world to keep.' : 'Kept as ' . implode(', ', array_values($moved)) . '.'];

                case 'download':
                    try {
                        $files->delete('/' . $level, [self::ZIP]); // Wings does not overwrite on pull
                    } catch (Throwable) {
                        // not there yet
                    }
                    $files->pull('/' . $level, (string) $meta['url'], self::ZIP);
                    $this->remember($planId, $index, ['started' => time(), 'last' => -1]);

                    return ['state' => 'pending', 'message' => 'Downloading…', 'bytes' => 0, 'size' => (int) ($step['size'] ?? 0)];

                case 'unzip':
                    $files->decompress('/' . $level, self::ZIP);

                    return ['state' => 'done'];

                case 'finish':
                    return ['state' => 'done', 'message' => $this->finish($model, $files, $meta)];
            }

            throw new RuntimeException('Unknown step.');
        });
    }

    /** Is the pending step done yet? */
    public function check(Request $request, string $server): JsonResponse
    {
        [$model, $plan, $index, $step, $planId] = $this->planStep($request, $server);

        return $this->guard(function () use ($model, $plan, $index, $step, $planId): array {
            $files = new WingsFiles($model);
            $mem = Cache::get('nexora:wd:' . $planId . ':' . $index, []);

            if ($step['type'] === 'stop') {
                $state = $files->state();
                if ($state === 'offline') {
                    return ['state' => 'done'];
                }
                if (time() - (int) ($mem['started'] ?? time()) > 45 && empty($mem['killed'])) {
                    $files->power('kill');
                    $this->remember($planId, $index, ['killed' => true] + $mem);

                    return ['state' => 'pending', 'message' => 'The server did not stop in time, killing it…'];
                }

                return ['state' => 'pending', 'message' => 'Stopping the server (' . $state . ')…'];
            }

            if ($step['type'] === 'download') {
                $level = (string) $plan['meta']['level'];
                $size = -1;
                foreach ($files->list('/' . $level) as $f) {
                    if ($f['file'] && $f['name'] === self::ZIP) {
                        $size = $f['size'];
                    }
                }
                // Done at the size CurseForge gave; for links the size is not known: done when the file stopped growing.
                $expected = (int) ($step['size'] ?? 0);
                if ($expected > 0 ? $size >= $expected : ($size > 0 && $size === (int) ($mem['last'] ?? -2))) {
                    return ['state' => 'done', 'bytes' => $size, 'size' => max($expected, $size)];
                }
                if (time() - (int) ($mem['started'] ?? time()) > 900) {
                    throw new RuntimeException('The download did not finish in 15 minutes. Check the link and the node\'s internet connection, then try again.');
                }
                $this->remember($planId, $index, ['last' => $size] + $mem);

                return ['state' => 'pending', 'bytes' => max(0, $size), 'size' => $expected, 'message' => 'Downloading…'];
            }

            return ['state' => 'done'];
        });
    }

    // ------------------------------------------------------------------ helpers

    /** @return array{0: Server, 1: array<string, bool>} */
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
        abort_unless($this->settings->worldFor((int) $server->egg_id), 404, 'World Manager is not enabled for this server.');
        $status = \Pterodactyl\Nexora\ServerStatus::of($server);
        abort_if(in_array($status, ['suspended', 'installing', 'install_failed', 'restoring_backup'], true), 409, 'The server is busy or suspended.');

        if ($user->root_admin || (int) $server->owner_id === (int) $user->id) {
            return [$server, ['install' => true]];
        }
        $permissions = DashboardController::permissionsFor((int) $user->id, (int) $server->id);
        abort_if($permissions === null, 404, 'Server not found.');
        $has = fn (string $p): bool => in_array('*', $permissions, true) || in_array($p, $permissions, true);

        return [$server, ['install' => $this->settings->bool('world_subusers') && $has('file.create') && $has('file.delete')]];
    }

    /** @return array{0: Server, 1: array<string, mixed>, 2: int, 3: array<string, mixed>, 4: string} */
    private function planStep(Request $request, string $server): array
    {
        [$model, $can] = $this->resolve($request, $server);
        abort_unless($can['install'], 403, 'You are not allowed to install worlds on this server.');
        $data = $request->validate(['plan' => ['required', 'string', 'max:64'], 'index' => ['required', 'integer', 'min:0', 'max:20']]);
        $plan = Cache::get('nexora:wd:' . $data['plan']);
        if (! is_array($plan) || (int) ($plan['server'] ?? 0) !== (int) $model->id) {
            abort(422, 'This install expired. Start it again.');
        }
        $index = (int) $data['index'];
        $step = $plan['steps'][$index] ?? null;
        abort_if($step === null, 422, 'Unknown step.');

        return [$model, $plan, $index, $step, (string) $data['plan']];
    }

    /** @param  array<string, mixed>  $value */
    private function remember(string $planId, int $index, array $value): void
    {
        Cache::put('nexora:wd:' . $planId . ':' . $index, $value, now()->addHours(2));
    }

    private function sources(): WorldSources
    {
        return new WorldSources($this->settings->get('world_curseforge_client_secret'));
    }

    /** The folder name of the world: level-name of server.properties, "world" when unset or unsafe. */
    private function level(WingsFiles $files): string
    {
        try {
            $properties = $files->read('/server.properties', 262_144);
        } catch (Throwable) {
            $properties = '';
        }
        if (preg_match('/^\s*level-name\s*=\s*(.*?)\s*$/m', $properties, $m) && preg_match('/^[A-Za-z0-9._ -]{1,60}$/', $m[1]) && ! str_starts_with($m[1], '.')) {
            return $m[1];
        }

        return 'world';
    }

    /** Only plain http(s) links to public hosts: the node downloads the file, never the panel. */
    private function checkUrl(string $url): void
    {
        if (! preg_match('#^https?://[^\s]+$#i', $url)) {
            throw new RuntimeException('Paste a direct link to a .zip file (it must start with https://).');
        }
        $host = strtolower((string) parse_url($url, PHP_URL_HOST));
        if ($host === '' || $host === 'localhost' || str_ends_with($host, '.local') || str_ends_with($host, '.internal')) {
            throw new RuntimeException('That link is not allowed.');
        }
        $host = trim($host, '[]');
        // A name that points to a local / private address is refused too (the node downloads it).
        $ips = filter_var($host, FILTER_VALIDATE_IP) !== false ? [$host] : (@gethostbynamel($host) ?: []);
        if ($ips === []) {
            throw new RuntimeException('That link could not be resolved.');
        }
        foreach ($ips as $ip) {
            if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) === false) {
                throw new RuntimeException('That link is not allowed.');
            }
        }
    }

    /**
     * Makes sure the unpacked folder is a world (level.dat). ZIPs often hold the world inside one more
     * folder: its content is moved up. Removes the ZIP. On a bad archive the old world is put back.
     *
     * @param  array<string, mixed>  $meta
     */
    private function finish(Server $model, WingsFiles $files, array $meta): string
    {
        $level = (string) $meta['level'];
        $root = '/' . $level;

        try {
            $items = $files->list($root);
            $has = static function (array $list): bool {
                foreach ($list as $f) {
                    if ($f['file'] && $f['name'] === 'level.dat') {
                        return true;
                    }
                }

                return false;
            };

            if (! $has($items)) {
                $inner = null;
                foreach ($items as $f) {
                    if (! $f['file'] && $f['name'] !== '__MACOSX' && $has($files->list($root . '/' . $f['name']))) {
                        $inner = $f['name'];
                        break;
                    }
                }
                if ($inner === null) {
                    throw new RuntimeException('That archive is not a Minecraft world (no level.dat inside).');
                }
                foreach ($files->list($root . '/' . $inner) as $f) {
                    $files->rename($root, $inner . '/' . $f['name'], $f['name']);
                }
                $files->delete($root, [$inner]);
            }

            try {
                $files->delete($root, [self::ZIP, '__MACOSX']);
            } catch (Throwable) {
                // already gone
            }
        } catch (Throwable $e) {
            $this->rollback($files, $meta);

            throw new RuntimeException($e->getMessage() . ' The previous world was put back.', 0, $e);
        }

        try {
            \Pterodactyl\Facades\Activity::event('server:nexora.world-install')
                ->subject($model)
                ->property(['world' => (string) $meta['name']])
                ->log();
        } catch (Throwable) {
            // Activity log is optional.
        }

        if ($this->settings->bool('world_autostart')) {
            try {
                $files->power('start');

                return 'Installed. Starting the server…';
            } catch (Throwable) {
                // the page offers a start button
            }
        }

        return 'Installed.';
    }

    /**
     * Removes the half installed world and puts the old folders back.
     *
     * @param  array<string, mixed>  $meta
     */
    private function rollback(WingsFiles $files, array $meta): void
    {
        try {
            $files->delete('/', [(string) $meta['level']]);
            foreach ((array) $meta['moved'] as $original => $backup) {
                $files->rename('/', (string) $backup, (string) $original);
            }
        } catch (Throwable) {
            // nothing more can be done: the backup folder is still there
        }
    }

    private function guard(callable $fn): JsonResponse
    {
        try {
            return new JsonResponse($fn());
        } catch (\Symfony\Component\HttpKernel\Exception\HttpExceptionInterface $e) {
            throw $e;
        } catch (Throwable $e) {
            report($e);

            return new JsonResponse(['message' => mb_substr($e->getMessage(), 0, 300)], 422);
        }
    }
}
