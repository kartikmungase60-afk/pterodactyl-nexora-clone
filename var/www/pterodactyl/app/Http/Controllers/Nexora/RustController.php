<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:67ad3b8ca4
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Carbon\CarbonImmutable;
use Pterodactyl\Nexora\NexoraSettings;
use Pterodactyl\Nexora\RustWipes;
use Pterodactyl\Nexora\UmodSources;
use Pterodactyl\Nexora\WingsFiles;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;
use RuntimeException;
use Throwable;

/**
 * Rust Mods addon (Theme Editor → Addons → Rust Mods): /server/<id>/rust
 *
 *   GET  /nexora/api/servers/{server}/rust            framework, installed plugins, wipe info
 *   GET  /nexora/api/servers/{server}/rust/updates    installed plugin versions + newest uMod versions
 *   GET  /nexora/api/servers/{server}/rust/search     uMod catalogue
 *   POST /nexora/api/servers/{server}/rust/install    {name}            install or update from uMod
 *   POST /nexora/api/servers/{server}/rust/toggle     {file, enable}    disable = Name.cs → Name.cs.disabled
 *   POST /nexora/api/servers/{server}/rust/delete     {file, config}
 *   POST /nexora/api/servers/{server}/rust/reload     {name}            oxide.reload / c.reload in the console
 *   POST /nexora/api/servers/{server}/rust/framework  {framework}       vanilla / oxide / carbon (egg variable)
 *   GET  /nexora/api/servers/{server}/rust/state      power state (while stopping for a wipe)
 *   POST /nexora/api/servers/{server}/rust/stop       stop the server before a wipe
 *   POST /nexora/api/servers/{server}/rust/wipe       {type, seed, seed_value}
 *
 * Rust Wipes addon (Theme Editor → Addons → Rust Wipes): /server/<id>/rust-wipes
 *   GET  /nexora/api/servers/{server}/rust/wipes                 wipe info + the wipe schedules
 *   POST /nexora/api/servers/{server}/rust/wipes                 {id?, name, type, frequency, weekday, hour, minute, timezone, ...}
 *   POST /nexora/api/servers/{server}/rust/wipes/{id}/toggle     {enabled}
 *   POST /nexora/api/servers/{server}/rust/wipes/{id}/skip       skip the next wipe
 *   POST /nexora/api/servers/{server}/rust/wipes/{id}/delete
 *
 * Oxide and Carbon both load uMod plugins (C# .cs files) and reload them by themselves when a
 * file changes, so installing, updating and removing works while the server runs.
 */
class RustController extends Controller
{
    private const array FRAMEWORKS = ['vanilla', 'oxide', 'carbon'];

    /** Variables the official Rust eggs use for the framework. */
    private const array FRAMEWORK_VARS = ['FRAMEWORK', 'MODDING_FRAMEWORK', 'OXIDE', 'UMOD'];

    public function __construct(private NexoraSettings $settings, private UmodSources $umod) {}

    public function show(Request $request, string $server): JsonResponse
    {
        [$model, $p] = $this->resolve($request, $server);
        $files = new WingsFiles($model);

        $framework = $this->framework($model, $files);
        $installed = [];
        $error = '';
        if ($this->allows($p, 'file.read')) {
            try {
                $installed = $this->installed($files, $framework['plugins']);
            } catch (Throwable $e) {
                $error = $e->getMessage();
            }
        }

        $identity = RustWipes::identity($model);
        $saves = [];
        if ($this->settings->rustWipesFor((int) $model->egg_id) && $this->allows($p, 'file.read')) {
            try {
                $saves = $this->saveSummary($files, $identity);
            } catch (Throwable) {
                $saves = [];
            }
        }
        $seed = $this->variable($model, ['WORLD_SEED', 'SEED']);
        $size = $this->variable($model, ['WORLD_SIZE', 'MAP_SIZE']);

        return new JsonResponse([
            'framework' => [
                'installed' => $framework['installed'],
                'variable' => $framework['variable'] !== null ? ['name' => $framework['variable']['name'], 'value' => $framework['variable']['value'], 'options' => $framework['variable']['options']] : null,
                'plugins' => $framework['plugins'],
                'config' => $framework['config'],
            ],
            'installed' => $installed,
            'error' => $error,
            'wipe' => [
                'enabled' => $this->settings->rustWipesFor((int) $model->egg_id),
                'identity' => $identity,
                'saves' => $saves,
                'seed' => $seed !== null ? $seed['value'] : null,
                'size' => $size !== null ? $size['value'] : null,
            ],
            'state' => $files->state(),
            'can' => [
                'read' => $this->allows($p, 'file.read'),
                'install' => $this->allows($p, 'file.create'),
                'update' => $this->allows($p, 'file.update'),
                'delete' => $this->allows($p, 'file.delete'),
                'console' => $this->allows($p, 'control.console'),
                'framework' => $this->settings->bool('rust_framework') && $framework['variable'] !== null && $this->allows($p, 'startup.update')
                    && ($framework['variable']['editable'] || $this->isAdmin($request)),
                'wipe' => $this->settings->rustWipesFor((int) $model->egg_id) && $this->allows($p, 'file.delete') && $this->allows($p, 'control.stop') && $this->subuserAllowed($request, $model),
                'restart' => $this->allows($p, 'control.restart'),
            ],
        ]);
    }

