<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:6b1ec779f5
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Pterodactyl\Nexora\NexoraSettings;
use Pterodactyl\Nexora\GdriveAuto;
use Pterodactyl\Nexora\GoogleDrive;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Models\Backup;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;
use RuntimeException;
use Throwable;

/**
 * Google Drive backups addon.
 *
 *   GET  /nexora/api/servers/{server}/gdrive             status, settings and the files in Drive
 *   GET  /nexora/gdrive/connect/{server}                 sends the browser to Google
 *   GET  /nexora/gdrive/callback                         Google sends the browser back here
 *   POST /nexora/api/servers/{server}/gdrive/settings    automatic backups, retention, folder
 *   POST /nexora/api/servers/{server}/gdrive/disconnect
 *   POST /nexora/api/servers/{server}/gdrive/backup      make a backup now and send it to Drive
 *   POST /nexora/api/servers/{server}/gdrive/upload      send an existing backup to Drive
 *   POST /nexora/api/servers/{server}/gdrive/remove      delete a copy from Drive
 */
class GdriveController extends Controller
{
    public function __construct(private NexoraSettings $settings, private GoogleDrive $drive) {}

    public function show(Request $request, string $server): JsonResponse
    {
        [$model, $perms, $manage] = $this->resolve($request, $server);
        $c = $this->connection($model);

        $out = [
            'enabled' => true,
            'connected' => $c !== null,
            'can_manage' => $manage,
            'can_upload' => $this->can($perms, 'backup.create'),
            'can_remove' => $this->can($perms, 'backup.delete'),
            'limits' => [
                'max_keep' => $this->maxKeep(),
                'min_interval' => $this->minInterval(),
                'intervals' => array_values(array_filter(GdriveAuto::INTERVALS, fn (int $m): bool => $m >= $this->minInterval())),
                'timezone' => (string) config('app.timezone', 'UTC'),
                'auto' => $this->settings->bool('gdrive_auto'),
            ],
        ];
        if ($c === null) {
            return new JsonResponse($out + ['files' => []]);
        }

        $local = Backup::query()->where('server_id', $model->id)->pluck('uuid')->flip();
        $files = DB::table('nexora_gdrive_files')->where('server_id', $model->id)->orderByDesc('created_at')->limit(100)->get()
            ->map(fn (object $f): array => [
                'backup' => (string) $f->backup_uuid,
                'name' => (string) $f->name,
                'bytes' => (int) $f->bytes,
                'status' => (string) $f->status,
                'progress' => (int) $f->progress,
                'error' => $f->error,
                'local' => isset($local[$f->backup_uuid]),
                'url' => $f->drive_file_id ? 'https://drive.google.com/file/d/' . rawurlencode((string) $f->drive_file_id) . '/view' : null,
                'created_at' => \Illuminate\Support\Carbon::parse($f->created_at)->toIso8601String(),
            ])->values();

        return new JsonResponse($out + [
            'account' => ['email' => (string) $c->email, 'name' => (string) $c->name, 'picture' => (string) $c->picture],
            'folder' => [
                'name' => (string) $c->folder_name,
                'url' => $c->folder_id ? 'https://drive.google.com/drive/folders/' . rawurlencode((string) $c->folder_id) : null,
            ],
            'settings' => [
                'copy_new' => (bool) $c->copy_new,
                'auto_enabled' => (bool) $c->auto_enabled,
                'interval' => (int) $c->auto_interval,
                'hour' => (int) $c->auto_hour,
                'keep' => (int) $c->keep,
                'delete_local' => (bool) $c->delete_local,
            ],
            'next_auto_at' => $c->next_auto_at ? \Illuminate\Support\Carbon::parse($c->next_auto_at)->toIso8601String() : null,
            'last_auto_at' => $c->last_auto_at ? \Illuminate\Support\Carbon::parse($c->last_auto_at)->toIso8601String() : null,
            'last_error' => $c->last_error,
            'files' => $files,
        ]);
    }

    /** Sends the browser to Google's consent screen. */
    public function connect(Request $request, string $server): RedirectResponse
    {
        try {
            [$model, , $manage] = $this->resolve($request, $server);
        } catch (Throwable) {
            return $this->back($server, 'error', 'You are not allowed to connect Google Drive for this server.');
        }
        if (! $manage) {
            return $this->back($model->uuidShort, 'error', 'Only the server owner can connect Google Drive.');
        }

        $state = Str::random(40);
        $request->session()->put('nexora_gdrive', ['state' => $state, 'server' => $model->uuidShort, 'user' => (int) $request->user()->id]);
        $existing = $this->connection($model);

        return new RedirectResponse($this->drive->authorizeUrl($state, $existing->email ?? null));
    }

