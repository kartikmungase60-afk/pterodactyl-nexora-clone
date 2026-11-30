<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:5f4d59ca75
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

/**
 * Nexora AI: what it learned about an administrator's taste (1.72.0).
 *
 * One small JSON file per administrator in storage/nexora/ai-memory/ (never in the theme settings, so it is
 * not in exports or share codes). It holds the name they told, and a score per taste "token"
 * (colour:blue, corners:round, style:glass, look:Vercel, font:inter, mode:dark, glow:off ...):
 *   +1 for every change they keep, -2 when they undo it, +5 / -5 when they say "I like ..." / "I don't like ...".
 * Nexora AI uses it for vague wishes ("make something nice", "po mom ukusu"), for "surprise me" (never a
 * Look they disliked), for a theme without a colour (their favourite colour) and to greet them by name.
 */
final class ThemeAiMemory
{
    private const MAX_TOKENS = 120;

    /** @var array{name: string, likes: array<string, float>, turns: int, lang: string, updated: int} */
    private array $data;

    private function __construct(private int $userId, array $data)
    {
        $this->data = [
            'name' => mb_substr(is_string($data['name'] ?? null) ? $data['name'] : '', 0, 40),
            'likes' => array_map('floatval', array_filter(is_array($data['likes'] ?? null) ? $data['likes'] : [], 'is_numeric')),
            'turns' => (int) ($data['turns'] ?? 0),
            'lang' => is_string($data['lang'] ?? null) ? $data['lang'] : '',
            'updated' => (int) ($data['updated'] ?? 0),
        ];
    }

    public static function for(int $userId): self
    {
        $data = [];
        try {
            $file = self::file($userId);
            if (is_file($file)) {
                $json = json_decode((string) file_get_contents($file), true);
                $data = is_array($json) ? $json : [];
            }
        } catch (\Throwable) {
            $data = [];
        }

        return new self($userId, $data);
    }

    private static function dir(): string
    {
        return function_exists('storage_path') ? storage_path('nexora/ai-memory') : sys_get_temp_dir() . '/nexora-ai-memory';
    }

    private static function file(int $userId): string
    {
        return self::dir() . '/' . max(0, $userId) . '.json';
    }

    public function save(): void
    {
        try {
            $dir = self::dir();
            if (! is_dir($dir)) {
                @mkdir($dir, 0750, true);
            }
            $this->data['updated'] = time();
            file_put_contents(self::file($this->userId), json_encode($this->data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), LOCK_EX);
        } catch (\Throwable) {
            // Memory is a nice-to-have.
        }
    }

    public function name(): string
    {
        return $this->data['name'];
    }

    public function setName(string $name): void
    {
        $this->data['name'] = mb_substr(trim(strip_tags($name)), 0, 40);
    }

    public function setLang(string $lang): void
    {
        $this->data['lang'] = $lang;
        $this->data['turns']++;
    }

    public function lang(): string
    {
        return $this->data['lang'];
    }

    public function turns(): int
    {
        return $this->data['turns'];
    }

    /** @param list<string> $tokens */
    public function learn(array $tokens, float $weight): void
    {
        foreach (array_unique($tokens) as $t) {
            if (! is_string($t) || ! preg_match('/^[a-z]+:[\w .#+-]{1,40}$/u', $t)) {
                continue;
            }
            $this->data['likes'][$t] = max(-20.0, min(40.0, ($this->data['likes'][$t] ?? 0.0) + $weight));
            if (abs($this->data['likes'][$t]) < 0.01) {
                unset($this->data['likes'][$t]);
            }
        }
        // Keep the strongest feelings only.
        if (count($this->data['likes']) > self::MAX_TOKENS) {
            uasort($this->data['likes'], fn (float $a, float $b): int => abs($b) <=> abs($a));
            $this->data['likes'] = array_slice($this->data['likes'], 0, self::MAX_TOKENS, true);
        }
    }

    public function forget(): void
    {
        $this->data['likes'] = [];
        $this->data['name'] = '';
    }

    public function score(string $token): float
    {
        return $this->data['likes'][$token] ?? 0.0;
    }

    /** The favourite of a kind ("colour", "corners", "style"...), or null when nothing was liked enough. */
    public function favourite(string $kind, float $min = 2.0): ?string
    {
        $best = null;
        $bestScore = $min;
        foreach ($this->data['likes'] as $t => $s) {
            if (str_starts_with($t, $kind . ':') && $s >= $bestScore) {
                $best = substr($t, strlen($kind) + 1);
                $bestScore = $s;
            }
        }

        return $best;
    }

    /** @return list<string> liked (score > 0) or disliked (< 0) tokens, strongest first */
    public function tokens(bool $liked, int $limit = 8, float $min = 1.5): array
    {
        $list = array_filter($this->data['likes'], fn (float $s): bool => $liked ? $s >= $min : $s <= -$min);
        uasort($list, fn (float $a, float $b): int => $liked ? $b <=> $a : $a <=> $b);

        return array_slice(array_keys($list), 0, $limit);
    }

    /** For the editor: who it is talking to and the strongest likes / dislikes. @return array{name: string, likes: list<string>, dislikes: list<string>, count: int} */
    public function summary(): array
    {
        return [
            'name' => $this->data['name'],
            'likes' => $this->tokens(true, 6),
            'dislikes' => $this->tokens(false, 4),
            'count' => count(array_filter($this->data['likes'], fn (float $s): bool => abs($s) >= 1.5)) + ($this->data['name'] !== '' ? 1 : 0),
        ];
    }
}
