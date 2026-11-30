<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:5f0db17267
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Throwable;

/**
 * The "group" text of every egg, used to recognise what an egg is (Minecraft, FiveM, ...).
 *
 * Older panels group eggs in nests. Pterodactyl 2.0 (develop) removed nests: an egg now
 * carries tags (minecraft, rust, srcds, ...) instead, and the old `nests` table only
 * survives on panels that were upgraded (a fresh install does not have it at all).
 * This reads whichever exists and never throws, so a missing table can not take the
 * egg look (image, logo, kind) of every server with it.
 */
final class EggGroups
{
    /** @var array<int, string>|null */
    private static ?array $cache = null;

    /** @var array<int, list<string>> egg id => every nest / tag text of the egg (first one is the display name) */
    private static array $parts = [];

    /**
     * @return array<int, string> egg id => group text ("Minecraft", "minecraft java", ...), '' when unknown
     */
    public static function all(): array
    {
        if (self::$cache !== null) {
            return self::$cache;
        }

        /** @var array<int, list<string>> $parts */
        $parts = [];

        // Legacy nests (panels upgraded from 1.x, and older 2.0 builds).
        try {
            if (Schema::hasTable('nests') && Schema::hasColumn('eggs', 'nest_id')) {
                $nests = DB::table('nests')->pluck('name', 'id')->all();
                foreach (DB::table('eggs')->whereNotNull('nest_id')->get(['id', 'nest_id']) as $egg) {
                    $name = (string) ($nests[$egg->nest_id] ?? '');
                    if ($name !== '') {
                        $parts[(int) $egg->id][] = $name;
                    }
                }
            }
        } catch (Throwable) {
            // no nests: tags below
        }

        // Tags (Pterodactyl 2.0 develop and newer).
        try {
            if (Schema::hasTable('tags') && Schema::hasTable('taggables')) {
                $rows = DB::table('taggables')
                    ->join('tags', 'tags.id', '=', 'taggables.tag_id')
                    ->where('taggables.taggable_type', 'egg')
                    ->get(['taggables.taggable_id as egg_id', 'tags.name as name', 'tags.slug as slug']);
                foreach ($rows as $row) {
                    foreach ([(string) $row->name, (string) $row->slug] as $text) {
                        if ($text !== '' && ! in_array($text, $parts[(int) $row->egg_id] ?? [], true)) {
                            $parts[(int) $row->egg_id][] = $text;
                        }
                    }
                }
            }
        } catch (Throwable) {
            // no tags either: the egg name and Docker image still tell what it is
        }

        $out = [];
        foreach ($parts as $id => $texts) {
            $out[$id] = implode(' ', $texts);
        }
        self::$parts = $parts;

        return self::$cache = $out;
    }

    public static function for(int $eggId): string
    {
        return self::all()[$eggId] ?? '';
    }

    /** Short display name of the group of an egg (its nest, or its first tag), '' when unknown. */
    public static function label(int $eggId): string
    {
        self::all();

        return self::$parts[$eggId][0] ?? '';
    }

    /** True when both eggs share a nest or a tag ("Only eggs of the same nest"). Unknown groups never match. */
    public static function same(int $a, int $b): bool
    {
        self::all();
        $lower = static fn (array $texts): array => array_map(static fn (string $t): string => mb_strtolower($t), $texts);

        return array_intersect($lower(self::$parts[$a] ?? []), $lower(self::$parts[$b] ?? [])) !== [];
    }
}
