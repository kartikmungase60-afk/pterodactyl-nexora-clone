<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:441988e1e3
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;
use Throwable;

/**
 * 1.8.22: Roles (Admin → Roles). Always on, nothing to switch on.
 *
 *   Administrator  every root administrator of the panel; has every permission; can not be edited or deleted.
 *   User           everyone without another role; its permissions can be changed; can not be deleted.
 *   own roles      e.g. Support, Moderator, VIP: a name, colour, icon and the permissions picked.
 *
 * The permissions decide what Nexora features a user can see and use.
 *
 * 1.8.28: own roles can also hold Pterodactyl's own permissions:
 *   admin:*   parts of the panel's admin area (Users, Servers, Nodes, Eggs, ...), view / create / edit / delete.
 *             Settings, API keys, extensions and themes always stay with root administrators. Members can never
 *             make anyone an administrator, change or delete an administrator, or read a node's Wings token.
 *   server:*  the panel's server (subuser) permissions, on every server of the panel: console, power, files, ...
 * The built-in User role never gets these. Without the patched panel files they simply do nothing.
 * Without the tables (before the migration) everyone keeps exactly the behaviour of earlier versions.
 */
final class Roles
{
    public const string T_ROLES = 'nexora_roles';

    public const string T_USERS = 'nexora_user_roles';

    public const int MAX_ROLES = 50;

    /**
     * key => [label, help, group, on for the User role by default]
     *
     * @var array<string, array{0: string, 1: string, 2: string, 3: bool}>
     */
    public const array PERMISSIONS = [
        'tickets.create' => ['Open Tickets', 'Write to the support team with the Ticket System.', 'Support', true],
        'tickets.staff' => ['Support Team', 'See, answer, assign and close the tickets of every user.', 'Support', false],
        'forum.post' => ['Write In The Forum', 'Start threads and reply in the Community Forum.', 'Community', true],
        'forum.moderate' => ['Forum Moderator', 'Pin, lock, move and remove threads and replies of everyone.', 'Community', false],
        'ai.use' => ['AI Assistant', 'Use the AI Assistant in the panel.', 'Features', true],
        'free.claim' => ['Free Servers', 'Create and renew free servers.', 'Features', true],
        'billing.order' => ['Order Servers', 'Order and pay for new servers with the Billing Module.', 'Features', true],
        'website.review' => ['Write Reviews', 'Write a review on the website.', 'Features', true],
    ];

    /** @var array<int, array<string, mixed>>|null */
    private static ?array $cache = null;

    /** @var array<int, int|null> */
    private static array $userCache = [];

    /** @return list<string> */
    public static function userDefaults(): array
    {
        return array_keys(array_filter(self::PERMISSIONS, static fn (array $p): bool => $p[3]));
    }

    /**
     * Every role, system roles first. Creates the two system roles the first time.
     *
     * @return array<int, array{id: int, name: string, color: string, icon: string, permissions: list<string>, sort: int, system: string|null}>
     */
    public static function all(): array
    {
        if (self::$cache !== null) {
            return self::$cache;
        }
        try {
            self::ensureSystem();
            $rank = static fn (object $r): int => $r->builtin === 'admin' ? 0 : ($r->builtin === 'user' ? 2 : 1);
            $rows = DB::table(self::T_ROLES)->orderBy('sort')->orderBy('id')->get()->sortBy(static fn (object $r): string => $rank($r) . str_pad((string) $r->sort, 6, '0', STR_PAD_LEFT) . str_pad((string) $r->id, 8, '0', STR_PAD_LEFT))->values();
        } catch (Throwable) {
            return self::$cache = [];
        }
        $out = [];
        foreach ($rows as $r) {
            $perms = json_decode((string) $r->permissions, true);
            $perms = is_array($perms) ? array_values(array_intersect(self::allowedKeys(), $perms)) : [];
            if ($r->builtin === 'user') {
                $perms = array_values(array_intersect(array_keys(self::PERMISSIONS), $perms)); // never panel permissions
            }
            if ($r->builtin === 'admin') {
                $perms = array_keys(self::PERMISSIONS);
            }
            $out[(int) $r->id] = [
                'id' => (int) $r->id, 'name' => (string) $r->name, 'color' => (string) $r->color, 'icon' => (string) $r->icon,
                'permissions' => $perms, 'sort' => (int) $r->sort, 'system' => $r->builtin !== null ? (string) $r->builtin : null,
            ];
        }

        return self::$cache = $out;
    }

