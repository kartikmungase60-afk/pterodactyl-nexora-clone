<?php
/* nxw:NXW-DF8D8908298B */

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:410ae924fa
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use RuntimeException;
use Throwable;

/**
 * AI Assistant addon (Theme Editor -> Addons -> AI Assistant). Talks to the AI service the admin picked
 * (Google Gemini, OpenAI, Anthropic Claude, OpenRouter, Groq, Mistral, DeepSeek or any OpenAI compatible
 * server such as Ollama / LM Studio) with a system prompt that keeps it on game servers and the panel.
 */
final class AiAssistant
{
    /** provider => [label, OpenAI compatible base URL ('' = own API), default model] */
    public const PROVIDERS = [
        'gemini' => ['Google Gemini', '', 'gemini-2.5-flash'],
        'openai' => ['OpenAI (ChatGPT)', 'https://api.openai.com/v1', 'gpt-4.1-mini'],
        'anthropic' => ['Anthropic Claude', '', 'claude-haiku-5-5'],
        'openrouter' => ['OpenRouter', 'https://openrouter.ai/api/v1', 'google/gemini-2.5-flash'],
        'groq' => ['Groq', 'https://api.groq.com/openai/v1', 'llama-3.3-70b-versatile'],
        'mistral' => ['Mistral', 'https://api.mistral.ai/v1', 'mistral-small-latest'],
        'deepseek' => ['DeepSeek', 'https://api.deepseek.com/v1', 'deepseek-chat'],
        'custom' => ['Own server (OpenAI compatible)', '', ''],
    ];

    /** The model the last answer really came from (Gemini may switch to a current one). */
    private string $usedModel = '';

    /** @var array<string, string> unsaved values for "Test connection" */
    private array $override = [];

    public function __construct(private NexoraSettings $settings)
    {
    }

    public static function make(): self
    {
        return new self(app(NexoraSettings::class));
    }

    public function with(array $values): self
    {
        $copy = clone $this;
        foreach ($values as $k => $v) {
            if (is_string($v) && $v !== NexoraSettings::MASK) {
                $copy->override[(string) $k] = trim($v);
            }
        }

        return $copy;
    }

    private function s(string $key, string $default = ''): string
    {
        if (array_key_exists($key, $this->override) && $this->override[$key] !== '') {
            return $this->override[$key];
        }

        return $this->settings->get($key, $default);
    }

    public function enabled(): bool
    {
        return $this->settings->bool('ai_enabled');
    }

    public function provider(): string
    {
        $p = $this->s('ai_provider', 'gemini');

        return isset(self::PROVIDERS[$p]) ? $p : 'gemini';
    }

    public function model(): string
    {
        $m = trim($this->s('ai_model'));

        return $m !== '' ? mb_substr($m, 0, 120) : self::PROVIDERS[$this->provider()][2];
    }

    public function configured(): bool
    {
        $p = $this->provider();
        if ($p === 'custom') {
            return $this->baseUrl() !== '' && $this->model() !== '';
        }

        return trim($this->s('ai_api_key_client_secret')) !== '';
    }

    private function baseUrl(): string
    {
        $p = $this->provider();
        if ($p !== 'custom') {
            return self::PROVIDERS[$p][1];
        }
        $url = rtrim(trim($this->s('ai_base_url')), '/');

        return preg_match('~^https?://[^\s]+$~i', $url) ? $url : '';
    }

    /* ------------------------------------------------------------------ limits */

    /** @return array{used: int, limit: int, unlimited: bool} */
    public function usage(int $userId, bool $admin): array
    {
        $used = 0;
        try {
            $used = (int) DB::table('nexora_ai_usage')->where('user_id', $userId)->where('day', now()->toDateString())->value('messages');
        } catch (Throwable) {
            // Not migrated yet.
        }
        $unlimited = $admin && $this->settings->bool('ai_admin_unlimited');

        return ['used' => $used, 'limit' => max(1, (int) $this->settings->get('ai_daily', '30')), 'unlimited' => $unlimited];
    }

