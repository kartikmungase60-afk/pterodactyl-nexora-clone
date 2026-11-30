<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:fb7069082f
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Pterodactyl\Nexora\NexoraSettings;
use Pterodactyl\Nexora\WingsFiles;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;
use RuntimeException;
use Throwable;

/**
 * Versions Manager addon (Minecraft): pick a server software (Paper, Fabric, Forge, Velocity...),
 * a version and a build from the MCJars catalogue and install it on the server.
 *
 * The install is a list of short steps the page runs one after another, so no request
 * runs for long: stop the server, download (Wings pulls the file in the background and the
 * page waits until it is complete), unpack, remove, and finally point the startup, jar
 * variable and Java image at the new software.
 */
class SoftwareController extends Controller
{
    private const string API = 'https://versions.mcjars.app/api/v2';

    private const string MARKER = '/.nexora-software.json';

    public function __construct(private NexoraSettings $settings) {}

    /** Catalogue (grouped like MCJars) and what is installed now. */
    public function index(Request $request, string $server): JsonResponse
    {
        [$model, $can] = $this->resolve($request, $server);
        $hidden = $this->hidden();

        try {
            $types = Cache::remember('nexora:mcjars:types', now()->addHour(), fn (): array => $this->api('/types')['types'] ?? []);
        } catch (Throwable $e) {
            return new JsonResponse(['error' => 'The software list could not be loaded: ' . mb_substr($e->getMessage(), 0, 160), 'groups' => [], 'current' => null, 'can' => $can]);
        }

        $groups = [];
        foreach ((array) $types as $group => $list) {
            $items = [];
            foreach ((array) $list as $id => $t) {
                if (in_array(strtolower((string) $id), $hidden, true) || ! is_array($t)) {
                    continue;
                }
                $items[] = [
                    'id' => (string) $id,
                    'name' => (string) ($t['name'] ?? $id),
                    'icon' => (string) ($t['icon'] ?? ''),
                    'color' => (string) ($t['color'] ?? ''),
                    'description' => (string) ($t['description'] ?? ''),
                    'deprecated' => (bool) ($t['deprecated'] ?? false),
                    'experimental' => (bool) ($t['experimental'] ?? false),
                    'builds' => (int) ($t['builds'] ?? 0),
                    'versions' => (int) (($t['versions']['minecraft'] ?? 0) ?: ($t['versions']['project'] ?? 0)),
                    'categories' => array_values(array_map('strval', (array) ($t['categories'] ?? []))),
                ];
            }
            if ($items !== []) {
                $groups[] = ['id' => (string) $group, 'label' => ucfirst(str_replace('_', ' ', (string) $group)), 'types' => $items];
            }
        }

        return new JsonResponse(['groups' => $groups, 'current' => $this->current($model), 'can' => $can]);
    }

    public function versions(Request $request, string $server, string $type): JsonResponse
    {
        $this->resolve($request, $server);
        $type = $this->type($type);

        return $this->guard(function () use ($type): array {
            $data = Cache::remember('nexora:mcjars:v:' . $type, now()->addMinutes(30), fn (): array => $this->api('/builds/' . $type)['builds'] ?? []);
            $out = [];
            foreach ((array) $data as $version => $v) {
                if (! is_array($v)) {
                    continue;
                }
                $out[] = [
                    'id' => (string) $version,
                    'type' => strtolower((string) ($v['type'] ?? 'release')),
                    'supported' => (bool) ($v['supported'] ?? true),
                    'java' => (int) ($v['java'] ?? 0),
                    'builds' => (int) ($v['builds'] ?? 0),
                    'created' => (string) ($v['created'] ?? ''),
                    'latest' => (string) ($v['latest']['name'] ?? ''),
                ];
            }
            usort($out, fn ($a, $b) => strcmp($b['created'], $a['created']) ?: version_compare($b['id'], $a['id']));

            return ['versions' => $out];
        });
    }

    public function builds(Request $request, string $server, string $type, string $version): JsonResponse
    {
        $this->resolve($request, $server);
        $type = $this->type($type);
        abort_unless((bool) preg_match('/^[A-Za-z0-9._+\- ]{1,64}$/', $version), 422, 'Invalid version.');

        return $this->guard(function () use ($type, $version): array {
            $builds = [];
            foreach ($this->buildList($type, $version) as $b) {
                $builds[] = [
                    'id' => (int) ($b['id'] ?? 0),
                    'name' => (string) ($b['name'] ?? ''),
                    'number' => (int) ($b['buildNumber'] ?? 0),
                    'project' => (string) ($b['projectVersionId'] ?? ''),
                    'experimental' => (bool) ($b['experimental'] ?? false),
                    'created' => (string) ($b['created'] ?? ''),
                    'size' => (int) ($b['jarSize'] ?? $b['zipSize'] ?? 0),
                    'changes' => array_slice(array_map('strval', (array) ($b['changes'] ?? [])), 0, 4),
                ];
            }

            return ['builds' => $builds];
        });
    }

