<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. See LICENSE.txt.
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Support\Facades\Cache;
use RuntimeException;
use Throwable;

/**
 * 1.8.31 Players Manager -> chunk map: a top-down picture of the chunks around a player, read straight from the
 * world's region files (<world>/region/r.X.Z.mca) through Wings. No plugin needed.
 *
 * For every chunk:
 *   - the colour of the top block of each of its 16 x 16 columns (with relief shading, like a map item)
 *   - InhabitedTime: how long players have been in it altogether
 *   - "build" score: blocks players place (chests, beds, furnaces, crafting tables, doors, glass, signs...) found in
 *     the chunk; with time spent there it marks bases / houses. Structures (villages) have some of these blocks
 *     too, so a chunk without player time is shown as "structure?".
 *
 * Formats: 1.18+ (sections + block_states), 1.13 - 1.17 (Level.Sections Palette/BlockStates) and 1.8 - 1.12 (numeric
 * block ids). Regions are read once and every chunk is kept 10 minutes (per region file change).
 */
final class McWorldMap
{
    public const int MAX_RADIUS = 8;

    /** Blocks a player places when they build a base, with a weight. Block entity ids and block names. */
    private const array BUILD = [
        'chest' => 3, 'trapped_chest' => 3, 'barrel' => 3, 'furnace' => 3, 'blast_furnace' => 4, 'smoker' => 4, 'crafting_table' => 3,
        'bed' => 5, 'sign' => 2, 'hanging_sign' => 2, 'wall_sign' => 2, 'shulker_box' => 6, 'ender_chest' => 6, 'hopper' => 3, 'dropper' => 2,
        'dispenser' => 1, 'enchanting_table' => 6, 'brewing_stand' => 5, 'anvil' => 4, 'beacon' => 8, 'lectern' => 1, 'jukebox' => 3,
        'banner' => 2, 'item_frame' => 2, 'armor_stand' => 2, 'campfire' => 1, 'crafter' => 4, 'chiseled_bookshelf' => 3, 'decorated_pot' => 1,
        'door' => 2, 'trapdoor' => 1, 'glass' => 1, 'glass_pane' => 1, 'torch' => 1, 'lantern' => 1, 'bookshelf' => 1, 'stonecutter' => 2,
        'grindstone' => 2, 'loom' => 2, 'cartography_table' => 2, 'smithing_table' => 3, 'composter' => 1, 'cauldron' => 1, 'rail' => 1,
        'redstone_wire' => 1, 'piston' => 2, 'observer' => 2, 'repeater' => 1, 'comparator' => 2, 'note_block' => 1, 'concrete' => 1,
    ];

    /** Not counted as player made when there is no player time in the chunk (strongholds, mineshafts, dungeons...). */
    private const array NATURAL = ['spawner', 'mob_spawner', 'bee_nest', 'beehive', 'bell', 'trial_spawner', 'vault', 'sculk_sensor', 'sculk_shrieker', 'sculk_catalyst', 'suspicious_sand', 'suspicious_gravel', 'brushable_block', 'end_portal', 'end_gateway'];

    private string $data = '';

    private int $pos = 0;

    /** Nether: start below the bedrock roof (near the player), so the map shows the caves they are in. */
    private ?int $scanTop = null;

    public function __construct(private WingsFiles $files, private string $level) {}

    /**
     * The chunks around a block position.
     *
     * @return array<string, mixed>
     */
    public function area(string $dimension, int $blockX, int $blockZ, int $radius, ?string $world = null, ?int $scanTop = null): array
    {
        $radius = max(1, min(self::MAX_RADIUS, $radius));
        $cx = $blockX >> 4;
        $cz = $blockZ >> 4;
        $this->scanTop = $scanTop;
        $folder = $this->regionFolder($dimension, $world);
        if ($folder === null) {
            throw new RuntimeException('The world folder of ' . $dimension . ' was not found.');
        }

        $regions = [];
        $chunks = [];
        $format = '';
        for ($z = $cz - $radius; $z <= $cz + $radius; $z++) {
            for ($x = $cx - $radius; $x <= $cx + $radius; $x++) {
                $rk = ($x >> 5) . '.' . ($z >> 5);
                if (! array_key_exists($rk, $regions)) {
                    $regions[$rk] = $this->region($folder['path'] . '/r.' . ($x >> 5) . '.' . ($z >> 5) . '.mca', $folder['files']);
                }
                $chunk = $regions[$rk] === null ? ['s' => 'missing'] : $this->chunk($regions[$rk], $x, $z);
                if (isset($chunk['f'])) {
                    $format = $chunk['f'];
                    unset($chunk['f']);
                }
                $chunks[] = ['x' => $x, 'z' => $z] + $chunk;
            }
        }
        $this->data = '';
        foreach ($regions as $k => $r) {
            $regions[$k] = null; // free the region files
        }

        // Builds: neighbours of a chunk with a build make it a "base" when players spent time in them.
        $builds = [];
        foreach ($chunks as $c) {
            if (($c['b'] ?? 0) >= 6) {
                $builds[] = [
                    'x' => $c['x'], 'z' => $c['z'], 'score' => $c['b'], 'minutes' => intdiv((int) ($c['i'] ?? 0), 60),
                    'kind' => (int) ($c['i'] ?? 0) >= 300 ? 'base' : 'structure',
                    'blocks' => $c['t'] ?? [], 'y' => $c['y'] ?? null,
                    'distance' => (int) round(sqrt((($c['x'] << 4) + 8 - $blockX) ** 2 + (($c['z'] << 4) + 8 - $blockZ) ** 2)),
                ];
            }
        }
        usort($builds, static fn ($a, $b) => [$a['kind'] === 'base' ? 0 : 1, $a['distance']] <=> [$b['kind'] === 'base' ? 0 : 1, $b['distance']]);

        return [
            'center' => ['x' => $cx, 'z' => $cz, 'bx' => $blockX, 'bz' => $blockZ],
            'radius' => $radius,
            'dimension' => $dimension,
            'folder' => $folder['path'],
            'format' => $format,
            'chunks' => $chunks,
            'builds' => array_slice($builds, 0, 40),
        ];
    }