    public static function flush(): void
    {
        self::$cache = null;
        self::$userCache = [];
        self::$panelUserCache = [];
        self::$serverIdCache = [];
    }

    /** @return array<string, mixed>|null */
    public static function system(string $which): ?array
    {
        foreach (self::all() as $r) {
            if ($r['system'] === $which) {
                return $r;
            }
        }

        return null;
    }

    /** The role of a user: Administrator for root admins, the assigned role, or User. Null without the tables. */
    public static function of(?User $user): ?array
    {
        if (! $user) {
            return null;
        }
        if ($user->root_admin) {
            return self::system('admin');
        }
        $uid = (int) $user->id;
        if (! array_key_exists($uid, self::$userCache)) {
            try {
                $rid = DB::table(self::T_USERS)->where('user_id', $uid)->value('role_id');
                self::$userCache[$uid] = $rid !== null ? (int) $rid : null;
            } catch (Throwable) {
                self::$userCache[$uid] = null;
            }
        }
        $rid = self::$userCache[$uid];
        $all = self::all();

        return ($rid !== null && isset($all[$rid]) && $all[$rid]['system'] !== 'admin') ? $all[$rid] : self::system('user');
    }

    /** May this user use the feature? Root admins always; without the tables the old behaviour (staff = admins). */
    public static function can(?User $user, string $permission): bool
    {
        if (! $user) {
            return false;
        }
        if ($user->root_admin) {
            return true;
        }
        $role = self::of($user);
        if ($role === null) {
            return (self::PERMISSIONS[$permission][3] ?? false) === true;
        }

        return in_array($permission, $role['permissions'], true);
    }

    /** For the browser: the user's own role (name, colour, icon, permissions). */
    public static function publicFor(?User $user): ?array
    {
        $role = self::of($user);
        if ($role === null) {
            return $user ? ['id' => 0, 'name' => $user->root_admin ? 'Administrator' : 'User', 'color' => '', 'icon' => 'user', 'system' => $user->root_admin ? 'admin' : 'user',
                'permissions' => $user->root_admin ? array_keys(self::PERMISSIONS) : self::userDefaults()] : null;
        }

        return ['id' => $role['id'], 'name' => $role['name'], 'color' => $role['color'], 'icon' => $role['icon'], 'system' => $role['system'], 'permissions' => $role['permissions']];
    }

    /**
     * Badges for a list of users (forum author cards): user id => role, only for roles other than User.
     *
     * @param  list<int>  $ids
     * @return array<int, array{name: string, color: string, icon: string}>
     */
    public static function badges(array $ids): array
    {
        if ($ids === []) {
            return [];
        }
        try {
            $map = DB::table(self::T_USERS)->whereIn('user_id', $ids)->pluck('role_id', 'user_id')->all();
        } catch (Throwable) {
            return [];
        }
        $all = self::all();
        $out = [];
        foreach ($map as $uid => $rid) {
            $r = $all[(int) $rid] ?? null;
            if ($r && $r['system'] === null) {
                $out[(int) $uid] = ['name' => $r['name'], 'color' => $r['color'], 'icon' => $r['icon']];
            }
        }

        return $out;
    }


    /* ------------------------------------------------------------------ 1.8.28: Pterodactyl permissions */

    /** Admin area parts that always stay with root administrators (never part of a role). */
    public const array ADMIN_ROOT_ONLY = ['settings', 'api-keys', 'extensions', 'themes'];

    /** Admin API routes that are root only even with the permission (they hand out the node's Wings token). */
    public const array ADMIN_ROOT_ROUTES = ['api.admin.nodes.configuration', 'api.admin.nodes.deploy-token'];

