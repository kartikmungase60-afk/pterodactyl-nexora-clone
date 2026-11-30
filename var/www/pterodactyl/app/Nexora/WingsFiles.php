<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:59fa8bcf1a
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Http\Client\PendingRequest;
use Illuminate\Support\Facades\Http;
use Pterodactyl\Models\Server;
use RuntimeException;
use Throwable;

/**
 * Small wrapper around the Wings file API for one server (list, write, delete, rename).
 * Uses the panel's own DaemonFileRepository when it exists, and talks to Wings directly
 * otherwise, so it keeps working across panel versions.
 */
final class WingsFiles
{
    private const string REPOSITORY = '\Pterodactyl\Repositories\Wings\DaemonFileRepository';

    private mixed $repository = null;

    public function __construct(private Server $server)
    {
        if (class_exists(self::REPOSITORY)) {
            try {
                $this->repository = app(self::REPOSITORY)->setServer($server);
            } catch (Throwable) {
                $this->repository = null;
            }
        }
    }

    /** 1.8.31: a stable key of the server (for caches). */
    public function serverKey(): string
    {
        return (string) $this->server->uuid;
    }

    /**
     * @return list<array{name: string, size: int, modified: string, file: bool}>
     *                                                                          Empty when the folder does not exist.
     */
    public function list(string $directory): array
    {
        try {
            if ($this->repository !== null) {
                $raw = $this->repository->getDirectory($directory);
            } else {
                $response = $this->http()->get($this->url('/files/list-directory'), ['directory' => $directory]);
                if ($response->status() === 404) {
                    return [];
                }
                $response->throw();
                $raw = $response->json();
            }
        } catch (Throwable $e) {
            // Some Wings versions answer a missing folder with a 500 instead of a 404
            // ("An unexpected error was encountered"), e.g. a new server without mods/.
            if ($this->isNotFound($e) || $this->missing($directory)) {
                return [];
            }
            $hint = str_contains($e->getMessage(), 'status code 500')
                ? ' Open the folder in Files to check it: a broken link or a file the node cannot read can cause this.'
                : '';
            throw new RuntimeException('Could not read the folder ' . $directory . ': ' . $this->reason($e) . $hint, 0, $e);
        }

        $out = [];
        foreach (is_array($raw) ? $raw : [] as $item) {
            $item = (array) $item;
            $out[] = [
                'name' => (string) ($item['name'] ?? ''),
                'size' => (int) ($item['size'] ?? 0),
                'modified' => (string) ($item['modified'] ?? $item['modified_at'] ?? ''),
                'file' => (bool) ($item['file'] ?? ! ($item['directory'] ?? false)),
            ];
        }

        return $out;
    }

    /** File contents ('' when the file does not exist). */
    public function read(string $path, int $maxBytes = 5_242_880): string
    {
        try {
            if ($this->repository !== null) {
                return (string) $this->repository->getContent($path, $maxBytes);
            }
            $response = $this->http()->accept('*/*')->get($this->url('/files/contents'), ['file' => $path]);
            if ($response->status() === 404) {
                return '';
            }
            $response->throw();
            $body = $response->body();
            if (strlen($body) > $maxBytes) {
                throw new RuntimeException('The file is too large.');
            }

            return $body;
        } catch (Throwable $e) {
            if ($this->isNotFound($e) || $this->missing($path)) {
                return '';
            }
            throw new RuntimeException('Could not read ' . basename($path) . ': ' . $this->reason($e), 0, $e);
        }
    }

    /** Sends a command to the server console (the server must be running). */
    public function command(string $command): void
    {
        try {
            $repo = '\Pterodactyl\Repositories\Wings\DaemonCommandRepository';
            if (class_exists($repo)) {
                app($repo)->setServer($this->server)->send($command);

                return;
            }
            $this->http()->post($this->url('/commands'), ['commands' => [$command]])->throw();
        } catch (Throwable $e) {
            throw new RuntimeException('The command could not be sent. Is the server running? (' . $this->reason($e) . ')', 0, $e);
        }
    }