    /* ------------------------------------------------------------------ files */

    /** @return array{path: string, files: array<string, array{size: int, modified: string}>}|null */
    private function regionFolder(string $dimension, ?string $world): ?array
    {
        $l = $this->level;
        $dim = strtolower($dimension);
        $candidates = match (true) {
            $dim === 'minecraft:overworld' || $dim === 'normal' || $dim === '' => ["/$l/region"],
            $dim === 'minecraft:the_nether' || $dim === 'nether' => ["/{$l}_nether/DIM-1/region", "/$l/DIM-1/region"],
            $dim === 'minecraft:the_end' || $dim === 'the_end' => ["/{$l}_the_end/DIM1/region", "/$l/DIM1/region"],
            default => (static function () use ($l, $dim): array {
                [$ns, $path] = array_pad(explode(':', $dim, 2), 2, '');

                return $path === '' ? [] : ["/$l/dimensions/$ns/$path/region"];
            })(),
        };
        // A Bukkit world from the bridge (e.g. "world_nether" or a second world "lobby").
        if ($world !== null && preg_match('/^[A-Za-z0-9_.\- ]{1,64}$/', $world)) {
            array_unshift($candidates, "/$world/region", "/$world/DIM-1/region", "/$world/DIM1/region");
        }
        foreach (array_unique($candidates) as $path) {
            try {
                $list = $this->files->list($path);
            } catch (Throwable) {
                continue;
            }
            $files = [];
            foreach ($list as $f) {
                if ($f['file'] && str_ends_with($f['name'], '.mca')) {
                    $files[$f['name']] = ['size' => $f['size'], 'modified' => $f['modified']];
                }
            }
            if ($files !== []) {
                return ['path' => $path, 'files' => $files];
            }
        }

        return null;
    }

    /** @param array<string, array{size: int, modified: string}> $files */
    private function region(string $path, array $files): ?array
    {
        $name = basename($path);
        if (! isset($files[$name]) || $files[$name]['size'] < 8192) {
            return null;
        }

        return ['path' => $path, 'stamp' => $files[$name]['size'] . '@' . $files[$name]['modified'], 'raw' => null];
    }

    /** @param array{path: string, stamp: string, raw: ?string} $region */
    private function chunk(array &$region, int $x, int $z): array
    {
        $key = 'nexora:mcmap:' . sha1($this->files->serverKey() . $region['path'] . $region['stamp'] . '|' . ($this->scanTop ?? '')) . ':' . $x . ':' . $z;
        try {
            $hit = Cache::get($key);
            if (is_array($hit)) {
                return $hit;
            }
        } catch (Throwable) {
        }

        if ($region['raw'] === null) {
            $region['raw'] = $this->files->read($region['path'], 64 * 1024 * 1024);
        }
        $raw = $region['raw'];
        $index = (($x & 31) + ($z & 31) * 32) * 4;
        $out = ['s' => 'missing'];
        if (strlen($raw) >= 8192) {
            $loc = unpack('N', substr($raw, $index, 4))[1];
            $offset = ($loc >> 8) * 4096;
            if ($offset >= 8192 && $offset + 5 <= strlen($raw)) {
                $out = $this->decodeChunk($raw, $offset);
            }
        }
        try {
            Cache::put($key, $out, 600);
        } catch (Throwable) {
        }

        return $out;
    }

    private function decodeChunk(string $raw, int $offset): array
    {
        $length = unpack('N', substr($raw, $offset, 4))[1];
        $type = ord($raw[$offset + 4]);
        if ($length < 2 || $offset + 4 + $length > strlen($raw)) {
            return ['s' => 'error'];
        }
        if ($type & 128) {
            return ['s' => 'external']; // stored in a .mcc file (huge chunk)
        }
        $body = substr($raw, $offset + 5, $length - 1);
        $nbt = match ($type) {
            1 => @gzdecode($body, 16 * 1024 * 1024),
            2 => @gzuncompress($body, 16 * 1024 * 1024),
            3 => $body,
            default => null,
        };
        if (! is_string($nbt) || $nbt === '') {
            return ['s' => $type === 4 ? 'lz4' : 'error'];
        }
        try {
            $this->data = $nbt;
            $this->pos = 0;
            if (ord($this->data[0]) !== 10) {
                return ['s' => 'error'];
            }
            $this->pos = 1;
            $this->str();
            $root = $this->tag(10, 0);
        } catch (Throwable) {
            return ['s' => 'error'];
        } finally {
            $this->data = '';
        }

        return isset($root['Level']) && is_array($root['Level']) ? $this->renderOld($root['Level'], (int) ($root['DataVersion'] ?? 0)) : $this->renderNew($root);
    }

