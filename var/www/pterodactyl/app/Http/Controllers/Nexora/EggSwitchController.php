<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:336103273b
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Models\Egg;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;
use Pterodactyl\Nexora\EggGroups;
use Pterodactyl\Nexora\NexoraSettings;
use Pterodactyl\Repositories\Wings\DaemonServerRepository;
use Pterodactyl\Services\Servers\ReinstallServerService;
use Throwable;

/**
 * Egg Switcher addon (Theme Editor → Addons): change the game (egg) of a server without
 * creating a new one. The admin picks the eggs a server can switch FROM and the eggs it can
 * switch TO; the server gets the startup command, Docker image and variables of the new egg
 * and is reinstalled (or only synced with the node, as chosen in the editor).
 */
class EggSwitchController extends Controller
{
    public function __construct(private NexoraSettings $settings) {}

    /** The current egg and the eggs this server may be switched to. */
    public function index(Request $request, string $server): JsonResponse
    {
        [$model, $can] = $this->resolve($request, $server);
        $current = $model->egg;

        return new JsonResponse([
            'current' => $current ? $this->describe($current) : null,
            'targets' => array_map(fn (Egg $e): array => $this->describe($e), $this->targets($model)),
            'can' => $can,
            'mode' => $this->settings->get('egg_switch_reinstall') === 'sync' ? 'sync' : 'reinstall',
            'keep_vars' => $this->settings->bool('egg_switch_keep_vars'),
        ]);
    }

