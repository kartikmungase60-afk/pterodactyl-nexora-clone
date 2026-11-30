<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:ce926097bf
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

/**
 * AI Designer of the Theme Editor (1.70.0).
 *
 * The admin describes the look they want, in any language ("dark gaming look with neon green",
 * "napravi svetlu temu sa plavom bojom", ...). The AI gets the list of every design setting of the theme
 * with its type, allowed values and current value, and answers with a JSON object of the settings to
 * change. Nothing is saved here: every value is checked against the schema (the same rules the Theme
 * Editor saves with) and sent back to the editor, which applies it like a normal edit: live preview,
 * one undo step, and the admin presses Save.
 *
 * Uses the AI service of the AI Assistant addon (Gemini, OpenAI, Claude, OpenRouter, Groq, Mistral,
 * DeepSeek or an own server). The chat for users does not have to be switched on for this.
 */
final class ThemeAi
{
    /** Sections of the Theme Editor the AI may change (design only: no addons, keys, SEO or eggs). */
    public const SECTIONS = ['brand', 'theme', 'background', 'look', 'layout', 'sidebar', 'dashboard', 'server', 'console', 'auth', 'preloader', 'errors'];

    /** Field types the AI can set. Images can only be removed (''), never set: it can not upload files. */
    private const TYPES = ['toggle', 'color', 'range', 'select', 'choice', 'text', 'textarea', 'image', 'brandstyle'];

    /** Settings the AI never touches even inside the sections above (links, behaviour, not looks). */
    private const DENY = ['discord_link', 'preloader_paths', 'con_keywords', 'con_quick_list', 'auth_youtube'];

    public const CSS_START = '/* ==== Nexora AI Designer: start (the AI rewrites this block) ==== */';
    public const CSS_END = '/* ==== Nexora AI Designer: end ==== */';

    private const MAX_CSS = 8000;

    public function __construct(private AiAssistant $ai) {}

    /* ------------------------------------------------------------------ catalog */

    /**
     * The settings the AI may change: key => [field, section id, section title, heading].
     *
     * @return array<string, array{field: array<string, mixed>, section: string, title: string, heading: string}>
     */
    public static function catalog(): array
    {
        static $out = null;
        if ($out !== null) {
            return $out;
        }
        $out = [];
        foreach (NexoraSchema::sections() as $section) {
            if (! in_array($section['id'], self::SECTIONS, true)) {
                continue;
            }
            $heading = '';
            foreach ($section['fields'] as $field) {
                if (($field['type'] ?? '') === 'heading') {
                    $heading = (string) ($field['label'] ?? '');
                    continue;
                }
                $key = $field['key'] ?? null;
                if (! is_string($key) || ! in_array($field['type'] ?? '', self::TYPES, true) || in_array($key, self::DENY, true) || ! empty($field['hidden'])) {
                    continue;
                }
                $out[$key] = ['field' => $field, 'section' => (string) $section['id'], 'title' => (string) $section['title'], 'heading' => $heading];
            }
        }

        return $out;
    }

