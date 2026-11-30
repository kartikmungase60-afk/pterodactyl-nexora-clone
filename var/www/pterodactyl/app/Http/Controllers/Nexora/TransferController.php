<?php
/* nxw:NXW-DF8D8908298B */

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:bcd8f8b704
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Jobs\Nexora\TransferFromSftp;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;
use Pterodactyl\Nexora\NexoraSettings;
use Pterodactyl\Nexora\SftpTransfer;
use RuntimeException;
use Throwable;

/**
 * Server Transfer addon (Theme Editor -> Addons): users copy files from another hosting into their
 * server over SFTP. The login details are only used for the transfer: they are checked here, sent
 * encrypted to the queue worker and never written to the database.
 *
 *   GET  /nexora/api/servers/{server}/transfer                 settings and the latest transfers
 *   POST /nexora/api/servers/{server}/transfer/browse          log in and list a folder of the other host
 *   POST /nexora/api/servers/{server}/transfer/start           start a transfer
 *   POST /nexora/api/servers/{server}/transfer/{id}/cancel     stop a running transfer
 */
class TransferController extends Controller
{
    public function __construct(private NexoraSettings $settings) {}

    public function index(Request $request, string $server): JsonResponse
    {
        [$model, $can] = $this->resolve($request, $server);
        $this->expireStale((int) $model->id);

        $rows = DB::table('nexora_transfers')->where('server_id', $model->id)->orderByDesc('id')->limit(8)->get();

        return new JsonResponse([
            'can' => $can,
            'ready' => SftpTransfer::available() && Schema::hasTable('nexora_transfers'),
            'limits' => [
                'max_gb' => max(0, (int) $this->settings->get('transfer_max_gb', '10')),
                'max_files' => max(100, (int) $this->settings->get('transfer_max_files', '20000')),
                'ports' => $this->settings->transferPorts(),
            ],
            'transfers' => $rows->map(fn (object $r): array => $this->describe($r))->all(),
        ]);
    }

    /** Logs in to the other host and lists a folder, so the user can pick what to copy. */
    public function browse(Request $request, string $server): JsonResponse
    {
        [, $can] = $this->resolve($request, $server);
        abort_unless($can['transfer'], 403, 'You are not allowed to transfer files to this server.');

        $credentials = $this->credentials($request);
        $sftp = null;
        try {
            $sftp = SftpTransfer::connect($credentials, $this->settings->bool('transfer_private'));
            $listing = SftpTransfer::browse($sftp, (string) $request->input('path', ''));

            return new JsonResponse($listing + ['fingerprint' => SftpTransfer::fingerprint($sftp)]);
        } catch (RuntimeException $e) {
            abort(422, $e->getMessage());
        } catch (Throwable $e) {
            report($e);
            abort(422, 'The other host answered in a way the panel could not understand.');
        } finally {
            try {
                $sftp?->disconnect();
            } catch (Throwable) {
            }
        }
    }