    /** label, help (shown in the role editor) */
    private const array ADMIN_SECTIONS = [
        'users' => ['Users', 'Accounts of the panel. Members can never make anyone an administrator, or change or delete an administrator.'],
        'servers' => ['Servers', 'Edit includes the owner, the limits, the startup and suspending. Create also needs View on users, nodes, locations and eggs.'],
        'server-databases' => ['Server Databases', 'The databases of a server, with their passwords.'],
        'server-mounts' => ['Server Mounts', 'Mounts attached to a server.'],
        'server-backups' => ['Server Backups', 'Backups of a server and their limits.'],
        'nodes' => ['Nodes', 'The configuration and deploy token of a node (the Wings token) stay with root administrators.'],
        'allocations' => ['Allocations', 'IP addresses and ports of the nodes.'],
        'locations' => ['Locations', 'Locations the nodes belong to.'],
        'mounts' => ['Mounts', 'Shared folders that can be attached to servers.'],
        'tags' => ['Tags', 'Tags of nodes and servers.'],
        'eggs' => ['Eggs', 'Eggs and nests. Edit includes the install script and the Docker images.'],
        'egg-variables' => ['Egg Variables', 'The startup variables of the eggs.'],
        'database-hosts' => ['Database Hosts', 'The MySQL / MariaDB hosts of the panel.'],
        'activity' => ['Activity Log', 'The activity of every user of the panel.'],
        'version' => ['Panel Version', 'Always on for members with any admin permission (the admin overview needs it).'],
        'settings' => ['Settings', 'Root administrators only.'],
        'api-keys' => ['Application API Keys', 'Root administrators only.'],
        'extensions' => ['Extensions', 'Root administrators only.'],
        'themes' => ['Themes', 'Root administrators only.'],
    ];

    private const array SERVER_GROUPS = [
        'websocket' => 'Console Connection', 'control' => 'Console & Power', 'user' => 'Subusers', 'file' => 'Files',
        'backup' => 'Backups', 'allocation' => 'Network', 'startup' => 'Startup', 'database' => 'Databases',
        'schedule' => 'Schedules', 'settings' => 'Settings', 'activity' => 'Activity',
    ];

    /** @var array<string, mixed>|null */
    private static ?array $panelCatalog = null;

    /**
     * What the panel offers, read from the panel itself (so new permissions of later panel versions appear on their own).
     *
     * @return array{admin: list<array<string, mixed>>, server: list<array<string, mixed>>}
     */
    public static function panelCatalog(): array
    {
        if (self::$panelCatalog !== null) {
            return self::$panelCatalog;
        }
        $admin = [];
        $enum = 'Pterodactyl\\Enum\\Permissions';
        if (enum_exists($enum)) {
            foreach ($enum::cases() as $case) {
                $value = (string) $case->value;
                if (! preg_match('/^admin:([a-z0-9-]+)\.([a-z0-9_-]+)$/', $value, $m)) {
                    continue;
                }
                [$label, $help] = self::ADMIN_SECTIONS[$m[1]] ?? [ucwords(str_replace('-', ' ', $m[1])), ''];
                $admin[$m[1]] ??= ['key' => $m[1], 'label' => $label, 'help' => $help, 'root_only' => in_array($m[1], self::ADMIN_ROOT_ONLY, true), 'actions' => []];
                $admin[$m[1]]['actions'][$m[2]] = $value;
            }
        }

        $server = [];
        $groups = [];
        try {
            if (class_exists('Pterodactyl\\Services\\Servers\\SubuserPermissionCatalog')) {
                $groups = app('Pterodactyl\\Services\\Servers\\SubuserPermissionCatalog')->groups()->all();
            } elseif (class_exists('Pterodactyl\\Models\\Permission')) {
                $groups = \Pterodactyl\Models\Permission::permissions()->all();
            }
        } catch (Throwable) {
            $groups = [];
        }
        foreach ($groups as $prefix => $group) {
            $keys = [];
            foreach ((array) ($group['keys'] ?? []) as $key => $help) {
                $keys[] = ['key' => 'server:' . $prefix . '.' . $key, 'label' => ucfirst(str_replace(['-', '_'], ' ', (string) $key)), 'help' => (string) $help];
            }
            if ($keys !== []) {
                $server[] = ['key' => (string) $prefix, 'label' => self::SERVER_GROUPS[$prefix] ?? ucwords(str_replace(['-', '_', '.'], ' ', (string) $prefix)), 'help' => (string) ($group['description'] ?? ''), 'permissions' => $keys];
            }
        }

        // The order of ADMIN_SECTIONS; parts of later panel versions after them; root only parts last.
        $order = array_flip(array_keys(self::ADMIN_SECTIONS));
        $admin = array_values($admin);
        usort($admin, static fn (array $a, array $b): int => [(int) $a['root_only'], $order[$a['key']] ?? 500, $a['key']] <=> [(int) $b['root_only'], $order[$b['key']] ?? 500, $b['key']]);

        return self::$panelCatalog = ['admin' => $admin, 'server' => $server];
    }