    /* ------------------------------------------------------------------ 1.18+ */

    private function renderNew(array $c): array
    {
        $status = (string) ($c['Status'] ?? $c['status'] ?? 'full');
        $status = str_replace('minecraft:', '', $status);
        $sections = [];
        $minSection = PHP_INT_MAX;
        foreach ($c['sections'] ?? [] as $s) {
            if (! is_array($s) || ! isset($s['Y']) || ! is_array($s['block_states'] ?? null)) {
                continue;
            }
            $y = (int) $s['Y'];
            $minSection = min($minSection, $y);
            $palette = array_map(static fn ($p) => is_array($p) ? str_replace('minecraft:', '', (string) ($p['Name'] ?? 'air')) : 'air', $s['block_states']['palette'] ?? []);
            $sections[$y] = ['p' => $palette, 'd' => $s['block_states']['data'] ?? null];
        }
        if ($sections === []) {
            return ['s' => 'empty', 'f' => 'modern'];
        }
        $minY = $minSection * 16;
        $height = $c['Heightmaps']['WORLD_SURFACE'] ?? $c['Heightmaps']['MOTION_BLOCKING'] ?? null;

        $block = function (int $x, int $y, int $z) use (&$sections): string {
            $s = $sections[$y >> 4] ?? null;
            if ($s === null || $s['p'] === []) {
                return 'air';
            }
            if (count($s['p']) === 1 || ! is_string($s['d'])) {
                return $s['p'][0];
            }
            $bits = max(4, (int) ceil(log(count($s['p']), 2)));

            return $s['p'][$this->packed($s['d'], (($y & 15) << 8) | ($z << 4) | $x, $bits, false)] ?? 'air';
        };

        $tops = [];
        $hasHeight = is_string($height);
        $maxY = (max(array_keys($sections)) + 1) * 16 - 1;
        $hBits = max(1, (int) ceil(log($maxY - $minY + 2, 2)));
        for ($z = 0; $z < 16; $z++) {
            for ($x = 0; $x < 16; $x++) {
                $y = $hasHeight ? $minY + $this->packed($height, ($z << 4) | $x, $hBits, false) - 1 : $maxY;
                [$name, $y] = $this->surface($block, $x, $z, $y, $minY);
                $depth = 0;
                if (self::isWater($name)) {
                    $wy = $y - 1;
                    while ($wy >= $minY && $depth < 12 && self::isWater($block($x, $wy, $z))) {
                        $depth++;
                        $wy--;
                    }
                }
                $tops[] = [$name, $y, $depth];
            }
        }

        $found = ['e' => [], 'p' => []];
        foreach ($sections as $s) {
            foreach ($s['p'] as $name) {
                $this->countBuild($found, $name);
            }
        }
        foreach ($c['block_entities'] ?? [] as $be) {
            if (is_array($be)) {
                $this->countBuild($found, str_replace('minecraft:', '', (string) ($be['id'] ?? '')), true);
            }
        }

        return $this->finish($tops, (int) ($c['InhabitedTime'] ?? 0), $found, $status, 'modern');
    }

    /* ------------------------------------------------------------------ 1.8 - 1.17 */