    /** Version of every installed plugin, with the newest uMod version next to it. */
    public function updates(Request $request, string $server): JsonResponse
    {
        [$model, $p] = $this->resolve($request, $server);
        abort_unless($this->allows($p, 'file.read'), 403, 'You can not read the files of this server.');

        return $this->attempt(function () use ($model): array {
            $files = new WingsFiles($model);
            $dir = $this->framework($model, $files)['plugins'];
            $out = [];
            $names = [];
            foreach ($this->installed($files, $dir) as $plugin) {
                // Read each file once per change (size + date), not on every visit.
                $key = 'nexora:rust:info:' . $model->id . ':' . md5($plugin['file'] . '|' . $plugin['size'] . '|' . $plugin['modified']);
                $info = Cache::remember($key, now()->addDays(7), function () use ($files, $dir, $plugin): array {
                    try {
                        return UmodSources::info($files->read($dir . '/' . $plugin['file'], 4_194_304));
                    } catch (Throwable) {
                        return ['title' => '', 'author' => '', 'version' => ''];
                    }
                });
                $out[$plugin['name']] = $info;
                $names[] = $plugin['name'];
            }
            $latest = [];
            try {
                $latest = $this->umod->latest($names);
            } catch (Throwable) {
                $latest = [];
            }
            $result = [];
            foreach ($out as $name => $info) {
                $l = $latest[$name] ?? null;
                $result[$name] = [
                    'title' => $info['title'] !== '' ? $info['title'] : (string) ($l['title'] ?? ''),
                    'author' => $info['author'] !== '' ? $info['author'] : (string) ($l['author'] ?? ''),
                    'version' => $info['version'],
                    'latest' => $l['version'] ?? null,
                    'umod' => $l !== null,
                    'url' => $l['url'] ?? '',
                    'icon' => $l['icon'] ?? '',
                    'update' => $l !== null && $info['version'] !== '' && ($l['version'] ?? '') !== '' && UmodSources::compare($info['version'], (string) $l['version']) < 0,
                ];
            }

            return ['plugins' => $result];
        });
    }

    public function search(Request $request, string $server): JsonResponse
    {
        $this->resolve($request, $server);
        $data = $request->validate([
            'q' => ['nullable', 'string', 'max:80'],
            'sort' => ['nullable', 'string', 'in:' . implode(',', array_keys(UmodSources::SORTS))],
            'page' => ['nullable', 'integer', 'min:1', 'max:200'],
        ]);

        return $this->attempt(fn (): array => $this->umod->search(trim((string) ($data['q'] ?? '')), (string) ($data['sort'] ?? 'downloads'), (int) ($data['page'] ?? 1)));
    }

    public function install(Request $request, string $server): JsonResponse
    {
        [$model, $p] = $this->resolve($request, $server);
        abort_unless($this->allows($p, 'file.create'), 403, 'You are not allowed to add files to this server.');
        $data = $request->validate(['name' => ['required', 'string', 'max:64', 'regex:/^[A-Za-z0-9_]+$/']]);

        return $this->attempt(function () use ($model, $data): array {
            $files = new WingsFiles($model);
            $framework = $this->framework($model, $files);
            if ($framework['installed'] === 'vanilla') {
                throw new RuntimeException('Oxide or Carbon is not installed yet. Pick a framework above and restart the server once, then install plugins.');
            }
            $name = $data['name'];
            $source = $this->umod->source($name, $this->maxBytes());
            $dir = $framework['plugins'];
            $files->write($dir . '/' . $name . '.cs', $source);
            // A disabled copy of the same plugin would come back when it is enabled again.
            try {
                $files->delete($dir, [$name . '.cs.disabled']);
            } catch (Throwable) {
                // there was none
            }
            $info = UmodSources::info($source);
            $this->log($model, 'server:rust.plugin-install', ['plugin' => $name, 'version' => $info['version']]);
            Cache::forget('nexora:umod:plugin:' . strtolower($name));

            return ['installed' => $name, 'version' => $info['version'], 'title' => $info['title']];
        });
    }