    /** Why this user can not use the assistant right now, or null. */
    public function blocked(int $userId, bool $admin, bool $hasServer): ?string
    {
        if (! $this->configured()) {
            return $admin ? 'The AI service is not set up yet: add the API key in Theme Editor -> Addons -> AI Assistant.' : 'The assistant is not available right now.';
        }
        $who = $this->settings->get('ai_who', 'all');
        if (! $admin && $who === 'admins') {
            return 'The assistant is only available for the team right now.';
        }
        if (! $admin && $who === 'customers' && ! $hasServer) {
            return 'The assistant is available for customers with a server.';
        }
        $u = $this->usage($userId, $admin);
        if (! $u['unlimited'] && $u['used'] >= $u['limit']) {
            return "You used all {$u['limit']} messages for today. The assistant is back tomorrow.";
        }
        $global = (int) $this->settings->get('ai_global_daily', '0');
        if ($global > 0 && ! $admin) {
            $all = (int) DB::table('nexora_ai_usage')->where('day', now()->toDateString())->sum('messages');
            if ($all >= $global) {
                return 'The assistant answered a lot of questions today and is taking a break until tomorrow.';
            }
        }

        return null;
    }

    public function count(int $userId, int $tokens): void
    {
        try {
            $day = now()->toDateString();
            $row = DB::table('nexora_ai_usage')->where('user_id', $userId)->where('day', $day)->first();
            if ($row) {
                DB::table('nexora_ai_usage')->where('id', $row->id)->update(['messages' => DB::raw('messages + 1'), 'tokens' => DB::raw('tokens + ' . max(0, $tokens)), 'updated_at' => now()]);
            } else {
                DB::table('nexora_ai_usage')->insert(['user_id' => $userId, 'day' => $day, 'messages' => 1, 'tokens' => max(0, $tokens), 'created_at' => now(), 'updated_at' => now()]);
            }
        } catch (Throwable $e) {
            Log::warning('Nexora AI usage: ' . $e->getMessage());
        }
    }

    /* ------------------------------------------------------------------ prompt */

    /** Removes IP addresses, e-mails and obvious secrets before text goes to the AI service. */
    public static function redact(string $text): string
    {
        $text = (string) preg_replace('/\b(?:\d{1,3}\.){3}\d{1,3}\b/', '[ip]', $text);
        $text = (string) preg_replace('/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/', '[email]', $text);
        $text = (string) preg_replace('/\b(password|passwd|pass|token|secret|api[_-]?key|license[_-]?key|sv_licenseKey|rcon[_.-]?password)(\s*[:=]\s*|\s+)("?)[^\s"]{3,}\3/i', '$1$2[hidden]', $text);

        return $text;
    }

    /** @param array<string, string>|null $server facts about the server the user is looking at */
    public function system(?array $server, string $log, string $brand): string
    {
        $name = $this->settings->get('ai_name', 'Nexora AI') ?: 'Nexora AI';
        $lines = [
            "You are {$name}, the AI assistant of {$brand}, a game server hosting service. Users talk to you inside the {$brand} game panel (the Pterodactyl panel with the Nexora theme).",
            'Your job is to help users run their game servers: setting them up, fixing crashes and errors, configs, plugins and mods, performance, players, ports and the panel itself.',
            '',
            'How to answer:',
            '- Reply in the language the user writes in.',
            '- Be friendly, short and practical: the cause in one or two sentences, then numbered steps. Put commands, configs and file paths in code blocks (```).',
            '- You can not see or change the server yourself and you can not run commands. Tell the user where to click in the panel instead: Console, Files, Databases, Backups, Schedules, Network (ports / allocations), Startup (start command, variables, Java / Docker image), Settings (SFTP details, reinstall), Users (sub-users), Activity.',
            '- When you read a log or an error, point at the line that matters and explain what it means.',
            '- Never ask for passwords, API keys, tokens or license keys. If the user posts one, tell them to change it.',
            "- Never invent prices, plans, limits or rules of {$brand}. Use only the hosting information below; otherwise say you do not know and suggest contacting support.",
            '- Things only the staff can do (more RAM / CPU / disk, a plan upgrade, refunds, node problems, unbanning) go to support.',
            '- If you are not sure, say so instead of guessing.',
            '',
            'Panel facts:',
            '- The server port is the primary allocation (Network tab). Configs like server.properties (server-port, query.port) must use that port or be left to the panel; extra ports need extra allocations.',
            '- The memory limit includes the whole container: the Java heap (-Xmx) is set from the plan, leave room for the JVM. Out of memory means the plan or the mods / plugins are too heavy.',
            '- The Java version is chosen in Startup -> Docker Image (e.g. Java 21 for Minecraft 1.20.5+, Java 17 for 1.18-1.20.4, Java 8 for 1.12 and older).',
            '- Files can be uploaded in the file manager or over SFTP (Settings shows the SFTP address and user; the password is the panel password).',
            '- Backups: Backups tab. Restoring replaces the files. Scheduled tasks (restarts, commands, backups): Schedules tab.',
            '- A server that is "installing" or "suspended" can not be started by the user.',
        ];
        if ($this->settings->bool('ai_strict')) {
            $lines[] = '';
            $lines[] = 'Topics: only game servers and games (Minecraft Java & Bedrock, Paper / Spigot / Purpur / Fabric / Forge / NeoForge, Velocity / BungeeCord, FiveM / RedM, Rust / Oxide / Carbon, ARK, Valheim, Palworld, Terraria, CS2, Garry\'s Mod, Hytale and others), plugins and mods, the hosting and this panel, and closely related technical topics (Linux, Java, networking, ports, databases, Discord bots and web apps hosted here).';
            $lines[] = 'For anything else (homework, essays, politics, medical or legal advice, personal topics, general questions) answer in one friendly sentence that you can only help with servers and games here, and offer help with their server.';
        }
        $knowledge = trim($this->settings->get('ai_knowledge'));
        if ($knowledge !== '') {
            $lines[] = '';
            $lines[] = "Hosting information from {$brand} (trust this):";
            $lines[] = mb_substr($knowledge, 0, 12000);
        }
        $extra = trim($this->settings->get('ai_instructions'));
        if ($extra !== '') {
            $lines[] = '';
            $lines[] = 'Extra instructions from the team:';
            $lines[] = mb_substr($extra, 0, 4000);
        }
        if ($server) {
            $lines[] = '';
            $lines[] = 'The user is looking at this server of theirs right now (use it, do not ask for it again):';
            foreach ($server as $k => $v) {
                if ($v !== '') {
                    $lines[] = "- {$k}: {$v}";
                }
            }
        }
        if ($log !== '') {
            $lines[] = '';
            $lines[] = 'The last lines of the server log (IP addresses and secrets removed):';
            $lines[] = "```\n{$log}\n```";
        }
        $lines[] = '';
        $lines[] = 'Today is ' . now()->toDateString() . '.';

        return implode("\n", $lines);
    }

