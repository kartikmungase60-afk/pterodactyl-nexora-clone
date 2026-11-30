<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:43c14f3832
 */

declare(strict_types=1);

namespace Pterodactyl\Jobs\Nexora;

use Carbon\CarbonImmutable;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Pterodactyl\Nexora\GoogleDrive;
use Pterodactyl\Models\Backup;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;
use RuntimeException;
use Throwable;

/**
 * Copies one finished backup from the node to the server's Google Drive folder, then applies
 * the "keep the newest N" rule and (optionally) removes the local copy.
 */
class UploadBackupToDrive implements ShouldQueue
{
    use Dispatchable;
    use InteractsWithQueue;
    use Queueable;

    /** Big backups take a while. */
    public int $timeout = 14400;

    public int $tries = 1;

    public function __construct(public int $serverId, public string $backupUuid) {}

    public function handle(GoogleDrive $drive): void
    {
        $row = DB::table('nexora_gdrive_files')->where('backup_uuid', $this->backupUuid)->first();
        if ($row === null || in_array($row->status, ['uploading', 'done'], true)) {
            return;
        }
        $connection = DB::table('nexora_gdrive_connections')->where('server_id', $this->serverId)->first();
        if ($connection === null) {
            $this->mark('failed', 'Google Drive is not connected any more.');

            return;
        }

        try {
            $backup = Backup::query()->where('uuid', $this->backupUuid)->where('server_id', $this->serverId)->first();
            $server = Server::query()->find($this->serverId);
            if ($backup === null || $server === null) {
                throw new RuntimeException('The backup no longer exists.');
            }
            if (! $backup->is_successful || $backup->completed_at === null) {
                throw new RuntimeException('The backup did not finish successfully.');
            }
            if (($backup->disk ?? 'wings') !== 'wings') {
                throw new RuntimeException('This backup is stored on S3, not on the node, so it can not be copied.');
            }

            $this->mark('uploading', null, 0);
            $folder = $drive->ensureFolder($connection);
            if ($folder !== (string) ($connection->folder_id ?? '')) {
                DB::table('nexora_gdrive_connections')->where('server_id', $this->serverId)->update(['folder_id' => $folder]);
                $connection->folder_id = $folder;
            }

            $response = $this->fetchFromNode($server, $backup, (int) $connection->user_id);
            $psr = $response->toPsrResponse();
            $size = (int) ($psr->getHeaderLine('Content-Length') ?: $backup->bytes);

            $name = $this->fileName($backup);
            $last = -1;
            $fileId = $drive->upload($connection, $folder, $name, $psr->getBody(), $size, function (int $percent) use (&$last): void {
                if ($percent !== $last) {
                    $last = $percent;
                    $this->mark('uploading', null, $percent);
                }
            });

            DB::table('nexora_gdrive_files')->where('backup_uuid', $this->backupUuid)->update([
                'status' => 'done', 'progress' => 100, 'error' => null, 'drive_file_id' => $fileId, 'bytes' => $size, 'name' => $name, 'updated_at' => now(),
            ]);
            DB::table('nexora_gdrive_connections')->where('server_id', $this->serverId)->update(['last_error' => null]);
        } catch (Throwable $e) {
            $this->recordFailure($e);

            return;
        }

        // Housekeeping must never turn a good upload into a failure.
        try {
            $this->prune($drive, $connection);
            $this->dropLocal($connection, $backup ?? null);
        } catch (Throwable) {
        }
    }

    public function failed(Throwable $e): void
    {
        $this->mark('failed', $e->getMessage());
    }

    private function recordFailure(Throwable $e): void
    {
        // Unexpected errors (not our own readable messages) get their type in front, so they can be diagnosed.
        $text = $e instanceof RuntimeException ? $e->getMessage() : class_basename($e) . ': ' . $e->getMessage();
        $message = mb_substr($text, 0, 400);
        $this->mark('failed', $message);
        report($e);
        DB::table('nexora_gdrive_connections')->where('server_id', $this->serverId)->update(['last_error' => $message]);
    }