    public function callback(Request $request): RedirectResponse
    {
        $flow = (array) $request->session()->pull('nexora_gdrive', []);
        $short = (string) ($flow['server'] ?? '');
        if ($short === '') {
            return new RedirectResponse('/');
        }
        $page = $short;

        $expected = (string) ($flow['state'] ?? '');
        if ($request->query('error') || $expected === '' || ! hash_equals($expected, (string) $request->query('state'))) {
            return $this->back($page, 'error', $request->query('error') === 'access_denied' ? 'Connecting was cancelled.' : 'Connecting could not be verified. Please try again.');
        }
        if ((int) ($request->user()?->id ?? 0) !== (int) ($flow['user'] ?? -1)) {
            return $this->back($page, 'error', 'Your session changed. Sign in and connect Google Drive again.');
        }

        try {
            [$model, , $manage] = $this->resolve($request, $page);
            abort_unless($manage && $this->drive->ready(), 403);

            $tokens = $this->drive->exchange((string) $request->query('code'));
            if ($tokens['refresh_token'] === '') {
                throw new RuntimeException('Google did not allow permanent access. Open myaccount.google.com/permissions, remove this app and try again.');
            }
            if (! str_contains($tokens['scope'], 'auth/drive.file')) {
                throw new RuntimeException('Google Drive access was not granted. Tick the Google Drive permission on the consent screen.');
            }

            $profile = $this->drive->profile($tokens['access_token']);
            $existing = $this->connection($model);

            $default = $this->settings->get('gdrive_default_keep', '5');
            $row = [
                'user_id' => (int) $request->user()->id,
                'email' => $profile['email'],
                'name' => $profile['name'],
                'picture' => $profile['picture'],
                'refresh_token' => GoogleDrive::encrypt($tokens['refresh_token']),
                'last_error' => null,
                'updated_at' => now(),
            ];
            if ($existing === null) {
                $row += [
                    'server_id' => $model->id,
                    'folder_name' => mb_substr(trim($model->name) . ' backups', 0, 191),
                    'copy_new' => true,
                    'keep' => max(1, min($this->maxKeep(), (int) $default)),
                    'created_at' => now(),
                ];
                DB::table('nexora_gdrive_connections')->insert($row);
            } else {
                // A different Google account has a different folder.
                if (($existing->email ?? '') !== $profile['email']) {
                    $row['folder_id'] = null;
                }
                DB::table('nexora_gdrive_connections')->where('server_id', $model->id)->update($row);
            }

            $this->drive->forget((object) ['server_id' => $model->id]);
            $fresh = $this->connection($model);
            $folder = $this->drive->ensureFolder($fresh);
            DB::table('nexora_gdrive_connections')->where('server_id', $model->id)->update(['folder_id' => $folder]);
        } catch (Throwable $e) {
            return $this->back($page, 'error', mb_substr($e->getMessage(), 0, 240));
        }

        return $this->back($page, 'connected');
    }

    public function settings(Request $request, string $server): JsonResponse
    {
        [$model, , $manage] = $this->resolve($request, $server);
        abort_unless($manage, 403, 'Only the server owner can change this.');
        $c = $this->connection($model);
        abort_if($c === null, 409, 'Google Drive is not connected.');

        $data = $request->validate([
            'copy_new' => ['required', 'boolean'],
            'auto_enabled' => ['required', 'boolean'],
            'interval' => ['required', 'integer', 'in:' . implode(',', GdriveAuto::INTERVALS)],
            'hour' => ['required', 'integer', 'between:0,23'],
            'keep' => ['required', 'integer', 'min:1', 'max:' . $this->maxKeep()],
            'delete_local' => ['required', 'boolean'],
            'folder_name' => ['required', 'string', 'min:1', 'max:120'],
        ]);

        $auto = (bool) $data['auto_enabled'] && $this->settings->bool('gdrive_auto');
        abort_if($auto && (int) $data['interval'] < $this->minInterval(), 422, 'This interval is too short on this panel.');

        $update = [
            'copy_new' => (bool) $data['copy_new'],
            'auto_enabled' => $auto,
            'auto_interval' => (int) $data['interval'],
            'auto_hour' => (int) $data['hour'],
            'keep' => (int) $data['keep'],
            'delete_local' => (bool) $data['delete_local'],
            'updated_at' => now(),
        ];
        // New timing: the next backup is worked out again.
        if ($auto && (! (bool) $c->auto_enabled || (int) $c->auto_interval !== (int) $data['interval'] || (int) $c->auto_hour !== (int) $data['hour'])) {
            $update['next_auto_at'] = GdriveAuto::firstRun((int) $data['interval'], (int) $data['hour']);
        }
        if (! $auto) {
            $update['next_auto_at'] = null;
        }

        $name = trim(preg_replace('/[\r\n\t]+/', ' ', (string) $data['folder_name']) ?? '');
        if ($name !== '' && $name !== $c->folder_name) {
            $update['folder_name'] = $name;
            try {
                $this->drive->renameFolder($c, $name);
            } catch (Throwable) {
                // The panel keeps the new name; Drive keeps the old one.
            }
        }

        DB::table('nexora_gdrive_connections')->where('server_id', $model->id)->update($update);

        // Keep fewer copies: tidy up right away.
        try {
            $this->prune($model, (int) $data['keep']);
        } catch (Throwable) {
        }

        return new JsonResponse(['ok' => true]);
    }