    /* ------------------------------------------------------------------ calling the AI */

    /**
     * @param list<array{role: 'user'|'assistant', content: string}> $messages alternating, first and last from the user
     *
     * @return array{text: string, tokens: int}
     */
    public function chat(string $system, array $messages, ?int $maxTokens = null): array
    {
        $maxTokens ??= max(100, min(8000, (int) $this->settings->get('ai_max_tokens', '900')));
        $p = $this->provider();
        $model = $this->model();
        $key = trim($this->s('ai_api_key_client_secret'));

        try {
            if ($p === 'gemini') {
                [$text, $tokens, $model] = $this->gemini($key, $system, $messages, $maxTokens);
            } elseif ($p === 'anthropic') {
                $res = Http::timeout(60)->acceptJson()->withHeaders(['x-api-key' => $key, 'anthropic-version' => '2023-06-01'])
                    ->post('https://api.anthropic.com/v1/messages', [
                        'model' => $model, 'max_tokens' => $maxTokens, 'temperature' => 0.4, 'system' => $system, 'messages' => $messages,
                    ]);
                $this->check($res);
                $data = $res->json();
                $text = implode('', array_map(fn ($x) => ($x['type'] ?? '') === 'text' ? (string) $x['text'] : '', (array) ($data['content'] ?? [])));
                $tokens = (int) ($data['usage']['input_tokens'] ?? 0) + (int) ($data['usage']['output_tokens'] ?? 0);
            } else {
                $base = $this->baseUrl();
                if ($base === '') {
                    throw new RuntimeException('Set the address of your AI server (e.g. http://127.0.0.1:11434/v1 for Ollama).');
                }
                $body = ['model' => $model, 'messages' => array_merge([['role' => 'system', 'content' => $system]], $messages)];
                // OpenAI's newer models only take max_completion_tokens; the compatible servers know max_tokens.
                $body[$p === 'openai' ? 'max_completion_tokens' : 'max_tokens'] = $maxTokens;
                $req = Http::timeout(90)->acceptJson();
                if ($key !== '') {
                    $req = $req->withToken($key);
                }
                if ($p === 'openrouter') {
                    $req = $req->withHeaders(['HTTP-Referer' => MailTemplates::panelUrl(), 'X-Title' => MailTemplates::brandName()]);
                }
                $res = $req->post($base . '/chat/completions', $body);
                $this->check($res);
                $data = $res->json();
                $content = $data['choices'][0]['message']['content'] ?? '';
                $text = is_array($content) ? implode('', array_map(fn ($x) => (string) ($x['text'] ?? ''), $content)) : (string) $content;
                $tokens = (int) ($data['usage']['total_tokens'] ?? 0);
            }
        } catch (AiException $e) {
            throw $e;
        } catch (Throwable $e) {
            throw new AiException('Could not reach the AI service: ' . mb_substr(trim($e->getMessage()), 0, 200), 0, $e);
        }

        $this->usedModel = $model;

        // Some models think out loud in <think> tags first (DeepSeek R1, Qwen): only the answer is shown.
        $text = trim((string) preg_replace('~<think>.*?</think>~s', '', $text));
        if ($text === '') {
            throw new AiException('The AI service sent an empty answer.');
        }

        return ['text' => $text, 'tokens' => $tokens];
    }