    public function toggle(Request $request, string $server): JsonResponse
    {
        [$model, $p] = $this->resolve($request, $server);
        abort_unless($this->allows($p, 'file.update'), 403, 'You are not allowed to change files of this server.');
        $data = $request->validate([
            'file' => ['required', 'string', 'max:120', 'regex:/^[A-Za-z0-9_]+\.cs(\.disabled)?$/'],
            'enable' => ['required', 'boolean'],
        ]);

        return $this->attempt(function () use ($model, $data): array {
            $files = new WingsFiles($model);
            $dir = $this->framework($model, $files)['plugins'];
            $base = preg_replace('/\.disabled$/', '', $data['file']);
            $from = $data['enable'] ? $base . '.disabled' : $base;
            $to = $data['enable'] ? $base : $base . '.disabled';
            $files->rename($dir, $from, $to);
            $this->log($model, 'server:rust.plugin-' . ($data['enable'] ? 'enable' : 'disable'), ['plugin' => basename($base, '.cs')]);

            return ['file' => $to];
        });
    }

    public function delete(Request $request, string $server): JsonResponse
    {
        [$model, $p] = $this->resolve($request, $server);
        abort_unless($this->allows($p, 'file.delete'), 403, 'You are not allowed to delete files of this server.');
        $data = $request->validate([
            'file' => ['required', 'string', 'max:120', 'regex:/^[A-Za-z0-9_]+\.cs(\.disabled)?$/'],
            'config' => ['sometimes', 'boolean'],
        ]);

        return $this->attempt(function () use ($model, $data): array {
            $files = new WingsFiles($model);
            $framework = $this->framework($model, $files);
            $files->delete($framework['plugins'], [$data['file']]);
            $name = (string) preg_replace('/\.cs(\.disabled)?$/', '', $data['file']);
            if (! empty($data['config'])) {
                try {
                    $files->delete($framework['config'], [$name . '.json']);
                } catch (Throwable) {
                    // no config
                }
            }
            $this->log($model, 'server:rust.plugin-delete', ['plugin' => $name, 'config' => ! empty($data['config'])]);

            return ['deleted' => $name];
        });
    }

    public function reload(Request $request, string $server): JsonResponse
    {
        [$model, $p] = $this->resolve($request, $server);
        abort_unless($this->allows($p, 'control.console'), 403, 'You are not allowed to send console commands.');
        $data = $request->validate(['name' => ['required', 'string', 'max:64', 'regex:/^(\*|[A-Za-z0-9_]+)$/']]);

        return $this->attempt(function () use ($model, $data): array {
            $files = new WingsFiles($model);
            $framework = $this->framework($model, $files)['installed'];
            if ($framework === 'vanilla') {
                throw new RuntimeException('No plugin framework is installed.');
            }
            $command = ($framework === 'carbon' ? 'c.reload ' : 'oxide.reload ') . $data['name'];
            $files->command($command);

            return ['sent' => $command];
        });
    }

    public function setFramework(Request $request, string $server): JsonResponse
    {
        [$model, $p] = $this->resolve($request, $server);
        $data = $request->validate([
            'framework' => ['required', 'string', 'in:' . implode(',', self::FRAMEWORKS)],
            'restart' => ['sometimes', 'boolean'],
        ]);
        abort_unless($this->settings->bool('rust_framework'), 403, 'Changing the framework is turned off.');
        abort_unless($this->allows($p, 'startup.update'), 403, 'You are not allowed to change the startup of this server.');

        $files = new WingsFiles($model);
        $variable = $this->framework($model, $files)['variable'];
        abort_if($variable === null, 422, 'This egg has no framework variable (FRAMEWORK). Ask an administrator to use the official Rust egg.');
        abort_unless($variable['editable'] || $this->isAdmin($request), 403, 'The framework variable of this egg can not be changed by users.');

        $value = $this->frameworkValue($variable, $data['framework']);
        abort_if($value === null, 422, 'This egg does not offer ' . ucfirst($data['framework']) . '.');

        DB::table('server_variables')->updateOrInsert(
            ['server_id' => $model->id, 'variable_id' => $variable['id']],
            ['variable_value' => $value, 'updated_at' => now(), 'created_at' => now()]
        );
        $this->log($model, 'server:startup.edit', ['variable' => $variable['name'], 'framework' => $data['framework'], 'nexora' => 'rust-mods']);

        $restarted = false;
        if (! empty($data['restart']) && $this->allows($p, 'control.restart') && in_array($files->state(), ['running', 'starting'], true)) {
            try {
                $files->power('restart');
                $restarted = true;
            } catch (Throwable) {
                $restarted = false;
            }
        }

        return new JsonResponse(['framework' => $data['framework'], 'value' => $value, 'restarted' => $restarted]);
    }

