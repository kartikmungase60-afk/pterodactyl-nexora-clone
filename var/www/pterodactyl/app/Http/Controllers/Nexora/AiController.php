<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:8a2fcc0401
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;
use Pterodactyl\Nexora\AiAssistant;
use Pterodactyl\Nexora\AiException;
use Pterodactyl\Nexora\MailTemplates;
use Pterodactyl\Nexora\NexoraSettings;
use Pterodactyl\Nexora\WingsFiles;
use Throwable;

/**
 * AI Assistant addon (Theme Editor -> Addons -> AI Assistant).
 *
 *   GET  /nexora/api/ai               may I use it, messages left today
 *   POST /nexora/api/ai/chat          { messages: [{role, content}], server?: id, log?: bool } -> { reply }
 *   POST /nexora/api/admin/ai/test    Theme Editor "Test connection" (unsaved values)
 *
 * The conversation lives in the browser; the panel only counts messages per user and day.
 */
class AiController extends Controller
{
    private const array LOGS = ['logs/latest.log', 'server.log', 'logs/server.log', 'console.log', 'logs/console.log'];

    public function __construct(private NexoraSettings $settings)
    {
    }

    private function me(Request $request): User
    {
        /** @var User $user */
        $user = $request->user();

        return $user;
    }

    private function fail(string $message, int $status = 422): JsonResponse
    {
        return new JsonResponse(['errors' => [['code' => 'AiException', 'status' => (string) $status, 'detail' => $message]], 'message' => $message], $status);
    }

    private function hasServer(User $user): bool
    {
        return DB::table('servers')->where('owner_id', $user->id)->exists();
    }

    public function status(Request $request): JsonResponse
    {
        $ai = AiAssistant::make();
        abort_unless($ai->enabled(), 404);
        $user = $this->me($request);
        abort_unless(\Pterodactyl\Nexora\Roles::can($user, 'ai.use'), 403, 'Your role can not use the AI Assistant.');
        $admin = (bool) $user->root_admin;

        return new JsonResponse($ai->usage((int) $user->id, $admin) + [
            'blocked' => $ai->blocked((int) $user->id, $admin, $this->hasServer($user)),
        ]);
    }

    public function chat(Request $request): JsonResponse
    {
        $ai = AiAssistant::make();
        abort_unless($ai->enabled(), 404);
        $user = $this->me($request);
        abort_unless(\Pterodactyl\Nexora\Roles::can($user, 'ai.use'), 403, 'Your role can not use the AI Assistant.');
        $admin = (bool) $user->root_admin;

        $data = $request->validate([
            'messages' => ['required', 'array', 'min:1', 'max:60'],
            'messages.*.role' => ['required', 'in:user,assistant'],
            'messages.*.content' => ['required', 'string', 'max:12000'],
            'server' => ['nullable', 'string', 'max:64'],
            'log' => ['nullable', 'boolean'],
        ]);

        if ($why = $ai->blocked((int) $user->id, $admin, $this->hasServer($user))) {
            return $this->fail($why, 403);
        }

        // Last N messages, alternating user / assistant, starting and ending with the user.
        $keep = max(2, min(30, (int) $this->settings->get('ai_history', '10')));
        $messages = [];
        foreach (array_slice($data['messages'], -$keep) as $m) {
            $content = trim(mb_substr((string) $m['content'], 0, $m['role'] === 'user' ? 4000 : 6000));
            if ($content === '') {
                continue;
            }
            $last = count($messages) - 1;
            if ($last >= 0 && $messages[$last]['role'] === $m['role']) {
                $messages[$last]['content'] .= "\n\n" . $content;
            } else {
                $messages[] = ['role' => $m['role'], 'content' => $content];
            }
        }
        while ($messages && $messages[0]['role'] !== 'user') {
            array_shift($messages);
        }
        if (! $messages || end($messages)['role'] !== 'user') {
            return $this->fail('Write a question first.');
        }

        [$server, $log] = $this->context($request, $user, (string) ($data['server'] ?? ''), (bool) ($data['log'] ?? false));
        $system = $ai->system($server, $log, MailTemplates::brandName());

        try {
            $answer = $ai->chat($system, $messages);
        } catch (AiException $e) {
            Log::warning('Nexora AI: ' . $e->getMessage());

            return $this->fail($admin ? $e->getMessage() : 'The assistant could not answer right now. Please try again in a moment.', 502);
        } catch (Throwable $e) {
            Log::warning('Nexora AI: ' . $e->getMessage());

            return $this->fail('The assistant could not answer right now. Please try again in a moment.', 502);
        }

        $ai->count((int) $user->id, $answer['tokens']);

        return new JsonResponse(['reply' => $answer['text'], 'logAttached' => $log !== ''] + $ai->usage((int) $user->id, $admin));
    }

