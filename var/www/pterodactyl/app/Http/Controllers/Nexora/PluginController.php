<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:47cc29afd7
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Pterodactyl\Nexora\NexoraSettings;
use Pterodactyl\Nexora\HytaleSources;
use Pterodactyl\Nexora\PluginSources;
use Pterodactyl\Nexora\WingsFiles;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;
use RuntimeException;
use Throwable;

/**
 * Nexora plugin installer (/server/<id>/plugins): search Modrinth / Hangar / SpigotMC,
 * install a plugin jar into the server's plugins folder, and manage installed plugins.
 * The same controller serves the Mod installer (/mods) and Hytale Plugins (/hytale:
 * Modtale and CurseForge, .jar plugins and .zip packs in the server's mods folder).
 *
 * Only available when the installer is enabled in the Theme Editor and the server's egg
 * is selected there. Users need the matching file permissions on the server.
 */
class PluginController extends Controller
{
    /** 'plugins' (Bukkit / Paper plugins), 'mods' (Fabric / Forge / NeoForge / Quilt mods) or 'hytale'. */
    private string $kind = 'plugins';

    /** Prefix of the tracked source per kind, so plugins, mods and Hytale plugins never mix. */
    private const array PREFIX = ['plugins' => '', 'mods' => 'mod-', 'hytale' => 'hy-'];

    public function __construct(private NexoraSettings $settings, private PluginSources $sources, private HytaleSources $hytale) {}

    private function hytale(): HytaleSources
    {
        return $this->hytale->configure(
            $this->settings->get('hytale_curseforge_client_secret'),
            $this->settings->get('hytale_curseforge_game'),
            $this->settings->get('hytale_packs', '1') === '1',
        );
    }

    /** Sources enabled for the current kind. */
    private function sourcesFor(): array
    {
        return match ($this->kind) {
            'mods' => ['modrinth'],
            'hytale' => $this->settings->hytaleSources(),
            default => $this->settings->pluginSources(),
        };
    }

    /** Every source name a request may name, for validation. */
    private function allSources(): string
    {
        return implode(',', array_merge(PluginSources::SOURCES, HytaleSources::SOURCES));
    }

    /** Stored source name (mods and Hytale plugins are tracked separately from plugins). */
    private function store(string $source): string
    {
        return self::PREFIX[$this->kind] . $source;
    }

    /** Hytale content types the users can browse. */
    private function hytaleTypes(): array
    {
        return $this->settings->get('hytale_packs', '1') === '1' ? HytaleSources::TYPES : ['plugin'];
    }

    /** Settings for the page + the installed plugins. */
    public function index(Request $request, string $server): JsonResponse
    {
        [$model, $permissions] = $this->resolve($request, $server);

        $installed = [];
        $error = '';
        if ($this->allows($permissions, 'file.read')) {
            try {
                $installed = $this->installed($model);
            } catch (Throwable $e) {
                $error = $e->getMessage();
            }
        }

        return new JsonResponse([
            'kind' => $this->kind,
            'sources' => $this->sourcesFor(),
            'version' => $this->gameVersion($model),
            'directory' => $this->directory(),
            'loader' => $this->kind === 'mods' ? $this->loaderGuess($model) : '',
            'types' => $this->kind === 'hytale' ? $this->hytaleTypes() : [],
            'can' => [
                'read' => $this->allows($permissions, 'file.read'),
                'install' => $this->allows($permissions, 'file.create'),
                'update' => $this->allows($permissions, 'file.update'),
                'delete' => $this->allows($permissions, 'file.delete'),
                'restart' => $this->allows($permissions, 'control.restart'),
            ],
            'installed' => $installed,
            'error' => $error,
        ]);
    }