    public function state(Request $request, string $server): JsonResponse
    {
        [$model] = $this->resolve($request, $server, false, 'any');

        return new JsonResponse(['state' => (new WingsFiles($model))->state()]);
    }

    public function stop(Request $request, string $server): JsonResponse
    {
        [$model, $p] = $this->resolve($request, $server, true, 'wipes');
        abort_unless($this->allows($p, 'control.stop'), 403, 'You are not allowed to stop this server.');

        return $this->attempt(function () use ($model): array {
            (new WingsFiles($model))->power('stop');

            return ['stopping' => true];
        });
    }

    public function wipe(Request $request, string $server): JsonResponse
    {
        [$model, $p] = $this->resolve($request, $server, true, 'wipes');
        abort_unless($this->allows($p, 'file.delete') && $this->allows($p, 'control.stop') && $this->subuserAllowed($request, $model), 403, 'You are not allowed to wipe this server.');
        $data = $request->validate([
            'type' => ['required', 'string', 'in:map,blueprints,full'],
            'seed' => ['sometimes', 'string', 'in:keep,random,custom'],
            'seed_value' => ['nullable', 'string', 'regex:/^\d{1,10}$/'],
            'start' => ['sometimes', 'boolean'],
        ]);

        return $this->attempt(function () use ($model, $p, $data): array {
            $files = new WingsFiles($model);
            $state = $files->state();
            if (! in_array($state, ['offline', 'unknown'], true)) {
                return ['running' => true, 'state' => $state];
            }

            $result = RustWipes::perform($model, $files, $data['type'], (string) ($data['seed'] ?? 'keep'), $data['seed_value'] ?? null);

            $started = false;
            if (! empty($data['start']) && $this->allows($p, 'control.start')) {
                try {
                    $files->power('start');
                    $started = true;
                } catch (Throwable) {
                    $started = false;
                }
            }
            $this->log($model, 'server:rust.wipe', ['type' => $data['type'], 'files' => count($result['removed']), 'seed' => $result['seed']]);

            return ['wiped' => $data['type'], 'removed' => $result['removed'], 'seed' => $result['seed'], 'started' => $started];
        });
    }

    // ------------------------------------------------------------------ wipe schedules

    public function wipes(Request $request, string $server): JsonResponse
    {
        [$model, $p] = $this->resolve($request, $server, false, 'wipes');
        $files = new WingsFiles($model);
        $identity = RustWipes::identity($model);
        $saves = [];
        if ($this->allows($p, 'file.read')) {
            try {
                $saves = $this->saveSummary($files, $identity);
            } catch (Throwable) {
                $saves = [];
            }
        }
        $seed = RustWipes::seedVariable($model);
        $size = $this->variable($model, ['WORLD_SIZE', 'MAP_SIZE']);
        $canWipe = $this->allows($p, 'file.delete') && $this->allows($p, 'control.stop') && $this->subuserAllowed($request, $model);

        $rows = [];
        try {
            $rows = DB::table(RustWipes::TABLE)->where('server_id', $model->id)->orderBy('id')->get()->all();
        } catch (Throwable) {
            $rows = [];
        }

        return new JsonResponse([
            'wipe' => [
                'enabled' => true,
                'identity' => $identity,
                'saves' => $saves,
                'seed' => $seed !== null ? $seed['value'] : null,
                'size' => $size !== null ? $size['value'] : null,
            ],
            'state' => $files->state(),
            'can' => [
                'wipe' => $canWipe,
                'schedule' => $canWipe && $this->settings->get('rust_wipe_schedules', '1') !== '0',
                'read' => $this->allows($p, 'file.read'),
            ],
            'schedules_enabled' => $this->settings->get('rust_wipe_schedules', '1') !== '0',
            'schedules' => array_map(fn (object $row): array => $this->scheduleJson($row), $rows),
            'max' => RustWipes::MAX,
            'timezone' => (string) config('app.timezone', 'UTC'),
        ]);
    }