    private function renderOld(array $c, int $dataVersion): array
    {
        $status = str_replace('minecraft:', '', (string) ($c['Status'] ?? 'full'));
        $sections = [];
        $legacy = false;
        foreach ($c['Sections'] ?? [] as $s) {
            if (! is_array($s) || ! isset($s['Y'])) {
                continue;
            }
            $y = (int) $s['Y'];
            if (isset($s['Blocks']) && is_string($s['Blocks'])) {
                $legacy = true;
                $sections[$y] = ['b' => $s['Blocks']];
            } elseif (isset($s['Palette']) && is_array($s['Palette'])) {
                $sections[$y] = [
                    'p' => array_map(static fn ($p) => is_array($p) ? str_replace('minecraft:', '', (string) ($p['Name'] ?? 'air')) : 'air', $s['Palette']),
                    'd' => $s['BlockStates'] ?? null,
                ];
            }
        }
        if ($sections === []) {
            return ['s' => 'empty', 'f' => $legacy ? 'legacy' : 'flattened'];
        }
        $spanning = $dataVersion < 2527; // 1.16 stopped packing values over two longs
        $block = function (int $x, int $y, int $z) use (&$sections, $spanning): string {
            $s = $sections[$y >> 4] ?? null;
            if ($s === null || $y < 0) {
                return 'air';
            }
            $i = (($y & 15) << 8) | ($z << 4) | $x;
            if (isset($s['b'])) {
                return self::LEGACY[ord($s['b'][$i])] ?? 'stone';
            }
            if (count($s['p']) <= 1 || ! is_string($s['d'])) {
                return $s['p'][0] ?? 'air';
            }
            $bits = max(4, (int) ceil(log(count($s['p']), 2)));

            return $s['p'][$this->packed($s['d'], $i, $bits, $spanning)] ?? 'air';
        };

        $maxY = (max(array_keys($sections)) + 1) * 16 - 1;
        $heights = $c['HeightMap'] ?? null; // legacy: int[256], y above the top block
        $modernHeight = $c['Heightmaps']['WORLD_SURFACE'] ?? null;
        $tops = [];
        for ($z = 0; $z < 16; $z++) {
            for ($x = 0; $x < 16; $x++) {
                if (is_array($heights) && isset($heights[($z << 4) | $x])) {
                    $y = min($maxY, (int) $heights[($z << 4) | $x]);
                } elseif (is_string($modernHeight)) {
                    $y = $this->packed($modernHeight, ($z << 4) | $x, 9, $spanning) - 1;
                } else {
                    $y = $maxY;
                }
                [$name, $y] = $this->surface($block, $x, $z, min($y, $maxY), 0);
                $depth = 0;
                if (self::isWater($name)) {
                    $wy = $y - 1;
                    while ($wy >= 0 && $depth < 12 && self::isWater($block($x, $wy, $z))) {
                        $depth++;
                        $wy--;
                    }
                }
                $tops[] = [$name, $y, $depth];
            }
        }

        $found = ['e' => [], 'p' => []];
        foreach ($sections as $s) {
            if (isset($s['p'])) {
                foreach ($s['p'] as $name) {
                    $this->countBuild($found, $name);
                }
            } else {
                // legacy: the block ids present in the section (count_chars is fast)
                foreach (array_keys(count_chars($s['b'], 1)) as $id) {
                    if (isset(self::LEGACY[$id])) {
                        $this->countBuild($found, self::LEGACY[$id]);
                    }
                }
            }
        }
        foreach ($c['TileEntities'] ?? [] as $be) {
            if (is_array($be)) {
                $id = strtolower(str_replace('minecraft:', '', (string) ($be['id'] ?? '')));
                $id = ['mobspawner' => 'spawner', 'enchanttable' => 'enchanting_table', 'cauldron' => 'brewing_stand', 'enderchest' => 'ender_chest', 'trap' => 'dispenser', 'recordplayer' => 'jukebox'][$id] ?? $id;
                $this->countBuild($found, $id, true);
            }
        }

        return $this->finish($tops, (int) ($c['InhabitedTime'] ?? 0), $found, $status, $legacy ? 'legacy' : 'flattened');
    }

    /**
     * Colours (with relief shading) and the build score of a chunk.
     *
     * @param  list<array{0: string, 1: int, 2: int}>  $tops
     * @param  array{e: array<string, int>, p: array<string, int>}  $found
     */
    private function finish(array $tops, int $inhabited, array $found, string $status, string $format): array
    {
        $rgb = '';
        $ys = [];
        for ($i = 0; $i < 256; $i++) {
            [$name, $y, $depth] = $tops[$i];
            $ys[] = $y;
            [$r, $g, $b] = self::color($name);
            if ($depth > 0) {
                $f = max(.55, 1 - $depth * .04);
                [$r, $g, $b] = [$r * $f, $g * $f, $b * $f];
            } else {
                // relief: brighter when higher than the block to the north, darker when lower
                $north = $i >= 16 ? $tops[$i - 16][1] : $y;
                $f = $y > $north ? 1.12 : ($y < $north ? .82 : 1.0);
                [$r, $g, $b] = [$r * $f, $g * $f, $b * $f];
            }
            $rgb .= chr((int) max(0, min(255, $r))) . chr((int) max(0, min(255, $g))) . chr((int) max(0, min(255, $b)));
        }
        $seconds = intdiv(max(0, $inhabited), 20);
        $score = 0;
        $tags = [];
        $all = $found['p'];
        foreach ($found['e'] as $k => $n) {
            $all[$k] = max($all[$k] ?? 0, $n);
        }
        foreach ($all as $name => $n) {
            if (in_array($name, self::NATURAL, true)) {
                $tags[$name] = $n;

                continue;
            }
            $score += (self::BUILD[$name] ?? 0) * min($n, 6);
            $tags[$name] = $n;
        }
        arsort($tags);
        sort($ys);

        return [
            's' => in_array($status, ['full', 'minecraft:full', 'postprocessed', 'fullchunk', 'mobs_spawned', 'decorated', 'lighted', 'features', 'spawn'], true) || $status === '' ? 'ok' : 'partial',
            'c' => base64_encode($rgb),
            'i' => $seconds,
            'b' => $score,
            'y' => $ys[128] ?? null,
            't' => array_slice($tags, 0, 8, true),
            'f' => $format,
        ];
    }

    /**
     * Notes a build block: block entities are counted one by one, palette entries only say "it is there".
     *
     * @param array{e: array<string, int>, p: array<string, int>} $found
     */
    private function countBuild(array &$found, string $name, bool $entity = false): void
    {
        if ($name === '') {
            return;
        }
        $key = $name;
        if (! isset(self::BUILD[$key]) && ! in_array($key, self::NATURAL, true)) {
            $key = match (true) {
                str_ends_with($name, '_bed') => 'bed',
                str_ends_with($name, '_shulker_box') => 'shulker_box',
                str_ends_with($name, '_hanging_sign') => 'hanging_sign',
                str_ends_with($name, '_sign') => 'sign',
                str_ends_with($name, '_banner') => 'banner',
                str_ends_with($name, '_trapdoor') => 'trapdoor',
                str_ends_with($name, '_door') => 'door',
                str_ends_with($name, '_stained_glass_pane') => 'glass_pane',
                str_ends_with($name, '_stained_glass') || $name === 'tinted_glass' => 'glass',
                str_contains($name, 'torch') => 'torch',
                str_ends_with($name, 'lantern') => 'lantern',
                str_ends_with($name, '_concrete') => 'concrete',
                str_ends_with($name, '_anvil') => 'anvil',
                str_ends_with($name, 'campfire') => 'campfire',
                str_contains($name, 'rail') => 'rail',
                str_contains($name, 'piston') => 'piston',
                default => '',
            };
            if ($key === '') {
                return;
            }
        }
        if ($entity) {
            $found['e'][$key] = ($found['e'][$key] ?? 0) + 1;
        } else {
            $found['p'][$key] = 1;
        }
    }

