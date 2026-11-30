<?php
/* nxw:NXW-DF8D8908298B */

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:2d51a0bda2
 */

declare(strict_types=1);

namespace Pterodactyl\Jobs\Nexora;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Pterodactyl\Models\Server;
use Pterodactyl\Nexora\NexoraSettings;
use Pterodactyl\Nexora\SftpTransfer;
use Pterodactyl\Nexora\WingsFiles;
use RuntimeException;
use Throwable;

/**
 * Server Transfer addon: copies the files of a folder on another host (SFTP) into a server, one
 * file at a time (download to a temporary file on the panel, send to the node, delete the temporary
 * file). The login details travel encrypted inside the job and are never written to the database.
 */
class TransferFromSftp implements ShouldQueue
{
    use Dispatchable;
    use InteractsWithQueue;
    use Queueable;

    /** Big transfers take a long time. */
    public int $timeout = 21600;

    public int $tries = 1;

    private int $lastWrite = 0;

    private int $lastCancelCheck = 0;

    /** @param  string  $secret  the login details, encrypted */
    public function __construct(public int $transferId, public string $secret) {}

    public function handle(NexoraSettings $settings): void
    {
        $row = DB::table('nexora_transfers')->where('id', $this->transferId)->first();
        if ($row === null || $row->status !== 'queued') {
            return;
        }

        $tmp = storage_path('app/nexora-transfer/' . $this->transferId);
        $sftp = null;

        try {
            $server = Server::query()->find($row->server_id);
            if ($server === null) {
                throw new RuntimeException('The server no longer exists.');
            }
            $credentials = json_decode(Crypt::decryptString($this->secret), true);
            if (! is_array($credentials)) {
                throw new RuntimeException('The login details could not be read. Start the transfer again.');
            }

            $this->mark(['status' => 'running', 'current' => 'Connecting...']);
            $sftp = SftpTransfer::connect($credentials, $settings->bool('transfer_private'));

            $maxBytes = max(0, (int) $settings->get('transfer_max_gb', '10')) * 1073741824;
            $maxFiles = max(100, (int) $settings->get('transfer_max_files', '20000'));
            $this->mark(['current' => 'Reading the folder list...']);
            $scan = SftpTransfer::scan($sftp, (string) $row->remote_path, $maxFiles, $maxBytes, function (int $files, int $bytes): void {
                $this->mark(['files_total' => $files, 'bytes_total' => $bytes], true);
            });
            $this->mark(['files_total' => count($scan['files']), 'bytes_total' => $scan['bytes'], 'current' => null]);
            if ($scan['files'] === [] && $scan['dirs'] === []) {
                throw new RuntimeException('The folder is empty, there is nothing to copy.');
            }

            if (! is_dir($tmp) && ! @mkdir($tmp, 0700, true) && ! is_dir($tmp)) {
                throw new RuntimeException('The panel can not write to its temporary folder (storage/app).');
            }

            $wings = new WingsFiles($server);
            $dest = (string) $row->dest_path;
            $base = rtrim((string) $scan['base'], '/');

            // Folders first, so empty folders are copied too (files create their own folders).
            foreach ($scan['dirs'] as $dir) {
                try {
                    $local = SftpTransfer::localPath($dest, $dir);
                    $wings->mkdir(dirname($local), basename($local));
                } catch (Throwable) {
                    // The folder may exist already, or is created together with its first file.
                }
            }

            $doneBytes = 0;
            $doneFiles = 0;
            $failed = 0;
            $firstError = null;

            foreach ($scan['files'] as $file) {
                $this->assertNotCancelled();
                $remote = $base . '/' . $file['path'];
                $local = SftpTransfer::localPath($dest, $file['path']);
                // A big file always shows its name; many small files are written at most once a second.
                $this->mark(['current' => $file['path']], (int) $file['size'] < 1048576);

                try {
                    $temp = $tmp . '/' . bin2hex(random_bytes(6));
                    $size = (int) $file['size'];
                    $ok = $sftp->get($remote, $temp, 0, -1, function (int $sent) use ($doneBytes, $size): void {
                        // Download is the first half of a file, sending it to the node the second.
                        $this->mark(['bytes_done' => $doneBytes + (int) ($sent * 0.5)], true);
                        $this->assertNotCancelled();
                    });
                    if ($ok === false) {
                        throw new RuntimeException('Could not read ' . $file['path'] . ' on the other host.');
                    }

                    $stream = fopen($temp, 'rb');
                    if ($stream === false) {
                        throw new RuntimeException('Could not open the temporary copy of ' . $file['path'] . '.');
                    }
                    try {
                        $wings->writeStream($local, $stream);
                    } finally {
                        fclose($stream);
                    }
                    $doneFiles++;
                } catch (TransferCancelled $e) {
                    throw $e;
                } catch (Throwable $e) {
                    $failed++;
                    $firstError ??= $file['path'] . ': ' . mb_substr($e->getMessage(), 0, 200);
                    if ($failed >= 25) {
                        throw new RuntimeException('Too many files failed. First error: ' . $firstError);
                    }
                } finally {
                    if (isset($temp) && is_file($temp)) {
                        @unlink($temp);
                    }
                }

                $doneBytes += (int) $file['size'];
                $this->mark(['files_done' => $doneFiles, 'files_failed' => $failed, 'bytes_done' => $doneBytes], (int) $file['size'] < 1048576);
            }

            $skipped = (int) $scan['skipped'];
            $notes = [];
            if ($failed > 0) {
                $notes[] = $failed . ' file(s) could not be copied. First error: ' . $firstError;
            }
            if ($skipped > 0) {
                $notes[] = $skipped . ' link(s) or special item(s) were skipped.';
            }
            $this->mark([
                'status' => $failed > 0 ? ($doneFiles > 0 ? 'partial' : 'failed') : 'done',
                'files_done' => $doneFiles,
                'files_failed' => $failed,
                'bytes_done' => $doneBytes,
                'current' => null,
                'error' => $notes === [] ? null : implode(' ', $notes),
                'finished_at' => now(),
            ]);
        } catch (TransferCancelled) {
            $this->mark(['status' => 'cancelled', 'current' => null, 'finished_at' => now()]);
        } catch (Throwable $e) {
            $text = $e instanceof RuntimeException ? $e->getMessage() : class_basename($e) . ': ' . $e->getMessage();
            $this->mark(['status' => 'failed', 'current' => null, 'error' => mb_substr($text, 0, 500), 'finished_at' => now()]);
            if (! $e instanceof RuntimeException) {
                report($e);
            }
        } finally {
            try {
                if ($sftp !== null) {
                    $sftp->disconnect();
                }
            } catch (Throwable) {
            }
            $this->cleanup($tmp);
        }
    }