    public function saveWipe(Request $request, string $server): JsonResponse
    {
        [$model, $p] = $this->resolve($request, $server, false, 'wipes');
        abort_if($this->settings->get('rust_wipe_schedules', '1') === '0', 403, 'Wipe schedules are turned off.');
        abort_unless($this->allows($p, 'file.delete') && $this->allows($p, 'control.stop') && $this->subuserAllowed($request, $model), 403, 'You are not allowed to schedule wipes on this server.');
        $data = $request->validate([
            'id' => ['nullable', 'integer'],
            'name' => ['nullable', 'string', 'max:60'],
            'type' => ['required', 'string', 'in:' . implode(',', RustWipes::TYPES)],
            'frequency' => ['required', 'string', 'in:' . implode(',', RustWipes::FREQUENCIES)],
            'weekday' => ['required', 'integer', 'min:0', 'max:6'],
            'hour' => ['required', 'integer', 'min:0', 'max:23'],
            'minute' => ['required', 'integer', 'min:0', 'max:59'],
            'timezone' => ['required', 'string', 'max:64'],
            'seed_mode' => ['required', 'string', 'in:' . implode(',', RustWipes::SEEDS)],
            'seed_value' => ['nullable', 'string', 'regex:/^\d{1,10}$/'],
            'warn' => ['nullable', 'string', 'max:60'],
            'message' => ['nullable', 'string', 'max:200'],
            'start_after' => ['required', 'boolean'],
            'enabled' => ['required', 'boolean'],
        ]);
        abort_if($data['seed_mode'] === 'custom' && empty($data['seed_value']), 422, 'Type a seed (numbers only).');
        $timezone = RustWipes::timezone($data['timezone']);

        $values = [
            'name' => trim((string) ($data['name'] ?? '')),
            'type' => $data['type'],
            'frequency' => $data['frequency'],
            'weekday' => (int) $data['weekday'],
            'hour' => (int) $data['hour'],
            'minute' => (int) $data['minute'],
            'timezone' => $timezone,
            'seed_mode' => $data['seed_mode'],
            'seed_value' => $data['seed_mode'] === 'custom' ? (string) $data['seed_value'] : null,
            'warn' => implode(',', RustWipes::warnings((string) ($data['warn'] ?? ''))),
            'message' => trim(str_replace(["\r", "\n"], ' ', (string) ($data['message'] ?? ''))),
            'start_after' => (bool) $data['start_after'],
            'enabled' => (bool) $data['enabled'],
            'updated_at' => now(),
        ];
        $values['next_run_at'] = RustWipes::db(RustWipes::nextRun($values));

        if (! empty($data['id'])) {
            $row = DB::table(RustWipes::TABLE)->where('id', $data['id'])->where('server_id', $model->id)->first();
            abort_if($row === null, 404, 'Schedule not found.');
            abort_if($row->phase !== 'idle', 409, 'This schedule is wiping right now. Try again in a few minutes.');
            DB::table(RustWipes::TABLE)->where('id', $row->id)->update($values + ['warned' => '']);
            $id = (int) $row->id;
        } else {
            abort_if(DB::table(RustWipes::TABLE)->where('server_id', $model->id)->count() >= RustWipes::MAX, 422, 'A server can have up to ' . RustWipes::MAX . ' wipe schedules.');
            $id = (int) DB::table(RustWipes::TABLE)->insertGetId($values + [
                'server_id' => $model->id,
                'user_id' => $request->user()?->id,
                'phase' => 'idle',
                'warned' => '',
                'created_at' => now(),
            ]);
        }
        $this->log($model, 'server:rust.wipe-schedule', ['schedule' => $id, 'type' => $values['type'], 'frequency' => $values['frequency']]);

        return new JsonResponse($this->scheduleJson(DB::table(RustWipes::TABLE)->where('id', $id)->first()));
    }

    public function toggleWipe(Request $request, string $server, int $id): JsonResponse
    {
        [$model, $row] = $this->schedule($request, $server, $id);
        $enabled = (bool) $request->validate(['enabled' => ['required', 'boolean']])['enabled'];
        abort_if(! $enabled && $row->phase !== 'idle', 409, 'This schedule is wiping right now.');
        DB::table(RustWipes::TABLE)->where('id', $row->id)->update([
            'enabled' => $enabled,
            'warned' => '',
            'next_run_at' => RustWipes::db(RustWipes::nextRun($row)),
            'updated_at' => now(),
        ]);

        return new JsonResponse($this->scheduleJson(DB::table(RustWipes::TABLE)->where('id', $row->id)->first()));
    }

