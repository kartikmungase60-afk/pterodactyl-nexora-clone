<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:c357c9a461
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Pterodactyl\Contracts\Backups\DeletesBackups;
use Pterodactyl\Contracts\Databases\DeletesDatabases;
use Pterodactyl\Contracts\Servers\ReadsServerState;
use Pterodactyl\Contracts\Servers\SendsServerPower;
use Pterodactyl\Models\Backup;
use Pterodactyl\Models\Database;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;
use Throwable;

/**
 * Demo account (Admin → Users → Demo Account).
 *
 * Visitors press "Try the demo" on the sign in page and are signed in to one shared,
 * non-admin account. That account is a subuser of the chosen preview servers with the
 * permissions picked by the admin, it can never change its own account, and every few
 * minutes (5 by default) everything it changed is put back to the snapshot taken when
 * the admin saved the settings.
 *
 * Stored in `nexora_settings` under its own keys (demo_config, demo_snapshot, demo_state),
 * outside the Theme Editor fields, so "Reset theme" does not touch it.
 */
final class Demo
{
    private const string KEY_CONFIG = 'demo_config';
    private const string KEY_SNAPSHOT = 'demo_snapshot';
    private const string KEY_STATE = 'demo_state';

    /** What every demo visitor can always see (read only). */
    public const array BASE_PERMISSIONS = [
        'websocket.connect', 'file.read', 'file.read-content', 'backup.read', 'schedule.read',
        'database.read', 'allocation.read', 'startup.read', 'user.read', 'activity.read',
    ];

    /**
     * Optional abilities the admin can switch on. Subuser management, SFTP, reinstall, Docker image,
     * backup restore/delete/download and database passwords are never given to the demo account.
     */
    public const array ABILITIES = [
        'power' => ['control.start', 'control.stop', 'control.restart'],
        'console' => ['control.console'],
        'files' => ['file.create', 'file.update', 'file.delete', 'file.archive'],
        'schedules' => ['schedule.create', 'schedule.update', 'schedule.delete'],
        'backups' => ['backup.create'],
        'databases' => ['database.create'],
        'rename' => ['settings.rename'],
        'startup' => ['startup.update'],
        'network' => ['allocation.update'],
    ];

    public const array DEFAULT_ALLOW = [
        'power' => true, 'console' => false, 'files' => false, 'schedules' => true, 'backups' => false,
        'databases' => false, 'rename' => true, 'startup' => true, 'network' => false,
    ];

    private const array USER_COLUMNS = ['username', 'email', 'name_first', 'name_last', 'language', 'gravatar', 'password'];

    /** @var array<string, mixed>|null */
    private static ?array $config = null;

    /* ------------------------------------------------------------------ config */

    /** @return array<string, mixed> */
    public static function config(): array
    {
        if (self::$config !== null) {
            return self::$config;
        }
        $raw = self::read(self::KEY_CONFIG);
        $stored = is_array($raw) ? $raw : [];
        $allow = [];
        foreach (self::DEFAULT_ALLOW as $key => $default) {
            $allow[$key] = (bool) (($stored['allow'] ?? [])[$key] ?? $default);
        }

        return self::$config = [
            'enabled' => (bool) ($stored['enabled'] ?? false),
            'user_id' => isset($stored['user_id']) ? (int) $stored['user_id'] : null,
            // Servers deleted since the demo was saved are left out (they made saving fail with "servers.0 is invalid").
            'servers' => self::existingServers((array) ($stored['servers'] ?? [])),
            'managed' => self::existingServers((array) ($stored['managed'] ?? [])),
            'allow' => $allow,
            'interval' => max(1, min(1440, (int) ($stored['interval'] ?? 5))),
            'restart' => (bool) ($stored['restart'] ?? true),
            // 1.8.33: IP addresses are masked everywhere the demo account looks (on unless switched off).
            'hide_ips' => (bool) ($stored['hide_ips'] ?? true),
            'label' => (string) ($stored['label'] ?? ''),
            'text' => (string) ($stored['text'] ?? ''),
            // Theme Editor for the demo account (see DemoTheme): off, or sandbox / shared.
            'editor' => (bool) ($stored['editor'] ?? false),
            'editor_mode' => ($stored['editor_mode'] ?? 'sandbox') === 'shared' ? 'shared' : 'sandbox',
            // Demo VPS (1.59.0): a simulated Proxmox VPS for the demo account (DemoVps).
            'vps' => (bool) ($stored['vps'] ?? false),
            'vps_name' => (string) ($stored['vps_name'] ?? ''),
            'vps_kind' => ($stored['vps_kind'] ?? 'vps') === 'dedicated' ? 'dedicated' : 'vps',
        ];
    }

