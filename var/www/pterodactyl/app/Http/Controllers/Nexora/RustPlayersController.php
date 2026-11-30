<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:b9eefea330
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;
use Pterodactyl\Nexora\NexoraSettings;
use Pterodactyl\Nexora\WingsFiles;
use RuntimeException;
use Throwable;

/**
 * Rust Players addon (Theme Editor → Addons → Rust Players): /server/<id>/rust-players
 *
 *   GET  /nexora/api/servers/{server}/rust/players                       online + sleeping players
 *   GET  /nexora/api/servers/{server}/rust/players/items                 item list (Give item)
 *   POST /nexora/api/servers/{server}/rust/players/bridge                install / reinstall the NexoraBridge plugin
 *   GET  /nexora/api/servers/{server}/rust/players/{steam}               one player: stats, inventory, bags, cupboards, blueprints, notes
 *   POST /nexora/api/servers/{server}/rust/players/{steam}/action        {action, ...}
 *   POST /nexora/api/servers/{server}/rust/players/{steam}/notes         {text}
 *   POST /nexora/api/servers/{server}/rust/players/{steam}/notes/{id}/delete
 *
 * Vanilla Rust has no way to read inventories over the console, so the panel installs a small
 * Oxide / Carbon plugin (resources/nexora-rust/NexoraBridge.cs). The panel sends it a console
 * command with a random nonce and reads the answer from oxide/data/NexoraBridge/*.json.
 */
class RustPlayersController extends Controller
{
    private const string PLUGIN = 'NexoraBridge';

    private const array CONTAINERS = ['main', 'belt', 'wear'];

    public function __construct(private NexoraSettings $settings) {}

    public function index(Request $request, string $server): JsonResponse
    {
        [$model, $p] = $this->resolve($request, $server);
        $files = new WingsFiles($model);
        $ctx = $this->context($files);
        $state = $files->state();
        $bridge = $this->bridge($files, $ctx);
        $can = $this->can($request, $model, $p);

        $out = [
            'state' => $state,
            'framework' => $ctx['framework'],
            'bridge' => $bridge + ['can_install' => $can['bridge'] && $ctx['framework'] !== 'vanilla'],
            'can' => $can,
            'players' => [],
            'status' => 'ok',
            'message' => '',
        ];
        if ($ctx['framework'] === 'vanilla') {
            return new JsonResponse(['status' => 'vanilla'] + $out);
        }
        if (! $bridge['installed']) {
            if ($can['bridge'] && $this->settings->get('rust_bridge_auto', '1') !== '0') {
                try {
                    $this->installBridge($model, $files, $ctx);
                    $out['bridge'] = $this->bridge($files, $ctx) + ['can_install' => true];
                    $out['bridge']['just_installed'] = true;
                } catch (Throwable $e) {
                    return new JsonResponse(['status' => 'no_bridge', 'message' => $e->getMessage()] + $out);
                }
            } else {
                return new JsonResponse(['status' => 'no_bridge'] + $out);
            }
        }
        if (! in_array($state, ['running'], true)) {
            return new JsonResponse(['status' => 'offline'] + $out);
        }
        if (! $can['console']) {
            return new JsonResponse(['status' => 'no_console'] + $out);
        }

        try {
            $data = $this->ask($files, $ctx, 'nexora.players', 'players', ! empty($out['bridge']['just_installed']) ? 9.0 : 5.0);
        } catch (RuntimeException $e) {
            return new JsonResponse(['status' => 'no_answer', 'message' => $e->getMessage()] + $out);
        }
        if ($data === null) {
            return new JsonResponse(['status' => 'no_answer', 'message' => ! empty($out['bridge']['just_installed'])
                ? 'The plugin was just installed and is still loading. Try again in a few seconds.'
                : 'The NexoraBridge plugin did not answer. Check the console for errors, or reinstall it.'] + $out);
        }

        $players = array_map(fn (array $pl): array => $this->clean($pl, $can['ip']), array_values(array_filter((array) ($data['players'] ?? []), 'is_array')));
        $out['players'] = $players;
        $out['world'] = $data['world'] ?? null;
        $out['time'] = $data['time'] ?? null;
        $out['bridge']['running_version'] = (string) ($data['version'] ?? '');

        return new JsonResponse($out);
    }