    public function skipWipe(Request $request, string $server, int $id): JsonResponse
    {
        [$model, $row] = $this->schedule($request, $server, $id);
        abort_if($row->phase !== 'idle', 409, 'This schedule is wiping right now.');
        $current = RustWipes::parse($row->next_run_at) ?? CarbonImmutable::now();
        DB::table(RustWipes::TABLE)->where('id', $row->id)->update([
            'warned' => '',
            'next_run_at' => RustWipes::db(RustWipes::nextRun($row, $current->addMinute(), $current)),
            'last_status' => 'skipped',
            'last_message' => 'Skipped by ' . ($request->user()?->username ?? 'a user') . '.',
            'updated_at' => now(),
        ]);
        $this->log($model, 'server:rust.wipe-skip', ['schedule' => (int) $row->id]);

        return new JsonResponse($this->scheduleJson(DB::table(RustWipes::TABLE)->where('id', $row->id)->first()));
    }

    public function deleteWipe(Request $request, string $server, int $id): JsonResponse
    {
        [$model, $row] = $this->schedule($request, $server, $id);
        abort_if($row->phase !== 'idle' && $row->phase !== null, 409, 'This schedule is wiping right now.');
        DB::table(RustWipes::TABLE)->where('id', $row->id)->delete();
        $this->log($model, 'server:rust.wipe-schedule-delete', ['schedule' => (int) $row->id]);

        return new JsonResponse(['deleted' => (int) $row->id]);
    }

    /** @return array{0: Server, 1: object} */
    private function schedule(Request $request, string $server, int $id): array
    {
        [$model, $p] = $this->resolve($request, $server, false, 'wipes');
        abort_unless($this->allows($p, 'file.delete') && $this->allows($p, 'control.stop') && $this->subuserAllowed($request, $model), 403, 'You are not allowed to change the wipe schedules.');
        $row = DB::table(RustWipes::TABLE)->where('id', $id)->where('server_id', $model->id)->first();
        abort_if($row === null, 404, 'Schedule not found.');

        return [$model, $row];
    }

    /** @return array<string, mixed> */
    private function scheduleJson(object $row): array
    {
        $next = RustWipes::parse($row->next_run_at);
        $upcoming = [];
        if ($next !== null && (bool) $row->enabled) {
            $at = $next;
            $upcoming[] = $at->toIso8601String();
            for ($i = 0; $i < 3; $i++) {
                $at = RustWipes::nextRun($row, $at->addMinute(), $at);
                $upcoming[] = $at->toIso8601String();
            }
        }

        return [
            'id' => (int) $row->id,
            'name' => (string) $row->name,
            'type' => (string) $row->type,
            'frequency' => (string) $row->frequency,
            'weekday' => (int) $row->weekday,
            'hour' => (int) $row->hour,
            'minute' => (int) $row->minute,
            'timezone' => (string) $row->timezone,
            'seed_mode' => (string) $row->seed_mode,
            'seed_value' => $row->seed_value !== null ? (string) $row->seed_value : '',
            'warn' => (string) $row->warn,
            'message' => (string) $row->message,
            'start_after' => (bool) $row->start_after,
            'enabled' => (bool) $row->enabled,
            'next_run_at' => $next?->toIso8601String(),
            'last_run_at' => RustWipes::parse($row->last_run_at)?->toIso8601String(),
            'last_status' => $row->last_status,
            'last_message' => $row->last_message,
            'phase' => (string) $row->phase,
            'upcoming' => $upcoming,
        ];
    }

    // ------------------------------------------------------------------ helpers

    /** @return array{0: Server, 1: list<string>} */
    private function resolve(Request $request, string $identifier, bool $busyCheck = true, string $feature = 'mods'): array
    {
        /** @var User $user */
        $user = $request->user();
        /** @var Server|null $server */
        $server = Server::query()->where('uuidShort', $identifier)->orWhere('uuid', $identifier)->first();
        abort_if($server === null, 404, 'Server not found.');
        $owner = (int) $server->owner_id === (int) $user->id;
        $permissions = ($owner || $user->root_admin) ? ['*'] : DashboardController::permissionsFor((int) $user->id, (int) $server->id);
        abort_if($permissions === null, 404, 'Server not found.');
        $egg = (int) $server->egg_id;
        $enabled = match ($feature) {
            'wipes' => $this->settings->rustWipesFor($egg),
            'any' => $this->settings->rustAnyFor($egg),
            default => $this->settings->rustFor($egg),
        };
        abort_unless($enabled, 404, ($feature === 'wipes' ? 'Rust Wipes' : 'Rust Mods') . ' is not enabled for this server.');
        if ($busyCheck) {
            abort_if(in_array(\Pterodactyl\Nexora\ServerStatus::of($server), ['suspended', 'installing', 'install_failed', 'restoring_backup'], true), 409,
                'The server is ' . str_replace('_', ' ', \Pterodactyl\Nexora\ServerStatus::of($server)) . '.');
        }

        return [$server, $permissions];
    }