    /** @param  array<string, mixed>  $config */
    private static function storeConfig(array $config): void
    {
        self::write(self::KEY_CONFIG, $config);
        self::$config = null;
    }

    public static function enabled(): bool
    {
        $c = self::config();

        return $c['enabled'] && $c['user_id'] !== null;
    }

    /** The configured demo account, even while the demo is switched off. */
    public static function isDemoAccount(?User $user): bool
    {
        if (! $user) {
            return false;
        }
        $id = self::config()['user_id'];

        return $id !== null && (int) $user->id === $id;
    }

    /** 1.8.33: IP addresses are hidden from this user (the demo account, while "Hide IP addresses" is on). */
    public static function hidesIps(?User $user): bool
    {
        try {
            return self::isDemoAccount($user) && self::enabled() && self::config()['hide_ips'];
        } catch (Throwable) {
            return false;
        }
    }

    /** @return list<string> */
    public static function permissions(?array $allow = null): array
    {
        $allow ??= self::config()['allow'];
        $list = self::BASE_PERMISSIONS;
        foreach (self::ABILITIES as $key => $permissions) {
            if (! empty($allow[$key])) {
                array_push($list, ...$permissions);
            }
        }

        return array_values(array_unique($list));
    }

    /* ------------------------------------------------------------------ timing */

    public static function lastReset(): int
    {
        $state = self::read(self::KEY_STATE);

        return is_array($state) ? (int) ($state['last_reset'] ?? 0) : 0;
    }

    /** Unix time of the next reset. */
    public static function nextReset(): int
    {
        return self::lastReset() + self::config()['interval'] * 60;
    }

    public static function isDue(): bool
    {
        return self::enabled() && time() >= self::nextReset();
    }

    /** Resets when the interval has passed. Safe to call on every request (one reset at a time). */
    public static function resetIfDue(): bool
    {
        if (! self::isDue()) {
            return false;
        }

        return self::reset();
    }

    /* ------------------------------------------------------------------ browser */

    /**
     * Values for window.NexoraConfig.demo.
     *
     * @return array<string, mixed>|null
     */
    public static function publicConfig(?User $user): ?array
    {
        try {
            if (! self::enabled()) {
                return null;
            }
            $c = self::config();
            if (! $user) {
                return ['login' => true, 'label' => $c['label'], 'text' => $c['text']];
            }
            if (! self::isDemoAccount($user)) {
                return null;
            }
            $next = self::nextReset();

            return [
                'active' => true,
                'resetAt' => ($next > time() ? $next : time() + 10) * 1000,
                'interval' => $c['interval'],
                'home' => self::homePath(),
                'editor' => DemoTheme::enabled() ? DemoTheme::publicInfo() : null,
            ];
        } catch (Throwable) {
            return null;
        }
    }

    /**
     * Server ids that still exist, in the given order.
     *
     * @param  array<mixed>  $ids
     * @return list<int>
     */
    public static function existingServers(array $ids): array
    {
        $ids = array_values(array_unique(array_filter(array_map('intval', $ids), static fn (int $i): bool => $i > 0)));
        if ($ids === []) {
            return [];
        }
        try {
            $found = array_map('intval', DB::table('servers')->whereIn('id', $ids)->pluck('id')->all());
        } catch (Throwable) {
            return $ids;
        }

        return array_values(array_filter($ids, static fn (int $i): bool => in_array($i, $found, true)));
    }

    /** Where "Try the demo" lands: the first preview server, or the dashboard. */
    public static function homePath(): string
    {
        $first = self::config()['servers'][0] ?? null;
        if ($first) {
            $short = DB::table('servers')->where('id', $first)->value('uuidShort');
            if ($short) {
                return '/server/' . $short;
            }
        }

        return '/';
    }

    /* ------------------------------------------------------------------ admin */