    public function show(Request $request, string $server, string $steam): JsonResponse
    {
        [$model, $p] = $this->resolve($request, $server);
        abort_unless(preg_match('/^\d{15,20}$/', $steam), 422, 'Not a SteamID.');
        $can = $this->can($request, $model, $p);
        abort_unless($can['console'], 403, 'You need the console permission to see players.');

        $files = new WingsFiles($model);
        $ctx = $this->context($files);
        abort_if($ctx['framework'] === 'vanilla', 422, 'Oxide or Carbon is needed for player details.');
        abort_unless($files->state() === 'running', 409, 'The server is not running.');

        $data = $this->ask($files, $ctx, 'nexora.player ' . $steam, 'player_' . $steam, 6.0);
        abort_if($data === null, 504, 'The NexoraBridge plugin did not answer. Check the console for errors, or reinstall it.');
        abort_if(empty($data['found']), 404, 'This player is not on the server (online or sleeping).');

        $player = $this->clean($data, $can['ip']);
        $player['notes'] = $can['notes'] ? $this->notes($model, $steam) : [];

        return new JsonResponse(['player' => $player, 'can' => $can, 'icons' => $this->settings->get('rust_item_icons', '1') !== '0']);
    }

    public function items(Request $request, string $server): JsonResponse
    {
        [$model, $p] = $this->resolve($request, $server);
        abort_unless($this->allows($p, 'control.console'), 403, 'You need the console permission.');
        $files = new WingsFiles($model);
        $ctx = $this->context($files);

        $key = 'nexora:rust:items:' . $model->id;
        $items = Cache::get($key);
        if (! is_array($items)) {
            abort_unless($files->state() === 'running', 409, 'Start the server to load the item list.');
            $data = $this->ask($files, $ctx, 'nexora.items', 'items', 6.0);
            abort_if($data === null, 504, 'The NexoraBridge plugin did not answer.');
            $items = array_values(array_filter((array) ($data['items'] ?? []), 'is_array'));
            usort($items, static fn (array $a, array $b): int => strcasecmp((string) ($a['name'] ?? ''), (string) ($b['name'] ?? '')));
            Cache::put($key, $items, now()->addHours(12));
        }

        return new JsonResponse(['items' => $items]);
    }

    public function bridgeInstall(Request $request, string $server): JsonResponse
    {
        [$model, $p] = $this->resolve($request, $server);
        abort_unless($this->can($request, $model, $p)['bridge'], 403, 'You are not allowed to add files to this server.');
        $files = new WingsFiles($model);
        $ctx = $this->context($files);
        abort_if($ctx['framework'] === 'vanilla', 422, 'Install Oxide or Carbon first (Rust Mods → framework), then start the server once.');

        try {
            $this->installBridge($model, $files, $ctx);
        } catch (Throwable $e) {
            abort(502, $e->getMessage());
        }
        Cache::forget('nexora:rust:items:' . $model->id);

        return new JsonResponse(['bridge' => $this->bridge($files, $ctx)]);
    }

