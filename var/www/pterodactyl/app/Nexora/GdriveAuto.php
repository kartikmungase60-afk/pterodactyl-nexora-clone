<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:5245a46bde
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Pterodactyl\Jobs\Nexora\UploadBackupToDrive;
use Pterodactyl\Models\Backup;
use Pterodactyl\Models\Server;
use Throwable;

/**
 * The part of the Google Drive addon that runs on a timer (the panel's normal
 * "schedule:run" cron, once a minute):
 *
 *   1. makes the scheduled backups of servers with "Automatic backups" turned on,
 *   2. sends finished backups to Drive (every new backup, or the ones asked for by hand),
 *   3. gives up on backups that never finished.
 */
final class GdriveAuto
{
    /** Intervals users can pick, in minutes. */
    public const array INTERVALS = [60, 180, 360, 720, 1440, 2880, 10080];

    public static function tick(): void
    {
        try {
            $settings = app(NexoraSettings::class);
            if (! $settings->bool('gdrive_enabled')) {
                return;
            }

            $due = DB::table('nexora_gdrive_connections')->where('auto_enabled', 1)
                ->where(fn ($q) => $q->whereNull('next_auto_at')->orWhere('next_auto_at', '<=', now()))->get();
            foreach ($due as $connection) {
                self::createScheduled($connection);
            }

            self::sendFinished();
        } catch (Throwable) {
            // The next minute tries again; never break the panel's scheduler.
        }
    }

    /** First run: the next time the chosen hour comes (daily and longer), or one interval from now. */
    public static function firstRun(int $interval, int $hour): Carbon
    {
        // Carbon::now() is always the mutable Carbon (the panel's now() can be CarbonImmutable).
        if ($interval < 1440) {
            return Carbon::now()->addMinutes($interval);
        }
        $at = Carbon::now()->startOfDay()->setHour(max(0, min(23, $hour)));

        return $at->lte(Carbon::now()) ? $at->addDay() : $at;
    }

    private static function createScheduled(object $connection): void
    {
        $interval = in_array((int) $connection->auto_interval, self::INTERVALS, true) ? (int) $connection->auto_interval : 1440;
        $next = $connection->next_auto_at ? Carbon::parse($connection->next_auto_at) : Carbon::now();
        while ($next->lte(Carbon::now())) {
            $next = $next->addMinutes($interval);
        }
        // Moved forward first: a failing server must not be retried every minute.
        DB::table('nexora_gdrive_connections')->where('server_id', $connection->server_id)
            ->update(['next_auto_at' => $next, 'last_auto_at' => now()]);

        try {
            $server = Server::query()->find($connection->server_id);
            if ($server === null) {
                return;
            }
            if (in_array(\Pterodactyl\Nexora\ServerStatus::of($server), ['installing', 'install_failed', 'reinstall_failed', 'suspended'], true) || $server->isSuspended()) {
                return;
            }

            self::makeRoom($server, $connection);
            $backup = BackupMaker::create($server, 'Drive ' . now()->format('Y-m-d H:i'));

            DB::table('nexora_gdrive_files')->insertOrIgnore([
                'server_id' => $server->id, 'backup_uuid' => $backup->uuid, 'name' => (string) $backup->name,
                'status' => 'waiting', 'created_at' => now(), 'updated_at' => now(),
            ]);
            DB::table('nexora_gdrive_connections')->where('server_id', $connection->server_id)->update(['last_error' => null]);
        } catch (Throwable $e) {
            DB::table('nexora_gdrive_connections')->where('server_id', $connection->server_id)
                ->update(['last_error' => 'Automatic backup: ' . mb_substr($e->getMessage(), 0, 300)]);
        }
    }

    /**
     * At the panel's backup limit, with "Remove local copy" on: the oldest local backup that is
     * already safe in Drive is deleted to make room. Nothing else is ever deleted.
     */
    private static function makeRoom(Server $server, object $connection): void
    {
        $limit = (int) ($server->backup_limit ?? 0);
        if ($limit <= 0 || ! (bool) $connection->delete_local) {
            return;
        }
        $count = Backup::query()->where('server_id', $server->id)
            ->where(fn ($q) => $q->whereNull('completed_at')->orWhere('is_successful', true))->count();
        if ($count < $limit) {
            return;
        }

        $safe = DB::table('nexora_gdrive_files')->where('server_id', $server->id)->where('status', 'done')->pluck('backup_uuid');
        $victim = Backup::query()->where('server_id', $server->id)->where('is_successful', true)->where('is_locked', false)
            ->whereIn('uuid', $safe)->orderBy('created_at')->first();
        if ($victim !== null) {
            BackupMaker::delete($victim);
        }
    }