    public function write(string $path, string $content): void
    {
        try {
            if ($this->repository !== null) {
                $this->repository->putContent($path, $content);

                return;
            }
            $this->http()
                ->withBody($content, 'application/octet-stream')
                ->timeout(300)
                ->post($this->url('/files/write') . '?' . http_build_query(['file' => $path]))
                ->throw();
        } catch (Throwable $e) {
            throw new RuntimeException('Could not write ' . basename($path) . ' to the server: ' . $this->reason($e), 0, $e);
        }
    }

    /**
     * Writes a file from an open stream (a big file does not have to fit in memory). Missing folders
     * on the way are created by the node.
     *
     * @param  resource  $stream
     */
    public function writeStream(string $path, $stream): void
    {
        try {
            $this->http()
                ->withBody($stream, 'application/octet-stream')
                ->timeout(21600)
                ->post($this->url('/files/write') . '?' . http_build_query(['file' => $path]))
                ->throw();
        } catch (Throwable $e) {
            throw new RuntimeException('Could not write ' . basename($path) . ' to the server: ' . $this->reason($e), 0, $e);
        }
    }

    /** @param  list<string>  $files */
    public function delete(string $root, array $files): void
    {
        try {
            if ($this->repository !== null) {
                $this->repository->deleteFiles($root, $files);

                return;
            }
            $this->http()->post($this->url('/files/delete'), ['root' => $root, 'files' => $files])->throw();
        } catch (Throwable $e) {
            if ($this->isNotFound($e)) {
                return;
            }
            throw new RuntimeException('Could not delete the file: ' . $this->reason($e), 0, $e);
        }
    }

    public function rename(string $root, string $from, string $to): void
    {
        $files = [['from' => $from, 'to' => $to]];
        try {
            if ($this->repository !== null) {
                $this->repository->renameFiles($root, $files);

                return;
            }
            $this->http()->put($this->url('/files/rename'), ['root' => $root, 'files' => $files])->throw();
        } catch (Throwable $e) {
            throw new RuntimeException('Could not rename the file: ' . $this->reason($e), 0, $e);
        }
    }

    /**
     * Downloads a URL into the server (Wings "pull"). In the background by default: Wings
     * answers at once and the file grows on disk until it is complete.
     */
    public function pull(string $root, string $url, string $fileName, bool $foreground = false): void
    {
        try {
            $this->http()->timeout($foreground ? 600 : 30)
                ->post($this->url('/files/pull'), ['url' => $url, 'root' => $root, 'file_name' => $fileName, 'foreground' => $foreground])
                ->throw();
        } catch (Throwable $e) {
            throw new RuntimeException('The node could not download ' . $fileName . ': ' . $this->reason($e), 0, $e);
        }
    }

    public function decompress(string $root, string $file): void
    {
        try {
            $this->http()->timeout(900)->post($this->url('/files/decompress'), ['root' => $root, 'file' => $file])->throw();
        } catch (Throwable $e) {
            throw new RuntimeException('Could not unpack ' . basename($file) . ': ' . $this->reason($e), 0, $e);
        }
    }

    /** Creates the folder $name inside $root. */
    public function mkdir(string $root, string $name): void
    {
        try {
            if ($this->repository !== null && method_exists($this->repository, 'createDirectory')) {
                $this->repository->createDirectory($name, $root);

                return;
            }
            $this->http()->post($this->url('/files/create-directory'), ['name' => $name, 'path' => $root])->throw();
        } catch (Throwable $e) {
            throw new RuntimeException('Could not create the folder ' . $name . ': ' . $this->reason($e), 0, $e);
        }
    }

    /** start, stop, restart or kill */
    public function power(string $action): void
    {
        try {
            $this->http()->post($this->url('/power'), ['action' => $action])->throw();
        } catch (Throwable $e) {
            throw new RuntimeException('Could not ' . $action . ' the server: ' . $this->reason($e), 0, $e);
        }
    }

    /**
     * 1.8.30: state and live usage of the server (Wings GET /api/servers/<uuid>).
     *
     * @return array{state: string, cpu: float, memory: int, disk: int, rx: int, tx: int, uptime: int}|null
     */
    public function details(): ?array
    {
        try {
            $json = $this->http()->timeout(8)->get($this->url(''))->throw()->json();
        } catch (Throwable) {
            return null;
        }

        return is_array($json) ? LiveStats::fromWings($json) : null;
    }

