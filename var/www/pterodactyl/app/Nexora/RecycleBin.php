<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:13ef554a5f
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Pterodactyl\Models\Server;
use RuntimeException;
use Throwable;

/**
 * Recycle Bin addon (Theme Editor → Addons → Recycle Bin).
 *
 * Instead of deleting, the Files page moves a file or folder into the hidden folder ".nexora-trash" in the
 * root of the server (a rename on the node: instant, whatever the size) and remembers where it came from.
 * The user can restore it until it expires; after the number of days the admin set, it is deleted for good
 * by the hourly job (Scheduler -> RecycleBin::tick) and also whenever the bin is opened.
 */
final class RecycleBin
{
    public const string TABLE = 'nexora_recycle_items';

    public const string FOLDER = '.nexora-trash';

    /** Cleans the part of a path the user sends: leading slash, no "." or ".." parts. */
    public static function cleanDir(string $path): string
    {
        $parts = array_values(array_filter(explode('/', str_replace('\\', '/', $path)), static fn (string $p): bool => $p !== '' && $p !== '.' && $p !== '..'));

        return '/' . implode('/', $parts);
    }

    /** A single file or folder name: no slashes, no dots-only names, not the trash folder itself. */
    public static function validName(string $name): bool
    {
        return $name !== '' && $name !== '.' && $name !== '..' && ! str_contains($name, '/') && ! str_contains($name, '\\')
            && ! str_contains($name, "\0") && strlen($name) <= 255 && $name !== self::FOLDER;
    }

    /**
     * Moves files / folders of $root into the bin. Returns the names that were moved.
     *
     * @param  list<string>  $names
     * @return list<string>
     */
    public static function trash(Server $server, ?int $userId, string $root, array $names, int $days): array
    {
        $root = self::cleanDir($root);
        if ($root === '/' . self::FOLDER || str_starts_with($root, '/' . self::FOLDER . '/')) {
            throw new RuntimeException('That folder is the Recycle Bin itself.');
        }
        $files = new WingsFiles($server);
        $entries = [];
        foreach ($files->list($root) as $entry) {
            $entries[$entry['name']] = $entry;
        }
        $self = new self();
        $self->ensureFolder($files);

        $moved = [];
        $expires = now()->addDays(max(1, $days));
        foreach (array_values(array_unique($names)) as $name) {
            $name = (string) $name;
            if (! self::validName($name) || ! isset($entries[$name])) {
                continue;
            }
            $trashName = date('YmdHis') . '-' . Str::lower(Str::random(6)) . '-' . mb_strcut($name, 0, 150);
            $from = ltrim(($root === '/' ? '' : $root) . '/' . $name, '/');
            $files->rename('/', $from, self::FOLDER . '/' . $trashName);
            DB::table(self::TABLE)->insert([
                'server_id' => (int) $server->id,
                'user_id' => $userId,
                'name' => $name,
                'path' => $root,
                'trash_name' => $trashName,
                'is_dir' => ! $entries[$name]['file'],
                'size' => $entries[$name]['file'] ? max(0, (int) $entries[$name]['size']) : 0,
                'deleted_at' => now(),
                'expires_at' => $expires,
            ]);
            $moved[] = $name;
        }

        return $moved;
    }

    /**
     * Puts items back where they were. A name that is taken again gets " (restored)" added.
     *
     * @param  list<int>  $ids
     * @return array{restored: int, missing: int}
     */
    public static function restore(Server $server, array $ids): array
    {
        $files = new WingsFiles($server);
        $inTrash = array_column($files->list('/' . self::FOLDER), 'name');
        $rows = DB::table(self::TABLE)->where('server_id', (int) $server->id)->whereIn('id', $ids)->get();
        $restored = 0;
        $missing = 0;
        foreach ($rows as $row) {
            if (! in_array($row->trash_name, $inTrash, true)) {
                DB::table(self::TABLE)->where('id', $row->id)->delete();
                $missing++;

                continue;
            }
            $dir = self::cleanDir((string) $row->path);
            self::makePath($files, $dir);
            $taken = array_column($files->list($dir), 'name');
            $target = (string) $row->name;
            if (in_array($target, $taken, true)) {
                $dot = strrpos($target, '.');
                $base = $dot !== false && $dot > 0 && ! $row->is_dir ? substr($target, 0, $dot) : $target;
                $ext = $dot !== false && $dot > 0 && ! $row->is_dir ? substr($target, $dot) : '';
                $n = 0;
                do {
                    $target = $base . ' (restored' . ($n > 0 ? ' ' . ($n + 1) : '') . ')' . $ext;
                    $n++;
                } while (in_array($target, $taken, true) && $n < 200);
            }
            $files->rename('/', self::FOLDER . '/' . $row->trash_name, ltrim(($dir === '/' ? '' : $dir) . '/' . $target, '/'));
            DB::table(self::TABLE)->where('id', $row->id)->delete();
            $restored++;
        }

        return ['restored' => $restored, 'missing' => $missing];
    }