    /* ------------------------------------------------------------------ Google Gemini (1.55.3) */

    /**
     * Google Gemini. Older keys use generateContent; new keys (and the newest models such as gemini-3.8-flash)
     * only work with Google's newer Interactions API (/v1beta/interactions). The theme tries what worked last
     * time for this key, switches API and model by itself on "not found / not available", and remembers it.
     *
     * @return array{0: string, 1: int, 2: string} text, tokens, model that answered
     */
    private function gemini(string $key, string $system, array $messages, int $maxTokens): array
    {
        $apiKey = 'nexora:ai:gemini-api:' . md5($key);
        $model = $this->geminiModel($key);
        $order = Cache::get($apiKey) === 'generate' ? ['generate', 'interactions'] : ['interactions', 'generate'];
        $tried = [];
        $last = null;

        foreach ([$model, null] as $round => $use) {
            if ($use === null) {
                // Second round: the model Google suggests in its error, or the newest Flash model of this key.
                $use = $last !== null && $last->status() === 404 ? $this->geminiReplacement($key, $last, $model) : null;
                $use ??= $this->geminiNewestFlash($key, $model);
                if ($use === null || $use === $model) {
                    break;
                }
            }
            foreach ($order as $api) {
                if (isset($tried[$api . '|' . $use])) {
                    continue;
                }
                $tried[$api . '|' . $use] = true;
                $out = $api === 'interactions'
                    ? $this->geminiInteractions($key, $use, $system, $messages, $maxTokens)
                    : $this->geminiGenerate($key, $use, $system, $messages, $maxTokens);
                if ($out['text'] !== null) {
                    Cache::put($apiKey, $api, now()->addDays(7));
                    if ($round > 0) {
                        Cache::put('nexora:ai:gemini:' . md5($key . '|' . trim($this->s('ai_model'))), $use, now()->addDay());
                    }

                    return [$out['text'], $out['tokens'], $use];
                }
                $last = $out['res'];
                // Wrong key or quota: switching API or model will not help.
                if (in_array($last->status(), [401, 403, 429], true)) {
                    $this->checkFor($last, $use);
                }
            }
        }

        if ($last !== null) {
            $this->checkFor($last, $model);
        }

        throw new AiException('Google Gemini did not answer.');
    }

    /** @return array{res: \Illuminate\Http\Client\Response, text: ?string, tokens: int} */
    private function geminiGenerate(string $key, string $model, string $system, array $messages, int $maxTokens): array
    {
        $contents = array_map(fn ($m) => ['role' => $m['role'] === 'assistant' ? 'model' : 'user', 'parts' => [['text' => $m['content']]]], $messages);
        $res = Http::timeout(60)->acceptJson()->withHeaders(['x-goog-api-key' => $key])
            ->post('https://generativelanguage.googleapis.com/v1beta/models/' . rawurlencode($model) . ':generateContent', [
                'systemInstruction' => ['parts' => [['text' => $system]]],
                'contents' => $contents,
                'generationConfig' => ['maxOutputTokens' => $maxTokens, 'temperature' => 0.4],
            ]);
        if (! $res->successful()) {
            return ['res' => $res, 'text' => null, 'tokens' => 0];
        }
        $data = $res->json();
        $parts = $data['candidates'][0]['content']['parts'] ?? [];
        $text = implode('', array_map(fn ($x) => empty($x['thought']) ? (string) ($x['text'] ?? '') : '', is_array($parts) ? $parts : []));
        if (trim($text) === '' && ($data['candidates'][0]['finishReason'] ?? '') !== '') {
            $text = 'Sorry, I can not answer that one. Ask me something about your server.';
        }

        return ['res' => $res, 'text' => $text, 'tokens' => (int) ($data['usageMetadata']['totalTokenCount'] ?? 0)];
    }