    public function search(Request $request, string $server): JsonResponse
    {
        $this->resolve($request, $server);
        $data = $request->validate([
            'source' => ['required', 'string', 'in:' . $this->allSources()],
            'q' => ['nullable', 'string', 'max:80'],
            'version' => ['nullable', 'string', 'max:16', 'regex:/^\d+\.\d+(\.\d+)?$/'],
            'sort' => ['nullable', 'string', 'in:relevance,downloads,updated'],
            'page' => ['nullable', 'integer', 'min:1', 'max:50'],
            'loader' => ['nullable', 'string', 'in:fabric,forge,neoforge,quilt,plugin,data,art'],
        ]);
        $this->assertSource($data['source']);

        if ($this->kind === 'hytale') {
            return $this->attempt(fn (): array => $this->hytale()->search(
                $data['source'],
                trim((string) ($data['q'] ?? '')),
                (string) ($data['sort'] ?? 'relevance'),
                (int) ($data['page'] ?? 1),
                in_array($data['loader'] ?? '', $this->hytaleTypes(), true) ? (string) $data['loader'] : 'plugin',
            ));
        }

        return $this->attempt(fn (): array => $this->sources->search(
            $data['source'],
            trim((string) ($data['q'] ?? '')),
            (string) ($data['version'] ?? ''),
            (string) ($data['sort'] ?? 'relevance'),
            (int) ($data['page'] ?? 1),
            $this->kind,
            (string) ($data['loader'] ?? ''),
        ));
    }

    public function versions(Request $request, string $server): JsonResponse
    {
        $this->resolve($request, $server);
        $data = $request->validate([
            'source' => ['required', 'string', 'in:' . $this->allSources()],
            'project' => ['required', 'string', 'max:128', 'regex:/^[A-Za-z0-9._:-]+$/'],
            'version' => ['nullable', 'string', 'max:16', 'regex:/^\d+\.\d+(\.\d+)?$/'],
            'loader' => ['nullable', 'string', 'in:fabric,forge,neoforge,quilt,plugin,data,art'],
        ]);
        $this->assertSource($data['source']);

        if ($this->kind === 'hytale') {
            return $this->attempt(fn (): array => ['versions' => $this->hytale()->versions($data['source'], $data['project'])]);
        }

        return $this->attempt(fn (): array => [
            'versions' => $this->sources->versions($data['source'], $data['project'], (string) ($data['version'] ?? ''), $this->kind, (string) ($data['loader'] ?? '')),
        ]);
    }

    public function install(Request $request, string $server): JsonResponse
    {
        [$model, $permissions] = $this->resolve($request, $server);
        abort_unless($this->allows($permissions, 'file.create'), 403, 'You are not allowed to create files on this server.');

        $data = $request->validate([
            'source' => ['required', 'string', 'in:' . $this->allSources()],
            'project' => ['required', 'string', 'max:128', 'regex:/^[A-Za-z0-9._:-]+$/'],
            'version_id' => ['nullable', 'string', 'max:191'],
            'game_version' => ['nullable', 'string', 'max:16', 'regex:/^\d+\.\d+(\.\d+)?$/'],
            'name' => ['nullable', 'string', 'max:191'],
            'icon' => ['nullable', 'string', 'max:500'],
            'loader' => ['nullable', 'string', 'in:fabric,forge,neoforge,quilt,plugin,data,art'],
        ]);
        $this->assertSource($data['source']);

        return $this->attempt(function () use ($model, $data): array {
            $hytale = $this->kind === 'hytale';
            $versions = $hytale
                ? $this->hytale()->versions($data['source'], $data['project'])
                : $this->sources->versions($data['source'], $data['project'], (string) ($data['game_version'] ?? ''), $this->kind, (string) ($data['loader'] ?? ''));
            $wanted = (string) ($data['version_id'] ?? '');

            $pick = null;
            foreach ($versions as $v) {
                if ($wanted !== '' ? $v['id'] === $wanted : $v['url'] !== '') {
                    $pick = $v;
                    break;
                }
            }
            if ($pick === null) {
                throw new RuntimeException($versions === []
                    ? ($this->kind === 'mods' ? 'This mod has no version for ' : 'This plugin has no version for ') . (($data['game_version'] ?? '') ?: 'your server') . '.'
                    : 'That version could not be found.');
            }
            if ($pick['url'] === '') {
                throw new RuntimeException('This ' . ($this->kind === 'mods' ? 'mod' : 'plugin') . ' can only be downloaded from its website.');
            }

            $sizeKey = ['plugins' => 'plugin_max_size', 'mods' => 'mod_max_size', 'hytale' => 'hytale_max_size'][$this->kind];
            $maxBytes = max(5, (int) $this->settings->get($sizeKey, '50')) * 1048576;
            $served = '';
            if ($hytale) {
                [$jar, $served] = $this->hytale()->download($pick['url'], $maxBytes);
            } else {
                $jar = $this->sources->download($pick['url'], $maxBytes);
            }

            $fallback = $this->sources->slug((string) ($data['name'] ?? $data['project'])) . ($hytale && $served === '' ? '-' . $this->sources->slug($pick['name']) : '') . '.jar';
            $file = $this->fileName($pick['file'] !== '' ? $pick['file'] : ($served !== '' ? $served : $fallback));
            $dir = $this->directory();
            $files = new WingsFiles($model);

            // An update replaces the jar installed earlier from the same project.
            $previous = $this->tracked($model)->first(fn ($row): bool => $row->source === $this->store($data['source']) && $row->project_id === $data['project']);
            $files->write($dir . '/' . $file, $jar);
            if ($previous !== null) {
                // Remove the old jar (also when it was disabled), never the one just written.
                $old = array_diff([$previous->file, $previous->file . '.disabled', $file . '.disabled'], [$file]);
                $present = array_values(array_intersect($old, array_column($files->list($dir), 'name')));
                if ($present !== []) {
                    $files->delete($dir, $present);
                }
            }

            $this->track($model, [
                'source' => $this->store($data['source']),
                'project_id' => $data['project'],
                'name' => mb_substr((string) ($data['name'] ?? $data['project']), 0, 191),
                'version' => mb_substr($pick['name'], 0, 191),
                'file' => $file,
                'icon' => $this->cleanIcon((string) ($data['icon'] ?? '')),
            ]);
            $this->activity($model, 'server:file.write', ['file' => $dir . '/' . $file, 'plugin' => $data['name'] ?? $data['project']]);

            return [
                'installed' => true,
                'file' => $file,
                'version' => $pick['name'],
                'updated' => $previous !== null,
            ];
        });
    }