    /**
     * Saves the settings, gives the demo account access to the preview servers, takes a new
     * snapshot of their current state and starts a new reset period.
     *
     * @param  array<string, mixed>  $input  validated input
     */
    public static function save(array $input): void
    {
        $old = self::config();
        $userId = isset($input['user_id']) ? (int) $input['user_id'] : null;
        $servers = array_values(array_unique(array_map('intval', (array) ($input['servers'] ?? []))));
        $allow = [];
        foreach (self::DEFAULT_ALLOW as $key => $default) {
            $allow[$key] = (bool) (($input['allow'] ?? [])[$key] ?? false);
        }
        $enabled = (bool) ($input['enabled'] ?? false) && $userId !== null;

        // A different account was picked: the previous one loses the preview servers.
        if ($old['user_id'] !== null && $old['user_id'] !== $userId) {
            self::removeAccess($old['user_id'], $old['managed']);
            $old['managed'] = [];
        }

        $managed = $old['managed'];
        if ($userId !== null) {
            $keep = $enabled ? $servers : [];
            self::removeAccess($userId, array_values(array_diff($managed, $keep)));
            $managed = array_values(array_intersect($managed, $keep));
            if ($enabled) {
                $permissions = self::permissions($allow);
                foreach ($servers as $serverId) {
                    self::grant($userId, $serverId, $permissions);
                    $managed[] = $serverId;
                }
                $managed = array_values(array_unique($managed));
            }
        }

        self::storeConfig([
            'enabled' => $enabled,
            'user_id' => $userId,
            'servers' => $servers,
            'managed' => $managed,
            'allow' => $allow,
            'interval' => max(1, min(1440, (int) ($input['interval'] ?? 5))),
            'restart' => (bool) ($input['restart'] ?? false),
            'hide_ips' => (bool) ($input['hide_ips'] ?? true),
            'label' => mb_substr(trim((string) ($input['label'] ?? '')), 0, 60),
            'text' => mb_substr(trim((string) ($input['text'] ?? '')), 0, 160),
            'editor' => (bool) ($input['editor'] ?? false),
            'editor_mode' => ($input['editor_mode'] ?? 'sandbox') === 'shared' ? 'shared' : 'sandbox',
            'vps' => (bool) ($input['vps'] ?? false),
            'vps_name' => mb_substr(trim((string) ($input['vps_name'] ?? '')), 0, 60),
            'vps_kind' => ($input['vps_kind'] ?? 'vps') === 'dedicated' ? 'dedicated' : 'vps',
        ]);

        if ($enabled) {
            self::takeSnapshot();
            // Shared Theme Editor: the theme as it is now is what every reset goes back to.
            if (! empty($input['editor']) && ($input['editor_mode'] ?? 'sandbox') === 'shared') {
                DemoTheme::takeSnapshot();
            }
        }
        self::write(self::KEY_STATE, ['last_reset' => time()]);
    }

    /** A dedicated account for the demo (not an admin, random password nobody knows). */
    public static function createAccount(): User
    {
        $base = 'demo';
        $username = $base;
        for ($i = 2; DB::table('users')->where('username', $username)->exists(); $i++) {
            $username = $base . $i;
        }
        $email = $username . '.' . Str::lower(Str::random(6)) . '@demo.invalid';

        return User::query()->create([
            'username' => $username,
            'email' => $email,
            'name_first' => 'Demo',
            'name_last' => 'User',
            'password' => Str::random(48),
            'language' => 'en',
            'root_admin' => false,
        ])->refresh();
    }

    /** @param  list<string>  $permissions */
    private static function grant(int $userId, int $serverId, array $permissions): void
    {
        $now = now();
        $exists = DB::table('subusers')->where('user_id', $userId)->where('server_id', $serverId)->exists();
        if ($exists) {
            DB::table('subusers')->where('user_id', $userId)->where('server_id', $serverId)
                ->update(['permissions' => json_encode($permissions), 'updated_at' => $now]);
        } else {
            DB::table('subusers')->insert([
                'user_id' => $userId, 'server_id' => $serverId,
                'permissions' => json_encode($permissions), 'created_at' => $now, 'updated_at' => $now,
            ]);
        }
    }

    /** @param  list<int>  $serverIds */
    private static function removeAccess(int $userId, array $serverIds): void
    {
        if ($serverIds !== []) {
            DB::table('subusers')->where('user_id', $userId)->whereIn('server_id', $serverIds)->delete();
        }
    }

    /* ------------------------------------------------------------------ snapshot */