    /**
     * Interactions API, stateless (store: false, the whole chat is sent each time). First with the chat as
     * separate steps and little thinking, then - if Google does not accept that shape - as one plain text.
     *
     * @return array{res: \Illuminate\Http\Client\Response, text: ?string, tokens: int}
     */
    private function geminiInteractions(string $key, string $model, string $system, array $messages, int $maxTokens): array
    {
        $steps = array_map(fn ($m) => $m['role'] === 'assistant'
            ? ['type' => 'model_output', 'content' => [['type' => 'text', 'text' => $m['content']]]]
            : ['type' => 'user_input', 'content' => [['type' => 'text', 'text' => $m['content']]]], $messages);
        $transcript = count($messages) === 1 ? $messages[0]['content'] : implode("\n\n", array_map(
            fn ($m) => ($m['role'] === 'assistant' ? 'Assistant: ' : 'User: ') . $m['content'],
            $messages
        )) . "\n\nAnswer the last message of the User.";

        // Thinking would use up the answer's tokens: keep it low, and give the budget some room.
        $bodies = [
            ['input' => $steps, 'generation_config' => ['max_output_tokens' => $maxTokens + 1024, 'thinking_level' => 'low']],
            ['input' => $transcript, 'generation_config' => ['max_output_tokens' => $maxTokens + 1024]],
        ];
        $res = null;
        foreach ($bodies as $i => $body) {
            $res = Http::timeout(90)->acceptJson()->withHeaders(['x-goog-api-key' => $key])
                ->post('https://generativelanguage.googleapis.com/v1beta/interactions', [
                    'model' => $model,
                    'system_instruction' => $system,
                    'store' => false,
                ] + $body);
            if ($res->successful()) {
                break;
            }
            // Only a request Google did not understand is worth a second, simpler try.
            if ($res->status() !== 400) {
                return ['res' => $res, 'text' => null, 'tokens' => 0];
            }
        }
        if (! $res->successful()) {
            return ['res' => $res, 'text' => null, 'tokens' => 0];
        }

        $data = $res->json();
        $text = '';
        foreach ((array) ($data['steps'] ?? $data['outputs'] ?? []) as $step) {
            if (! is_array($step) || ! in_array($step['type'] ?? 'model_output', ['model_output', 'text'], true)) {
                continue;
            }
            $content = $step['content'] ?? ($step['text'] ?? '');
            if (is_string($content)) {
                $text .= $content;
                continue;
            }
            foreach ((array) $content as $part) {
                if (is_array($part) && ($part['type'] ?? 'text') === 'text') {
                    $text .= (string) ($part['text'] ?? '');
                }
            }
        }
        if ($text === '' && is_string($data['output_text'] ?? null)) {
            $text = $data['output_text'];
        }
        if (trim($text) === '') {
            $text = 'Sorry, I can not answer that one. Ask me something about your server.';
        }

        return ['res' => $res, 'text' => $text, 'tokens' => (int) ($data['usage']['total_tokens'] ?? 0)];
    }

    /* ------------------------------------------------------------------ Gemini model choice (1.55.2) */

    /**
     * The Gemini model to use: the one typed in the Theme Editor, else the model found to work for this
     * key earlier, else the newest stable Flash model the key can use (asked from Google once a day).
     */
    private function geminiModel(string $key): string
    {
        $typed = trim($this->s('ai_model'));
        $cacheKey = 'nexora:ai:gemini:' . md5($key . '|' . $typed);
        $known = Cache::get($cacheKey);
        if (is_string($known) && $known !== '') {
            return $known;
        }
        if ($typed !== '') {
            return mb_substr($typed, 0, 120);
        }
        $found = $this->geminiNewestFlash($key);
        if ($found !== null) {
            Cache::put($cacheKey, $found, now()->addDay());

            return $found;
        }

        return self::PROVIDERS['gemini'][2];
    }

    /** After a 404: the replacement Google suggests, or the newest Flash model. Remembered for this key. */
    private function geminiReplacement(string $key, \Illuminate\Http\Client\Response $res, string $failed): ?string
    {
        $message = (string) ($res->json('error.message') ?? $res->body());
        $next = null;
        if (preg_match('~use\s+(?:models/)?(gemini-[a-z0-9.\-]+)~i', $message, $m) && $m[1] !== $failed) {
            $next = $m[1];
        }
        $next ??= $this->geminiNewestFlash($key, $failed);
        if ($next === null || $next === $failed) {
            return null;
        }
        Cache::put('nexora:ai:gemini:' . md5($key . '|' . trim($this->s('ai_model'))), $next, now()->addDay());

        return $next;
    }