    /** Prepares the install and returns the steps the page runs. */
    public function install(Request $request, string $server): JsonResponse
    {
        [$model, $can] = $this->resolve($request, $server);
        abort_unless($can['install'], 403, 'You are not allowed to change the server software.');
        $data = $request->validate([
            'type' => ['required', 'string', 'max:40'],
            'version' => ['required', 'string', 'max:64', 'regex:/^[A-Za-z0-9._+\- ]+$/'],
            'build' => ['required', 'integer', 'min:1'],
        ]);
        $type = $this->type($data['type']);

        return $this->guard(function () use ($model, $type, $data): array {
            $build = null;
            foreach ($this->buildList($type, $data['version'], true) as $b) {
                if ((int) ($b['id'] ?? 0) === (int) $data['build']) {
                    $build = $b;
                    break;
                }
            }
            if ($build === null) {
                throw new RuntimeException('That build is no longer available. Refresh and pick another.');
            }

            $steps = [['type' => 'stop', 'label' => 'Stop the server']];
            $jar = 'server.jar';
            foreach ((array) ($build['installation'] ?? []) as $group) {
                foreach ((array) $group as $step) {
                    $kind = (string) ($step['type'] ?? '');
                    if ($kind === 'download') {
                        $url = (string) ($step['url'] ?? '');
                        $file = $this->path((string) ($step['file'] ?? ''));
                        if (! str_starts_with($url, 'https://') || $file === '') {
                            throw new RuntimeException('The build has an invalid download.');
                        }
                        if (str_ends_with($file, '.jar') && ! str_contains($file, '/')) {
                            $jar = $file;
                        }
                        $steps[] = ['type' => 'download', 'url' => $url, 'file' => $file, 'size' => (int) ($step['size'] ?? 0), 'label' => 'Download ' . basename($file)];
                    } elseif ($kind === 'unzip') {
                        $steps[] = ['type' => 'unzip', 'file' => $this->path((string) ($step['file'] ?? '')), 'location' => $this->path((string) ($step['location'] ?? '.')), 'label' => 'Unpack ' . basename((string) ($step['file'] ?? ''))];
                    } elseif ($kind === 'remove') {
                        $location = $this->path((string) ($step['location'] ?? ''));
                        if ($location !== '' && $location !== '.') {
                            $steps[] = ['type' => 'remove', 'location' => $location, 'label' => 'Remove ' . $location];
                        }
                    }
                }
            }
            if (count($steps) < 2) {
                throw new RuntimeException('This build has no download.');
            }
            $versionInfo = $this->versionInfo($type, $data['version']);
            $steps[] = ['type' => 'finish', 'label' => 'Set the startup, jar and Java version'];

            $plan = (string) Str::uuid();
            Cache::put('nexora:sw:' . $plan, [
                'server' => (int) $model->id,
                'steps' => $steps,
                'meta' => [
                    'type' => $type,
                    'version' => $data['version'],
                    'build' => (string) ($build['name'] ?? ''),
                    'build_id' => (int) $build['id'],
                    'java' => (int) ($versionInfo['java'] ?? 0),
                    'jar' => $jar,
                ],
            ], now()->addHours(2));

            return ['plan' => $plan, 'steps' => array_map(fn ($s) => ['type' => $s['type'], 'label' => $s['label'], 'size' => $s['size'] ?? 0], $steps)];
        });
    }

    /** Runs one step. Long ones (stop, download) return "pending"; the page then calls check(). */
    public function step(Request $request, string $server): JsonResponse
    {
        [$model, $can, $plan, $index, $step, $planId] = $this->planStep($request, $server);

        return $this->guard(function () use ($model, $plan, $index, $step, $planId): array {
            $files = new WingsFiles($model);
            switch ($step['type']) {
                case 'stop':
                    $state = $files->state();
                    if ($state === 'offline') {
                        return ['state' => 'done'];
                    }
                    $files->power('stop');
                    $this->remember($planId, $index, ['started' => time()]);

                    return ['state' => 'pending', 'message' => 'Stopping the server…'];
                case 'download':
                    [$dir, $name] = $this->split($step['file']);
                    try {
                        $files->delete($dir, [$name]); // Wings does not overwrite on pull
                    } catch (Throwable) {
                        // not there yet
                    }
                    $files->pull($dir, $step['url'], $name);
                    $this->remember($planId, $index, ['started' => time(), 'last' => -1]);

                    return ['state' => 'pending', 'message' => 'Downloading…', 'bytes' => 0, 'size' => $step['size']];
                case 'unzip':
                    // Wings unpacks into the root it is given, with the archive path relative to it.
                    $root = $step['location'] === '.' ? '/' : '/' . $step['location'];
                    $rel = $step['location'] === '.' ? $step['file'] : (str_starts_with($step['file'], $step['location'] . '/') ? substr($step['file'], strlen($step['location']) + 1) : $step['file']);
                    $files->decompress($root, $rel);

                    return ['state' => 'done'];
                case 'remove':
                    [$dir, $name] = $this->split($step['location']);
                    try {
                        $files->delete($dir, [$name]);
                    } catch (Throwable) {
                        // already gone
                    }

                    return ['state' => 'done'];
                case 'finish':
                    return ['state' => 'done', 'message' => $this->finish($model, $files, $plan['meta'])];
            }

            throw new RuntimeException('Unknown step.');
        });
    }