    /**
     * The block a map shows for a column: the first visible block from the top. In the Nether (scanTop) it starts at
     * the player's height and first leaves the solid block it starts in, so the caves under the roof show.
     *
     * @return array{0: string, 1: int}
     */
    private function surface(\Closure $block, int $x, int $z, int $y, int $minY): array
    {
        if ($this->scanTop !== null) {
            $y = min($y, $this->scanTop);
            $steps = 0;
            while ($y > $minY && $steps++ < 128 && ! self::invisible($block($x, $y, $z))) {
                $y--;
            }
        }
        $name = 'air';
        $steps = 0;
        while ($y >= $minY && $steps++ < 512) {
            $name = $block($x, $y, $z);
            if (! self::invisible($name)) {
                return [$name, $y];
            }
            $y--;
        }

        return ['void', $minY];
    }

    /* ------------------------------------------------------------------ packed long arrays */

    /** Value number $index of a packed long array (raw big-endian bytes). */
    private function packed(string $longs, int $index, int $bits, bool $spanning): int
    {
        $mask = (1 << $bits) - 1;
        if ($spanning) {
            $bit = $index * $bits;
            $long = intdiv($bit, 64);
            $offset = $bit % 64;
            $value = self::lsr($this->ulong($longs, $long), $offset);
            if ($offset + $bits > 64) {
                $value |= $this->ulong($longs, $long + 1) << (64 - $offset);
            }

            return $value & $mask;
        }
        $per = intdiv(64, $bits);
        $long = intdiv($index, $per);
        $offset = ($index % $per) * $bits;

        return self::lsr($this->ulong($longs, $long), $offset) & $mask;
    }

    /** Logical right shift (PHP's >> keeps the sign). */
    private static function lsr(int $v, int $n): int
    {
        return $n === 0 ? $v : ($v >> $n) & (PHP_INT_MAX >> ($n - 1));
    }

    /** One long as an unsigned value (logical shifts on 64-bit PHP). */
    private function ulong(string $longs, int $i): int
    {
        if (($i + 1) * 8 > strlen($longs)) {
            return 0;
        }
        $p = unpack('Nhi/Nlo', $longs, $i * 8);
        return ($p['hi'] << 32) | $p['lo'];
    }

    /* ------------------------------------------------------------------ NBT (chunks) */

    /** Reads a tag payload. Long arrays and byte arrays stay raw strings (fast). */
    private function tag(int $type, int $depth): mixed
    {
        if ($depth > 32) {
            throw new RuntimeException('Chunk NBT too deep.');
        }
        $d = &$this->data;
        switch ($type) {
            case 1:
                $v = ord($d[$this->pos++]);

                return $v > 127 ? $v - 256 : $v;
            case 2:
                $v = unpack('n', $d, $this->pos)[1];
                $this->pos += 2;

                return $v > 32767 ? $v - 65536 : $v;
            case 3:
                $v = unpack('N', $d, $this->pos)[1];
                $this->pos += 4;

                return $v > 2147483647 ? $v - 4294967296 : $v;
            case 4:
                $p = unpack('Nhi/Nlo', $d, $this->pos);
                $this->pos += 8;

                return ($p['hi'] << 32) | $p['lo'];
            case 5:
                $this->pos += 4;

                return 0.0;
            case 6:
                $this->pos += 8;

                return 0.0;
            case 7:
                $len = $this->len();
                $v = substr($d, $this->pos, $len);
                $this->pos += $len;

                return $v;
            case 8:
                return $this->str();
            case 9:
                $inner = ord($d[$this->pos++]);
                $len = $this->len();
                $list = [];
                for ($i = 0; $i < $len; $i++) {
                    $list[] = $this->tag($inner, $depth + 1);
                }

                return $list;
            case 10:
                $out = [];
                while (true) {
                    $t = ord($d[$this->pos++]);
                    if ($t === 0) {
                        return $out;
                    }
                    $name = $this->str();
                    // Entities, structures and the light data are not needed: skipped without building arrays.
                    if (in_array($name, ['Entities', 'entities', 'structures', 'Structures', 'BlockLight', 'SkyLight', 'blockticks', 'fluid_ticks', 'block_ticks', 'PostProcessing', 'Lights', 'LiquidTicks', 'TileTicks', 'CarvingMasks', 'biomes', 'Biomes'], true)) {
                        $this->skip($t, $depth + 1);

                        continue;
                    }
                    $out[$name] = $this->tag($t, $depth + 1);
                }
                // no break
            case 11:
                $len = $this->len();
                $v = array_values(unpack('N' . $len, $d, $this->pos) ?: []);
                $this->pos += $len * 4;

                return $len === 0 ? [] : array_map(static fn ($n) => $n > 2147483647 ? $n - 4294967296 : $n, $v);
            case 12:
                $len = $this->len();
                $v = substr($d, $this->pos, $len * 8);
                $this->pos += $len * 8;

                return $v;
        }
        throw new RuntimeException('Unknown NBT tag ' . $type);
    }