    /** Newest stable "gemini-X.Y-flash" this key may call (no lite, preview, image or audio variants). */
    private function geminiNewestFlash(string $key, string $skip = ''): ?string
    {
        try {
            $res = Http::timeout(15)->acceptJson()->withHeaders(['x-goog-api-key' => $key])
                ->get('https://generativelanguage.googleapis.com/v1beta/models', ['pageSize' => 1000]);
        } catch (Throwable) {
            return null;
        }
        if (! $res->successful()) {
            return null;
        }
        $best = null;
        $bestVersion = -1.0;
        $loose = null;
        foreach ((array) $res->json('models', []) as $model) {
            $name = preg_replace('~^models/~', '', (string) ($model['name'] ?? ''));
            $methods = (array) ($model['supportedGenerationMethods'] ?? []);
            if ($name === '' || $name === $skip || ! in_array('generateContent', $methods, true)) {
                continue;
            }
            if (preg_match('~^gemini-(\d+(?:\.\d+)?)-flash$~', $name, $m)) {
                if ((float) $m[1] > $bestVersion) {
                    $bestVersion = (float) $m[1];
                    $best = $name;
                }
            } elseif ($loose === null && preg_match('~^gemini-[\d.]+-flash(?!.*(?:image|tts|audio|live|embed))~', $name)) {
                $loose = $name;
            }
        }

        return $best ?? $loose;
    }

    private function checkFor(\Illuminate\Http\Client\Response $res, string $model): void
    {
        if ($res->status() === 404 && ! $res->successful()) {
            $detail = mb_substr(trim((string) ($res->json('error.message') ?? $res->body())), 0, 300);
            throw new AiException('The model "' . $model . '" was not found (HTTP 404)' . ($detail !== '' ? ': ' . $detail : '.')
                . ' Clear the Model field in Theme Editor -> Addons -> AI Assistant to let the theme pick a current one.', 404);
        }
        $this->check($res);
    }

    private function check(\Illuminate\Http\Client\Response $res): void
    {
        if ($res->successful()) {
            return;
        }
        $data = $res->json();
        $detail = is_array($data) ? (string) ($data['error']['message'] ?? $data['error']['type'] ?? $data['message'] ?? (is_string($data['error'] ?? null) ? $data['error'] : '')) : '';
        $detail = mb_substr(trim($detail !== '' ? $detail : $res->body()), 0, 300);
        $status = $res->status();
        $why = match (true) {
            $status === 401 || $status === 403 => 'The API key was not accepted',
            $status === 404 => 'The model "' . $this->model() . '" was not found',
            $status === 429 => 'The AI service is busy or the quota of the key is used up (rate limit)',
            $status === 400 => 'The AI service did not accept the request',
            $status >= 500 => 'The AI service has a problem right now',
            default => 'The AI service answered with an error',
        };
        throw new AiException("{$why} (HTTP {$status})" . ($detail !== '' ? ': ' . $detail : '.'), $status);
    }

    /** "Test connection" in the Theme Editor. @return array{ok: bool, message: string} */
    public function test(): array
    {
        if (! $this->configured()) {
            return ['ok' => false, 'message' => $this->provider() === 'custom' ? 'Enter the address and the model of your AI server.' : 'Enter the API key first.'];
        }
        $start = microtime(true);
        try {
            $r = $this->chat('You are a connection test. Answer with one short sentence.', [['role' => 'user', 'content' => 'Say hello to a Minecraft server owner in five words.']], 60);
        } catch (Throwable $e) {
            return ['ok' => false, 'message' => $e->getMessage()];
        }
        $ms = (int) round((microtime(true) - $start) * 1000);
        $today = 0;
        $users = 0;
        try {
            $today = (int) DB::table('nexora_ai_usage')->where('day', now()->toDateString())->sum('messages');
            $users = (int) DB::table('nexora_ai_usage')->where('day', now()->toDateString())->count();
        } catch (Throwable) {
        }

        return ['ok' => true, 'message' => self::PROVIDERS[$this->provider()][0] . ' / ' . ($this->usedModel !== '' ? $this->usedModel : $this->model()) . " answered in {$ms} ms: \"" . mb_substr($r['text'], 0, 120) . "\". Today: {$today} messages from {$users} users."];
    }
}
