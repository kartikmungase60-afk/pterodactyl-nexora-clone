<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:dd454d74b0
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;
use Pterodactyl\Nexora\NexoraSettings;
use Pterodactyl\Nexora\RecycleBin;
use Throwable;

/**
 * Recycle Bin addon (Theme Editor → Addons → Recycle Bin).
 *
 * The Files page sends deletes to delete() instead of the panel's own delete, which moves the files into the
 * hidden ".nexora-trash" folder of the server. The Recycle Bin page lists them (index), puts them back
 * (restore) or deletes them for good (purge). Items older than the keep time are removed automatically.
 */
class RecycleController extends Controller
{
    public function __construct(private NexoraSettings $settings) {}

    /** The items in the bin, newest first, and what the user may do. */
    public function index(Request $request, string $server): JsonResponse
    {
        [$model, $can] = $this->resolve($request, $server);

        return $this->guard(function () use ($model, $can): array {
            RecycleBin::purgeExpired($model);
            $rows = DB::table(RecycleBin::TABLE . ' as r')
                ->leftJoin('users as u', 'u.id', '=', 'r.user_id')
                ->where('r.server_id', (int) $model->id)
                ->orderByDesc('r.deleted_at')
                ->orderByDesc('r.id')
                ->limit(1000)
                ->get(['r.id', 'r.name', 'r.path', 'r.is_dir', 'r.size', 'r.deleted_at', 'r.expires_at', 'u.username as deleted_by']);

            return [
                'items' => $rows->map(static fn (object $r): array => [
                    'id' => (int) $r->id,
                    'name' => (string) $r->name,
                    'path' => (string) $r->path,
                    'is_dir' => (bool) $r->is_dir,
                    'size' => (int) $r->size,
                    'deleted_at' => \Illuminate\Support\Carbon::parse($r->deleted_at)->toIso8601String(),
                    'expires_at' => \Illuminate\Support\Carbon::parse($r->expires_at)->toIso8601String(),
                    'by' => $r->deleted_by !== null ? (string) $r->deleted_by : '',
                ])->all(),
                'days' => $this->settings->recycleDays(),
                'can' => $can,
            ];
        });
    }

    /** Moves files / folders of one folder into the bin. */
    public function delete(Request $request, string $server): JsonResponse
    {
        [$model, $can] = $this->resolve($request, $server);
        abort_unless($can['delete'], 403, 'You are not allowed to delete files on this server.');
        $data = $request->validate([
            'root' => ['required', 'string', 'max:1000'],
            'files' => ['required', 'array', 'min:1', 'max:500'],
            'files.*' => ['required', 'string', 'max:255'],
        ]);

        return $this->guard(function () use ($request, $model, $data): array {
            $moved = RecycleBin::trash($model, (int) $request->user()->id, (string) $data['root'], array_values($data['files']), $this->settings->recycleDays());
            if ($moved === []) {
                throw new \RuntimeException('Nothing was moved: the files are gone already or cannot be deleted here.');
            }
            $this->log($model, 'server:file.delete', ['directory' => (string) $data['root'], 'files' => $moved]);

            return ['moved' => count($moved), 'days' => $this->settings->recycleDays()];
        });
    }

    /** Puts items back where they were. */
    public function restore(Request $request, string $server): JsonResponse
    {
        [$model, $can] = $this->resolve($request, $server);
        abort_unless($can['restore'], 403, 'You are not allowed to restore files on this server.');
        $data = $request->validate(['ids' => ['required', 'array', 'min:1', 'max:500'], 'ids.*' => ['integer', 'min:1']]);

        return $this->guard(fn (): array => RecycleBin::restore($model, array_map('intval', $data['ids'])));
    }

    /** Deletes items for good; no ids = empty the whole bin. */
    public function purge(Request $request, string $server): JsonResponse
    {
        [$model, $can] = $this->resolve($request, $server);
        abort_unless($can['delete'], 403, 'You are not allowed to delete files on this server.');
        $data = $request->validate(['ids' => ['nullable', 'array', 'max:500'], 'ids.*' => ['integer', 'min:1'], 'all' => ['nullable', 'boolean']]);
        $ids = ! empty($data['all']) ? null : array_map('intval', $data['ids'] ?? []);
        abort_if($ids === [], 422, 'Pick the files to delete.');

        return $this->guard(fn (): array => ['deleted' => RecycleBin::purge($model, $ids)]);
    }

    /** @return array{0: Server, 1: array{delete: bool, restore: bool}} */
    private function resolve(Request $request, string $identifier): array
    {
        /** @var User $user */
        $user = $request->user();
        /** @var Server|null $server */
        $server = Server::query()->where('uuidShort', $identifier)->orWhere('uuid', $identifier)->first();
        abort_if($server === null, 404, 'Server not found.');
        abort_unless($user->root_admin || (int) $server->owner_id === (int) $user->id || DashboardController::permissionsFor((int) $user->id, (int) $server->id) !== null, 404, 'Server not found.');
        abort_unless($this->settings->recycleFor((int) $server->egg_id), 404, 'The Recycle Bin is not enabled for this server.');
        $status = \Pterodactyl\Nexora\ServerStatus::of($server);
        abort_if(in_array($status, ['suspended', 'installing', 'install_failed', 'restoring_backup'], true), 409, 'The server is busy or suspended.');

        if ($user->root_admin || (int) $server->owner_id === (int) $user->id) {
            return [$server, ['delete' => true, 'restore' => true]];
        }
        $permissions = DashboardController::permissionsFor((int) $user->id, (int) $server->id);
        abort_if($permissions === null, 404, 'Server not found.');
        $has = fn (string $p): bool => in_array('*', $permissions, true) || in_array($p, $permissions, true);
        abort_unless($has('file.read'), 403, 'You are not allowed to see the files of this server.');

        return [$server, ['delete' => $has('file.delete'), 'restore' => $has('file.create')]];
    }

    /** Writes the deletion into the server's activity log, like the panel's own delete does. */
    private function log(Server $server, string $event, array $properties): void
    {
        try {
            \Pterodactyl\Facades\Activity::event($event)->subject($server)->property($properties)->log();
        } catch (Throwable) {
            // the log is a bonus; the delete already worked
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