    /**
     * Are the panel files patched for this (php /path/to/theme/files/patches/apply.php)? Without the patches the
     * panel permissions of a role do nothing, the editor says so.
     *
     * @return array{admin: bool, server: bool}
     */
    public static function panelPatched(): array
    {
        $has = static function (string $file, string $text): bool {
            $path = base_path($file);

            return is_file($path) && str_contains((string) @file_get_contents($path), $text);
        };
        $gate = $has('app/Providers/AuthServiceProvider.php', 'Nexora\\Roles::registerGate');

        return [
            'admin' => $gate && $has('app/Http/Middleware/Api/Admin/AuthenticateAdmin.php', 'Nexora\\Roles::isPanelStaff'),
            'server' => $gate && $has('app/Http/Middleware/Api/Client/Server/AuthenticateServerAccess.php', 'Nexora\\Roles::hasServerAccess')
                && $has('app/Models/User.php', 'Nexora\\Roles::serverPermissions'),
        ];
    }

    /** Every key a role can hold: the Nexora features plus the panel permissions that are not root only. */
    public static function allowedKeys(): array
    {
        $keys = array_keys(self::PERMISSIONS);
        $catalog = self::panelCatalog();
        foreach ($catalog['admin'] as $section) {
            if (! $section['root_only']) {
                array_push($keys, ...array_values($section['actions']));
            }
        }
        foreach ($catalog['server'] as $group) {
            foreach ($group['permissions'] as $perm) {
                $keys[] = $perm['key'];
            }
        }

        return array_values(array_unique($keys));
    }

    /** @var array<int, array{admin: list<string>, server: list<string>}> */
    private static array $panelUserCache = [];

    /** @var array<int, list<string>> */
    private static array $serverIdCache = [];

    /**
     * The panel permissions a user gets from their own role. Root administrators already have everything, the
     * built-in roles hold none.
     *
     * @return array{admin: list<string>, server: list<string>}
     */
    public static function panelOf(?User $user): array
    {
        $none = ['admin' => [], 'server' => []];
        if (! $user || $user->root_admin) {
            return $none;
        }
        $uid = (int) $user->id;
        if (isset(self::$panelUserCache[$uid])) {
            return self::$panelUserCache[$uid];
        }
        $role = self::of($user);
        if ($role === null || $role['system'] !== null) {
            return self::$panelUserCache[$uid] = $none;
        }
        $out = $none;
        foreach ($role['permissions'] as $key) {
            if (str_starts_with($key, 'admin:')) {
                $out['admin'][] = $key;
            } elseif (str_starts_with($key, 'server:')) {
                $out['server'][] = substr($key, 7);
            }
        }

        return self::$panelUserCache[$uid] = $out;
    }

    /** May this user open the admin area (at least one admin permission from their role)? */
    public static function isPanelStaff(?User $user): bool
    {
        return self::panelOf($user)['admin'] !== [];
    }

    /** May this user open servers they do not own (server permissions from their role)? */
    public static function hasServerAccess(?User $user): bool
    {
        return self::panelOf($user)['server'] !== [];
    }

    /**
     * The permissions of a user on a server: their subuser permissions plus those of their role.
     * Used by the panel for the websocket token, SFTP and the server page.
     *
     * @param  list<string>  $subuser
     * @return list<string>
     */
    public static function serverPermissions(User $user, array $subuser): array
    {
        $extra = self::panelOf($user)['server'];
        if ($extra === []) {
            return $subuser;
        }

        return array_values(array_unique(array_merge($subuser, ['websocket.connect'], $extra)));
    }

    /**
     * The server permissions of a user's role by user id (the Nexora server pages), null without any.
     *
     * @return list<string>|null
     */
    public static function serverPermissionsForId(int $userId): ?array
    {
        if (! array_key_exists($userId, self::$serverIdCache)) {
            try {
                $user = User::query()->find($userId);
            } catch (Throwable) {
                $user = null;
            }
            self::$serverIdCache[$userId] = $user instanceof User ? self::panelOf($user)['server'] : [];
        }
        $perms = self::$serverIdCache[$userId];

        return $perms === [] ? null : array_values(array_unique(array_merge(['websocket.connect'], $perms)));
    }

