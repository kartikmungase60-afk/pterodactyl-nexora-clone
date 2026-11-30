<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:fe8127e7a7
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;
use Psr\Http\Message\StreamInterface;
use RuntimeException;
use Throwable;

/**
 * Small hand-written Google Drive client (OAuth2 + Drive v3 REST), so the theme needs no
 * extra composer packages. Uses the narrow "drive.file" scope: the panel can only see the
 * files and folders it created itself, never the rest of the user's Drive.
 */
final class GoogleDrive
{
    public const string AUTHORIZE = 'https://accounts.google.com/o/oauth2/v2/auth';
    public const string TOKEN = 'https://oauth2.googleapis.com/token';
    public const string REVOKE = 'https://oauth2.googleapis.com/revoke';
    public const string PROFILE = 'https://openidconnect.googleapis.com/v1/userinfo';
    public const string API = 'https://www.googleapis.com/drive/v3';
    public const string UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
    public const string SCOPE = 'openid email profile https://www.googleapis.com/auth/drive.file';

    /** Resumable upload chunk: must be a multiple of 256 KiB. */
    private const int CHUNK = 16 * 1024 * 1024;

    public function __construct(private NexoraSettings $settings) {}

    /** The admin turned the addon on and entered the Google credentials. */
    public function ready(): bool
    {
        return $this->settings->bool('gdrive_enabled')
            && $this->settings->get('gdrive_client_id') !== ''
            && $this->settings->get('gdrive_client_secret') !== '';
    }

    public static function redirectUri(): string
    {
        return url('/nexora/gdrive/callback');
    }

    public function authorizeUrl(string $state, ?string $loginHint = null): string
    {
        $query = [
            'client_id' => $this->settings->get('gdrive_client_id'),
            'redirect_uri' => self::redirectUri(),
            'response_type' => 'code',
            'scope' => self::SCOPE,
            'access_type' => 'offline',
            // "consent" makes Google send a refresh token every time.
            'prompt' => 'consent select_account',
            'include_granted_scopes' => 'true',
            'state' => $state,
        ];
        if ($loginHint !== null && $loginHint !== '') {
            $query['login_hint'] = $loginHint;
        }

        return self::AUTHORIZE . '?' . http_build_query($query);
    }

    /** @return array{access_token: string, refresh_token: string, scope: string} */
    public function exchange(string $code): array
    {
        try {
            $json = Http::asForm()->acceptJson()->timeout(20)->post(self::TOKEN, [
                'grant_type' => 'authorization_code',
                'code' => $code,
                'redirect_uri' => self::redirectUri(),
                'client_id' => $this->settings->get('gdrive_client_id'),
                'client_secret' => $this->settings->get('gdrive_client_secret'),
            ])->throw()->json();
        } catch (Throwable $e) {
            throw new RuntimeException('Google did not accept the sign in. Check the Client ID, Secret and Redirect URL in the Theme Editor.', 0, $e);
        }

        return [
            'access_token' => (string) ($json['access_token'] ?? ''),
            'refresh_token' => (string) ($json['refresh_token'] ?? ''),
            'scope' => (string) ($json['scope'] ?? ''),
        ];
    }

    /** @return array{email: string, name: string, picture: string} */
    public function profile(string $accessToken): array
    {
        try {
            $json = Http::withToken($accessToken)->acceptJson()->timeout(15)->get(self::PROFILE)->throw()->json();
        } catch (Throwable) {
            $json = [];
        }

        return [
            'email' => mb_substr((string) ($json['email'] ?? ''), 0, 191),
            'name' => mb_substr((string) ($json['name'] ?? ''), 0, 191),
            'picture' => mb_substr((string) ($json['picture'] ?? ''), 0, 500),
        ];
    }

    public static function encrypt(string $token): string
    {
        return Crypt::encryptString($token);
    }