    public function toggle(Request $request, string $server): JsonResponse
    {
        [$model, $permissions] = $this->resolve($request, $server);
        abort_unless($this->allows($permissions, 'file.update'), 403, 'You are not allowed to rename files on this server.');
        $file = $this->existing($model, (string) $request->input('file'));

        return $this->attempt(function () use ($model, $file): array {
            $to = str_ends_with($file, '.disabled') ? substr($file, 0, -strlen('.disabled')) : $file . '.disabled';
            (new WingsFiles($model))->rename($this->directory(), $file, $to);
            $this->retrack($model, $file, $to);

            return ['file' => $to, 'enabled' => ! str_ends_with($to, '.disabled')];
        });
    }

    public function delete(Request $request, string $server): JsonResponse
    {
        [$model, $permissions] = $this->resolve($request, $server);
        abort_unless($this->allows($permissions, 'file.delete'), 403, 'You are not allowed to delete files on this server.');
        $file = $this->existing($model, (string) $request->input('file'));
        $config = trim((string) $request->input('config', ''));
        if ($config !== '') {
            $config = basename($config);
            abort_unless($this->kind !== 'mods' && in_array($config, $this->configDirs($model), true), 422, 'That config folder does not exist.');
        }

        return $this->attempt(function () use ($model, $file, $config): array {
            (new WingsFiles($model))->delete($this->directory(), $config !== '' ? [$file, $config] : [$file]);
            DB::table('nexora_server_plugins')->where('server_id', $model->id)->where('file', $this->baseJar($file))->delete();
            $this->activity($model, 'server:file.delete', ['directory' => $this->directory(), 'files' => [$file]]);

            return ['deleted' => true];
        });
    }

    // ------------------------------------------------------------------ helpers

    /**
     * The server, if the user can open it and the installer is enabled for its egg.
     *
     * @return array{0: Server, 1: list<string>}
     */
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

        $kind = (string) $request->route('kind');
        $this->kind = in_array($kind, ['mods', 'hytale'], true) ? $kind : 'plugins';
        $available = match ($this->kind) {
            'mods' => $this->settings->modsFor((int) $server->egg_id),
            'hytale' => $this->settings->hytaleFor((int) $server->egg_id),
            default => $this->settings->pluginsFor((int) $server->egg_id),
        };
        abort_unless($available, 404, 'The ' . ($this->kind === 'mods' ? 'mod' : ($this->kind === 'hytale' ? 'Hytale plugin' : 'plugin')) . ' installer is not available for this server.');
        abort_if(in_array(\Pterodactyl\Nexora\ServerStatus::of($server), ['suspended', 'installing', 'install_failed', 'restoring_backup'], true), 409,
            'The server is ' . str_replace('_', ' ', \Pterodactyl\Nexora\ServerStatus::of($server)) . '.');