    /** For the browser: what the admin area and the server pages may show. */
    public static function staffFor(?User $user): ?array
    {
        $p = self::panelOf($user);
        if ($p['admin'] === [] && $p['server'] === []) {
            return null;
        }

        return ['admin' => $p['admin'], 'server' => $p['server'] !== []];
    }

    /** Called by the panel (AuthServiceProvider, patched): the roles take part in every permission check. */
    public static function registerGate(): void
    {
        Gate::before(static fn ($user, string $ability, array $arguments = []): ?bool => self::gate($user, $ability, $arguments));
    }

    /** @param  array<int|string, mixed>  $arguments */
    private static function gate(mixed $user, string $ability, array $arguments): ?bool
    {
        if (! $user instanceof User || $user->root_admin) {
            return null; // root administrators: the panel's own rule grants everything
        }
        try {
            if (str_starts_with($ability, 'admin:')) {
                $granted = self::panelOf($user)['admin'];
                if ($granted === [] || ! preg_match('/^admin:([a-z0-9-]+)\.([a-z0-9_-]+)$/', $ability, $m)) {
                    return null;
                }
                if (in_array($m[1], self::ADMIN_ROOT_ONLY, true)) {
                    return false;
                }
                $route = request()->route();
                $route = is_object($route) ? $route : null;
                if ($route && in_array((string) $route->getName(), self::ADMIN_ROOT_ROUTES, true)) {
                    return false;
                }
                if ($m[1] === 'users' && $m[2] !== 'read') {
                    // Nobody below a root administrator makes administrators or touches one.
                    if (request()->has('root_admin') && request()->boolean('root_admin')) {
                        return false;
                    }
                    $target = $route?->parameter('user');
                    if ($target instanceof User && $target->root_admin) {
                        return false;
                    }
                }
                if ($ability === 'admin:version.read') {
                    return true;
                }

                return in_array($ability, $granted, true) ? true : null;
            }

            $server = $arguments[0] ?? null;
            if ($server instanceof Server && (int) $server->owner_id !== (int) $user->id) {
                $granted = self::panelOf($user)['server'];
                if ($granted !== [] && ($ability === 'websocket.connect' || in_array($ability, $granted, true))) {
                    return true;
                }
            }
        } catch (Throwable) {
            return null; // never break the panel's own checks
        }

        return null;
    }

    /* ------------------------------------------------------------------ admin */

    /** @param  array<string, mixed>  $data */
    public static function save(?int $id, array $data): array
    {
        $all = self::all();
        $existing = $id !== null ? ($all[$id] ?? null) : null;
        if ($id !== null && $existing === null) {
            throw new \RuntimeException('That role does not exist any more.');
        }
        if ($existing && $existing['system'] === 'admin') {
            throw new \RuntimeException('The Administrator role always has every permission and can not be changed.');
        }
        if ($id === null && count(array_filter($all, static fn (array $r): bool => $r['system'] === null)) >= self::MAX_ROLES) {
            throw new \RuntimeException('You can have at most ' . self::MAX_ROLES . ' own roles.');
        }
        $name = mb_substr(trim(strip_tags((string) ($data['name'] ?? ''))), 0, 40);
        if ($name === '') {
            throw new \RuntimeException('Give the role a name.');
        }
        foreach ($all as $r) {
            if ($r['id'] !== $id && mb_strtolower($r['name']) === mb_strtolower($name)) {
                throw new \RuntimeException('A role with this name exists already.');
            }
        }
        $color = preg_match('/^#[0-9a-fA-F]{6}$/', (string) ($data['color'] ?? '')) ? strtolower((string) $data['color']) : '#64748b';
        $icon = preg_match('/^[a-z0-9-]{1,40}$/', (string) ($data['icon'] ?? '')) ? (string) $data['icon'] : 'user';
        $perms = array_values(array_intersect(self::allowedKeys(), array_map('strval', (array) ($data['permissions'] ?? []))));
        if ($existing && $existing['system'] === 'user') {
            // Everyone has the User role: it never gets admin or server permissions of the panel.
            $perms = array_values(array_intersect(array_keys(self::PERMISSIONS), $perms));
        }
        $row = ['name' => $name, 'color' => $color, 'icon' => $icon, 'permissions' => json_encode($perms), 'updated_at' => now()];
        if ($id === null) {
            $row['sort'] = (int) DB::table(self::T_ROLES)->max('sort') + 1;
            $row['created_at'] = now();
            $id = (int) DB::table(self::T_ROLES)->insertGetId($row);
        } else {
            DB::table(self::T_ROLES)->where('id', $id)->update($row);
        }
        self::flush();

        return self::all()[$id];
    }

