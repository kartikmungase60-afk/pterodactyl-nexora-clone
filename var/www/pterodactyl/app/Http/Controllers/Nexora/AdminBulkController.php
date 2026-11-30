<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:55ded390b7
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Nexora\AdminBulk;
use Pterodactyl\Nexora\ServerStatus;

/**
 * 1.8.22: Admin → Servers / Users, several at once (and one server from its admin bar).
 *   GET  /nexora/api/admin/bulk/servers?ids=1,2   name, owner, status and suspension reason of the picked servers
 *   POST /nexora/api/admin/bulk/servers           {action: suspend|unsuspend|delete, ids, reason?, notify?, force?, confirm?}
 *   GET  /nexora/api/admin/bulk/users?ids=1,2     username, e-mail, servers owned, admin
 *   POST /nexora/api/admin/bulk/users             {action: delete, ids, confirm}
 *
 * Deleting needs the confirmation typed by the admin: the server name / username for one, "delete N servers"
 * or "delete N users" for several. It is checked here, not only in the browser.
 */
class AdminBulkController extends Controller
{
    public function servers(Request $request): JsonResponse
    {
        $this->admin($request);
        $ids = $this->ids((string) $request->query('ids', ''));
        $rows = DB::table('servers')->leftJoin('users', 'users.id', '=', 'servers.owner_id')->whereIn('servers.id', $ids)
            ->get(['servers.id', 'servers.name', 'servers.uuidShort', 'servers.status', 'users.username']);
        $reasons = AdminBulk::reasons($ids);

        return new JsonResponse(['servers' => $rows->map(fn ($s): array => [
            'id' => (int) $s->id, 'name' => (string) $s->name, 'identifier' => (string) $s->uuidShort, 'owner' => (string) ($s->username ?? ''),
            'suspended' => ServerStatus::of($s->status) === 'suspended', 'reason' => $reasons[(int) $s->id] ?? '',
        ])->values()->all()]);
    }

    public function serverAction(Request $request): JsonResponse
    {
        $this->admin($request);
        $data = $request->validate([
            'action' => ['required', 'string', 'in:suspend,unsuspend,delete'],
            'ids' => ['required', 'array', 'min:1', 'max:' . AdminBulk::MAX],
            'ids.*' => ['integer', 'min:1'],
            'reason' => ['nullable', 'string', 'max:500'],
            'notify' => ['sometimes', 'boolean'],
            'force' => ['sometimes', 'boolean'],
            'confirm' => ['nullable', 'string', 'max:200'],
        ]);
        $ids = array_values(array_unique(array_map('intval', $data['ids'])));
        $user = $request->user();

        $results = match ($data['action']) {
            'suspend' => AdminBulk::suspend($ids, (string) ($data['reason'] ?? ''), (bool) ($data['notify'] ?? true), $user),
            'unsuspend' => AdminBulk::unsuspend($ids, (bool) ($data['notify'] ?? true)),
            'delete' => (function () use ($ids, $data): array {
                $this->checkConfirm($ids, (string) ($data['confirm'] ?? ''), 'servers', 'servers', 'name');

                return AdminBulk::deleteServers($ids, (bool) ($data['force'] ?? false));
            })(),
        };

        return new JsonResponse(['results' => $results, 'done' => count(array_filter($results, static fn (array $r): bool => $r['ok']))]);
    }

    public function users(Request $request): JsonResponse
    {
        $this->admin($request);
        $ids = $this->ids((string) $request->query('ids', ''));
        $owned = DB::table('servers')->whereIn('owner_id', $ids)->groupBy('owner_id')->select('owner_id', DB::raw('count(*) as n'))->pluck('n', 'owner_id')->all();
        $rows = DB::table('users')->whereIn('id', $ids)->get(['id', 'username', 'email', 'root_admin']);

        return new JsonResponse(['users' => $rows->map(fn ($u): array => [
            'id' => (int) $u->id, 'username' => (string) $u->username, 'email' => (string) $u->email,
            'admin' => (bool) $u->root_admin, 'servers' => (int) ($owned[$u->id] ?? 0), 'self' => (int) $u->id === (int) $request->user()->id,
        ])->values()->all()]);
    }

    public function userAction(Request $request): JsonResponse
    {
        $this->admin($request);
        $data = $request->validate([
            'action' => ['required', 'string', 'in:delete'],
            'ids' => ['required', 'array', 'min:1', 'max:' . AdminBulk::MAX],
            'ids.*' => ['integer', 'min:1'],
            'confirm' => ['nullable', 'string', 'max:200'],
        ]);
        $ids = array_values(array_unique(array_map('intval', $data['ids'])));
        $this->checkConfirm($ids, (string) ($data['confirm'] ?? ''), 'users', 'users', 'username');
        $results = AdminBulk::deleteUsers($ids, $request->user());

        return new JsonResponse(['results' => $results, 'done' => count(array_filter($results, static fn (array $r): bool => $r['ok']))]);
    }

    /** One item: its exact name. Several: "delete N servers" / "delete N users" (case and spaces do not matter). */
    private function checkConfirm(array $ids, string $typed, string $table, string $word, string $column): void
    {
        $norm = static fn (string $v): string => mb_strtolower(preg_replace('/\s+/u', ' ', trim($v)) ?? '');
        if (count($ids) === 1) {
            $name = (string) DB::table($table)->where('id', $ids[0])->value($column);
            abort_if($name === '' || trim($typed) !== trim($name), 422, 'Type the exact ' . ($word === 'servers' ? 'server name' : 'username') . ' to confirm.');

            return;
        }
        abort_if($norm($typed) !== 'delete ' . count($ids) . ' ' . $word, 422, 'Type "delete ' . count($ids) . ' ' . $word . '" to confirm.');
    }

    /** @return list<int> */
    private function ids(string $raw): array
    {
        return array_slice(array_values(array_unique(array_filter(array_map('intval', explode(',', $raw)), static fn (int $v): bool => $v > 0))), 0, AdminBulk::MAX);
    }

    private function admin(Request $request): void
    {
        abort_unless((bool) $request->user()?->root_admin, 403, 'Administrators only.');
    }
}