    /** Switches the server to the chosen egg. */
    public function switch(Request $request, string $server): JsonResponse
    {
        [$model, $can] = $this->resolve($request, $server);
        abort_unless($can['switch'], 403, 'You are not allowed to switch the egg of this server.');

        $eggId = (int) $request->input('egg_id', 0);
        abort_if($eggId <= 0, 422, 'Pick an egg.');
        abort_if($eggId === (int) $model->egg_id, 422, 'The server already uses this egg.');

        $allowed = array_values(array_filter($this->targets($model), fn (Egg $e): bool => (int) $e->id === $eggId));
        abort_if($allowed === [], 422, 'This egg is not available for this server.');
        /** @var Egg $egg */
        $egg = $allowed[0];

        $keep = $this->settings->bool('egg_switch_keep_vars');
        $kept = 0;
        $image = $this->imageFor($model, $egg);

        DB::transaction(function () use ($model, $egg, $keep, $image, &$kept): void {
            $old = [];
            if ($keep) {
                $old = DB::table('server_variables as sv')
                    ->join('egg_variables as ev', 'ev.id', '=', 'sv.variable_id')
                    ->where('sv.server_id', $model->id)
                    ->pluck('sv.variable_value', 'ev.env_variable')
                    ->all();
            }

            DB::table('server_variables')->where('server_id', $model->id)->delete();

            $now = now();
            foreach (DB::table('egg_variables')->where('egg_id', $egg->id)->get() as $variable) {
                $value = (string) ($variable->default_value ?? '');
                if ($keep && array_key_exists($variable->env_variable, $old) && $old[$variable->env_variable] !== null) {
                    $value = (string) $old[$variable->env_variable];
                    $kept++;
                }
                DB::table('server_variables')->insert([
                    'server_id' => $model->id,
                    'variable_id' => $variable->id,
                    'variable_value' => $value,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }

            $fill = [
                'egg_id' => $egg->id,
                'startup' => (string) $egg->startup,
                'image' => $image,
            ];
            // Pterodactyl 2.0 has no nests: only set nest_id on panels that still have the column.
            if ($egg->getAttribute('nest_id') !== null && $this->hasNestColumn()) {
                $fill['nest_id'] = $egg->getAttribute('nest_id');
            }
            $model->forceFill($fill)->save();
        });

        $model->refresh();
        $reinstall = $this->settings->get('egg_switch_reinstall') !== 'sync';
        $note = '';

        try {
            if ($reinstall) {
                app(ReinstallServerService::class)->handle($model);
            } else {
                app(DaemonServerRepository::class)->setServer($model)->sync();
            }
        } catch (Throwable $e) {
            // The egg is switched in the panel; only the node could not be told. Say so, do not roll back.
            $note = 'The egg was switched, but the node could not be reached: ' . mb_substr($e->getMessage(), 0, 160) . ' Reinstall the server from Settings.';
            $reinstall = false;
        }

        try {
            \Pterodactyl\Facades\Activity::event('server:nexora.egg-switch')
                ->subject($model)
                ->property(['egg' => $egg->name, 'egg_id' => $egg->id])
                ->log();
        } catch (Throwable) {
            // Activity log is optional.
        }

        return new JsonResponse([
            'ok' => true,
            'reinstalling' => $reinstall,
            'kept' => $kept,
            'note' => $note,
            'egg' => $this->describe($egg),
        ]);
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
        abort_unless($this->settings->eggSwitchFor((int) $server->egg_id), 404, 'The Egg Switcher is not enabled for this server.');
        $status = \Pterodactyl\Nexora\ServerStatus::of($server);
        abort_if(in_array($status, ['suspended', 'installing', 'install_failed', 'restoring_backup'], true), 409, 'The server is busy or suspended.');

        if ($user->root_admin || (int) $server->owner_id === (int) $user->id) {
            return [$server, ['switch' => true]];
        }
        $permissions = DashboardController::permissionsFor((int) $user->id, (int) $server->id);
        abort_if($permissions === null, 404, 'Server not found.');
        $has = fn (string $p): bool => in_array('*', $permissions, true) || in_array($p, $permissions, true);

        return [$server, ['switch' => $this->settings->bool('egg_switch_subusers') && $has('startup.update') && $has('settings.reinstall')]];
    }

    /** @return list<Egg> */
    private function targets(Server $server): array
    {
        $ids = $this->settings->idList('egg_switch_to');
        $query = Egg::query()->where('id', '!=', $server->egg_id);
        if ($ids !== []) {
            $query->whereIn('id', $ids);
        }
        $sameGroup = $this->settings->bool('egg_switch_nest');
        $current = (int) $server->egg_id;

        $eggs = array_values(array_filter(
            $query->get()->all(),
            static fn (Egg $e): bool => ! $sameGroup || EggGroups::same($current, (int) $e->id)
        ));
        usort($eggs, static fn (Egg $a, Egg $b): int => [EggGroups::label((int) $a->id), mb_strtolower((string) $a->name)]
            <=> [EggGroups::label((int) $b->id), mb_strtolower((string) $b->name)]);

        return $eggs;
    }

    private function hasNestColumn(): bool
    {
        try {
            return Schema::hasColumn('servers', 'nest_id');
        } catch (Throwable) {
            return false;
        }
    }

    /** Keeps the current Docker image when the new egg offers it, else the first image of the egg. */
    private function imageFor(Server $server, Egg $egg): string
    {
        $images = array_values(array_filter(array_map('strval', (array) $egg->docker_images)));
        if ($images === []) {
            return (string) $server->image;
        }

        return in_array((string) $server->image, $images, true) ? (string) $server->image : $images[0];
    }

    /** @return array<string, mixed> */
    private function describe(Egg $egg): array
    {
        $images = array_values(array_filter(array_map('strval', (array) $egg->docker_images)));
        $nest = EggGroups::label((int) $egg->id);
        $look = $this->settings->eggLook((int) $egg->id, (string) $egg->name, EggGroups::for((int) $egg->id), $images[0] ?? '');

        return [
            'id' => (int) $egg->id,
            'name' => (string) $egg->name,
            'nest' => $nest,
            'description' => mb_substr(trim((string) $egg->description), 0, 220),
            'image' => $look['image'],
            'logo' => $look['logo'],
            'kind' => $look['kind'],
        ];
    }
}