    public function disconnect(Request $request, string $server): JsonResponse
    {
        [$model, , $manage] = $this->resolve($request, $server);
        abort_unless($manage, 403, 'Only the server owner can disconnect Google Drive.');
        $c = $this->connection($model);
        if ($c !== null) {
            $this->drive->revoke($c);
            DB::table('nexora_gdrive_connections')->where('server_id', $model->id)->delete();
            // Files already in Drive stay there; the panel just stops listing them.
            DB::table('nexora_gdrive_files')->where('server_id', $model->id)->delete();
        }

        return new JsonResponse(['ok' => true]);
    }

    /** Makes a backup now; it is sent to Drive as soon as it is finished. */
    public function backup(Request $request, string $server): JsonResponse
    {
        [$model, $perms] = $this->resolve($request, $server);
        abort_unless($this->can($perms, 'backup.create'), 403, 'You are not allowed to create backups.');
        abort_if($this->connection($model) === null, 409, 'Google Drive is not connected.');

        $c = $this->connection($model);
        $made = (string) $request->input('backup', '');
        try {
            if ($made !== '') {
                // The browser had the panel make the backup itself (see DriveCard): just hand it to Drive.
                abort_unless(preg_match('/^[0-9a-fA-F-]{36}$/', $made) === 1, 422, 'This is not a backup.');
                $backup = Backup::query()->where('server_id', $model->id)->where('uuid', $made)->first();
                abort_if($backup === null, 404, 'Backup not found.');
            } else {
                $limit = (int) ($model->backup_limit ?? 0);
                if ($limit > 0 && (bool) $c->delete_local) {
                    $count = Backup::query()->where('server_id', $model->id)->where(fn ($q) => $q->whereNull('completed_at')->orWhere('is_successful', true))->count();
                    if ($count >= $limit) {
                        $safe = DB::table('nexora_gdrive_files')->where('server_id', $model->id)->where('status', 'done')->pluck('backup_uuid');
                        $old = Backup::query()->where('server_id', $model->id)->where('is_successful', true)->where('is_locked', false)->whereIn('uuid', $safe)->orderBy('created_at')->first();
                        if ($old !== null) {
                            \Pterodactyl\Nexora\BackupMaker::delete($old);
                        }
                    }
                }
                $user = $request->user();
                $backup = \Pterodactyl\Nexora\BackupMaker::create($model, 'Drive ' . now()->format('Y-m-d H:i'), $user instanceof User ? $user : null);
            }
        } catch (\Symfony\Component\HttpKernel\Exception\HttpExceptionInterface $e) {
            throw $e;
        } catch (Throwable $e) {
            abort(422, mb_substr($e->getMessage(), 0, 240));
        }

        DB::table('nexora_gdrive_files')->insertOrIgnore([
            'server_id' => $model->id, 'backup_uuid' => $backup->uuid, 'name' => (string) $backup->name,
            'status' => 'waiting', 'created_at' => now(), 'updated_at' => now(),
        ]);

        return new JsonResponse(['ok' => true]);
    }

