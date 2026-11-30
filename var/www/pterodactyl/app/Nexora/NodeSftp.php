<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:ce8aab764e
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Throwable;

/**
 * SFTP Alias of a node: the address shown to users for SFTP (instead of the node's FQDN / IP).
 * Set in Admin → Nodes → a node → Settings, right below the FQDN field.
 */
final class NodeSftp
{
    public const string TABLE = 'nexora_node_sftp';

    private static function ready(): bool
    {
        try {
            return Schema::hasTable(self::TABLE);
        } catch (Throwable) {
            return false;
        }
    }

    /** The alias of a node, '' when none is set. */
    public static function alias(int $nodeId): string
    {
        if (! self::ready()) {
            return '';
        }
        try {
            return (string) (DB::table(self::TABLE)->where('node_id', $nodeId)->value('alias') ?? '');
        } catch (Throwable) {
            return '';
        }
    }

    /** @return array<int, string> node id => alias */
    public static function all(): array
    {
        if (! self::ready()) {
            return [];
        }
        try {
            return DB::table(self::TABLE)->pluck('alias', 'node_id')->map(static fn ($a): string => (string) $a)->all();
        } catch (Throwable) {
            return [];
        }
    }

    /**
     * Cleans what an admin typed: "sftp://Files.Example.com:2022/" becomes "files.example.com".
     * Returns null when it is not a host name or IP address.
     */
    public static function clean(string $value): ?string
    {
        $v = trim($value);
        if ($v === '') {
            return '';
        }
        $v = preg_replace('~^[a-z][a-z0-9+.-]*://~i', '', $v) ?? $v;
        $v = preg_replace('~[/?#].*$~', '', $v) ?? $v;
        $v = preg_replace('~^.*@~', '', $v) ?? $v;
        if (preg_match('~^\[([0-9a-f:]+)\](?::\d+)?$~i', $v, $m)) {
            $v = $m[1];
        } else {
            $v = preg_replace('~:\d+$~', '', $v) ?? $v;
        }
        $v = strtolower(rtrim($v, '.'));
        if ($v === '' || strlen($v) > 191) {
            return null;
        }
        if (filter_var($v, FILTER_VALIDATE_IP) !== false) {
            return $v;
        }

        return preg_match('~^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$~', $v) === 1 ? $v : null;
    }

    /** Saves the alias; an empty one removes it. */
    public static function set(int $nodeId, string $alias): void
    {
        if ($alias === '') {
            DB::table(self::TABLE)->where('node_id', $nodeId)->delete();

            return;
        }
        $now = now();
        DB::table(self::TABLE)->updateOrInsert(['node_id' => $nodeId], ['alias' => $alias, 'updated_at' => $now, 'created_at' => $now]);
    }
}