    /** A valid access token for the connection (refreshed when needed, kept ~50 minutes). */
    public function accessToken(object $connection): string
    {
        $key = 'nexora:gdrive:token:' . $connection->server_id;
        $cached = Cache::get($key);
        if (is_string($cached) && $cached !== '') {
            return $cached;
        }

        try {
            $refresh = Crypt::decryptString((string) $connection->refresh_token);
        } catch (Throwable) {
            throw new RuntimeException('The saved Google connection is unreadable. Disconnect and connect Google Drive again.');
        }

        $response = Http::asForm()->acceptJson()->timeout(20)->post(self::TOKEN, [
            'grant_type' => 'refresh_token',
            'refresh_token' => $refresh,
            'client_id' => $this->settings->get('gdrive_client_id'),
            'client_secret' => $this->settings->get('gdrive_client_secret'),
        ]);

        if ($response->failed()) {
            if (($response->json('error') ?? '') === 'invalid_grant') {
                throw new RuntimeException('Google Drive access was removed or expired. Connect Google Drive again.');
            }
            throw new RuntimeException('Could not get access to Google Drive (' . $response->status() . ').');
        }

        $token = (string) $response->json('access_token');
        $ttl = max(60, min(3300, (int) $response->json('expires_in', 3600) - 120));
        Cache::put($key, $token, $ttl);

        return $token;
    }

    public function forget(object $connection): void
    {
        Cache::forget('nexora:gdrive:token:' . $connection->server_id);
    }

    public function revoke(object $connection): void
    {
        try {
            Http::asForm()->timeout(10)->post(self::REVOKE, ['token' => Crypt::decryptString((string) $connection->refresh_token)]);
        } catch (Throwable) {
            // Best effort: the connection is removed from the panel either way.
        }
        $this->forget($connection);
    }

    // ---------------------------------------------------------------- folders & files

    /** Id of the backup folder; created again when it was deleted from Drive. */
    public function ensureFolder(object $connection): string
    {
        $token = $this->accessToken($connection);
        $id = (string) ($connection->folder_id ?? '');

        if ($id !== '') {
            $response = Http::withToken($token)->acceptJson()->timeout(15)->get(self::API . '/files/' . rawurlencode($id), ['fields' => 'id,trashed']);
            if ($response->successful() && ! (bool) $response->json('trashed')) {
                return $id;
            }
        }

        $response = Http::withToken($token)->acceptJson()->timeout(20)->post(self::API . '/files?fields=id', [
            'name' => (string) ($connection->folder_name ?: 'Pterodactyl Backups'),
            'mimeType' => 'application/vnd.google-apps.folder',
        ]);
        $this->check($response, 'create the folder in Google Drive');

        return (string) $response->json('id');
    }

    public function renameFolder(object $connection, string $name): void
    {
        $id = (string) ($connection->folder_id ?? '');
        if ($id === '') {
            return;
        }
        Http::withToken($this->accessToken($connection))->acceptJson()->timeout(15)
            ->patch(self::API . '/files/' . rawurlencode($id) . '?fields=id', ['name' => $name]);
    }

    public function deleteFile(object $connection, string $fileId): void
    {
        $response = Http::withToken($this->accessToken($connection))->timeout(20)->delete(self::API . '/files/' . rawurlencode($fileId));
        if ($response->status() !== 404 && $response->failed()) {
            $this->check($response, 'delete the file from Google Drive');
        }
    }

    /** True when the file still exists in Drive and is not in the bin. */
    public function exists(object $connection, string $fileId): bool
    {
        $response = Http::withToken($this->accessToken($connection))->acceptJson()->timeout(15)
            ->get(self::API . '/files/' . rawurlencode($fileId), ['fields' => 'id,trashed']);

        return $response->successful() && ! (bool) $response->json('trashed');
    }

    // ---------------------------------------------------------------- upload

    /**
     * Streams $body into a new Drive file with a resumable upload, 16 MiB at a time, so the
     * memory use stays small whatever the size of the backup.
     *
     * @param  callable(int): void|null  $progress  percent 0-100
     * @return string the Drive file id
     */
    public function upload(object $connection, string $folderId, string $name, StreamInterface $body, int $size, ?callable $progress = null): string
    {
        if ($size <= 0) {
            throw new RuntimeException('The backup is empty or its size is unknown.');
        }

        $session = $this->startSession($connection, $folderId, $name, $size);
        $offset = 0;
        $buffer = '';

        while ($offset < $size) {
            $want = min(self::CHUNK, $size - $offset);
            while (strlen($buffer) < $want && ! $body->eof()) {
                $buffer .= $body->read(min(1024 * 1024, $want - strlen($buffer)));
            }
            if (strlen($buffer) < $want) {
                throw new RuntimeException('The download from the node ended early (' . ($offset + strlen($buffer)) . ' of ' . $size . ' bytes).');
            }

            $chunk = substr($buffer, 0, $want);
            $buffer = (string) substr($buffer, $want);
            $result = $this->sendChunk($connection, $session, $chunk, $offset, $size);
            $offset += $want;

            if ($result['done']) {
                if ($progress) {
                    $progress(100);
                }

                return $result['id'];
            }
            // Drive stored less than we sent: send the rest of this chunk again with the next one.
            if ($result['persisted'] < $offset) {
                $buffer = substr($chunk, $result['persisted'] - ($offset - $want)) . $buffer;
                $offset = $result['persisted'];
            }
            if ($progress) {
                $progress((int) min(99, floor($offset / $size * 100)));
            }
        }

        throw new RuntimeException('Google Drive did not confirm the upload.');
    }