    private function skip(int $type, int $depth): void
    {
        if ($depth > 32) {
            throw new RuntimeException('Chunk NBT too deep.');
        }
        $d = &$this->data;
        switch ($type) {
            case 1: $this->pos += 1;

                return;
            case 2: $this->pos += 2;

                return;
            case 3: case 5: $this->pos += 4;

                return;
            case 4: case 6: $this->pos += 8;

                return;
            case 7: $this->pos += $this->len();

                return;
            case 8: $this->str();

                return;
            case 9:
                $inner = ord($d[$this->pos++]);
                $len = $this->len();
                for ($i = 0; $i < $len; $i++) {
                    $this->skip($inner, $depth + 1);
                }

                return;
            case 10:
                while (($t = ord($d[$this->pos++])) !== 0) {
                    $this->str();
                    $this->skip($t, $depth + 1);
                }

                return;
            case 11: $this->pos += $this->len() * 4;

                return;
            case 12: $this->pos += $this->len() * 8;

                return;
        }
        throw new RuntimeException('Unknown NBT tag ' . $type);
    }

    private function len(): int
    {
        $v = unpack('N', $this->data, $this->pos)[1];
        $this->pos += 4;
        if ($v > 50_000_000) {
            throw new RuntimeException('Chunk NBT length out of range.');
        }

        return $v;
    }

    private function str(): string
    {
        $len = unpack('n', $this->data, $this->pos)[1];
        $this->pos += 2;
        $v = substr($this->data, $this->pos, $len);
        $this->pos += $len;

        return $v;
    }

    /* ------------------------------------------------------------------ colours */

    private static function invisible(string $name): bool
    {
        return in_array($name, ['air', 'cave_air', 'void_air', 'light', 'barrier', 'structure_void'], true);
    }

    private static function isWater(string $name): bool
    {
        return in_array($name, ['water', 'flowing_water', 'bubble_column', 'kelp', 'kelp_plant', 'seagrass', 'tall_seagrass'], true);
    }