    /** One line per setting: key (type, allowed values) "label" = current value. */
    private static function catalogText(array $values): string
    {
        $lines = [];
        $lastSection = '';
        $lastHeading = '';
        foreach (self::catalog() as $key => $c) {
            $f = $c['field'];
            if ($c['section'] !== $lastSection) {
                $lines[] = '';
                $lines[] = '## ' . $c['title'] . ' [section: ' . $c['section'] . ']';
                $lastSection = $c['section'];
                $lastHeading = '';
            }
            if ($c['heading'] !== '' && $c['heading'] !== $lastHeading) {
                $lines[] = '### ' . $c['heading'];
                $lastHeading = $c['heading'];
            }
            $type = match ($f['type']) {
                'toggle' => 'toggle 0/1',
                'color' => 'color #rrggbb',
                'range' => 'number ' . $f['min'] . '..' . $f['max'] . (fmod((float) ($f['step'] ?? 1), 1.0) !== 0.0 ? ' step ' . $f['step'] : ''),
                'select', 'choice' => 'one of: ' . implode('|', array_map('strval', array_keys((array) ($f['options'] ?? [])))),
                'brandstyle' => 'brand name style, one of: ' . implode('|', array_keys(NexoraSchema::brandPresets())) . ' (sets font, effect and badge together)',
                'image' => 'image: only "" to remove it',
                'textarea' => 'text, max ' . (int) ($f['max'] ?? 600),
                default => 'text, max ' . (int) ($f['max'] ?? 120),
            };
            $current = (string) ($values[$key] ?? $f['default'] ?? '');
            $current = mb_strlen($current) > 80 ? mb_substr($current, 0, 77) . '...' : $current;
            $when = '';
            if (! empty($f['when'])) {
                $when = ' {only when ' . $f['when'] . '=1}';
            } elseif (! empty($f['when_value'])) {
                $when = ' {only when ' . $f['when_value'][0] . '=' . implode('|', (array) $f['when_value'][1]) . '}';
            }
            $lines[] = '- ' . $key . ' (' . $type . ') "' . trim((string) ($f['label'] ?? '')) . '"' . $when . ' = ' . json_encode($current, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        }

        return ltrim(implode("\n", $lines));
    }

    /** @param array<string, string> $values current (also unsaved) values of the editor */
    private function system(array $values, string $brand): string
    {
        $looks = [];
        foreach (NexoraSchema::looks() as $name => $look) {
            $looks[] = '- ' . $name . ' [' . implode(', ', $look['tags']) . ']: ' . $look['description'];
        }
        $css = self::cssBlock((string) ($values['custom_css'] ?? ''));

        return implode("\n", [
            'You are Nexora AI Designer, the design assistant built into the Theme Editor of the Nexora theme for the Pterodactyl game panel of "' . $brand . '".',
            'The administrator describes how the panel should look. You restyle it by changing the theme settings listed below. Your changes are shown live in the editor\'s preview; the administrator reviews them and presses Save.',
            '',
            'LANGUAGE: the administrator may write in any language (English, Serbian, Croatian, Bosnian, German, Spanish, ...). Write "reply" in the language of their last message. Setting keys and values always stay exactly as listed.',
            '',
            'ANSWER FORMAT: only one JSON object, no markdown, no code fences, no text around it:',
            '{"reply": "...", "look": "", "changes": {"setting_key": "value"}, "css": null}',
            '- reply: 1-4 short friendly sentences: what you changed and why, and a tip for the next step. No lists of keys.',
            '- look: "" or the exact name of one Look below. A Look resets ALL colours, corners, cards, sidebar, glow, font, charts, notifications and sign in layout to that Look first, then your "changes" are applied on top. Use it only when the administrator wants a whole new style; for small requests use "".',
            '- changes: only keys from the settings list, every value a string. Colours are "#rrggbb". Toggles are "1" or "0". Numbers stay inside their range. Select values must be exactly one of the listed options.',
            '- css: null = keep the CSS block as it is, "" = remove it, or CSS text that REPLACES your whole previous block. Use CSS only for what no setting can do. Prefer the theme variables: var(--primary), var(--accent), var(--background), var(--card), var(--popover), var(--border), var(--foreground), var(--muted-foreground), var(--radius), var(--sidebar). No @import, no external URLs, no <tags>.',
            '',
            'DESIGN RULES:',
            '- Change exactly what was asked, and everything needed to make it look right (e.g. a new brand colour also fits the accent, the glow and the active sidebar item). Do not touch unrelated settings, texts or names unless asked.',
            '- Readable contrast: text (color_foreground) on background and cards at least 7:1, muted text at least 4.5:1, text on the primary colour readable. Dark mode backgrounds, cards, raised surfaces and borders get slightly lighter in that order.',
            '- When you change the dark mode palette, keep the light mode colours (light_*) in the same family so light mode still matches.',
            '- A setting marked {only when X=1} only works when X is on: also turn X on (the editor does it for you if you forget).',
            '- You can not upload or create images or logos. If asked, say where they upload it themselves (Brand -> Logo, Background -> image, Sign In Page -> image) and do the rest.',
            '- "Undo", "go back", "like before": restore the earlier values you can see in the conversation.',
            '- Never put API keys, passwords, links to other sites or scripts anywhere.',
            '- If the request is not about the look of the panel, answer in "reply" and leave changes empty.',
            '',
            'LOOKS (whole styles):',
            implode("\n", $looks),
            '',
            'SETTINGS (key (type) "label" = current value):',
            self::catalogText($values),
            '',
            'YOUR CURRENT CSS BLOCK: ' . ($css === '' ? '(none)' : "\n" . mb_substr($css, 0, 3000)),
        ]);
    }

    /* ------------------------------------------------------------------ the request */

    /**
     * @param list<array{role: string, content: string}> $history earlier messages of this chat
     * @param array<string, mixed>                        $values  the editor's current (unsaved) values
     *
     * @return array{reply: string, look: string, values: array<string, string>, changes: list<array<string, string>>, skipped: list<string>, css: ?string, tokens: int}
     */
    public function design(string $message, array $history, array $values, string $brand): array
    {
        $values = array_map(static fn ($v): string => is_scalar($v) ? (string) $v : '', array_intersect_key($values, NexoraSchema::defaults()));
        $values += NexoraSchema::defaults();

        $messages = self::conversation($history, $message);
        $system = $this->system($values, $brand);
        $result = $this->ai->chat($system, $messages, 4000);
        $tokens = $result['tokens'];
        $json = self::parse($result['text']);
        if ($json === null) {
            // One more try, with the broken answer pointed out.
            $messages[] = ['role' => 'assistant', 'content' => mb_substr($result['text'], 0, 4000)];
            $messages[] = ['role' => 'user', 'content' => 'That was not one valid JSON object. Answer again with ONLY the JSON object in the required format.'];
            $result = $this->ai->chat($system, $messages, 4000);
            $tokens += $result['tokens'];
            $json = self::parse($result['text']);
        }
        if ($json === null) {
            throw new AiException('The AI did not answer in the expected format. Try again, or pick a stronger model in Addons -> AI Assistant.');
        }

        return $this->apply($json, $values) + ['tokens' => $tokens];
    }

    /**
     * Earlier messages + the new one, alternating and starting with the user, as the AI services want it.
     *
     * @param array<int, mixed> $history
     * @return list<array{role: 'user'|'assistant', content: string}>
     */
    private static function conversation(array $history, string $message): array
    {
        $out = [];
        foreach (array_slice($history, -12) as $m) {
            if (! is_array($m)) {
                continue;
            }
            $role = ($m['role'] ?? '') === 'assistant' ? 'assistant' : 'user';
            $content = trim(mb_substr(is_string($m['content'] ?? null) ? $m['content'] : '', 0, 3000));
            if ($content === '') {
                continue;
            }
            if ($out !== [] && $out[count($out) - 1]['role'] === $role) {
                $out[count($out) - 1]['content'] .= "\n\n" . $content;
                continue;
            }
            $out[] = ['role' => $role, 'content' => $content];
        }
        while ($out !== [] && $out[0]['role'] !== 'user') {
            array_shift($out);
        }
        if ($out !== [] && $out[count($out) - 1]['role'] === 'user') {
            $out[count($out) - 1]['content'] .= "\n\n" . $message;
        } else {
            $out[] = ['role' => 'user', 'content' => $message];
        }

        return $out;
    }

    /** The JSON object in the answer (also inside ```json fences or with text around it). @return array<string, mixed>|null */
    public static function parse(string $text): ?array
    {
        $text = trim((string) preg_replace('~^```(?:json)?\s*|\s*```$~i', '', trim($text)));
        $start = strpos($text, '{');
        $end = strrpos($text, '}');
        if ($start === false || $end === false || $end <= $start) {
            return null;
        }
        $json = json_decode(substr($text, $start, $end - $start + 1), true);

        return is_array($json) ? $json : null;
    }

    /* ------------------------------------------------------------------ checking the answer */

    /**
     * Turns the AI's answer into checked values: the Look (when one was picked), then the changes, then the
     * switches the changed settings need. Every value goes through the same rules as the Theme Editor.
     *
     * @param array<string, mixed>  $json
     * @param array<string, string> $values
     * @return array{reply: string, look: string, values: array<string, string>, changes: list<array<string, string>>, skipped: list<string>, css: ?string}
     */
    public function apply(array $json, array $values, bool $everything = false): array
    {
        // Nexora AI (built in) may change every setting of the theme; an AI service only the design.
        $catalog = $everything ? ThemeAiFields::catalog() + self::catalog() : self::catalog();
        $defaults = NexoraSchema::defaults();
        $new = [];
        $skipped = [];

        // 1. The Look: same as clicking it in Brand Studio.
        $look = is_string($json['look'] ?? null) ? trim($json['look']) : '';
        $looks = NexoraSchema::looks();
        if ($look !== '' && ! isset($looks[$look])) {
            $match = array_values(array_filter(array_keys($looks), fn (string $n): bool => strcasecmp($n, $look) === 0));
            $look = $match[0] ?? '';
        }
        if ($look !== '') {
            foreach (NexoraSchema::lookKeys() as $k) {
                if (array_key_exists($k, $defaults)) {
                    $new[$k] = $defaults[$k];
                }
            }
            foreach ($looks[$look]['values'] as $k => $v) {
                $new[$k] = (string) $v;
            }
            $new['look_preset'] = $look;
            $new['preset'] = 'Custom';
        }

        // 2. The changes.
        $changes = is_array($json['changes'] ?? null) ? $json['changes'] : [];
        foreach (array_slice($changes, 0, 250, true) as $key => $raw) {
            $key = (string) $key;
            if (! isset($catalog[$key])) {
                $skipped[] = $key;
                continue;
            }
            $value = self::clean($catalog[$key]['field'], $raw);
            if ($value === null) {
                $skipped[] = $key;
                continue;
            }
            $new[$key] = $value;
            // A brand name style sets its whole group, as a click in the gallery does. Own brand_* changes in the same answer win.
            if ($key === 'brand_preset') {
                foreach (NexoraSchema::brandPresets()[$value]['values'] ?? [] as $k => $v) {
                    if (! array_key_exists($k, $changes)) {
                        $new[$k] = (string) $v;
                    }
                }
            }
        }

        // 3. A setting that only works while a switch is on: turn the switch on.
        $final = array_merge($values, $new);
        foreach (array_keys($new) as $key) {
            $f = $catalog[$key]['field'] ?? null;
            if ($f === null) {
                continue;
            }
            // The switch itself was set in the same answer (e.g. a reset): that choice wins.
            $switch = ! empty($f['when']) ? $f['when'] : ($f['when_value'][0] ?? ($f['when_not'][0] ?? null));
            if ($switch !== null && array_key_exists($switch, $new)) {
                continue;
            }
            if (! empty($f['when']) && isset($catalog[$f['when']]) && ($final[$f['when']] ?? '') !== '1') {
                $new[$f['when']] = '1';
                $final[$f['when']] = '1';
            } elseif (! empty($f['when_value']) && isset($catalog[$f['when_value'][0]]) && ! in_array($final[$f['when_value'][0]] ?? '', array_map('strval', (array) $f['when_value'][1]), true)) {
                $new[$f['when_value'][0]] = (string) ((array) $f['when_value'][1])[0];
                $final[$f['when_value'][0]] = (string) ((array) $f['when_value'][1])[0];
            } elseif (! empty($f['when_not']) && isset($catalog[$f['when_not'][0]]) && ($final[$f['when_not'][0]] ?? '') === (string) $f['when_not'][1]) {
                // e.g. a top bar background while the bar is "classic": the first other choice.
                $other = array_values(array_diff(array_map('strval', array_keys((array) ($catalog[$f['when_not'][0]]['field']['options'] ?? []))), [(string) $f['when_not'][1]]));
                if ($other !== [] && ! array_key_exists($f['when_not'][0], $new)) {
                    $new[$f['when_not'][0]] = $other[0];
                    $final[$f['when_not'][0]] = $other[0];
                }
            }
        }

        // Own colours: the palette is not one of the presets anymore.
        if ($look === '' && array_filter(array_keys($new), fn (string $k): bool => str_starts_with($k, 'color_')) !== []) {
            $new['preset'] = 'Custom';
        }

        // A named colour preset (the built-in engine's reset gives "Default" back).
        if (is_string($json['preset'] ?? null) && array_key_exists($json['preset'], NexoraSchema::presets())) {
            $new['preset'] = $json['preset'];
        }

        // 4. The AI's CSS block inside Custom CSS.
        $css = null;
        if (array_key_exists('css', $json) && $json['css'] !== null && is_string($json['css'])) {
            $css = self::withCssBlock((string) ($values['custom_css'] ?? ''), self::cleanCss($json['css']));
            if ($css !== (string) ($values['custom_css'] ?? '')) {
                $new['custom_css'] = $css;
            } else {
                $css = null;
            }
        }

        // Only what really changes.
        $new = array_filter($new, fn (string $v, string $k): bool => ($values[$k] ?? null) !== $v, ARRAY_FILTER_USE_BOTH);

        $list = [];
        foreach ($new as $key => $v) {
            $c = $catalog[$key] ?? null;
            $list[] = [
                'key' => $key,
                'label' => $c ? trim((string) ($c['field']['label'] ?? $key)) : ($key === 'custom_css' ? 'Custom CSS' : ($key === 'look_preset' ? 'Look' : ($key === 'preset' ? 'Colour Preset' : $key))),
                'section' => $c['section'] ?? ($key === 'custom_css' ? 'css' : ($key === 'look_preset' ? 'studio' : 'theme')),
                'addon' => (string) ($c['addon'] ?? ''),
                'section_title' => ! empty($c['addon_title']) ? $c['addon_title'] : ($c['title'] ?? ($key === 'custom_css' ? 'Custom CSS' : ($key === 'look_preset' ? 'Brand Studio' : 'Theme'))),
                'type' => $c ? (string) $c['field']['type'] : 'text',
                'before' => mb_substr((string) ($values[$key] ?? ''), 0, 200),
                'after' => mb_substr($v, 0, 200),
            ];
        }

        $reply = is_string($json['reply'] ?? null) ? trim(strip_tags($json['reply'])) : '';

        return [
            'reply' => mb_substr($reply !== '' ? $reply : ($new === [] ? 'Nothing needed to change.' : 'Done. Have a look at the preview.'), 0, 2000),
            'look' => $look,
            'values' => $new,
            'changes' => $list,
            'skipped' => array_values(array_unique(array_map(fn (string $k): string => mb_substr($k, 0, 60), $skipped))),
            'css' => $css,
        ];
    }

    /** The same rules NexoraSettings saves with, a little friendlier for what an AI writes. */
    public static function clean(array $field, mixed $raw): ?string
    {
        if (is_bool($raw)) {
            $raw = $raw ? '1' : '0';
        }
        if (! is_scalar($raw)) {
            return null;
        }
        $value = trim((string) $raw);

        switch ($field['type']) {
            case 'brandstyle':
                foreach (NexoraSchema::brandPresets() as $id => $p) {
                    if (strcasecmp($id, $value) === 0 || strcasecmp($p['label'], $value) === 0) {
                        return $id;
                    }
                }

                return null;
            case 'toggle':
                return in_array(strtolower($value), ['1', 'true', 'on', 'yes'], true) ? '1' : (in_array(strtolower($value), ['0', 'false', 'off', 'no', ''], true) ? '0' : null);
            case 'color':
                if (preg_match('/^#?([0-9a-f])([0-9a-f])([0-9a-f])$/i', $value, $m)) {
                    $value = '#' . $m[1] . $m[1] . $m[2] . $m[2] . $m[3] . $m[3];
                }
                if (preg_match('/^#?([0-9a-f]{6})$/i', $value, $m)) {
                    return '#' . strtolower($m[1]);
                }

                return null;
            case 'range':
                if (! is_numeric($value)) {
                    return null;
                }
                $step = (float) ($field['step'] ?? 1);
                $n = max((float) $field['min'], min((float) $field['max'], (float) $value));

                return fmod($step, 1.0) !== 0.0 ? (string) (round($n / $step) * $step) : (string) (int) round($n);
            case 'select':
            case 'choice':
                $options = (array) ($field['options'] ?? []);
                if (array_key_exists($value, $options)) {
                    return $value;
                }
                foreach ($options as $k => $label) {
                    if (strcasecmp((string) $k, $value) === 0 || (is_string($label) && strcasecmp($label, $value) === 0)) {
                        return (string) $k;
                    }
                }

                return null;
            case 'image':
                return $value === '' ? '' : null;
            case 'textarea':
                return mb_substr(strip_tags($value), 0, (int) ($field['max'] ?? 600));
            default:
                return mb_substr(strip_tags($value), 0, (int) ($field['max'] ?? 200));
        }
    }

    /* ------------------------------------------------------------------ CSS block */

    public static function cssBlock(string $css): string
    {
        $start = strpos($css, self::CSS_START);
        $end = strpos($css, self::CSS_END);
        if ($start === false || $end === false || $end < $start) {
            return '';
        }

        return trim(substr($css, $start + strlen(self::CSS_START), $end - $start - strlen(self::CSS_START)));
    }

    /** Custom CSS with the AI block replaced (or removed when $block is ''). The admin's own CSS stays as it is. */
    public static function withCssBlock(string $css, string $block): string
    {
        $start = strpos($css, self::CSS_START);
        $end = strpos($css, self::CSS_END);
        if ($start !== false && $end !== false && $end > $start) {
            $css = rtrim(substr($css, 0, $start)) . "\n" . ltrim(substr($css, $end + strlen(self::CSS_END)));
        }
        $css = trim($css);
        if ($block === '') {
            return $css;
        }

        return ltrim($css . "\n\n" . self::CSS_START . "\n" . $block . "\n" . self::CSS_END);
    }

    /** No imports, scripts, external files or tags in the AI's CSS. */
    public static function cleanCss(string $css): string
    {
        $css = str_replace(["\r\n", "\r"], "\n", $css);
        $css = (string) preg_replace('~^```(?:css)?\s*|\s*```$~i', '', trim($css));
        $css = (string) preg_replace('~<[^>]*>?~', '', $css);
        $css = str_replace('<', '', $css);
        $css = (string) preg_replace('~@import[^;]*;?~i', '', $css);
        $css = (string) preg_replace('~(expression\s*\(|javascript:|vbscript:|behavior\s*:|-moz-binding)~i', '', $css);
        // Only the theme's own files and inline data, never other sites.
        $css = (string) preg_replace('~url\(\s*([\'"]?)(?!data:image/|/nexora/)[^)]*\)~i', 'none', $css);
        $css = str_replace([self::CSS_START, self::CSS_END], '', $css);
        $css = (string) preg_replace("~\n{3,}~", "\n\n", $css);

        return trim(mb_substr($css, 0, self::MAX_CSS));
    }
}