    /** Is the pending step done yet? */
    public function check(Request $request, string $server): JsonResponse
    {
        [$model, $can, $plan, $index, $step, $planId] = $this->planStep($request, $server);

        return $this->guard(function () use ($model, $plan, $index, $step, $planId): array {
            $files = new WingsFiles($model);
            $mem = Cache::get('nexora:sw:' . $planId . ':' . $index, []);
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
                [$dir, $name] = $this->split($step['file']);
                $size = -1;
                foreach ($files->list($dir) as $f) {
                    if ($f['file'] && $f['name'] === $name) {
                        $size = $f['size'];
                    }
                }
                $expected = (int) $step['size'];
                $done = $expected > 0 ? $size >= $expected : ($size > 0 && $size === (int) ($mem['last'] ?? -2));
                if ($done) {
                    return ['state' => 'done', 'bytes' => $size, 'size' => $expected];
                }
                if (time() - (int) ($mem['started'] ?? time()) > 900) {
                    throw new RuntimeException('The download did not finish in 15 minutes. Check the node\'s internet connection and try again.');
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
        abort_unless($this->settings->softwareFor((int) $server->egg_id), 404, 'Versions Manager is not enabled for this server.');
        abort_if(in_array(\Pterodactyl\Nexora\ServerStatus::of($server), ['suspended', 'installing', 'install_failed', 'restoring_backup'], true), 409, 'The server is busy or suspended.');

        if ($user->root_admin || (int) $server->owner_id === (int) $user->id) {
            return [$server, ['install' => true]];
        }
        $permissions = DashboardController::permissionsFor((int) $user->id, (int) $server->id);
        abort_if($permissions === null, 404, 'Server not found.');
        $has = fn (string $p): bool => in_array('*', $permissions, true) || in_array($p, $permissions, true);

        return [$server, ['install' => $this->settings->bool('software_subusers') && $has('file.create') && $has('file.delete') && $has('startup.update')]];
    }

    /** @return array{0: Server, 1: array<string, bool>, 2: array<string, mixed>, 3: int, 4: array<string, mixed>, 5: string} */
    private function planStep(Request $request, string $server): array
    {
        [$model, $can] = $this->resolve($request, $server);
        abort_unless($can['install'], 403, 'You are not allowed to change the server software.');
        $planId = (string) $request->input('plan', '');
        $index = (int) $request->input('index', -1);
        abort_unless((bool) preg_match('/^[0-9a-f-]{36}$/', $planId), 422, 'Invalid install.');
        $plan = Cache::get('nexora:sw:' . $planId);
        abort_unless(is_array($plan) && (int) $plan['server'] === (int) $model->id, 404, 'This install expired. Start it again.');
        abort_unless(isset($plan['steps'][$index]), 422, 'Invalid step.');

        return [$model, $can, $plan, $index, $plan['steps'][$index], $planId];
    }

    private function remember(string $planId, int $index, array $value): void
    {
        Cache::put('nexora:sw:' . $planId . ':' . $index, $value, now()->addHours(2));
    }

    /** Sets SERVER_JARFILE, a "-jar" startup when needed and the Java image, and writes the marker. */
    private function finish(Server $model, WingsFiles $files, array $meta): string
    {
        $notes = [];
        $jar = (string) $meta['jar'];

        $jarVar = null;
        try {
            $jarVar = DB::table('egg_variables')->where('egg_id', $model->egg_id)->where('env_variable', 'SERVER_JARFILE')->value('id');
        } catch (Throwable) {
            $jarVar = null;
        }
        if ($jarVar !== null) {
            DB::table('server_variables')->updateOrInsert(['server_id' => $model->id, 'variable_id' => $jarVar], ['variable_value' => $jar, 'updated_at' => now()]);
            $notes[] = 'SERVER_JARFILE = ' . $jar;
        }

        if ($this->settings->bool('software_startup')) {
            $startup = (string) $model->startup;
            $usesJar = str_contains($startup, '-jar') && (str_contains($startup, '{{SERVER_JARFILE}}') || str_contains($startup, '${SERVER_JARFILE}') || str_contains($startup, $jar));
            if (! $usesJar) {
                $model->startup = 'java -Xms128M -XX:MaxRAMPercentage=95.0 -Dterminal.jline=false -Dterminal.ansi=true -jar ' . ($jarVar !== null ? '{{SERVER_JARFILE}}' : $jar);
                $model->save();
                $notes[] = 'startup set to run ' . $jar;
            }
        }

        $java = (int) ($meta['java'] ?? 0);
        if ($java > 0 && $this->settings->bool('software_image')) {
            $image = $this->javaImage($model, $java);
            if ($image !== null && $image !== $model->image) {
                $model->image = $image;
                $model->save();
                $notes[] = 'Java ' . $java . ' image';
            }
        }

        $files->write(self::MARKER, (string) json_encode([
            'type' => $meta['type'],
            'version' => $meta['version'],
            'build' => $meta['build'],
            'build_id' => $meta['build_id'],
            'java' => $java,
            'installed_at' => now()->toIso8601String(),
        ], JSON_PRETTY_PRINT));

        return $notes === [] ? 'Installed.' : 'Installed: ' . implode(', ', $notes) . '.';
    }

    /** The egg's Docker image for Java $java (or the closest newer one). */
    private function javaImage(Server $model, int $java): ?string
    {
        try {
            $images = (array) ($model->egg?->docker_images ?? []);
        } catch (Throwable) {
            return null;
        }
        $best = null;
        $bestVersion = PHP_INT_MAX;
        foreach ($images as $label => $image) {
            if (preg_match('/java[_ -]?(\d+)/i', $label . ' ' . $image, $m)) {
                $v = (int) $m[1];
                if ($v === $java) {
                    return (string) $image;
                }
                if ($v > $java && $v < $bestVersion) {
                    $best = (string) $image;
                    $bestVersion = $v;
                }
            }
        }

        return $best;
    }

    /** @return array<string, mixed>|null */
    private function current(Server $model): ?array
    {
        try {
            $json = json_decode((new WingsFiles($model))->read(self::MARKER, 64 * 1024), true);

            return is_array($json) ? $json : null;
        } catch (Throwable) {
            return null;
        }
    }

    /** @return list<array<string, mixed>> */
    private function buildList(string $type, string $version, bool $fresh = false): array
    {
        $key = 'nexora:mcjars:b:' . $type . ':' . $version;
        if ($fresh) {
            Cache::forget($key);
        }

        return Cache::remember($key, now()->addMinutes(15), function () use ($type, $version): array {
            $builds = $this->api('/builds/' . $type . '/' . rawurlencode($version))['builds'] ?? [];

            return array_values(array_filter((array) $builds, 'is_array'));
        });
    }

    /** @return array<string, mixed> */
    private function versionInfo(string $type, string $version): array
    {
        $all = Cache::remember('nexora:mcjars:v:' . $type, now()->addMinutes(30), fn (): array => $this->api('/builds/' . $type)['builds'] ?? []);

        return is_array($all[$version] ?? null) ? $all[$version] : [];
    }

    /** @return array<string, mixed> */
    private function api(string $path): array
    {
        $response = Http::timeout(20)->acceptJson()->withUserAgent('Nexora-Panel-Theme')->get(self::API . $path);
        $response->throw();
        $json = $response->json();
        if (! is_array($json) || ($json['success'] ?? true) === false) {
            throw new RuntimeException('unexpected answer from MCJars');
        }

        return $json;
    }

    private function type(string $type): string
    {
        $type = strtoupper($type);
        abort_unless((bool) preg_match('/^[A-Z0-9_]{2,40}$/', $type), 422, 'Invalid software.');
        abort_if(in_array(strtolower($type), $this->hidden(), true), 404, 'This software is not available.');

        return $type;
    }

    /** @return list<string> */
    private function hidden(): array
    {
        return array_values(array_filter(array_map(fn ($t) => strtolower(trim($t)), explode(',', $this->settings->get('software_hidden', '')))));
    }

    /** A relative path inside the server ("" when it is not safe). */
    private function path(string $path): string
    {
        $path = trim(str_replace('\\', '/', $path));
        $path = preg_replace('#^\./#', '', $path) ?? '';
        if ($path === '.' ) {
            return '.';
        }
        if ($path === '' || str_starts_with($path, '/') || str_contains($path, '..') || ! preg_match('#^[A-Za-z0-9._/+\- ]{1,200}$#', $path)) {
            return '';
        }

        return trim($path, '/');
    }

    /** @return array{0: string, 1: string} directory (absolute) and file name */
    private function split(string $path): array
    {
        $dir = str_contains($path, '/') ? '/' . substr($path, 0, (int) strrpos($path, '/')) : '/';

        return [$dir, basename($path)];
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