    /** Sends the finished backups to Drive and settles the ones that are still "waiting". */
    private static function sendFinished(): void
    {
        // Backups asked for by hand or made by the schedule.
        $waiting = DB::table('nexora_gdrive_files')->where('status', 'waiting')->limit(50)->get();
        foreach ($waiting as $row) {
            $backup = Backup::query()->where('uuid', $row->backup_uuid)->first();
            if ($backup === null) {
                DB::table('nexora_gdrive_files')->where('id', $row->id)->delete();
            } elseif ($backup->completed_at !== null && $backup->is_successful) {
                self::queue((int) $row->server_id, (string) $row->backup_uuid, (string) $backup->name, (int) $backup->bytes);
            } elseif ($backup->completed_at !== null) {
                DB::table('nexora_gdrive_files')->where('id', $row->id)->update(['status' => 'failed', 'error' => 'The backup failed on the node.', 'updated_at' => now()]);
            } elseif (Carbon::parse($row->created_at)->lt(now()->subHours(12))) {
                DB::table('nexora_gdrive_files')->where('id', $row->id)->update(['status' => 'failed', 'error' => 'The backup never finished.', 'updated_at' => now()]);
            }
        }

        // Every new backup, for servers that copy everything.
        foreach (DB::table('nexora_gdrive_connections')->where('copy_new', 1)->get() as $connection) {
            $known = DB::table('nexora_gdrive_files')->where('server_id', $connection->server_id)->select('backup_uuid');
            $fresh = Backup::query()->where('server_id', $connection->server_id)
                ->whereNotNull('completed_at')->where('is_successful', true)
                ->where('created_at', '>=', $connection->created_at)
                ->whereNotIn('uuid', $known)->orderBy('created_at')->limit(5)->get();
            foreach ($fresh as $backup) {
                if (($backup->disk ?? 'wings') === 'wings') {
                    self::queue((int) $connection->server_id, (string) $backup->uuid, (string) $backup->name, (int) $backup->bytes);
                }
            }
        }

        // Queued, but nothing picked it up: the panel's queue worker (pteroq) is not running.
        DB::table('nexora_gdrive_files')->where('status', 'queued')->where('updated_at', '<', now()->subMinutes(10))
            ->update(['status' => 'failed', 'error' => 'The upload never started: the panel queue worker is not running. Start it (systemctl enable --now pteroq) and press "Try again".', 'updated_at' => now()]);

        // An upload that stopped without telling anyone (worker restarted): offer it again.
        DB::table('nexora_gdrive_files')->where('status', 'uploading')->where('updated_at', '<', now()->subMinutes(90))
            ->update(['status' => 'failed', 'error' => 'The upload was interrupted. Try again.', 'updated_at' => now()]);
    }

    /** Puts a backup in the queue (once) and starts the upload job. */
    public static function queue(int $serverId, string $uuid, string $name, int $bytes): void
    {
        $existing = DB::table('nexora_gdrive_files')->where('backup_uuid', $uuid)->first();
        if ($existing === null) {
            DB::table('nexora_gdrive_files')->insertOrIgnore([
                'server_id' => $serverId, 'backup_uuid' => $uuid, 'name' => $name, 'bytes' => $bytes,
                'status' => 'queued', 'created_at' => now(), 'updated_at' => now(),
            ]);
        } elseif (in_array($existing->status, ['waiting', 'failed'], true)) {
            DB::table('nexora_gdrive_files')->where('id', $existing->id)->update(['status' => 'queued', 'progress' => 0, 'error' => null, 'bytes' => $bytes, 'updated_at' => now()]);
        } else {
            return;
        }

        UploadBackupToDrive::dispatch($serverId, $uuid)->onQueue('low');
    }
}