    public function failed(Throwable $e): void
    {
        // The queue can report a long job as failed (retry_after of the queue connection) while the worker is still
        // busy with it. A transfer that made progress a moment ago is left alone.
        $row = DB::table('nexora_transfers')->where('id', $this->transferId)->first();
        if ($row === null || ! in_array($row->status, ['queued', 'running'], true)) {
            return;
        }
        if ($row->status === 'running' && $row->updated_at !== null && strtotime((string) $row->updated_at) > time() - 180) {
            return;
        }
        $this->mark(['status' => 'failed', 'current' => null, 'error' => mb_substr($e->getMessage(), 0, 500), 'finished_at' => now()]);
        $this->cleanup(storage_path('app/nexora-transfer/' . $this->transferId));
    }

    /**
     * Saves progress. With $throttle the database is written at most once a second (the download
     * reports progress many times a second).
     *
     * @param  array<string, mixed>  $values
     */
    private function mark(array $values, bool $throttle = false): void
    {
        if ($throttle) {
            $now = time();
            if ($now === $this->lastWrite) {
                return;
            }
            $this->lastWrite = $now;
        }
        try {
            DB::table('nexora_transfers')->where('id', $this->transferId)->update($values + ['updated_at' => now()]);
        } catch (Throwable) {
            // Progress is only for display; the transfer goes on.
        }
    }

    private function assertNotCancelled(): void
    {
        $now = time();
        if ($now === $this->lastCancelCheck) {
            return;
        }
        $this->lastCancelCheck = $now;
        if (DB::table('nexora_transfers')->where('id', $this->transferId)->value('status') === 'cancelled') {
            throw new TransferCancelled();
        }
    }

    private function cleanup(string $dir): void
    {
        try {
            if (is_dir($dir)) {
                foreach (glob($dir . '/*') ?: [] as $file) {
                    @unlink($file);
                }
                @rmdir($dir);
            }
        } catch (Throwable) {
        }
    }
}