    private function mark(string $status, ?string $error = null, ?int $progress = null): void
    {
        $update = ['status' => $status, 'error' => $error, 'updated_at' => now()];
        if ($progress !== null) {
            $update['progress'] = $progress;
        }
        DB::table('nexora_gdrive_files')->where('backup_uuid', $this->backupUuid)->update($update);
    }

    /** "2026-10-10 03-00 Before update.tar.gz" - sortable, and the server's short id so files are easy to tell apart. */
    private function fileName(Backup $backup): string
    {
        $when = ($backup->created_at ?? now())->format('Y-m-d H-i');
        $clean = trim((string) preg_replace('/[\/\\\\:*?"<>|]+/', '-', (string) $backup->name));

        return mb_substr($when . ' ' . ($clean !== '' ? $clean : 'backup'), 0, 150) . '.tar.gz';
    }

    /** Keeps only the newest "keep" copies in Drive. */
    private function prune(GoogleDrive $drive, object $connection): void
    {
        $keep = max(1, (int) $connection->keep);
        $old = DB::table('nexora_gdrive_files')->where('server_id', $this->serverId)->where('status', 'done')
            ->orderByDesc('created_at')->orderByDesc('id')->get()->slice($keep);

        foreach ($old as $file) {
            try {
                if ($file->drive_file_id) {
                    $drive->deleteFile($connection, (string) $file->drive_file_id);
                }
                DB::table('nexora_gdrive_files')->where('id', $file->id)->delete();
            } catch (Throwable) {
                // Tried again after the next upload.
            }
        }
    }

    /** Frees a backup slot on the panel once the copy is safe in Drive. */
    private function dropLocal(object $connection, ?Backup $backup): void
    {
        if (! (bool) $connection->delete_local || $backup === null || $backup->is_locked) {
            return;
        }
        \Pterodactyl\Nexora\BackupMaker::delete($backup);
    }

    /**
     * Opens the backup download on the node. A fresh signed link is made for every attempt, because
     * Wings accepts each link only once (a reused or half-used link answers 404/409), and a backup
     * that was only just finished may need a moment before the file is readable.
     */
    private function fetchFromNode(Server $server, Backup $backup, int $userId): \Illuminate\Http\Client\Response
    {
        $waits = [0, 3, 8];
        $last = null;

        foreach ($waits as $attempt => $wait) {
            if ($wait > 0) {
                sleep($wait);
            }
            try {
                $response = Http::withOptions(['stream' => true, 'verify' => app()->environment('production')])
                    ->timeout(14400)->connectTimeout(20)
                    ->get($this->downloadUrl($server, $backup, $userId));
            } catch (\Illuminate\Http\Client\ConnectionException $e) {
                $last = new RuntimeException('Could not reach the node (' . mb_substr($e->getMessage(), 0, 160) . '). Check that Wings is running and the panel can open its address.');

                continue;
            }

            if ($response->successful()) {
                return $response;
            }
            $status = $response->status();
            $detail = $this->nodeError($response);
            $last = new RuntimeException($this->explain($status, $detail, $server));

            // Only "not found / already used / node busy" can fix itself; anything else will not.
            if (! in_array($status, [404, 409, 425, 429, 500, 502, 503, 504], true)) {
                break;
            }
        }

        throw $last ?? new RuntimeException('The node did not answer.');
    }

    private function nodeError(\Illuminate\Http\Client\Response $response): string
    {
        try {
            $body = (string) $response->toPsrResponse()->getBody()->read(2048);
            $json = json_decode($body, true);

            return trim((string) (is_array($json) ? ($json['error'] ?? $json['message'] ?? '') : ''));
        } catch (Throwable) {
            return '';
        }
    }