        return [$server, $permissions];
    }

    /** @param  list<string>  $permissions */
    private function allows(array $permissions, string $permission): bool
    {
        return in_array('*', $permissions, true) || in_array($permission, $permissions, true);
    }

    private function assertSource(string $source): void
    {
        abort_unless(in_array($source, $this->sourcesFor(), true), 422, 'This source is turned off.');
    }

    /** "/plugins" (from the Theme Editor setting, sanitised). */
    private function directory(): string
    {
        $default = $this->kind === 'plugins' ? 'plugins' : 'mods';
        $setting = ['plugins' => 'plugin_directory', 'mods' => 'mod_directory', 'hytale' => 'hytale_directory'][$this->kind];
        $dir = trim($this->settings->get($setting, $default), " \t/");
        if ($dir === '' || str_contains($dir, '..') || ! preg_match('#^[A-Za-z0-9._/-]+$#', $dir)) {
            $dir = $default;
        }

        return '/' . $dir;
    }

    private function fileName(string $name): string
    {
        $name = trim((string) preg_replace('/[^A-Za-z0-9._+-]+/', '-', basename($name)), '-.');
        $keepZip = $this->kind === 'hytale' && str_ends_with(strtolower($name), '.zip') && $this->settings->get('hytale_packs', '1') === '1';
        if (! $keepZip && ! str_ends_with(strtolower($name), '.jar')) {
            $name .= '.jar';
        }

        return mb_substr($name, 0, 150);
    }

    private function norm(string $name): string
    {
        return strtolower((string) preg_replace('/[^A-Za-z0-9]/', '', $name));
    }

    /** @return list<string> folders inside the plugins folder */
    private function configDirs(Server $server): array
    {
        try {
            return array_values(array_map(fn ($e) => $e['name'], array_filter((new WingsFiles($server))->list($this->directory()), fn ($e) => ! $e['file'])));
        } catch (Throwable) {
            return [];
        }
    }

    /** Mod loader from the egg name ("Fabric", "NeoForge", ...), '' when unknown. */
    private function loaderGuess(Server $server): string
    {
        try {
            $name = strtolower((string) ($server->egg?->name ?? ''));
        } catch (Throwable) {
            $name = '';
        }
        foreach (['neoforge', 'quilt', 'fabric', 'forge'] as $loader) {
            if (str_contains($name, $loader)) {
                return $loader;
            }
        }

        return '';
    }

    /** Files the installer manages: .jar, and .zip packs on Hytale servers (optionally .disabled). */
    private function pattern(): string
    {
        return $this->kind === 'hytale' ? '/\.(jar|zip)(\.disabled)?$/i' : '/\.jar(\.disabled)?$/i';
    }

    private function baseJar(string $file): string
    {
        return str_ends_with($file, '.disabled') ? substr($file, 0, -strlen('.disabled')) : $file;
    }

    /** A jar that really is in the plugins folder (guards against path tricks). */
    private function existing(Server $server, string $file): string
    {
        $file = basename(trim($file));
        abort_unless((bool) preg_match($this->pattern(), $file), 422, 'Not a plugin file.');

        try {
            $names = array_column((new WingsFiles($server))->list($this->directory()), 'name');
        } catch (Throwable $e) {
            abort(502, $e->getMessage());
        }
        abort_unless(in_array($file, $names, true), 404, 'That file is no longer installed.');

        return $file;
    }

    /** @return list<array<string, mixed>> */
    private function installed(Server $server): array
    {
        $tracked = [];
        foreach ($this->tracked($server) as $row) {
            $source = (string) $row->source;
            $kindOf = str_starts_with($source, 'mod-') ? 'mods' : (str_starts_with($source, 'hy-') ? 'hytale' : 'plugins');
            if ($kindOf === $this->kind) {
                $tracked[$row->file] = $row;
            }
        }

        $entries = (new WingsFiles($server))->list($this->directory());
        $dirs = [];
        foreach ($entries as $e) {
            if (! $e['file']) {
                $dirs[$this->norm($e['name'])] = $e['name'];
            }
        }

        $out = [];
        foreach ($entries as $f) {
            if (! $f['file'] || ! preg_match($this->pattern(), $f['name'])) {
                continue;
            }
            $row = $tracked[$this->baseJar($f['name'])] ?? null;
            $config = null;
            if ($this->kind !== 'mods') {
                $guesses = array_filter([(string) ($row->name ?? ''), (string) preg_replace('/[-_ ]v?\d.*$/', '', (string) preg_replace($this->pattern(), '', $f['name']))]);
                foreach ($guesses as $g) {
                    if (isset($dirs[$this->norm($g)])) {
                        $config = $dirs[$this->norm($g)];
                        break;
                    }
                }
            }
            $out[] = [
                'file' => $f['name'],
                'name' => $row->name ?? preg_replace($this->pattern(), '', $f['name']),
                'enabled' => ! str_ends_with(strtolower($f['name']), '.disabled'),
                'size' => $f['size'],
                'modified' => $f['modified'],
                'source' => isset($row->source) ? preg_replace('/^(mod|hy)-/', '', (string) $row->source) : '',
                'config' => $config,
                'project' => $row->project_id ?? '',
                'version' => $row->version ?? '',
                'icon' => $row->icon ?? '',
            ];
        }
        usort($out, fn (array $a, array $b): int => strcasecmp((string) $a['name'], (string) $b['name']));

        return $out;
    }

    private function tracked(Server $server): \Illuminate\Support\Collection
    {
        try {
            return DB::table('nexora_server_plugins')->where('server_id', $server->id)->get();
        } catch (Throwable) {
            return collect();
        }
    }

    /** @param  array<string, string>  $row */
    private function track(Server $server, array $row): void
    {
        try {
            DB::table('nexora_server_plugins')->updateOrInsert(
                ['server_id' => $server->id, 'source' => $row['source'], 'project_id' => $row['project_id']],
                $row + ['updated_at' => now(), 'created_at' => now()]
            );
        } catch (Throwable) {
            // Tracking is optional (table missing until the migration ran).
        }
    }

    private function retrack(Server $server, string $from, string $to): void
    {
        // Rows always store the enabled file name; nothing to change, but keep it in sync if a
        // plugin was disabled before it was tracked.
        try {
            DB::table('nexora_server_plugins')->where('server_id', $server->id)->where('file', $from)
                ->update(['file' => $this->baseJar($to), 'updated_at' => now()]);
        } catch (Throwable) {
        }
    }

    private function cleanIcon(string $icon): string
    {
        return preg_match('#^https://[A-Za-z0-9.-]+/[^\s"\'<>]*$#', $icon) ? mb_substr($icon, 0, 500) : '';
    }

    /** Minecraft version from the server's startup variables, '' when unknown or "latest". */
    private function gameVersion(Server $server): string
    {
        if ($this->kind === 'hytale') {
            return '';
        }
        try {
            $values = DB::table('server_variables')
                ->join('egg_variables', 'egg_variables.id', '=', 'server_variables.variable_id')
                ->where('server_variables.server_id', $server->id)
                ->whereIn('egg_variables.env_variable', ['MINECRAFT_VERSION', 'MC_VERSION', 'VERSION', 'PAPER_VERSION', 'GAME_VERSION'])
                ->pluck('server_variables.variable_value', 'egg_variables.env_variable')
                ->all();
        } catch (Throwable) {
            return '';
        }

        foreach (['MINECRAFT_VERSION', 'MC_VERSION', 'PAPER_VERSION', 'GAME_VERSION', 'VERSION'] as $key) {
            $value = trim((string) ($values[$key] ?? ''));
            if (preg_match('/^\d+\.\d+(\.\d+)?$/', $value)) {
                return $value;
            }
        }

        return '';
    }

    /** @param  array<string, mixed>  $properties */
    private function activity(Server $server, string $event, array $properties): void
    {
        try {
            if (class_exists('\Pterodactyl\Facades\Activity')) {
                \Pterodactyl\Facades\Activity::event($event)->subject($server)->property($properties)->log();
            }
        } catch (Throwable) {
            // The activity log is a nice-to-have.
        }
    }

    private function attempt(callable $fn): JsonResponse
    {
        try {
            return new JsonResponse($fn());
        } catch (\Symfony\Component\HttpKernel\Exception\HttpExceptionInterface $e) {
            throw $e;
        } catch (RuntimeException $e) {
            return new JsonResponse(['message' => $e->getMessage()], 422);
        } catch (\Illuminate\Http\Client\ConnectionException) {
            return new JsonResponse(['message' => 'The plugin site could not be reached. Try again later.'], 502);
        } catch (Throwable $e) {
            report($e);

            return new JsonResponse(['message' => 'Something went wrong: ' . mb_substr($e->getMessage(), 0, 200)], 500);
        }
    }
}