    /** Map colour of a block. @return array{0: int, 1: int, 2: int} */
    public static function color(string $name): array
    {
        static $cache = [];
        if (isset($cache[$name])) {
            return $cache[$name];
        }
        $exact = [
            'void' => 0x0A0A0C, 'grass_block' => 0x7FB238, 'short_grass' => 0x6A9E2F, 'grass' => 0x6A9E2F, 'tall_grass' => 0x6A9E2F, 'fern' => 0x5E8F2A, 'large_fern' => 0x5E8F2A,
            'water' => 0x3F6BD8, 'flowing_water' => 0x3F6BD8, 'bubble_column' => 0x3F6BD8, 'kelp' => 0x2E5FBF, 'kelp_plant' => 0x2E5FBF, 'seagrass' => 0x2E5FBF, 'tall_seagrass' => 0x2E5FBF,
            'lava' => 0xE25A12, 'flowing_lava' => 0xE25A12, 'sand' => 0xDBCFA3, 'red_sand' => 0xBE6621, 'gravel' => 0x8A8480, 'clay' => 0xA4A8B8,
            'dirt' => 0x8B6343, 'coarse_dirt' => 0x7A5638, 'rooted_dirt' => 0x8B6343, 'podzol' => 0x6A4A28, 'mycelium' => 0x7B6A7E, 'farmland' => 0x734D2A, 'dirt_path' => 0x9C7F4A, 'grass_path' => 0x9C7F4A, 'mud' => 0x3C3A3E,
            'snow' => 0xF6FAFB, 'snow_block' => 0xF6FAFB, 'powder_snow' => 0xF6FAFB, 'ice' => 0x9DB8F6, 'packed_ice' => 0x8DB0F2, 'blue_ice' => 0x74A3F0, 'frosted_ice' => 0x9DB8F6,
            'stone' => 0x7D7D7D, 'cobblestone' => 0x6E6E6E, 'mossy_cobblestone' => 0x627A57, 'andesite' => 0x888888, 'diorite' => 0xBCBCBC, 'granite' => 0x9A6B57, 'tuff' => 0x6C6D66,
            'deepslate' => 0x505052, 'bedrock' => 0x333333, 'obsidian' => 0x1B1428, 'crying_obsidian' => 0x2B0E4E, 'calcite' => 0xDFE0DC, 'dripstone_block' => 0x86654F,
            'netherrack' => 0x6F3634, 'nether_wart_block' => 0x7A0E0E, 'warped_wart_block' => 0x167E86, 'crimson_nylium' => 0x8B1F1F, 'warped_nylium' => 0x2B7265, 'soul_sand' => 0x51402F, 'soul_soil' => 0x4A3A2C,
            'basalt' => 0x4B4A4F, 'blackstone' => 0x2B2629, 'glowstone' => 0xD6B76B, 'magma_block' => 0x8E3F1A, 'end_stone' => 0xDDDFA5, 'purpur_block' => 0xA97DA9, 'chorus_plant' => 0x5E3F5E,
            'sandstone' => 0xD8CB9B, 'red_sandstone' => 0xBA6828, 'terracotta' => 0x985E43, 'moss_block' => 0x5B7331, 'moss_carpet' => 0x5B7331, 'cactus' => 0x5D8B2E, 'sugar_cane' => 0x8DB960,
            'pumpkin' => 0xC37518, 'melon' => 0x72921E, 'hay_block' => 0xB59B21, 'lily_pad' => 0x208030, 'bamboo' => 0x5D8F2D, 'vine' => 0x3D6E1D, 'mangrove_roots' => 0x4A3B2A,
            'glass' => 0xC0DCE6, 'glass_pane' => 0xC0DCE6, 'bricks' => 0x965446, 'stone_bricks' => 0x7A7A7A, 'bookshelf' => 0x6B5233, 'crafting_table' => 0x8C6239,
            'chest' => 0x9E7432, 'barrel' => 0x7B5A33, 'furnace' => 0x5F5F5F, 'iron_block' => 0xDCDCDC, 'gold_block' => 0xF5D93B, 'diamond_block' => 0x63DBD5, 'emerald_block' => 0x2ACB5B,
            'torch' => 0xFFD84A, 'wall_torch' => 0xFFD84A, 'lantern' => 0xFFC960, 'redstone_wire' => 0xB01010, 'rail' => 0x8A7A62, 'prismarine' => 0x5BA394, 'sea_lantern' => 0xD5E6E0,
            'mushroom_stem' => 0xCBC4B9, 'brown_mushroom_block' => 0x956D51, 'red_mushroom_block' => 0xB2302D, 'sculk' => 0x0F2A33, 'amethyst_block' => 0x8662BF,
        ];
        $colors = [
            'white' => 0xE9ECEC, 'orange' => 0xF07613, 'magenta' => 0xBD44B3, 'light_blue' => 0x3AAFD9, 'yellow' => 0xF8C527, 'lime' => 0x70B919, 'pink' => 0xED8DAC,
            'gray' => 0x3E4447, 'light_gray' => 0x8E8E86, 'cyan' => 0x158991, 'purple' => 0x792AAC, 'blue' => 0x35399D, 'brown' => 0x724728, 'green' => 0x546D1B, 'red' => 0xA12722, 'black' => 0x141519,
        ];
        $wood = ['oak' => 0xA88754, 'spruce' => 0x6E4D2C, 'birch' => 0xC8B77A, 'jungle' => 0xA27350, 'acacia' => 0xA85A32, 'dark_oak' => 0x4C3220, 'mangrove' => 0x763631, 'cherry' => 0xE3B5AC, 'bamboo' => 0xC4AF51, 'crimson' => 0x6A344B, 'warped' => 0x2B6963, 'pale_oak' => 0xE3DADA];
        $hex = $exact[$name] ?? null;
        if ($hex === null) {
            // dyed blocks: wool, concrete, terracotta, glass, carpets, beds... ("light_gray_" before "gray_")
            foreach (array_merge(['light_gray', 'light_blue'], array_keys($colors)) as $c) {
                if (str_starts_with($name, $c . '_')) {
                    $hex = $colors[$c];
                    if (str_contains($name, 'terracotta')) {
                        $hex = self::mix($hex, 0x985E43, .45);
                    }
                    break;
                }
            }
        }
        if ($hex === null) {
            foreach ($wood as $w => $v) {
                if (str_starts_with($name, $w . '_')) {
                    if (str_contains($name, 'leaves')) {
                        $hex = ['cherry' => 0xE89AC0, 'birch' => 0x6A9442, 'spruce' => 0x3F6640, 'pale_oak' => 0xA3A89A][$w] ?? 0x4A7A26;
                    } elseif (str_contains($name, '_log') || str_contains($name, '_wood') || str_contains($name, '_stem') || str_contains($name, '_hyphae')) {
                        $hex = self::mix($v, 0x2A1E12, .35); // bark: darker than planks
                    } else {
                        $hex = $v;
                    }
                    break;
                }
            }
        }
        if ($hex === null) {
            $hex = match (true) {
                str_contains($name, 'leaves') => 0x4A7A26,
                str_contains($name, 'flower') || str_contains($name, 'tulip') || str_contains($name, 'poppy') || str_contains($name, 'dandelion') || str_contains($name, 'orchid') || str_contains($name, 'allium') || str_contains($name, 'daisy') || str_contains($name, 'rose') => 0x6FA03A,
                str_contains($name, 'deepslate') => 0x505052,
                str_contains($name, 'blackstone') => 0x2B2629,
                str_contains($name, 'ore') => 0x7A7A7A,
                str_contains($name, 'stone') || str_contains($name, 'cobble') => 0x7D7D7D,
                str_contains($name, 'sandstone') => 0xD8CB9B,
                str_contains($name, 'brick') => 0x8E5245,
                str_contains($name, 'copper') => 0xB8704E,
                str_contains($name, 'quartz') => 0xE8E2D8,
                str_contains($name, 'prismarine') => 0x5BA394,
                str_contains($name, 'nether') => 0x5C2A2A,
                str_contains($name, 'purpur') || str_contains($name, 'end_') => 0xA97DA9,
                str_contains($name, 'glass') => 0xC0DCE6,
                str_contains($name, 'ice') => 0x9DB8F6,
                str_contains($name, 'snow') => 0xF6FAFB,
                str_contains($name, 'coral') => 0xD05A80,
                str_contains($name, 'mushroom') => 0x9C7A5E,
                str_contains($name, 'carpet') || str_contains($name, 'wool') => 0xE9ECEC,
                default => 0x8F8F8F,
            };
        }

        return $cache[$name] = [($hex >> 16) & 255, ($hex >> 8) & 255, $hex & 255];
    }