    private function explain(int $status, string $detail, Server $server): string
    {
        $node = (string) ($server->node->name ?? 'the node');
        $suffix = $detail !== '' ? ' - ' . mb_substr($detail, 0, 160) : '';

        return match (true) {
            $status === 404 && stripos($detail, 'backup') !== false => 'The backup file is not on ' . $node . ' any more (it was deleted or moved). Create a new backup and upload that one.' . $suffix,
            $status === 404 => 'Node ' . $node . ' answered 404: it does not know this server or the download address is wrong (is Wings up to date and the node address correct?).' . $suffix,
            $status === 401 || $status === 403 => 'Node ' . $node . ' rejected the download link (HTTP ' . $status . '). The node token or the panel/node clocks may be out of sync.' . $suffix,
            default => 'The node refused to send the backup (HTTP ' . $status . ').' . $suffix,
        };
    }

    /** The Wings download link, signed like the panel's own "Download" button does. */
    private function downloadUrl(Server $server, Backup $backup, int $userId): string
    {
        $node = $server->node;
        if ($node === null) {
            throw new RuntimeException('The server has no node.');
        }
        $user = User::query()->find($userId) ?? $server->user;

        // Pterodactyl 2.0 develop: the panel's own generator makes exactly the link its "Download"
        // button uses (right scope, and S3 backups too). Older panels do not have it: signed below.
        $generator = '\\Pterodactyl\\Contracts\\Backups\\GeneratesBackupDownloadLinks';
        if ($user !== null && interface_exists($generator) && app()->bound($generator)) {
            try {
                return (string) app($generator)->generate($backup, $user);
            } catch (Throwable) {
                // Fall back to signing the link here.
            }
        }
        $base = rtrim((string) (method_exists($node, 'getConnectionAddress')
            ? $node->getConnectionAddress()
            : sprintf('%s://%s:%s', $node->scheme ?? 'https', $node->fqdn, $node->daemonListen ?? $node->daemon_listen ?? 8080)), '/');
        $claims = ['backup_uuid' => $backup->uuid, 'server_uuid' => $server->uuid];

        $service = '\Pterodactyl\Services\Nodes\NodeJWTService';
        if (class_exists($service)) {
            try {
                $jwt = app($service)->setExpiresAt(CarbonImmutable::now()->addMinutes(30));
                // Newer panels refuse to sign a token without a scope.
                $scopeEnum = '\\Pterodactyl\\Enum\\JwtScope';
                if (method_exists($jwt, 'setScopes') && enum_exists($scopeEnum)) {
                    $jwt = $jwt->setScopes($scopeEnum::from('backup-download'));
                }
                if ($user !== null && method_exists($jwt, 'setUser')) {
                    $jwt = $jwt->setUser($user);
                }
                $token = $jwt->setClaims($claims)->handle($node, ($user->id ?? 0) . $server->uuid);

                return $base . '/download/backup?token=' . $token->toString();
            } catch (Throwable) {
                // Fall back to signing the token here.
            }
        }

        $key = method_exists($node, 'getDecryptedKey') ? $node->getDecryptedKey() : decrypt($node->daemon_token);
        $now = time();
        $b64 = static fn (string $d): string => rtrim(strtr(base64_encode($d), '+/', '-_'), '=');
        $head = $b64((string) json_encode(['typ' => 'JWT', 'alg' => 'HS256']));
        $body = $b64((string) json_encode($claims + [
            'iss' => config('app.url'),
            'aud' => [$base],
            'jti' => md5(($user->id ?? 0) . $server->uuid),
            'iat' => $now,
            'nbf' => $now - 300,
            'exp' => $now + 1800,
            'user_uuid' => $user->uuid ?? '',
            'scope' => 'backup-download',
            'unique_id' => Str::random(16),
        ]));

        return $base . '/download/backup?token=' . "{$head}.{$body}." . $b64(hash_hmac('sha256', "{$head}.{$body}", (string) $key, true));
    }
}
