<?php
/* nxw:NXW-DF8D8908298B */

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:6f653be3fd
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use RuntimeException;

/**
 * Minimal reader for Minecraft's NBT format (player data files). Gzip / zlib compressed
 * or raw, big endian. Compounds become associative arrays, lists become lists.
 */
final class Nbt
{
    private const int MAX_DEPTH = 64;

    private const int MAX_ITEMS = 200000;

    private string $data = '';

    private int $pos = 0;

    private int $count = 0;

    /** @return array<string, mixed> the root compound */
    public static function decode(string $raw): array
    {
        if (str_starts_with($raw, "\x1f\x8b")) {
            $raw = @gzdecode($raw, 32 * 1024 * 1024);
        } elseif ($raw !== '' && ord($raw[0]) === 0x78) {
            $raw = @gzuncompress($raw, 32 * 1024 * 1024);
        }
        if (! is_string($raw) || $raw === '') {
            throw new RuntimeException('The player file could not be decompressed.');
        }

        $reader = new self();
        $reader->data = $raw;

        $type = $reader->byte();
        if ($type !== 10) {
            throw new RuntimeException('Not a player data file.');
        }
        $reader->string(); // root name

        return $reader->payload(10, 0);
    }

    private function payload(int $type, int $depth): mixed
    {
        if ($depth > self::MAX_DEPTH || ++$this->count > self::MAX_ITEMS) {
            throw new RuntimeException('The player file is too complex.');
        }

        switch ($type) {
            case 1:
                $v = $this->byte();

                return $v > 127 ? $v - 256 : $v;
            case 2:
                $v = unpack('n', $this->read(2))[1];

                return $v > 32767 ? $v - 65536 : $v;
            case 3:
                return $this->int();
            case 4:
                $hi = $this->int();
                $lo = unpack('N', $this->read(4))[1];

                return PHP_INT_SIZE >= 8 ? ($hi << 32) | $lo : (float) $hi * 4294967296 + $lo;
            case 5:
                return round((float) unpack('G', $this->read(4))[1], 4);
            case 6:
                return (float) unpack('E', $this->read(8))[1];
            case 7:
                $len = $this->length();
                $this->read($len);

                return ['_bytes' => $len];
            case 8:
                return $this->string();
            case 9:
                $inner = $this->byte();
                $len = $this->length();
                $list = [];
                for ($i = 0; $i < $len; $i++) {
                    $list[] = $this->payload($inner, $depth + 1);
                }

                return $list;
            case 10:
                $out = [];
                while (true) {
                    $t = $this->byte();
                    if ($t === 0) {
                        break;
                    }
                    $name = $this->string();
                    $out[$name] = $this->payload($t, $depth + 1);
                }

                return $out;
            case 11:
                $len = $this->length();
                $list = [];
                for ($i = 0; $i < $len; $i++) {
                    $list[] = $this->int();
                }

                return $list;
            case 12:
                $len = $this->length();
                $list = [];
                for ($i = 0; $i < $len; $i++) {
                    $list[] = $this->payload(4, $depth + 1);
                }

                return $list;
            default:
                throw new RuntimeException('Unknown NBT tag ' . $type . '.');
        }
    }

    private function read(int $n): string
    {
        if ($n < 0 || $this->pos + $n > strlen($this->data)) {
            throw new RuntimeException('The player file is truncated.');
        }
        $chunk = substr($this->data, $this->pos, $n);
        $this->pos += $n;

        return $chunk;
    }

    private function byte(): int
    {
        return ord($this->read(1));
    }

    private function int(): int
    {
        $v = unpack('N', $this->read(4))[1];

        return $v > 2147483647 ? $v - 4294967296 : $v;
    }

    private function length(): int
    {
        $len = $this->int();
        if ($len < 0 || $len > 10_000_000) {
            throw new RuntimeException('Invalid length in the player file.');
        }

        return $len;
    }

    private function string(): string
    {
        $len = unpack('n', $this->read(2))[1];

        return $this->read($len);
    }
}
