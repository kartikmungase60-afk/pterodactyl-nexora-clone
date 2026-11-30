<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:036c7b7758
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Pterodactyl\Nexora\Demo;
use Pterodactyl\Nexora\FreeServerException;
use Pterodactyl\Nexora\FreeServers;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;

/**
 * Free Servers addon (Theme Editor → Addons → Free Servers): the "Create Server" wizard,
 * the user's free servers, Renew and Delete.
 */
class FreeServerController extends Controller
{
    public function __construct(private FreeServers $free) {}

    private function enabled(): void
    {
        abort_unless($this->free->enabled(), 404);
    }

    private function me(Request $request): User
    {
        /** @var User $user */
        $user = $request->user();

        return $user;
    }

    /** Everything the Free Servers page and the wizard need. */
    public function index(Request $request): JsonResponse
    {
        $this->enabled();
        $user = $this->me($request);
        $usage = $this->free->usage((int) $user->id);
        $pool = $this->free->resourceMode() === 'pool';

        $rows = DB::table(FreeServers::TABLE . ' as f')
            ->join('servers as s', 's.id', '=', 'f.server_id')
            ->leftJoin('locations as l', 'l.id', '=', 'f.location_id')
            ->leftJoin('eggs as e', 'e.id', '=', 's.egg_id')
            ->where('f.user_id', $user->id)
            ->orderBy('f.created_at')
            ->select('f.*', 's.uuidShort', 's.name as server_name', 's.status as server_status', 's.egg_id as server_egg',
                'e.name as egg_name', 'l.short as loc_short', 'l.long as loc_long')
            ->get();

        $eggs = [];
        foreach ($this->free->eggs() as $egg) {
            $eggs[$egg['id']] = $egg;
        }

        $servers = $rows->map(function ($r) use ($eggs): array {
            // Eggs the admin no longer offers still get their normal look.
            $look = $eggs[(int) $r->server_egg]
                ?? app(\Pterodactyl\Nexora\NexoraSettings::class)->eggLook((int) $r->server_egg, (string) ($r->egg_name ?? ''));

            return [
                'id' => (string) $r->uuidShort,
                'name' => (string) $r->server_name,
                'status' => $r->server_status,
                'egg' => (string) ($r->egg_name ?? ''),
                'image' => $look['image'] ?? '',
                'logo' => $look['logo'] ?? '',
                'kind' => $look['kind'] ?? null,
                'location' => ['short' => (string) ($r->loc_short ?? ''), 'long' => (string) ($r->loc_long ?? ''), 'country' => FreeServers::country((string) ($r->loc_short ?? ''))],
                'free' => $this->free->info($r),
            ];
        })->all();

        return new JsonResponse([
            'title' => $this->title(),
            'intro' => app(\Pterodactyl\Nexora\NexoraSettings::class)->get('free_intro'),
            'mode' => $this->free->mode(),
            'resources' => $this->free->resourceMode(),
            'max' => $this->free->maxServers(),
            'usage' => $usage,
            'fixed' => $pool ? null : $this->free->fixed(),
            'pool' => $pool ? $this->free->pool() : null,
            'minimum' => $pool ? $this->free->minimum() : null,
            'renew_minutes' => $this->free->renewMinutes(),
            'renew_cooldown_minutes' => $this->free->cooldownMinutes(),
            'idle_minutes' => $this->free->idleMinutes(),
            'unused_days' => $this->free->unusedDays(),
            'delete_days' => $this->free->deleteDays(),
            'demo' => Demo::isDemoAccount($user),
            'eggs' => array_values($eggs),
            'locations' => $this->free->locations(),
            'servers' => $servers,
        ]);
    }

    private function title(): string
    {
        return app(\Pterodactyl\Nexora\NexoraSettings::class)->get('free_title') ?: 'Free Servers';
    }

    public function create(Request $request): JsonResponse
    {
        $this->enabled();
        $user = $this->me($request);
        abort_if(Demo::isDemoAccount($user), 403, 'The demo account can not create servers.');
        abort_unless(\Pterodactyl\Nexora\Roles::can($user, 'free.claim'), 403, 'Your role can not create free servers.');

        $data = $request->validate([
            'egg' => ['required', 'integer', 'min:1'],
            'location' => ['required', 'integer', 'min:1'],
            'name' => ['required', 'string', 'min:2', 'max:40', 'regex:/^[\pL\pN][\pL\pN _.\'()&!-]*$/u'],
            'memory' => ['nullable', 'integer', 'min:0'],
            'cpu' => ['nullable', 'integer', 'min:0'],
            'disk' => ['nullable', 'integer', 'min:0'],
        ], [
            'name.regex' => 'Use letters, numbers, spaces and - _ . only, starting with a letter or number.',
        ]);

        try {
            $server = $this->free->create($user, $data);
        } catch (FreeServerException $e) {
            return new JsonResponse(['message' => $e->getMessage()], 422);
        }

        return new JsonResponse(['id' => $server->uuidShort, 'name' => $server->name], 201);
    }

    private function find(Request $request, string $server): Server
    {
        /** @var Server|null $model */
        $model = Server::query()->where('uuidShort', $server)->orWhere('uuid', $server)->first();
        abort_if($model === null || $this->free->row((int) $model->id) === null, 404, 'Free server not found.');
        abort_unless($this->free->canRenew($this->me($request), $model), 404, 'Free server not found.');

        return $model;
    }

    public function show(Request $request, string $server): JsonResponse
    {
        $this->enabled();
        $model = $this->find($request, $server);

        return new JsonResponse(['free' => $this->free->info($this->free->row((int) $model->id))]);
    }

    public function renew(Request $request, string $server): JsonResponse
    {
        $this->enabled();
        $model = $this->find($request, $server);
        abort_unless(\Pterodactyl\Nexora\Roles::can($this->me($request), 'free.claim'), 403, 'Your role can not renew free servers.');
        try {
            $this->free->renew($model, (bool) $this->me($request)->root_admin);
        } catch (FreeServerException $e) {
            return new JsonResponse(['message' => $e->getMessage()], 422);
        } catch (\Throwable) {
            return new JsonResponse(['message' => 'The node could not be reached. Please try again in a minute.'], 503);
        }

        return new JsonResponse(['free' => $this->free->info($this->free->row((int) $model->id))]);
    }

    public function delete(Request $request, string $server): JsonResponse
    {
        $this->enabled();
        $model = $this->find($request, $server);
        $user = $this->me($request);
        abort_unless($user->root_admin || (int) $model->owner_id === (int) $user->id, 403, 'Only the owner can delete this server.');
        try {
            $this->free->delete($model);
        } catch (\Throwable) {
            return new JsonResponse(['message' => 'The server could not be deleted right now (is the node online?). Please try again later.'], 503);
        }

        return new JsonResponse(['deleted' => true]);
    }
}