    private function startSession(object $connection, string $folderId, string $name, int $size): string
    {
        $response = Http::withToken($this->accessToken($connection))
            ->withHeaders(['X-Upload-Content-Type' => 'application/octet-stream', 'X-Upload-Content-Length' => (string) $size])
            ->acceptJson()->timeout(30)
            ->post(self::UPLOAD . '?uploadType=resumable&fields=id', ['name' => $name, 'parents' => [$folderId]]);
        $this->check($response, 'start the upload to Google Drive');

        $url = $response->header('Location');
        if ($url === '' || ! str_starts_with($url, 'https://')) {
            throw new RuntimeException('Google Drive did not return an upload address.');
        }

        return $url;
    }

    /** @return array{done: bool, id: string, persisted: int} */
    private function sendChunk(object $connection, string $session, string $chunk, int $offset, int $size): array
    {
        $end = $offset + strlen($chunk) - 1;
        $last = null;

        for ($attempt = 1; $attempt <= 6; $attempt++) {
            try {
                $response = Http::withToken($this->accessToken($connection))
                    ->withHeaders(['Content-Range' => "bytes {$offset}-{$end}/{$size}"])
                    ->withBody($chunk, 'application/octet-stream')
                    ->timeout(300)->acceptJson()
                    ->put($session);

                if ($response->status() === 308) {
                    return ['done' => false, 'id' => '', 'persisted' => $this->persisted($response->header('Range'))];
                }
                if ($response->successful()) {
                    return ['done' => true, 'id' => (string) $response->json('id'), 'persisted' => $size];
                }
                if ($response->status() < 500 && $response->status() !== 429) {
                    $this->check($response, 'upload the backup to Google Drive');
                }
                $last = 'HTTP ' . $response->status();
            } catch (RuntimeException $e) {
                throw $e;
            } catch (Throwable $e) {
                $last = $e->getMessage();
            }

            sleep(min(30, 2 ** $attempt));
            // Ask Drive how much it already has: the chunk may have arrived even though the answer did not.
            try {
                $status = Http::withToken($this->accessToken($connection))
                    ->withHeaders(['Content-Range' => "bytes */{$size}"])
                    ->withBody('', 'application/octet-stream')->timeout(30)->put($session);
                if ($status->status() === 308) {
                    $have = $this->persisted($status->header('Range'));
                    if ($have > $end) {
                        return ['done' => false, 'id' => '', 'persisted' => $have];
                    }
                } elseif ($status->successful()) {
                    return ['done' => true, 'id' => (string) $status->json('id'), 'persisted' => $size];
                }
            } catch (Throwable) {
                // try the chunk again
            }
        }

        throw new RuntimeException('The upload to Google Drive failed after several tries (' . ($last ?? 'unknown error') . ').');
    }

    /** "bytes=0-1048575" -> 1048576 (bytes Drive holds); no header -> 0. */
    private function persisted(string $range): int
    {
        return preg_match('/-(\d+)$/', $range, $m) ? ((int) $m[1]) + 1 : 0;
    }

    private function check(\Illuminate\Http\Client\Response $response, string $action): void
    {
        if ($response->successful()) {
            return;
        }
        $reason = (string) ($response->json('error.message') ?? $response->json('error_description') ?? '');
        if ($response->status() === 403 && str_contains(strtolower($reason), 'storage quota')) {
            $reason = 'Your Google Drive is full.';
        }
        if ($response->status() === 403 && str_contains(strtolower($reason), 'has not been used')) {
            $reason = 'The Google Drive API is not enabled in your Google Cloud project (APIs & Services → Library → Google Drive API → Enable).';
        }
        throw new RuntimeException('Could not ' . $action . ($reason !== '' ? ': ' . mb_substr($reason, 0, 220) : ' (HTTP ' . $response->status() . ').'));
    }
}
