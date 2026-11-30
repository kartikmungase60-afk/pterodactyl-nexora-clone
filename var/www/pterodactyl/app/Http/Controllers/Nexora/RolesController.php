<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:c52a24f030
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Nexora\Roles;
use RuntimeException;

/**
 * 1.8.22: Admin → Roles (/?roles=admin).
 *   GET  /nexora/api/admin/roles                      roles, members per role, the permission list
 *   POST /nexora/api/admin/roles                      create / update {id?, name, color, icon, permissions}
 *   POST /nexora/api/admin/roles/{id}/delete          delete (members go back to User)
 *   POST /nexora/api/admin/roles/order                {order: [ids]}
 *   GET  /nexora/api/admin/roles/{id}/members?q=&page= members of a role
 *   POST /nexora/api/admin/roles/{id}/members         {users: [ids]} give them this role
 *   GET  /nexora/api/admin/roles/users?q=             find users to add
 * 1.8.28: the payload also lists the panel's own permissions (admin area and servers) a role can hold.
 */
class RolesController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $this->admin($request);

        return new JsonResponse($this->payload());
    }

    public function save(Request $request): JsonResponse
    {
        $this->admin($request);
        $data = $request->validate([
            'id' => ['nullable', 'integer', 'min:1'],
            'name' => ['required', 'string', 'max:40'],
            'color' => ['nullable', 'string', 'max:9'],
            'icon' => ['nullable', 'string', 'max:40'],
            'permissions' => ['array', 'max:500'],
            'permissions.*' => ['string', 'max:80'],
        ]);

        return $this->guard(function () use ($data): array {
            $role = Roles::save(isset($data['id']) ? (int) $data['id'] : null, $data);

            return ['role' => $role] + $this->payload();
        });
    }

    public function delete(Request $request, int $id): JsonResponse
    {
        $this->admin($request);

        return $this->guard(function () use ($id): array {
            Roles::delete($id);

            return $this->payload();
        });
    }

    public function order(Request $request): JsonResponse
    {
        $this->admin($request);
        $data = $request->validate(['order' => ['required', 'array', 'max:' . Roles::MAX_ROLES], 'order.*' => ['integer', 'min:1']]);
        Roles::reorder(array_map('intval', $data['order']));

        return new JsonResponse($this->payload());
    }

    public function members(Request $request, int $id): JsonResponse
    {
        $this->admin($request);
        $role = Roles::all()[$id] ?? null;
        abort_if($role === null, 404, 'That role does not exist any more.');
        $q = trim((string) $request->query('q', ''));
        $page = max(1, (int) $request->query('page', 1));
        $per = 25;

        $query = DB::table('users as u')->select(['u.id', 'u.username', 'u.email', 'u.name_first', 'u.name_last', 'u.root_admin']);
        if ($role['system'] === 'admin') {
            $query->where('u.root_admin', true);
        } elseif ($role['system'] === 'user') {
            $query->where('u.root_admin', false)->whereNotIn('u.id', DB::table(Roles::T_USERS)->select('user_id'));
        } else {
            $query->join(Roles::T_USERS . ' as r', 'r.user_id', '=', 'u.id')->where('r.role_id', $id)->where('u.root_admin', false);
        }
        if ($q !== '') {
            $like = '%' . str_replace(['%', '_'], ['\\%', '\\_'], $q) . '%';
            $query->where(fn ($w) => $w->where('u.username', 'like', $like)->orWhere('u.email', 'like', $like));
        }
        $total = (clone $query)->count();
        $rows = $query->orderBy('u.username')->offset(($page - 1) * $per)->limit($per)->get();

        return new JsonResponse([
            'members' => $rows->map(fn ($u): array => $this->userRow($u))->all(),
            'total' => $total, 'page' => $page, 'pages' => max(1, (int) ceil($total / $per)),
        ]);
    }

    public function addMembers(Request $request, int $id): JsonResponse
    {
        $this->admin($request);
        $data = $request->validate(['users' => ['required', 'array', 'min:1', 'max:500'], 'users.*' => ['integer', 'min:1']]);

        return $this->guard(fn (): array => ['added' => Roles::assign($id, array_map('intval', $data['users']))] + $this->payload());
    }

    public function findUsers(Request $request): JsonResponse
    {
        $this->admin($request);
        $q = trim((string) $request->query('q', ''));
        $query = DB::table('users as u')->select(['u.id', 'u.username', 'u.email', 'u.name_first', 'u.name_last', 'u.root_admin']);
        if ($q !== '') {
            $like = '%' . str_replace(['%', '_'], ['\\%', '\\_'], $q) . '%';
            $query->where(fn ($w) => $w->where('u.username', 'like', $like)->orWhere('u.email', 'like', $like));
        }
        $rows = $query->orderBy('u.username')->limit(20)->get();
        $roles = [];
        try {
            $roles = DB::table(Roles::T_USERS)->whereIn('user_id', $rows->pluck('id')->all())->pluck('role_id', 'user_id')->all();
        } catch (\Throwable) {
            $roles = [];
        }

        return new JsonResponse(['users' => $rows->map(fn ($u): array => $this->userRow($u) + ['role_id' => isset($roles[$u->id]) ? (int) $roles[$u->id] : null])->all()]);
    }

    /** @return array<string, mixed> */
    private function userRow(object $u): array
    {
        return [
            'id' => (int) $u->id, 'username' => (string) $u->username, 'email' => (string) $u->email,
            'name' => trim(($u->name_first ?? '') . ' ' . ($u->name_last ?? '')), 'admin' => (bool) $u->root_admin,
            'avatar' => AccountController::avatarFor((int) $u->id),
        ];
    }

    /** @return array<string, mixed> */
    private function payload(): array
    {
        $roles = array_values(Roles::all());
        $counts = Roles::counts();
        $perms = [];
        foreach (Roles::PERMISSIONS as $key => [$label, $help, $group, $default]) {
            $perms[] = ['key' => $key, 'label' => $label, 'help' => $help, 'group' => $group, 'default' => $default];
        }

        return [
            'ready' => $roles !== [],
            'roles' => array_map(static fn (array $r): array => $r + ['members' => $counts[$r['id']] ?? 0], $roles),
            'permissions' => $perms,
            // 1.8.28: Pterodactyl's own permissions (admin area + server permissions), read from the panel.
            'panel' => Roles::panelCatalog() + ['patched' => Roles::panelPatched()],
        ];
    }

    private function guard(callable $fn): JsonResponse
    {
        try {
            return new JsonResponse($fn());
        } catch (RuntimeException $e) {
            return new JsonResponse(['message' => $e->getMessage()], 422);
        }
    }

    private function admin(Request $request): void
    {
        abort_unless((bool) $request->user()?->root_admin, 403, 'Administrators only.');
    }
}