    /**
     * Deletes items for good. $ids = null empties the whole bin of the server.
     *
     * @param  list<int>|null  $ids
     */
    public static function purge(Server $server, ?array $ids): int
    {
        $query = DB::table(self::TABLE)->where('server_id', (int) $server->id);
        if ($ids !== null) {
            $query->whereIn('id', $ids);
        }

        return self::destroyRows($server, $query->get()->all());
    }

    /** Deletes the expired items of one server (called when the bin is opened). */
    public static function purgeExpired(Server $server): int
    {
        $rows = DB::table(self::TABLE)->where('server_id', (int) $server->id)->where('expires_at', '<=', now())->get()->all();

        return self::destroyRows($server, $rows);
    }

    /** The hourly job: expired items of every server are deleted. */
    public static function tick(): void
    {
        try {
            $rows = DB::table(self::TABLE)->where('expires_at', '<=', now())->orderBy('id')->limit(300)->get();
        } catch (Throwable) {
            return; // the table is missing before the migration ran
        }
        foreach ($rows->groupBy('server_id') as $serverId => $group) {
            $server = Server::query()->find((int) $serverId);
            if ($server === null) {
                DB::table(self::TABLE)->where('server_id', (int) $serverId)->delete();

                continue;
            }
            try {
                self::destroyRows($server, $group->all());
            } catch (Throwable $e) {
                Log::warning('Nexora recycle bin: could not clean server ' . $serverId . ': ' . $e->getMessage());
            }
        }
    }

    /**
     * @param  list<object>  $rows
     */
    private static function destroyRows(Server $server, array $rows): int
    {
        if ($rows === []) {
            return 0;
        }
        $files = new WingsFiles($server);
        // 1.8.14: only names that are really still in the bin are sent to the node. An item removed by hand
        // (SFTP, the panel's own file manager) made the whole delete fail, and because opening the bin first
        // removes the expired items, the Recycle Bin page could then never be opened again.
        try {
            $present = array_column($files->list('/' . self::FOLDER), 'name');
        } catch (Throwable) {
            $present = []; // the bin folder is gone: nothing left to delete on the node
        }
        $names = array_values(array_intersect(array_map(static fn (object $r): string => (string) $r->trash_name, $rows), $present));
        foreach (array_chunk($names, 100) as $chunk) {
            $files->delete('/' . self::FOLDER, $chunk);
        }
        DB::table(self::TABLE)->whereIn('id', array_map(static fn (object $r): int => (int) $r->id, $rows))->delete();

        return count($rows);
    }

    private function ensureFolder(WingsFiles $files): void
    {
        try {
            $files->mkdir('/', self::FOLDER);
        } catch (Throwable) {
            // it exists already (or the move below fails with the real reason)
        }
    }

    /** Creates a folder path piece by piece (the folder an item came from can be gone). */
    private static function makePath(WingsFiles $files, string $dir): void
    {
        if ($dir === '/') {
            return;
        }
        $current = '/';
        foreach (explode('/', trim($dir, '/')) as $part) {
            $exists = false;
            foreach ($files->list($current) as $entry) {
                if ($entry['name'] === $part && ! $entry['file']) {
                    $exists = true;
                    break;
                }
            }
            if (! $exists) {
                $files->mkdir($current, $part);
            }
            $current = rtrim($current, '/') . '/' . $part;
        }
    }
}