    /**
     * Facts about the server the user is on (when the admin allows it), and the end of its log (when the user asked for it).
     *
     * @return array{0: array<string, string>|null, 1: string}
     */
    private function context(Request $request, User $user, string $id, bool $wantLog): array
    {
        if ($id === '' || ! $this->settings->bool('ai_server_context')) {
            return [null, ''];
        }
        /** @var Server|null $model */
        $model = Server::query()->where('uuidShort', $id)->orWhere('uuid', $id)->first();
        if (! $model) {
            return [null, ''];
        }
        $owner = (int) $model->owner_id === (int) $user->id;
        $permissions = ($owner || $user->root_admin) ? ['*'] : DashboardController::permissionsFor((int) $user->id, (int) $model->id);
        if ($permissions === null) {
            return [null, ''];
        }

        $egg = DB::table('eggs')->where('id', $model->egg_id)->first(['name']);
        $nest = DB::table('nests')->where('id', $model->nest_id)->value('name');
        $look = $this->settings->eggLook((int) $model->egg_id, (string) ($egg->name ?? ''), (string) ($nest ?? ''), (string) $model->image);
        $location = DB::table('nodes')->join('locations', 'locations.id', '=', 'nodes.location_id')->where('nodes.id', $model->node_id)->value('locations.long');
        $mb = fn ($v) => (int) $v === 0 ? 'unlimited' : ((int) $v >= 1024 ? round((int) $v / 1024, 1) . ' GB' : (int) $v . ' MB');

        $facts = [
            'Name' => (string) $model->name,
            'Game' => (string) ($look['kind']['label'] ?? ''),
            'Egg (server software)' => trim(((string) ($nest ?? '')) . ' / ' . ((string) ($egg->name ?? '')), ' /'),
            'Docker image' => (string) $model->image,
            'Memory limit' => $mb($model->memory),
            'Disk limit' => $mb($model->disk),
            'CPU limit' => (int) $model->cpu === 0 ? 'unlimited' : $model->cpu . '%',
            'Status' => \Pterodactyl\Nexora\ServerStatus::of($model) ?: 'installed',
            'Location' => (string) ($location ?? ''),
            'User role' => $owner ? 'owner' : ($user->root_admin ? 'administrator' : 'sub-user'),
        ];

        $log = '';
        $allowed = in_array('*', $permissions, true) || in_array('file.read', $permissions, true);
        if ($wantLog && $allowed && $this->settings->bool('ai_logs') && ! in_array(\Pterodactyl\Nexora\ServerStatus::of($model), ['installing', 'install_failed', 'suspended', 'restoring_backup'], true)) {
            try {
                $files = new WingsFiles($model);
                foreach (self::LOGS as $path) {
                    $raw = $files->read($path, 3 * 1024 * 1024);
                    if (trim($raw) !== '') {
                        $lines = preg_split('/\r?\n/', rtrim($raw)) ?: [];
                        $tail = implode("\n", array_slice($lines, -max(20, min(200, (int) $this->settings->get('ai_log_lines', '80')))));
                        $tail = (string) preg_replace('/\e\[[0-9;]*[A-Za-z]/', '', $tail);
                        $log = AiAssistant::redact(mb_substr($tail, -12000));
                        $facts['Log file'] = $path;
                        break;
                    }
                }
            } catch (Throwable $e) {
                $facts['Log file'] = 'could not be read (' . mb_substr($e->getMessage(), 0, 80) . ')';
            }
        }

        return [array_map(fn ($v) => AiAssistant::redact((string) $v), $facts), $log];
    }

    public function test(Request $request): JsonResponse
    {
        abort_unless((bool) $request->user()?->root_admin, 403);
        $result = AiAssistant::make()->with([
            'ai_provider' => (string) $request->input('ai_provider', ''),
            'ai_model' => (string) $request->input('ai_model', ''),
            'ai_base_url' => (string) $request->input('ai_base_url', ''),
            'ai_api_key_client_secret' => (string) $request->input('ai_api_key_client_secret', ''),
        ])->test();

        return new JsonResponse($result, $result['ok'] ? 200 : 422);
    }
}
