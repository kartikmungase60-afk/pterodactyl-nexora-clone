<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:03ca989b42
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

/**
 * Minecraft Java "server list ping" (what the multiplayer screen does): online / max
 * players, a sample of player names, version and MOTD. Returns null when unreachable.
 */
final class MinecraftPing
{
    /** @return array{online: int, max: int, sample: list<array{name: string, id: string}>, version: string, motd: string, latency: int}|null */
    public static function query(string $host, int $port, float $timeout = 2.5): ?array
    {
        $start = microtime(true);
        $socket = @fsockopen($host, $port, $errno, $errstr, $timeout);
        if (! $socket) {
            return null;
        }
        stream_set_timeout($socket, (int) ceil($timeout));

        try {
            $hostBytes = $host;
            $handshake = self::varint(0x00) . self::varint(767) . self::varint(strlen($hostBytes)) . $hostBytes . pack('n', $port) . self::varint(1);
            fwrite($socket, self::varint(strlen($handshake)) . $handshake);
            fwrite($socket, self::varint(1) . self::varint(0x00));

            $length = self::readVarint($socket);
            if ($length < 1 || $length > 2_000_000) {
                return null;
            }
            $packetId = self::readVarint($socket);
            if ($packetId !== 0x00) {
                return null;
            }
            $jsonLength = self::readVarint($socket);
            if ($jsonLength < 1 || $jsonLength > 2_000_000) {
                return null;
            }
            $json = '';
            while (strlen($json) < $jsonLength) {
                $chunk = fread($socket, $jsonLength - strlen($json));
                if ($chunk === false || $chunk === '') {
                    $meta = stream_get_meta_data($socket);
                    if ($meta['timed_out'] || feof($socket)) {
                        return null;
                    }
                    continue;
                }
                $json .= $chunk;
            }
        } finally {
            fclose($socket);
        }

        $data = json_decode($json, true);
        if (! is_array($data)) {
            return null;
        }

        $sample = [];
        foreach ($data['players']['sample'] ?? [] as $p) {
            if (isset($p['name']) && is_string($p['name']) && ! str_contains($p['name'], '§')) {
                $sample[] = ['name' => $p['name'], 'id' => (string) ($p['id'] ?? '')];
            }
        }

        return [
            'online' => (int) ($data['players']['online'] ?? 0),
            'max' => (int) ($data['players']['max'] ?? 0),
            'sample' => $sample,
            'version' => is_array($data['version'] ?? null) ? (string) ($data['version']['name'] ?? '') : '',
            'motd' => self::text($data['description'] ?? ''),
            'latency' => (int) round((microtime(true) - $start) * 1000),
        ];
    }

    /** Flattens a chat component (string or JSON object) into legacy "§" text. */
    private static function text(mixed $c): string
    {
        if (is_string($c)) {
            return $c;
        }
        if (! is_array($c)) {
            return '';
        }
        $out = (string) ($c['text'] ?? '');
        foreach ($c['extra'] ?? [] as $e) {
            $out .= self::text($e);
        }

        return $out;
    }

    private static function varint(int $value): string
    {
        $out = '';
        $value &= 0xFFFFFFFF;
        do {
            $byte = $value & 0x7F;
            $value >>= 7;
            if ($value !== 0) {
                $byte |= 0x80;
            }
            $out .= chr($byte);
        } while ($value !== 0);

        return $out;
    }

    /** @param resource $socket */
    private static function readVarint($socket): int
    {
        $value = 0;
        for ($i = 0; $i < 5; $i++) {
            $c = fgetc($socket);
            if ($c === false) {
                return -1;
            }
            $byte = ord($c);
            $value |= ($byte & 0x7F) << (7 * $i);
            if (($byte & 0x80) === 0) {
                return $value;
            }
        }

        return -1;
    }
}