    public static function takeSnapshot(): void
    {
        $c = self::config();
        $snapshot = ['taken_at' => time(), 'user' => null, 'servers' => []];

        if ($c['user_id'] !== null) {
            $row = (array) (DB::table('users')->where('id', $c['user_id'])->first() ?? []);
            $snapshot['user'] = array_intersect_key($row, array_flip(self::USER_COLUMNS));
        }

        foreach ($c['servers'] as $serverId) {
            $server = DB::table('servers')->where('id', $serverId)->first();
            if (! $server) {
                continue;
            }
            $schedules = DB::table('schedules')->where('server_id', $serverId)->get()->map(fn ($r): array => (array) $r)->all();
            $scheduleIds = array_column($schedules, 'id');
            $snapshot['servers'][(string) $serverId] = [
                'name' => $server->name,
                'description' => $server->description,
                'allocation_id' => $server->allocation_id,
                'variables' => DB::table('server_variables')->where('server_id', $serverId)->pluck('variable_value', 'id')->all(),
                'allocations' => DB::table('allocations')->where('server_id', $serverId)->pluck('notes', 'id')->all(),
                'schedules' => $schedules,
                'tasks' => $scheduleIds === [] ? [] : DB::table('tasks')->whereIn('schedule_id', $scheduleIds)->get()->map(fn ($r): array => (array) $r)->all(),
                'backups' => DB::table('backups')->where('server_id', $serverId)->pluck('uuid')->all(),
                'databases' => DB::table('databases')->where('server_id', $serverId)->pluck('id')->map(fn ($v): int => (int) $v)->all(),
            ];
        }

        self::write(self::KEY_SNAPSHOT, $snapshot);
    }

    /* ------------------------------------------------------------------ reset */

    /**
     * Puts the demo account and the preview servers back to the snapshot. Returns false when
     * another request is already resetting.
     */
    public static function reset(): bool
    {
        $lock = Cache::lock('nexora:demo-reset', 120);
        if (! $lock->get()) {
            return false;
        }

        try {
            // Start the new period first: requests arriving during the reset do not start another one.
            self::write(self::KEY_STATE, ['last_reset' => time()]);
            $c = self::config();
            $snapshot = self::read(self::KEY_SNAPSHOT);
            $snapshot = is_array($snapshot) ? $snapshot : [];

            if ($c['user_id'] !== null) {
                self::step('account', fn () => self::resetAccount($c['user_id'], $snapshot['user'] ?? null));
            }
            // Theme Editor in shared mode: the admin's theme comes back (sandbox themes expire by themselves).
            self::step('theme', fn () => DemoTheme::restore());
            if ($c['enabled'] && $c['user_id'] !== null) {
                $permissions = self::permissions();
                foreach ($c['servers'] as $serverId) {
                    self::step("access #$serverId", fn () => self::grant($c['user_id'], $serverId, $permissions));
                    $snap = $snapshot['servers'][(string) $serverId] ?? null;
                    if (is_array($snap)) {
                        self::resetServer($serverId, $snap, $c);
                    }
                }
            }

            return true;
        } finally {
            $lock->release();
        }
    }

    private static function step(string $what, callable $fn): void
    {
        try {
            $fn();
        } catch (Throwable $e) {
            Log::warning("Nexora demo reset ($what): " . $e->getMessage());
        }
    }

    /** @param  array<string, mixed>|null  $snap */
    private static function resetAccount(int $userId, ?array $snap): void
    {
        $values = ['use_totp' => false, 'totp_secret' => null, 'root_admin' => false, 'updated_at' => now()];
        $columns = array_flip(array_keys((array) (DB::table('users')->where('id', $userId)->first() ?? [])));
        foreach ((array) $snap as $key => $value) {
            if (in_array($key, self::USER_COLUMNS, true) && isset($columns[$key])) {
                $values[$key] = $value;
            }
        }
        if (isset($columns['totp_authenticated_at'])) {
            $values['totp_authenticated_at'] = null;
        }
        DB::table('users')->where('id', $userId)->update(array_intersect_key($values, $columns + ['updated_at' => 1]));

        DB::table('api_keys')->where('user_id', $userId)->delete();
        DB::table('user_ssh_keys')->where('user_id', $userId)->delete();
        DB::table('recovery_tokens')->where('user_id', $userId)->delete();
        foreach (['nexora_server_folder_items', 'nexora_server_folders', 'nexora_social_accounts'] as $table) {
            try {
                DB::table($table)->where('user_id', $userId)->delete();
            } catch (Throwable) {
                // Table of an addon that is not migrated.
            }
        }
    }

