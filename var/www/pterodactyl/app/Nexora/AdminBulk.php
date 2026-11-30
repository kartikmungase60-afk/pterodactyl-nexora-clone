<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:e53c246d3f
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;
use RuntimeException;
use Throwable;

/**
 * 1.8.22: Admin → Servers / Users, several at once: suspend (with a reason the owner sees), unsuspend, delete.
 *
 * Every action goes through the panel's own services (the same ones its admin area uses), one item at a time,
 * and reports what happened to each item, so one failure does not stop the rest.
 */
final class AdminBulk
{
    public const string T_SUSPENSIONS = 'nexora_server_suspensions';

    public const int MAX = 100;

    /* ------------------------------------------------------------------ suspension reasons */

    /** @return array{reason: string, at: string|null}|null */
    public static function suspension(int $serverId): ?array
    {
        try {
            $row = DB::table(self::T_SUSPENSIONS)->where('server_id', $serverId)->first();
        } catch (Throwable) {
            return null; // table missing before the migration
        }

        return $row ? ['reason' => (string) $row->reason, 'at' => $row->created_at ? \Carbon\CarbonImmutable::parse((string) $row->created_at)->toIso8601String() : null] : null;
    }

    /**
     * @param  list<int>  $ids
     * @return array<int, string> server id => reason
     */
    public static function reasons(array $ids): array
    {
        if ($ids === []) {
            return [];
        }
        try {
            return DB::table(self::T_SUSPENSIONS)->whereIn('server_id', $ids)->pluck('reason', 'server_id')->map(static fn ($r): string => (string) $r)->all();
        } catch (Throwable) {
            return [];
        }
    }

    /* ------------------------------------------------------------------ servers */

    /**
     * @param  list<int>  $ids
     * @return list<array{id: int, name: string, ok: bool, message: string}>
     */
    public static function suspend(array $ids, string $reason, bool $notify, User $by): array
    {
        $reason = mb_substr(trim(strip_tags($reason)), 0, 500);

        return self::eachServer($ids, function (Server $server) use ($reason, $notify, $by): string {
            if (ServerStatus::of($server) !== 'suspended') {
                self::toggle($server, 'suspend');
            }
            DB::table(self::T_SUSPENSIONS)->updateOrInsert(
                ['server_id' => (int) $server->id],
                ['reason' => $reason, 'by_user_id' => (int) $by->id, 'created_at' => now()],
            );
            if ($notify) {
                Notifications::push(
                    (int) $server->owner_id, 'server.suspended', 'Server suspended: ' . $server->name,
                    $reason !== '' ? 'Reason: ' . $reason : 'An administrator suspended this server.',
                    '/server/' . $server->uuidShort, 'ban', 'danger', Notifications::serverGroup((int) $server->id, 'suspended'),
                );
            }

            return 'Suspended';
        });
    }

    /**
     * @param  list<int>  $ids
     * @return list<array{id: int, name: string, ok: bool, message: string}>
     */
    public static function unsuspend(array $ids, bool $notify): array
    {
        return self::eachServer($ids, function (Server $server) use ($notify): string {
            if (ServerStatus::of($server) === 'suspended') {
                self::toggle($server, 'unsuspend');
            }
            DB::table(self::T_SUSPENSIONS)->where('server_id', (int) $server->id)->delete();
            if ($notify) {
                Notifications::push((int) $server->owner_id, 'server.unsuspended', 'Server active again: ' . $server->name,
                    'The suspension was lifted. You can use the server again.', '/server/' . $server->uuidShort, 'circle-check', 'success');
            }

            return 'Unsuspended';
        });
    }

    /**
     * @param  list<int>  $ids
     * @return list<array{id: int, name: string, ok: bool, message: string}>
     */
    public static function deleteServers(array $ids, bool $force): array
    {
        return self::eachServer($ids, function (Server $server) use ($force): string {
            $id = (int) $server->id;
            self::deleteServer($server, $force);
            try {
                DB::table(self::T_SUSPENSIONS)->where('server_id', $id)->delete();
            } catch (Throwable) {
                // nothing to clean up
            }

            return 'Deleted';
        });
    }

    /* ------------------------------------------------------------------ users */