    /**
     * 1.8.30: the last lines of the console output (Wings GET /api/servers/<uuid>/logs).
     *
     * @return list<string>
     */
    public function logs(int $lines = 50): array
    {
        try {
            $json = $this->http()->timeout(10)->get($this->url('/logs'), ['size' => max(1, min(500, $lines))])->throw()->json();
        } catch (Throwable $e) {
            throw new RuntimeException('The console output could not be read: ' . $this->reason($e), 0, $e);
        }
        $data = is_array($json) ? ($json['data'] ?? $json) : [];

        return array_values(array_map('strval', is_array($data) ? $data : []));
    }

    /** running, starting, stopping or offline */
    public function state(): string
    {
        try {
            $json = $this->http()->get($this->url(''))->throw()->json();

            return (string) ($json['state'] ?? 'offline');
        } catch (Throwable) {
            return 'unknown';
        }
    }

    // ------------------------------------------------------------------ direct

    private function url(string $path): string
    {
        return '/api/servers/' . $this->server->uuid . $path;
    }

    private function http(): PendingRequest
    {
        $node = $this->server->node;
        if ($node === null) {
            throw new RuntimeException('The server has no node.');
        }

        $base = method_exists($node, 'getConnectionAddress')
            ? $node->getConnectionAddress()
            : sprintf('%s://%s:%s', $node->scheme ?? 'https', $node->fqdn, $node->daemonListen ?? $node->daemon_listen ?? 8080);
        $token = method_exists($node, 'getDecryptedKey') ? $node->getDecryptedKey() : decrypt($node->daemon_token);

        return Http::baseUrl(rtrim((string) $base, '/'))
            ->withToken((string) $token)
            ->acceptJson()
            ->timeout(30)
            ->withOptions(['verify' => app()->environment('production')]);
    }

    /**
     * True when the path does not exist: its parent folder can be listed and the name is
     * not in it. Walks up to the server root, so "a/b/c" is missing when "a" is.
     */
    private function missing(string $path, int $depth = 0): bool
    {
        $path = trim(str_replace('\\', '/', $path), '/');
        if ($path === '' || $depth > 8) {
            return false;
        }
        $parent = str_contains($path, '/') ? substr($path, 0, (int) strrpos($path, '/')) : '';
        $name = basename($path);
        try {
            if ($this->repository !== null) {
                $raw = $this->repository->getDirectory('/' . $parent);
            } else {
                $response = $this->http()->get($this->url('/files/list-directory'), ['directory' => '/' . $parent]);
                if ($response->failed()) {
                    return $parent !== '' && $this->missing($parent, $depth + 1);
                }
                $raw = $response->json();
            }
        } catch (Throwable) {
            return $parent !== '' && $this->missing($parent, $depth + 1);
        }
        foreach (is_array($raw) ? $raw : [] as $item) {
            if ((string) (((array) $item)['name'] ?? '') === $name) {
                return false;
            }
        }

        return true;
    }

    private function isNotFound(Throwable $e): bool
    {
        for ($x = $e; $x !== null; $x = $x->getPrevious()) {
            if (method_exists($x, 'getStatusCode') && (int) $x->getStatusCode() === 404) {
                return true;
            }
            if (method_exists($x, 'getResponse')) {
                $r = $x->getResponse();
                if (is_object($r) && method_exists($r, 'getStatusCode') && (int) $r->getStatusCode() === 404) {
                    return true;
                }
            }
            if (property_exists($x, 'response') && isset($x->response) && method_exists($x->response, 'status') && $x->response->status() === 404) {
                return true;
            }
        }

        return false;
    }

    private function reason(Throwable $e): string
    {
        $message = trim($e->getMessage());
        if (preg_match('/status code (\d{3})/', $message, $m)) {
            $code = (int) $m[1];
            if (preg_match('/"error"\s*:\s*"([^"]+)"/', $message, $j)) {
                return $j[1] . ' (node answered ' . $code . ')';
            }

            return 'the node answered ' . $code . '.';
        }

        return $message === '' ? 'the node did not respond.' : mb_substr($message, 0, 200);
    }
}