    /**
     * @param  array<string, mixed>  $snap
     * @param  array<string, mixed>  $c
     */
    private static function resetServer(int $serverId, array $snap, array $c): void
    {
        self::step("details #$serverId", function () use ($serverId, $snap): void {
            $values = ['name' => $snap['name'], 'description' => $snap['description'] ?? ''];
            $allocation = (int) ($snap['allocation_id'] ?? 0);
            if ($allocation > 0 && DB::table('allocations')->where('id', $allocation)->where('server_id', $serverId)->exists()) {
                $values['allocation_id'] = $allocation;
            }
            DB::table('servers')->where('id', $serverId)->update($values);
        });

        self::step("startup #$serverId", function () use ($serverId, $snap): void {
            foreach ((array) ($snap['variables'] ?? []) as $id => $value) {
                DB::table('server_variables')->where('id', (int) $id)->where('server_id', $serverId)->update(['variable_value' => (string) $value]);
            }
        });

        self::step("network #$serverId", function () use ($serverId, $snap): void {
            foreach ((array) ($snap['allocations'] ?? []) as $id => $notes) {
                DB::table('allocations')->where('id', (int) $id)->where('server_id', $serverId)->update(['notes' => $notes]);
            }
        });

        self::step("schedules #$serverId", function () use ($serverId, $snap): void {
            $schedules = (array) ($snap['schedules'] ?? []);
            $tasks = (array) ($snap['tasks'] ?? []);
            $scheduleIds = array_map('intval', array_column($schedules, 'id'));
            $taskIds = array_map('intval', array_column($tasks, 'id'));

            DB::transaction(function () use ($serverId, $schedules, $tasks, $scheduleIds, $taskIds): void {
                // Schedules made by visitors (their tasks are removed by the foreign key, and here).
                $new = DB::table('schedules')->where('server_id', $serverId)->whereNotIn('id', $scheduleIds ?: [0])->pluck('id')->all();
                if ($new !== []) {
                    DB::table('tasks')->whereIn('schedule_id', $new)->delete();
                    DB::table('schedules')->whereIn('id', $new)->delete();
                }
                if ($scheduleIds !== []) {
                    DB::table('tasks')->whereIn('schedule_id', $scheduleIds)->whereNotIn('id', $taskIds ?: [0])->delete();
                }
                foreach ($schedules as $row) {
                    $row = (array) $row;
                    $row['is_processing'] = 0;
                    DB::table('schedules')->updateOrInsert(['id' => (int) $row['id']], $row);
                }
                foreach ($tasks as $row) {
                    $row = (array) $row;
                    $row['is_queued'] = 0;
                    DB::table('tasks')->updateOrInsert(['id' => (int) $row['id']], $row);
                }
            });
        });

        self::step("backups #$serverId", function () use ($serverId, $snap): void {
            $keep = array_map('strval', (array) ($snap['backups'] ?? []));
            $backups = Backup::query()->where('server_id', $serverId)->whereNotIn('uuid', $keep ?: [''])->get();
            foreach ($backups as $backup) {
                // A backup still being made is removed at the next reset.
                if ($backup->completed_at === null && $backup->created_at && $backup->created_at->gt(now()->subMinutes(30))) {
                    continue;
                }
                self::step("backup {$backup->uuid}", fn () => app(DeletesBackups::class)->delete($backup));
            }
        });

        self::step("databases #$serverId", function () use ($serverId, $snap): void {
            $keep = array_map('intval', (array) ($snap['databases'] ?? []));
            foreach (Database::query()->where('server_id', $serverId)->whereNotIn('id', $keep ?: [0])->get() as $database) {
                self::step("database {$database->id}", fn () => app(DeletesDatabases::class)->delete($database));
            }
        });

        if ($c['restart']) {
            self::step("power #$serverId", function () use ($serverId): void {
                $server = Server::query()->find($serverId);
                if (! $server || $server->status !== null) {
                    return; // installing, suspended, restoring...
                }
                $state = app(ReadsServerState::class)->read($server);
                if (! $state->isSuspended && $state->state === 'offline') {
                    app(SendsServerPower::class)->send($server, 'start');
                }
            });
        }
    }

    /* ------------------------------------------------------------------ storage */

    private static function read(string $key): mixed
    {
        try {
            $value = DB::table('nexora_settings')->where('key', $key)->value('value');
        } catch (Throwable) {
            return null;
        }

        return is_string($value) && $value !== '' ? json_decode($value, true) : null;
    }

    private static function write(string $key, mixed $value): void
    {
        DB::table('nexora_settings')->updateOrInsert(
            ['key' => $key],
            ['value' => json_encode($value, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), 'updated_at' => now(), 'created_at' => now()]
        );
    }
}