    /** Checks the login and the folder, then hands the transfer to the queue. */
    public function start(Request $request, string $server): JsonResponse
    {
        [$model, $can] = $this->resolve($request, $server);
        abort_unless($can['transfer'], 403, 'You are not allowed to transfer files to this server.');
        abort_unless(SftpTransfer::available() && Schema::hasTable('nexora_transfers'), 503, 'Server Transfer is not installed completely on this panel yet. Ask the host owner to run the theme update again.');
        $this->expireStale((int) $model->id);

        $parallel = max(1, min(3, (int) $this->settings->get('transfer_parallel', '1')));
        $running = DB::table('nexora_transfers')->where('server_id', $model->id)->whereIn('status', ['queued', 'running'])->count();
        abort_if($running >= $parallel, 409, $parallel === 1 ? 'A transfer is already running for this server. Wait for it to finish or cancel it.' : 'This server already runs the most transfers allowed at once.');

        $credentials = $this->credentials($request);
        $remote = trim((string) $request->input('remote_path', '/'));
        $remote = $remote === '' ? '/' : mb_substr($remote, 0, 1000);
        $dest = $this->destination((string) $request->input('dest_path', '/'));

        // Fail now, not minutes later in the background: wrong password, missing folder, too much data.
        $sftp = null;
        try {
            $sftp = SftpTransfer::connect($credentials, $this->settings->bool('transfer_private'));
            $maxBytes = max(0, (int) $this->settings->get('transfer_max_gb', '10')) * 1073741824;
            $maxFiles = max(100, (int) $this->settings->get('transfer_max_files', '20000'));
            $scan = SftpTransfer::scan($sftp, $remote, $maxFiles, $maxBytes);
            if ($scan['files'] === [] && $scan['dirs'] === []) {
                throw new RuntimeException('That folder is empty, there is nothing to copy.');
            }
        } catch (RuntimeException $e) {
            abort(422, $e->getMessage());
        } catch (Throwable $e) {
            report($e);
            abort(422, 'The other host answered in a way the panel could not understand.');
        } finally {
            try {
                $sftp?->disconnect();
            } catch (Throwable) {
            }
        }

        $id = DB::table('nexora_transfers')->insertGetId([
            'server_id' => $model->id,
            'user_id' => $request->user()->id,
            'host' => mb_substr((string) $credentials['host'], 0, 253),
            'port' => $credentials['port'],
            'username' => mb_substr((string) $credentials['username'], 0, 128),
            'remote_path' => $remote,
            'dest_path' => $dest,
            'status' => 'queued',
            'files_total' => count($scan['files']),
            'bytes_total' => $scan['bytes'],
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        TransferFromSftp::dispatch($id, Crypt::encryptString((string) json_encode($credentials)));

        return new JsonResponse($this->describe((object) DB::table('nexora_transfers')->where('id', $id)->first()));
    }

    public function cancel(Request $request, string $server, int $transfer): JsonResponse
    {
        [$model, $can] = $this->resolve($request, $server);
        abort_unless($can['transfer'], 403, 'You are not allowed to change transfers of this server.');

        $row = DB::table('nexora_transfers')->where('id', $transfer)->where('server_id', $model->id)->first();
        abort_if($row === null, 404, 'Transfer not found.');
        if (in_array($row->status, ['queued', 'running'], true)) {
            DB::table('nexora_transfers')->where('id', $transfer)->update(['status' => 'cancelled', 'current' => null, 'finished_at' => now(), 'updated_at' => now()]);
        }

        return new JsonResponse(['ok' => true]);
    }

    // ------------------------------------------------------------------ helpers

    /**
     * @return array{0: Server, 1: array{transfer: bool}}
     */
    private function resolve(Request $request, string $identifier): array
    {
        /** @var User $user */
        $user = $request->user();
        /** @var Server|null $server */
        $server = Server::query()->where('uuidShort', $identifier)->orWhere('uuid', $identifier)->first();
        abort_if($server === null, 404, 'Server not found.');
        // 1.79.0: access first. Before, the "addon not enabled" / "server is suspended" answers came before the access
        // check, so anyone signed in could find out which servers exist and their state from the error message.
        abort_unless($user->root_admin || (int) $server->owner_id === (int) $user->id || DashboardController::permissionsFor((int) $user->id, (int) $server->id) !== null, 404, 'Server not found.');
        abort_unless($this->settings->transferFor((int) $server->egg_id), 404, 'Server Transfer is not enabled for this server.');
        $status = \Pterodactyl\Nexora\ServerStatus::of($server);
        abort_if(in_array($status, ['suspended', 'installing', 'install_failed', 'restoring_backup'], true), 409, 'The server is busy or suspended.');

        if ($user->root_admin || (int) $server->owner_id === (int) $user->id) {
            return [$server, ['transfer' => true]];
        }
        $permissions = DashboardController::permissionsFor((int) $user->id, (int) $server->id);
        abort_if($permissions === null, 404, 'Server not found.');
        $has = fn (string $p): bool => in_array('*', $permissions, true) || in_array($p, $permissions, true);

        return [$server, ['transfer' => $this->settings->bool('transfer_subusers') && $has('file.create') && $has('file.update')]];
    }

    /**
     * Login details from the request, checked. Returned as one array: host, port, username, auth, password,
     * key, passphrase.
     *
     * @return array<string, mixed>
     */
    private function credentials(Request $request): array
    {
        $data = $request->validate([
            'host' => ['required', 'string', 'max:253', 'regex:/^[A-Za-z0-9.:_\[\]-]+$/'],
            'port' => ['nullable', 'integer', 'min:1', 'max:65535'],
            'username' => ['required', 'string', 'max:128', 'regex:/^[^\x00-\x1F\x7F]+$/'],
            'auth' => ['nullable', 'in:password,key'],
            'password' => ['nullable', 'string', 'max:500'],
            'key' => ['nullable', 'string', 'max:20000'],
            'passphrase' => ['nullable', 'string', 'max:500'],
        ]);

        $port = (int) ($data['port'] ?? 22);
        $allowed = $this->settings->transferPorts();
        abort_if($allowed !== [] && ! in_array($port, $allowed, true), 422, 'This port is not allowed. Allowed: ' . implode(', ', $allowed) . '.');

        $auth = ($data['auth'] ?? 'password') === 'key' ? 'key' : 'password';
        abort_if($auth === 'password' && ($data['password'] ?? '') === '', 422, 'Enter the password of the other hosting.');
        abort_if($auth === 'key' && trim((string) ($data['key'] ?? '')) === '', 422, 'Paste the private key.');

        return [
            'host' => (string) $data['host'],
            'port' => $port,
            'username' => (string) $data['username'],
            'auth' => $auth,
            'password' => (string) ($data['password'] ?? ''),
            'key' => (string) ($data['key'] ?? ''),
            'passphrase' => (string) ($data['passphrase'] ?? ''),
        ];
    }

    /** The folder on this server the files are copied into: always absolute, no "..". */
    private function destination(string $path): string
    {
        $parts = [];
        foreach (explode('/', str_replace('\\', '/', $path)) as $segment) {
            if ($segment !== '' && $segment !== '.' && $segment !== '..') {
                $parts[] = SftpTransfer::safeSegment($segment);
            }
        }

        return '/' . implode('/', $parts);
    }

    /** A transfer whose worker died (no progress for 20 minutes) is shown as failed instead of running forever. */
    private function expireStale(int $serverId): void
    {
        try {
            DB::table('nexora_transfers')
                ->where('server_id', $serverId)
                ->whereIn('status', ['queued', 'running'])
                ->where('updated_at', '<', now()->subMinutes(20))
                ->update([
                    'status' => 'failed',
                    'current' => null,
                    'error' => 'The transfer stopped without finishing. Check that the panel queue worker (pteroq) is running, then start it again.',
                    'finished_at' => now(),
                ]);
        } catch (Throwable) {
        }
    }

    /** @return array<string, mixed> */
    private function describe(object $r): array
    {
        $iso = static fn (mixed $v): ?string => $v === null || $v === '' ? null : date('c', (int) strtotime((string) $v));

        return [
            'id' => (int) $r->id,
            'status' => (string) $r->status,
            'host' => (string) $r->host,
            'port' => (int) $r->port,
            'username' => (string) $r->username,
            'remote_path' => (string) $r->remote_path,
            'dest_path' => (string) $r->dest_path,
            'files_done' => (int) $r->files_done,
            'files_total' => (int) $r->files_total,
            'files_failed' => (int) $r->files_failed,
            'bytes_done' => (int) $r->bytes_done,
            'bytes_total' => (int) $r->bytes_total,
            'current' => $r->current,
            'error' => $r->error,
            'created_at' => $iso($r->created_at),
            'finished_at' => $iso($r->finished_at),
        ];
    }
}
