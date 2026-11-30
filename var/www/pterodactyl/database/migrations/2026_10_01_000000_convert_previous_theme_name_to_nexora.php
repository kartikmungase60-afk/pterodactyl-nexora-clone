<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:923cc381e2
 */

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/*
 * The theme was called Elyron before it was renamed to Nexora. Panels that already run it keep
 * their data: the old tables are renamed, and the saved settings and upload paths are pointed at
 * the new name. This runs first, so the "create" migrations after it find their tables and skip.
 * On a fresh install there is nothing to convert and it does nothing.
 */
return new class extends Migration
{
    public function up(): void
    {
        $tables = array_map(
            static fn ($table): string => is_array($table) ? (string) ($table['name'] ?? '') : (string) ($table->name ?? ''),
            Schema::getTables(),
        );

        foreach ($tables as $old) {
            if (! str_starts_with($old, 'elyron_')) {
                continue;
            }
            $new = 'nexora_' . substr($old, strlen('elyron_'));
            if (! Schema::hasTable($new)) {
                Schema::rename($old, $new);
            }
        }

        if (Schema::hasTable('nexora_settings')) {
            foreach (DB::table('nexora_settings')->get() as $row) {
                $key = self::convert((string) $row->key);
                $value = $row->value === null ? null : self::convertValue((string) $row->value);
                if ($key === $row->key && $value === $row->value) {
                    continue;
                }
                if ($key !== $row->key && DB::table('nexora_settings')->where('key', $key)->exists()) {
                    DB::table('nexora_settings')->where('key', $row->key)->delete();

                    continue;
                }
                DB::table('nexora_settings')->where('key', $row->key)->update(['key' => $key, 'value' => $value]);
            }
        }

        // Files uploaded under the old name live in the new folder now.
        foreach ([['nexora_ticket_messages', 'images'], ['nexora_user_banners', 'path'], ['nexora_user_avatars', 'path']] as [$table, $column]) {
            if (Schema::hasTable($table) && Schema::hasColumn($table, $column)) {
                DB::table($table)->where($column, 'like', '%elyron/uploads%')->update([
                    $column => DB::raw("REPLACE({$column}, 'elyron/uploads', 'nexora/uploads')"),
                ]);
            }
        }
    }

    public function down(): void
    {
        // Nothing to undo: the old name is not used any more.
    }

    private static function convert(string $text): string
    {
        $text = str_replace(['elyron', 'Elyron', 'ELYRON'], ['nexora', 'Nexora', 'NEXORA'], $text);
        $text = (string) preg_replace('/(?<![A-Za-z0-9])ely(?=[-_])/', 'nx', $text);
        $text = (string) preg_replace('/(?<![A-Za-z0-9])ely(?=[A-Z])/', 'nx', $text);

        return (string) preg_replace('/(?<![A-Za-z0-9_-])ely(?![A-Za-z0-9])/', 'nx', $text);
    }

    /* Saved values (texts, custom CSS) are only touched when they really contain the old name. */
    private static function convertValue(string $value): string
    {
        if (stripos($value, 'elyron') === false && ! preg_match('/(?<![A-Za-z0-9])ely[-_A-Z]|[.#]ely(?![A-Za-z0-9])/', $value)) {
            return $value;
        }

        return self::convert($value);
    }
};
