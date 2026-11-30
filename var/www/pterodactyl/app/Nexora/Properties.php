<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:e0c98111a3
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

/**
 * Java .properties reader / writer for server.properties. Keeps comments, blank lines
 * and the order of keys; values are written with \uXXXX escapes (ISO-8859-1 file).
 */
final class Properties
{
    /** @return array<string, string> key => value (unescaped), in file order */
    public static function parse(string $text): array
    {
        $out = [];
        foreach (self::logicalLines($text) as $line) {
            [$key, $value] = self::split($line['text']) ?? [null, null];
            if ($key !== null) {
                $out[$key] = $value;
            }
        }

        return $out;
    }

    /**
     * Applies new values to the file text: existing keys are replaced in place, new keys
     * are appended. Comments and everything else stay as they are.
     *
     * @param  array<string, string>  $values
     */
    public static function update(string $text, array $values): string
    {
        $lines = self::logicalLines($text);
        $done = [];
        $result = [];
        foreach ($lines as $line) {
            $pair = self::split($line['text']);
            if ($pair !== null && array_key_exists($pair[0], $values)) {
                $result[] = self::escapeKey($pair[0]) . '=' . self::escape($values[$pair[0]]);
                $done[$pair[0]] = true;
                continue;
            }
            $result[] = $line['raw'];
        }
        while ($result !== [] && trim((string) end($result)) === '') {
            array_pop($result);
        }
        foreach ($values as $key => $value) {
            if (! isset($done[$key])) {
                $result[] = self::escapeKey($key) . '=' . self::escape($value);
            }
        }

        return implode("\n", $result) . "\n";
    }

    public static function escape(string $value): string
    {
        $out = '';
        $chars = preg_split('//u', $value, -1, PREG_SPLIT_NO_EMPTY) ?: [];
        foreach ($chars as $i => $ch) {
            switch ($ch) {
                case '\\': $out .= '\\\\'; break;
                case "\n": $out .= '\\n'; break;
                case "\r": $out .= '\\r'; break;
                case "\t": $out .= '\\t'; break;
                case "\f": $out .= '\\f'; break;
                case '=': case ':': case '#': case '!':
                    $out .= '\\' . $ch; break;
                case ' ':
                    $out .= $i === 0 ? '\\ ' : ' '; break;
                default:
                    $code = mb_ord($ch, 'UTF-8');
                    if ($code < 0x20 || $code > 0x7E) {
                        if ($code > 0xFFFF) {
                            $code -= 0x10000;
                            $out .= sprintf('\\u%04X\\u%04X', 0xD800 + ($code >> 10), 0xDC00 + ($code & 0x3FF));
                        } else {
                            $out .= sprintf('\\u%04X', $code);
                        }
                    } else {
                        $out .= $ch;
                    }
            }
        }

        return $out;
    }

    private static function escapeKey(string $key): string
    {
        return str_replace([' ', '=', ':'], ['\\ ', '\\=', '\\:'], $key);
    }

    /** @return list<array{raw: string, text: string}> lines with continuations joined */
    private static function logicalLines(string $text): array
    {
        $text = str_replace(["\r\n", "\r"], "\n", $text);
        if (str_starts_with($text, "\xEF\xBB\xBF")) {
            $text = substr($text, 3);
        }
        $physical = explode("\n", $text);
        if (end($physical) === '') {
            array_pop($physical);
        }

        $out = [];
        $count = count($physical);
        for ($i = 0; $i < $count; $i++) {
            $raw = $physical[$i];
            $logical = ltrim($raw);
            $trimmed = $logical;
            if ($trimmed === '' || $trimmed[0] === '#' || $trimmed[0] === '!') {
                $out[] = ['raw' => $raw, 'text' => ''];
                continue;
            }
            while (self::continues($logical) && $i + 1 < $count) {
                $logical = substr($logical, 0, -1) . ltrim($physical[++$i]);
                $raw .= "\n" . $physical[$i];
            }
            $out[] = ['raw' => $raw, 'text' => $logical];
        }

        return $out;
    }

    private static function continues(string $line): bool
    {
        $n = 0;
        for ($i = strlen($line) - 1; $i >= 0 && $line[$i] === '\\'; $i--) {
            $n++;
        }

        return $n % 2 === 1;
    }

    /** @return array{0: string, 1: string}|null */
    private static function split(string $line): ?array
    {
        if ($line === '') {
            return null;
        }
        $len = strlen($line);
        $i = 0;
        $key = '';
        while ($i < $len) {
            $c = $line[$i];
            if ($c === '\\' && $i + 1 < $len) {
                $key .= $c . $line[$i + 1];
                $i += 2;
                continue;
            }
            if ($c === '=' || $c === ':' || $c === ' ' || $c === "\t" || $c === "\f") {
                break;
            }
            $key .= $c;
            $i++;
        }
        while ($i < $len && ($line[$i] === ' ' || $line[$i] === "\t" || $line[$i] === "\f")) {
            $i++;
        }
        if ($i < $len && ($line[$i] === '=' || $line[$i] === ':')) {
            $i++;
        }
        while ($i < $len && ($line[$i] === ' ' || $line[$i] === "\t" || $line[$i] === "\f")) {
            $i++;
        }

        return [self::unescape($key), self::unescape(substr($line, $i))];
    }

    private static function unescape(string $s): string
    {
        $out = '';
        $len = strlen($s);
        for ($i = 0; $i < $len; $i++) {
            $c = $s[$i];
            if ($c !== '\\' || $i + 1 >= $len) {
                $out .= $c;
                continue;
            }
            $n = $s[++$i];
            switch ($n) {
                case 'n': $out .= "\n"; break;
                case 'r': $out .= "\r"; break;
                case 't': $out .= "\t"; break;
                case 'f': $out .= "\f"; break;
                case 'u':
                    $hex = substr($s, $i + 1, 4);
                    if (strlen($hex) === 4 && ctype_xdigit($hex)) {
                        $code = hexdec($hex);
                        $i += 4;
                        // surrogate pair
                        if ($code >= 0xD800 && $code <= 0xDBFF && substr($s, $i + 1, 2) === '\\u' && ctype_xdigit(substr($s, $i + 3, 4))) {
                            $low = hexdec(substr($s, $i + 3, 4));
                            if ($low >= 0xDC00 && $low <= 0xDFFF) {
                                $code = 0x10000 + (($code - 0xD800) << 10) + ($low - 0xDC00);
                                $i += 6;
                            }
                        }
                        $out .= mb_chr((int) $code, 'UTF-8') ?: '';
                    } else {
                        $out .= 'u';
                    }
                    break;
                default:
                    $out .= $n;
            }
        }

        return $out;
    }
}