    /**
     * Users that own servers are skipped (the panel refuses them too), as are administrators and the admin itself.
     *
     * @param  list<int>  $ids
     * @return list<array{id: int, name: string, ok: bool, message: string}>
     */
    public static function deleteUsers(array $ids, User $by): array
    {
        $out = [];
        $users = User::query()->whereIn('id', array_slice(array_values(array_unique($ids)), 0, self::MAX))->get()->keyBy('id');
        foreach ($ids as $id) {
            $user = $users->get($id);
            if (! $user) {
                $out[] = ['id' => (int) $id, 'name' => '#' . $id, 'ok' => false, 'message' => 'Not found'];

                continue;
            }
            $name = (string) $user->username;
            if ((int) $user->id === (int) $by->id) {
                $out[] = ['id' => (int) $id, 'name' => $name, 'ok' => false, 'message' => 'You can not delete your own account'];

                continue;
            }
            if ($user->root_admin) {
                $out[] = ['id' => (int) $id, 'name' => $name, 'ok' => false, 'message' => 'Administrators can not be deleted here: remove the admin rights first'];

                continue;
            }
            $owned = (int) DB::table('servers')->where('owner_id', $user->id)->count();
            if ($owned > 0) {
                $out[] = ['id' => (int) $id, 'name' => $name, 'ok' => false, 'message' => "Owns {$owned} server" . ($owned === 1 ? '' : 's') . ': delete or move them first'];

                continue;
            }
            try {
                self::deleteUser($user);
                try {
                    DB::table(Roles::T_USERS)->where('user_id', (int) $id)->delete();
                } catch (Throwable) {
                    // no role table yet
                }
                $out[] = ['id' => (int) $id, 'name' => $name, 'ok' => true, 'message' => 'Deleted'];
            } catch (Throwable $e) {
                Log::warning('Nexora bulk delete user #' . $id . ': ' . $e->getMessage());
                $out[] = ['id' => (int) $id, 'name' => $name, 'ok' => false, 'message' => mb_substr($e->getMessage() ?: 'Could not be deleted', 0, 200)];
            }
        }

        return $out;
    }

    /* ------------------------------------------------------------------ helpers */

    /**
     * @param  list<int>  $ids
     * @return list<array{id: int, name: string, ok: bool, message: string}>
     */
    private static function eachServer(array $ids, callable $fn): array
    {
        $ids = array_slice(array_values(array_unique(array_map('intval', $ids))), 0, self::MAX);
        $servers = Server::query()->whereIn('id', $ids)->get()->keyBy('id');
        $out = [];
        foreach ($ids as $id) {
            $server = $servers->get($id);
            if (! $server) {
                $out[] = ['id' => $id, 'name' => '#' . $id, 'ok' => false, 'message' => 'Not found'];

                continue;
            }
            try {
                $out[] = ['id' => $id, 'name' => (string) $server->name, 'ok' => true, 'message' => (string) $fn($server)];
            } catch (Throwable $e) {
                Log::warning('Nexora bulk server action #' . $id . ': ' . $e->getMessage());
                $out[] = ['id' => $id, 'name' => (string) $server->name, 'ok' => false, 'message' => mb_substr($e->getMessage() ?: 'Failed', 0, 200)];
            }
        }

        return $out;
    }

    private static function toggle(Server $server, string $action): void
    {
        $contract = 'Pterodactyl\\Contracts\\Servers\\TogglesServerSuspension';
        if (interface_exists($contract) && app()->bound($contract)) {
            app($contract)->toggle($server, $action);

            return;
        }
        $service = 'Pterodactyl\\Services\\Servers\\SuspensionService';
        if (class_exists($service)) {
            app($service)->toggle($server, $action);

            return;
        }
        throw new RuntimeException('This panel version has no suspension service.');
    }

    private static function deleteServer(Server $server, bool $force): void
    {
        $contract = 'Pterodactyl\\Contracts\\Servers\\DeletesServers';
        if (interface_exists($contract) && app()->bound($contract)) {
            $service = app($contract);
            ($force ? $service->withForce() : $service)->delete($server);

            return;
        }
        $service = 'Pterodactyl\\Services\\Servers\\ServerDeletionService';
        if (class_exists($service)) {
            $s = app($service);
            ($force ? $s->withForce() : $s)->handle($server);

            return;
        }
        throw new RuntimeException('This panel version has no server deletion service.');
    }

    private static function deleteUser(User $user): void
    {
        $contract = 'Pterodactyl\\Contracts\\Users\\DeletesUsers';
        if (interface_exists($contract) && app()->bound($contract)) {
            $service = app($contract);
            method_exists($service, 'delete') ? $service->delete($user) : $service->handle($user);

            return;
        }
        $service = 'Pterodactyl\\Services\\Users\\UserDeletionService';
        if (class_exists($service)) {
            app($service)->handle($user);

            return;
        }
        throw new RuntimeException('This panel version has no user deletion service.');
    }
}