    private static function mix(int $a, int $b, float $t): int
    {
        $c = static fn (int $x, int $s): int => ($x >> $s) & 255;
        $m = static fn (int $s) => (int) round($c($a, $s) * (1 - $t) + $c($b, $s) * $t);

        return ($m(16) << 16) | ($m(8) << 8) | $m(0);
    }

    /** Pre-1.13 block ids -> names (enough for colours and builds). */
    private const array LEGACY = [
        0 => 'air', 1 => 'stone', 2 => 'grass_block', 3 => 'dirt', 4 => 'cobblestone', 5 => 'oak_planks', 6 => 'oak_sapling', 7 => 'bedrock', 8 => 'water', 9 => 'water',
        10 => 'lava', 11 => 'lava', 12 => 'sand', 13 => 'gravel', 14 => 'gold_ore', 15 => 'iron_ore', 16 => 'coal_ore', 17 => 'oak_log', 18 => 'oak_leaves', 19 => 'yellow_wool',
        20 => 'glass', 21 => 'lapis_ore', 22 => 'lapis_block', 23 => 'dispenser', 24 => 'sandstone', 25 => 'note_block', 26 => 'bed', 27 => 'rail', 28 => 'rail', 29 => 'piston',
        30 => 'cobweb', 31 => 'short_grass', 32 => 'dead_bush', 33 => 'piston', 35 => 'white_wool', 37 => 'dandelion', 38 => 'poppy', 39 => 'brown_mushroom', 40 => 'red_mushroom',
        41 => 'gold_block', 42 => 'iron_block', 43 => 'stone_slab', 44 => 'stone_slab', 45 => 'bricks', 46 => 'tnt', 47 => 'bookshelf', 48 => 'mossy_cobblestone', 49 => 'obsidian',
        50 => 'torch', 51 => 'fire', 52 => 'spawner', 53 => 'oak_stairs', 54 => 'chest', 55 => 'redstone_wire', 56 => 'diamond_ore', 57 => 'diamond_block', 58 => 'crafting_table',
        59 => 'wheat', 60 => 'farmland', 61 => 'furnace', 62 => 'furnace', 63 => 'sign', 64 => 'door', 65 => 'ladder', 66 => 'rail', 67 => 'cobblestone_stairs', 68 => 'wall_sign',
        69 => 'lever', 70 => 'stone_pressure_plate', 71 => 'door', 72 => 'oak_pressure_plate', 73 => 'redstone_ore', 74 => 'redstone_ore', 75 => 'torch', 76 => 'torch', 77 => 'stone_button',
        78 => 'snow', 79 => 'ice', 80 => 'snow_block', 81 => 'cactus', 82 => 'clay', 83 => 'sugar_cane', 84 => 'jukebox', 85 => 'oak_fence', 86 => 'pumpkin', 87 => 'netherrack',
        88 => 'soul_sand', 89 => 'glowstone', 91 => 'pumpkin', 95 => 'white_stained_glass', 96 => 'trapdoor', 97 => 'stone', 98 => 'stone_bricks', 99 => 'brown_mushroom_block',
        100 => 'red_mushroom_block', 101 => 'iron_bars', 102 => 'glass_pane', 103 => 'melon', 106 => 'vine', 107 => 'oak_fence_gate', 108 => 'brick_stairs', 109 => 'stone_brick_stairs',
        110 => 'mycelium', 111 => 'lily_pad', 112 => 'nether_bricks', 116 => 'enchanting_table', 117 => 'brewing_stand', 118 => 'cauldron', 121 => 'end_stone', 123 => 'redstone_lamp',
        124 => 'redstone_lamp', 125 => 'oak_slab', 126 => 'oak_slab', 128 => 'sandstone_stairs', 129 => 'emerald_ore', 130 => 'ender_chest', 133 => 'emerald_block', 134 => 'spruce_planks',
        138 => 'beacon', 139 => 'cobblestone_wall', 145 => 'anvil', 146 => 'trapped_chest', 152 => 'redstone_block', 154 => 'hopper', 155 => 'quartz_block', 158 => 'dropper',
        159 => 'white_terracotta', 160 => 'glass_pane', 161 => 'acacia_leaves', 162 => 'acacia_log', 168 => 'prismarine', 169 => 'sea_lantern', 170 => 'hay_block', 171 => 'white_carpet',
        172 => 'terracotta', 173 => 'coal_block', 174 => 'packed_ice', 175 => 'sunflower', 176 => 'banner', 177 => 'banner', 179 => 'red_sandstone', 193 => 'door', 194 => 'door',
        195 => 'door', 196 => 'door', 197 => 'door', 198 => 'end_rod', 199 => 'chorus_plant', 201 => 'purpur_block', 208 => 'dirt_path', 213 => 'magma_block', 219 => 'shulker_box',
        251 => 'white_concrete', 252 => 'white_concrete_powder',
    ];
}