    public static function delete(int $id): void
    {
        $r = self::all()[$id] ?? null;
        if (! $r) {
            return;
        }
        if ($r['system'] !== null) {
            throw new \RuntimeException('The Administrator and User roles can not be deleted.');
        }
        DB::transaction(function () use ($id): void {
            DB::table(self::T_USERS)->where('role_id', $id)->delete(); // members fall back to User
            DB::table(self::T_ROLES)->where('id', $id)->delete();
        });
        self::flush();
    }

    /** @param list<int> $order role ids of own roles, top first */
    public static function reorder(array $order): void
    {
        $all = self::all();
        $n = 1;
        foreach ($order as $id) {
            if (isset($all[$id]) && $all[$id]['system'] === null) {
                DB::table(self::T_ROLES)->where('id', $id)->update(['sort' => $n++]);
            }
        }
        self::flush();
    }

    /**
     * Gives users a role. Administrators always keep Administrator; role User = no own role.
     *
     * @param  list<int>  $userIds
     */
    public static function assign(int $roleId, array $userIds): int
    {
        $role = self::all()[$roleId] ?? null;
        if (! $role || $role['system'] === 'admin') {
            throw new \RuntimeException('Administrators get the Administrator role from the panel (Admin → Users → the user → Administrator).');
        }
        $ids = DB::table('users')->whereIn('id', array_slice(array_values(array_unique(array_map('intval', $userIds))), 0, 500))
            ->where('root_admin', false)->pluck('id')->map(static fn ($v): int => (int) $v)->all();
        if ($ids === []) {
            return 0;
        }
        if ($role['system'] === 'user') {
            DB::table(self::T_USERS)->whereIn('user_id', $ids)->delete();
        } else {
            foreach ($ids as $uid) {
                DB::table(self::T_USERS)->updateOrInsert(['user_id' => $uid], ['role_id' => $roleId, 'created_at' => now()]);
            }
        }
        self::flush();

        return count($ids);
    }

    /** @return array<int, int> role id => members (Administrator: root admins, User: everyone else) */
    public static function counts(): array
    {
        $out = [];
        try {
            $assigned = DB::table(self::T_USERS . ' as r')->join('users as u', 'u.id', '=', 'r.user_id')->where('u.root_admin', false)
                ->groupBy('r.role_id')->select('r.role_id', DB::raw('count(*) as n'))->pluck('n', 'role_id')->all();
            $admins = (int) DB::table('users')->where('root_admin', true)->count();
            $users = (int) DB::table('users')->where('root_admin', false)->count();
        } catch (Throwable) {
            return [];
        }
        $all = self::all();
        $customTotal = 0;
        foreach ($all as $r) {
            if ($r['system'] === null) {
                $out[$r['id']] = (int) ($assigned[$r['id']] ?? 0);
                $customTotal += $out[$r['id']];
            }
        }
        foreach ($all as $r) {
            if ($r['system'] === 'admin') {
                $out[$r['id']] = $admins;
            } elseif ($r['system'] === 'user') {
                $out[$r['id']] = max(0, $users - $customTotal);
            }
        }

        return $out;
    }

    private static function ensureSystem(): void
    {
        static $done = false;
        if ($done) {
            return;
        }
        $done = true;
        $have = DB::table(self::T_ROLES)->whereNotNull('builtin')->pluck('builtin')->all();
        if (! in_array('admin', $have, true)) {
            DB::table(self::T_ROLES)->insertOrIgnore(['name' => 'Administrator', 'color' => '#ef4444', 'icon' => 'shield-halved', 'permissions' => json_encode(array_keys(self::PERMISSIONS)), 'sort' => 0, 'builtin' => 'admin', 'created_at' => now(), 'updated_at' => now()]);
        }
        if (! in_array('user', $have, true)) {
            DB::table(self::T_ROLES)->insertOrIgnore(['name' => 'User', 'color' => '#64748b', 'icon' => 'user', 'permissions' => json_encode(self::userDefaults()), 'sort' => 999, 'builtin' => 'user', 'created_at' => now(), 'updated_at' => now()]);
        }
    }
}