    public function action(Request $request, string $server, string $steam): JsonResponse
    {
        [$model, $p] = $this->resolve($request, $server);
        abort_unless(preg_match('/^\d{15,20}$/', $steam), 422, 'Not a SteamID.');
        $can = $this->can($request, $model, $p);
        abort_unless($can['actions'], 403, 'You are not allowed to moderate players on this server.');
        $data = $request->validate([
            'action' => ['required', 'string', 'in:kick,ban,unban,heal,feed,resurrect,kill,god,freeze,give,amount,remove,clear'],
            'reason' => ['nullable', 'string', 'max:120'],
            'name' => ['nullable', 'string', 'max:64'],
            'on' => ['sometimes', 'boolean'],
            'shortname' => ['nullable', 'string', 'regex:/^[a-z0-9._-]{1,64}$/'],
            'amount' => ['nullable', 'integer', 'min:0', 'max:1000000'],
            'container' => ['nullable', 'string', 'in:main,belt,wear,auto,all'],
            'slot' => ['nullable', 'integer', 'min:-1', 'max:40'],
        ]);

        $files = new WingsFiles($model);
        abort_unless($files->state() === 'running', 409, 'The server is not running.');
        $ctx = $this->context($files);
        $action = $data['action'];
        $reason = $this->text((string) ($data['reason'] ?? ''), 120);

        try {
            switch ($action) {
                case 'kick':
                    $files->command('kick ' . $steam . ' "' . ($reason !== '' ? $reason : 'Kicked by an admin') . '"');
                    $message = 'Kicked.';
                    break;
                case 'ban':
                    $name = $this->text((string) ($data['name'] ?? 'player'), 64);
                    $files->command('banid ' . $steam . ' "' . ($name !== '' ? $name : 'player') . '" "' . ($reason !== '' ? $reason : 'Banned by an admin') . '"');
                    $files->command('kick ' . $steam . ' "' . ($reason !== '' ? $reason : 'Banned') . '"');
                    $files->command('server.writecfg');
                    $message = 'Banned.';
                    break;
                case 'unban':
                    $files->command('unban ' . $steam);
                    $files->command('server.writecfg');
                    $message = 'Unbanned.';
                    break;
                default:
                    abort_if($ctx['framework'] === 'vanilla', 422, 'Oxide or Carbon is needed for this.');
                    $command = match ($action) {
                        'heal', 'feed', 'resurrect', 'kill' => 'nexora.' . $action . ' ' . $steam,
                        'god', 'freeze' => 'nexora.' . $action . ' ' . $steam . ' ' . (! empty($data['on']) ? '1' : '0'),
                        'give' => 'nexora.give ' . $steam . ' ' . ($data['shortname'] ?? abort(422, 'Pick an item.')) . ' ' . max(1, (int) ($data['amount'] ?? 1))
                            . ' ' . (in_array($data['container'] ?? 'auto', self::CONTAINERS, true) ? $data['container'] : 'auto') . ' ' . (int) ($data['slot'] ?? -1),
                        'amount' => 'nexora.amount ' . $steam . ' ' . $this->container($data) . ' ' . (int) ($data['slot'] ?? -1) . ' ' . (int) ($data['amount'] ?? 1),
                        'remove' => 'nexora.remove ' . $steam . ' ' . $this->container($data) . ' ' . (int) ($data['slot'] ?? -1),
                        'clear' => 'nexora.clear ' . $steam . ' ' . (($data['container'] ?? 'all') === 'all' ? 'all' : $this->container($data)),
                    };
                    $result = $this->ask($files, $ctx, $command, 'result', 5.0);
                    abort_if($result === null, 504, 'The NexoraBridge plugin did not answer.');
                    abort_unless(! empty($result['ok']), 422, (string) ($result['message'] ?? 'It did not work.'));
                    $message = (string) ($result['message'] ?? 'Done.');
            }
        } catch (RuntimeException $e) {
            abort(502, $e->getMessage());
        }

        $this->log($model, 'server:rust.player-' . $action, ['steam_id' => $steam, 'reason' => $reason !== '' ? $reason : null, 'item' => $data['shortname'] ?? null, 'amount' => $data['amount'] ?? null]);

        return new JsonResponse(['ok' => true, 'message' => $message]);
    }