    /** Sends an existing backup to Drive (or tries a failed one again). */
    public function upload(Request $request, string $server): JsonResponse
    {
        [$model, $perms] = $this->resolve($request, $server);
        abort_unless($this->can($perms, 'backup.create') || $this->can($perms, 'backup.download'), 403, 'You are not allowed to do this.');
        abort_if($this->connection($model) === null, 409, 'Google Drive is not connected.');

        $uuid = (string) $request->validate(['backup' => ['required', 'string', 'size:36']])['backup'];
        $backup = Backup::query()->where('server_id', $model->id)->where('uuid', $uuid)->first();
        abort_if($backup === null, 404, 'Backup not found.');
        abort_unless($backup->is_successful && $backup->completed_at !== null, 422, 'This backup is not finished.');
        abort_unless(($backup->disk ?? 'wings') === 'wings', 422, 'S3 backups are stored off the node already and can not be copied.');

        GdriveAuto::queue((int) $model->id, $uuid, (string) $backup->name, (int) $backup->bytes);

        return new JsonResponse(['ok' => true]);
    }

    /** Deletes a copy from Drive (the backup on the panel stays). */
    public function remove(Request $request, string $server): JsonResponse
    {
        [$model, $perms] = $this->resolve($request, $server);
        abort_unless($this->can($perms, 'backup.delete'), 403, 'You are not allowed to delete backups.');
        $c = $this->connection($model);
        abort_if($c === null, 409, 'Google Drive is not connected.');

        $uuid = (string) $request->validate(['backup' => ['required', 'string', 'size:36']])['backup'];
        $file = DB::table('nexora_gdrive_files')->where('server_id', $model->id)->where('backup_uuid', $uuid)->first();
        abort_if($file === null, 404, 'This backup is not in Google Drive.');
        abort_if($file->status === 'uploading', 409, 'The upload is still running.');

        try {
            if ($file->drive_file_id) {
                $this->drive->deleteFile($c, (string) $file->drive_file_id);
            }
        } catch (Throwable $e) {
            abort(422, mb_substr($e->getMessage(), 0, 240));
        }
        DB::table('nexora_gdrive_files')->where('id', $file->id)->delete();

        return new JsonResponse(['ok' => true]);
    }

    // ------------------------------------------------------------------ helpers

    private function prune(Server $server, int $keep): void
    {
        $c = $this->connection($server);
        $old = DB::table('nexora_gdrive_files')->where('server_id', $server->id)->where('status', 'done')
            ->orderByDesc('created_at')->orderByDesc('id')->get()->slice($keep);
        foreach ($old as $file) {
            if ($file->drive_file_id && $c !== null) {
                $this->drive->deleteFile($c, (string) $file->drive_file_id);
            }
            DB::table('nexora_gdrive_files')->where('id', $file->id)->delete();
        }
    }

    private function connection(Server $server): ?object
    {
        return DB::table('nexora_gdrive_connections')->where('server_id', $server->id)->first();
    }

    private function maxKeep(): int
    {
        return max(1, min(100, (int) $this->settings->get('gdrive_max_keep', '30')));
    }

    private function minInterval(): int
    {
        return max(60, (int) $this->settings->get('gdrive_min_interval', '60'));
    }

    /** @param list<string> $perms */
    private function can(array $perms, string $permission): bool
    {
        return in_array('*', $perms, true) || in_array($permission, $perms, true);
    }

    /**
     * @return array{0: Server, 1: list<string>, 2: bool} the server, the user's permissions on it and
     *                                                    whether the user may connect / change Google Drive
     */
    private function resolve(Request $request, string $identifier): array
    {
        abort_unless($this->drive->ready(), 404, 'Google Drive backups are not enabled on this panel.');

        /** @var User $user */
        $user = $request->user();
        /** @var Server|null $server */
        $server = Server::query()->where('uuidShort', $identifier)->orWhere('uuid', $identifier)->first();
        abort_if($server === null, 404, 'Server not found.');

        $owner = (int) $server->owner_id === (int) $user->id;
        if ($user->root_admin || $owner) {
            return [$server, ['*'], true];
        }
        $perms = DashboardController::permissionsFor((int) $user->id, (int) $server->id);
        abort_if($perms === null, 404, 'Server not found.');
        abort_unless($this->can($perms, 'backup.read') || $this->can($perms, 'backup.create') || $this->can($perms, 'backup.download'), 403, 'You are not allowed to see backups.');

        $manage = $this->settings->bool('gdrive_subusers') && $this->can($perms, 'backup.create') && $this->can($perms, 'backup.delete');

        return [$server, $perms, $manage];
    }

    private function back(string $server, string $result, ?string $message = null): RedirectResponse
    {
        $query = ['drive' => $result];
        if ($message !== null) {
            $query['msg'] = $message;
        }

        return new RedirectResponse('/server/' . rawurlencode($server) . '/backups?' . http_build_query($query));
    }
}