    /** @param list<string> $permissions */
    private function allows(array $permissions, string $permission): bool
    {
        return in_array('*', $permissions, true) || in_array($permission, $permissions, true);
    }

    private function isAdmin(Request $request): bool
    {
        return (bool) $request->user()?->root_admin;
    }

    /** Owner and admins always; subusers only when the admin allows it. */
    private function subuserAllowed(Request $request, Server $server): bool
    {
        $user = $request->user();

        return $user !== null && ($user->root_admin || (int) $server->owner_id === (int) $user->id || $this->settings->bool('rust_subusers'));
    }

    private function maxBytes(): int
    {
        return max(1, min(20, (int) $this->settings->get('rust_max_size', '5'))) * 1_048_576;
    }

    /**
     * Installed framework (from the files), the framework variable of the egg and the folders.
     *
     * @return array{installed: string, variable: array<string, mixed>|null, plugins: string, config: string}
     */
    private function framework(Server $server, WingsFiles $files): array
    {
        $variable = null;
        foreach (self::FRAMEWORK_VARS as $name) {
            $v = $this->variable($server, [$name]);
            if ($v !== null) {
                $variable = $v;
                break;
            }
        }
        if ($variable !== null) {
            $variable['options'] = $this->frameworkOptions($variable);
        }

        $root = [];
        try {
            foreach ($files->list('/') as $item) {
                if (! $item['file']) {
                    $root[strtolower($item['name'])] = true;
                }
            }
        } catch (Throwable) {
            $root = [];
        }
        $installed = isset($root['carbon']) ? 'carbon' : (isset($root['oxide']) ? 'oxide' : 'vanilla');
        // The variable says what the egg installs on the next start.
        $wanted = $variable !== null ? $this->frameworkOf((string) $variable['value']) : null;
        if ($installed === 'vanilla' && $wanted !== null && $wanted !== 'vanilla' && isset($root[$wanted])) {
            $installed = $wanted;
        }
        if (isset($root['carbon'], $root['oxide']) && $wanted !== null && $wanted !== 'vanilla') {
            $installed = $wanted; // both folders exist after a switch: the variable decides
        }

        $override = trim($this->settings->get('rust_directory', ''), " \t/");
        $plugins = $installed === 'carbon' ? '/carbon/plugins' : '/oxide/plugins';
        if ($override !== '' && ! str_contains($override, '..') && preg_match('#^[A-Za-z0-9._/-]+$#', $override)) {
            $plugins = '/' . $override;
        }

        return [
            'installed' => $installed,
            'variable' => $variable,
            'plugins' => $plugins,
            'config' => $installed === 'carbon' ? '/carbon/configs' : '/oxide/config',
        ];
    }

    /** "oxide", "1", "true", "carbon-minimal"... → vanilla / oxide / carbon */
    private function frameworkOf(string $value): ?string
    {
        $v = strtolower(trim($value));

        return match (true) {
            $v === '' => null,
            str_starts_with($v, 'carbon') => 'carbon',
            str_starts_with($v, 'oxide') || str_starts_with($v, 'umod') || in_array($v, ['1', 'true', 'yes', 'on'], true) => 'oxide',
            default => 'vanilla',
        };
    }

    /** @param array<string, mixed> $variable @return list<string> frameworks this egg offers */
    private function frameworkOptions(array $variable): array
    {
        $rules = (string) $variable['rules'];
        if (preg_match('/(?:^|\|)in:([^|]+)/', $rules, $m)) {
            $values = array_map('trim', explode(',', $m[1]));
            $out = [];
            foreach ($values as $value) {
                $f = $this->frameworkOf($value);
                if ($f !== null && ! in_array($f, $out, true)) {
                    $out[] = $f;
                }
            }

            return $out;
        }
        if (str_contains($rules, 'boolean')) {
            return ['vanilla', 'oxide']; // old eggs: OXIDE = 1 / 0
        }

        return self::FRAMEWORKS;
    }