    public function addNote(Request $request, string $server, string $steam): JsonResponse
    {
        [$model, $p] = $this->resolve($request, $server);
        abort_unless(preg_match('/^\d{15,20}$/', $steam), 422, 'Not a SteamID.');
        abort_unless($this->can($request, $model, $p)['notes'], 403, 'You are not allowed to write notes.');
        $text = trim((string) $request->validate(['text' => ['required', 'string', 'max:1000']])['text']);
        abort_if($text === '', 422, 'Write a note.');
        /** @var User $user */
        $user = $request->user();
        DB::table('nexora_rust_notes')->insert([
            'server_id' => $model->id,
            'steam_id' => $steam,
            'user_id' => $user->id,
            'author' => (string) ($user->username ?? $user->email),
            'text' => $text,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return new JsonResponse(['notes' => $this->notes($model, $steam)]);
    }

    public function deleteNote(Request $request, string $server, string $steam, int $id): JsonResponse
    {
        [$model, $p] = $this->resolve($request, $server);
        abort_unless($this->can($request, $model, $p)['notes'], 403, 'You are not allowed to change notes.');
        DB::table('nexora_rust_notes')->where('id', $id)->where('server_id', $model->id)->where('steam_id', $steam)->delete();

        return new JsonResponse(['notes' => $this->notes($model, $steam)]);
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
        abort_unless($this->settings->rustPlayersFor((int) $server->egg_id), 404, 'Rust Players is not enabled for this server.');
        abort_if(in_array(\Pterodactyl\Nexora\ServerStatus::of($server), ['suspended', 'installing', 'install_failed', 'restoring_backup'], true), 409,
            'The server is ' . str_replace('_', ' ', \Pterodactyl\Nexora\ServerStatus::of($server)) . '.');

        return [$server, array_values($permissions)];
    }

    /** @param list<string> $permissions */
    private function allows(array $permissions, string $permission): bool
    {
        return in_array('*', $permissions, true) || in_array($permission, $permissions, true);
    }

    /**
     * @param list<string> $p
     * @return array{console: bool, actions: bool, ip: bool, notes: bool, bridge: bool}
     */
    private function can(Request $request, Server $server, array $p): array
    {
        $user = $request->user();
        $full = $user !== null && ($user->root_admin || (int) $server->owner_id === (int) $user->id);
        $console = $this->allows($p, 'control.console');

        return [
            'console' => $console,
            'actions' => $console && $this->settings->get('rust_players_actions', '1') !== '0',
            'ip' => $full || $this->settings->get('rust_players_ip', '0') === '1',
            'notes' => $console,
            'bridge' => $this->allows($p, 'file.create') && $this->allows($p, 'file.update'),
        ];
    }

    /** @return array{framework: string, plugins: string, data: string} */
    private function context(WingsFiles $files): array
    {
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
        $framework = isset($root['carbon']) ? 'carbon' : (isset($root['oxide']) ? 'oxide' : 'vanilla');
        $plugins = $framework === 'carbon' ? '/carbon/plugins' : '/oxide/plugins';
        $override = trim($this->settings->get('rust_directory', ''), " \t/");
        if ($override !== '' && ! str_contains($override, '..') && preg_match('#^[A-Za-z0-9._/-]+$#', $override)) {
            $plugins = '/' . $override;
        }

        return [
            'framework' => $framework,
            'plugins' => $plugins,
            'data' => ($framework === 'carbon' ? '/carbon/data/' : '/oxide/data/') . self::PLUGIN,
        ];
    }

    /** The plugin bundled with the theme. */
    private function source(): string
    {
        $path = resource_path('nexora-rust/' . self::PLUGIN . '.cs');
        $source = is_file($path) ? (string) file_get_contents($path) : '';
        if ($source === '') {
            throw new RuntimeException('The NexoraBridge plugin is missing from the theme files. Run "nexora update" again.');
        }

        return $source;
    }

    private static function versionOf(string $source): string
    {
        return preg_match('/\[Info\("NexoraBridge",\s*"[^"]*",\s*"([0-9.]+)"\)\]/', $source, $m) ? $m[1] : '';
    }

    /**
     * @param array{framework: string, plugins: string, data: string} $ctx
     * @return array{installed: bool, version: string, latest: string, outdated: bool}
     */
    private function bridge(WingsFiles $files, array $ctx): array
    {
        $latest = '';
        try {
            $latest = self::versionOf($this->source());
        } catch (Throwable) {
            $latest = '';
        }
        $version = '';
        $installed = false;
        if ($ctx['framework'] !== 'vanilla') {
            try {
                $head = $files->read($ctx['plugins'] . '/' . self::PLUGIN . '.cs', 262_144);
                $installed = $head !== '';
                $version = $installed ? self::versionOf($head) : '';
            } catch (Throwable) {
                $installed = false;
            }
        }

        return [
            'installed' => $installed,
            'version' => $version,
            'latest' => $latest,
            'outdated' => $installed && $latest !== '' && $version !== '' && version_compare($version, $latest, '<'),
        ];
    }

    /** @param array{framework: string, plugins: string, data: string} $ctx */
    private function installBridge(Server $server, WingsFiles $files, array $ctx): void
    {
        if ($ctx['framework'] === 'vanilla') {
            throw new RuntimeException('Install Oxide or Carbon first.');
        }
        $files->write($ctx['plugins'] . '/' . self::PLUGIN . '.cs', $this->source());
        try {
            $files->delete($ctx['plugins'], [self::PLUGIN . '.cs.disabled']);
        } catch (Throwable) {
            // none
        }
        $this->log($server, 'server:rust.bridge-install', ['version' => self::versionOf($this->source())]);
    }

    /**
     * Sends a command to the bridge and waits for its answer file (same nonce).
     *
     * @param array{framework: string, plugins: string, data: string} $ctx
     * @return array<string, mixed>|null null when it did not answer in time
     */
    private function ask(WingsFiles $files, array $ctx, string $command, string $file, float $timeout): ?array
    {
        $nonce = Str::lower(Str::random(12));
        $files->command($command . ' ' . $nonce);
        $deadline = microtime(true) + $timeout;
        usleep(300_000);
        $path = $ctx['data'] . '/' . $file . '.json';
        while (true) {
            try {
                $raw = $files->read($path, 16_777_216);
            } catch (Throwable) {
                $raw = '';
            }
            if ($raw !== '') {
                $json = json_decode($raw, true);
                if (is_array($json) && (string) ($json['nonce'] ?? '') === $nonce) {
                    return $json;
                }
            }
            if (microtime(true) >= $deadline) {
                return null;
            }
            usleep(450_000);
        }
    }

    /** @param array<string, mixed> $player @return array<string, mixed> */
    private function clean(array $player, bool $ip): array
    {
        unset($player['nonce']);
        if (! $ip) {
            $player['ip'] = '';
        }
        $player['id'] = (string) ($player['id'] ?? '');
        $player['name'] = mb_substr((string) ($player['name'] ?? ''), 0, 64);

        return $player;
    }

    /** @param array<string, mixed> $data */
    private function container(array $data): string
    {
        $c = (string) ($data['container'] ?? '');
        abort_unless(in_array($c, self::CONTAINERS, true), 422, 'Pick main, belt or wear.');

        return $c;
    }

    /** Text that is safe inside "..." of a console command. */
    private function text(string $value, int $max): string
    {
        $value = preg_replace('/[\x00-\x1F\x7F"\\\\;]/u', '', $value) ?? '';

        return mb_substr(trim($value), 0, $max);
    }

    /** @return list<array<string, mixed>> */
    private function notes(Server $server, string $steam): array
    {
        try {
            return DB::table('nexora_rust_notes')->where('server_id', $server->id)->where('steam_id', $steam)->orderByDesc('id')->limit(50)->get()
                ->map(static fn (object $n): array => [
                    'id' => (int) $n->id,
                    'author' => (string) $n->author,
                    'text' => (string) $n->text,
                    'created_at' => \Carbon\CarbonImmutable::parse((string) $n->created_at)->toIso8601String(),
                ])->all();
        } catch (Throwable) {
            return [];
        }
    }

    /** @param array<string, mixed> $props */
    private function log(Server $server, string $event, array $props): void
    {
        try {
            if (class_exists('\Pterodactyl\Facades\Activity')) {
                \Pterodactyl\Facades\Activity::event($event)->subject($server)->property(['nexora' => 'rust-players'] + array_filter($props, static fn ($v) => $v !== null))->log();
            }
        } catch (Throwable) {
            // activity is best effort
        }
    }
}