    /** The value to store for a framework, in the format of the egg. @param array<string, mixed> $variable */
    private function frameworkValue(array $variable, string $framework): ?string
    {
        $rules = (string) $variable['rules'];
        if (preg_match('/(?:^|\|)in:([^|]+)/', $rules, $m)) {
            $values = array_map('trim', explode(',', $m[1]));
            foreach ($values as $value) {
                if (strtolower($value) === $framework) {
                    return $value;
                }
            }
            foreach ($values as $value) {
                if ($this->frameworkOf($value) === $framework) {
                    return $value;
                }
            }

            return null;
        }
        if (str_contains($rules, 'boolean') || in_array(strtoupper((string) $variable['name']), ['OXIDE', 'UMOD'], true)) {
            return match ($framework) {
                'oxide' => '1',
                'vanilla' => '0',
                default => null,
            };
        }

        return $framework;
    }

    /**
     * An egg variable of the server and its value.
     *
     * @param  list<string>  $names
     * @return array{id: int, name: string, value: string, rules: string, editable: bool}|null
     */
    private function variable(Server $server, array $names): ?array
    {
        try {
            $row = DB::table('egg_variables')->where('egg_id', $server->egg_id)->whereIn('env_variable', $names)->first();
        } catch (Throwable) {
            return null;
        }
        if ($row === null) {
            return null;
        }
        $value = DB::table('server_variables')->where('server_id', $server->id)->where('variable_id', $row->id)->value('variable_value');

        return [
            'id' => (int) $row->id,
            'name' => (string) $row->env_variable,
            'value' => (string) ($value ?? $row->default_value ?? ''),
            'rules' => is_string($row->rules ?? null) ? $row->rules : (is_array($row->rules ?? null) ? implode('|', $row->rules) : (string) json_encode($row->rules ?? '')),
            'editable' => (bool) ($row->user_editable ?? false),
        ];
    }

    /**
     * @return list<array{name: string, file: string, size: int, modified: string, enabled: bool}>
     */
    private function installed(WingsFiles $files, string $dir): array
    {
        $out = [];
        foreach ($files->list($dir) as $item) {
            if (! $item['file'] || ! preg_match('/^([A-Za-z0-9_]+)\.cs(\.disabled)?$/', $item['name'], $m)) {
                continue;
            }
            $out[] = [
                'name' => $m[1],
                'file' => $item['name'],
                'size' => $item['size'],
                'modified' => $item['modified'],
                'enabled' => ! isset($m[2]) || $m[2] === '',
            ];
        }
        usort($out, static fn (array $a, array $b): int => strcasecmp($a['name'], $b['name']));

        return $out;
    }

    /** Map, saves and player data in server/<identity> (for the wipe card). @return array<string, mixed> */
    private function saveSummary(WingsFiles $files, string $identity): array
    {
        $counts = ['map' => 0, 'blueprints' => 0, 'full' => 0];
        $bytes = ['map' => 0, 'blueprints' => 0, 'full' => 0];
        $map = '';
        $modified = '';
        foreach ($files->list('/server/' . $identity) as $item) {
            if (! $item['file']) {
                continue;
            }
            foreach (RustWipes::PATTERNS as $type => $patterns) {
                foreach ($patterns as $pattern) {
                    if (preg_match($pattern, $item['name'])) {
                        $counts[$type]++;
                        $bytes[$type] += $item['size'];
                        break;
                    }
                }
            }
            if (preg_match('/\.map$/i', $item['name'])) {
                $map = $item['name'];
                $modified = $item['modified'];
            }
        }

        return ['counts' => $counts, 'bytes' => $bytes, 'map' => $map, 'map_modified' => $modified];
    }

    /** @param array<string, mixed> $props */
    private function log(Server $server, string $event, array $props): void
    {
        try {
            if (class_exists('\Pterodactyl\Facades\Activity')) {
                \Pterodactyl\Facades\Activity::event($event)->subject($server)->property(['nexora' => 'rust-mods'] + $props)->log();
            }
        } catch (Throwable) {
            // activity is best effort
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
            return new JsonResponse(['message' => 'uMod could not be reached. Try again later.'], 502);
        } catch (Throwable $e) {
            report($e);

            return new JsonResponse(['message' => 'Something went wrong: ' . mb_substr($e->getMessage(), 0, 200)], 500);
        }
    }
}
