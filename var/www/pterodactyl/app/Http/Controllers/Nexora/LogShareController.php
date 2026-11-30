<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:bdfc4a23fa
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\View\View;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;
use Pterodactyl\Nexora\EggKinds;
use Pterodactyl\Nexora\LogDoctor;
use Pterodactyl\Nexora\NexoraSettings;
use Pterodactyl\Nexora\WingsFiles;
use Throwable;

/**
 * Log Doctor (1.8.29, Theme Editor → Addons → Log Doctor).
 *
 *   GET  /nexora/api/log-doctor/rules                     the rules the console checks the output with
 *   POST /nexora/api/servers/{server}/logs                the console output → a shared link (secrets removed)
 *   GET  /nexora/api/servers/{server}/logs                the links shared from this server
 *   POST /nexora/api/servers/{server}/logs/{id}/delete
 *   POST /nexora/api/servers/{server}/log-doctor/eula     one-click fix: eula=true
 *   GET  /logs/{id}  ·  /logs/{id}/raw                    the shared log, public
 */
class LogShareController extends Controller
{
    public function __construct(private NexoraSettings $settings) {}

    public function rules(): JsonResponse
    {
        abort_unless($this->enabled(), 404);

        return (new JsonResponse(['rules' => LogDoctor::rules()]))->header('Cache-Control', 'private, max-age=3600');
    }

    public function index(Request $request, string $server): JsonResponse
    {
        [$model, $user] = $this->resolve($request, $server, 'websocket.connect');
        abort_unless($this->shareOn(), 404);
        $query = DB::table(LogDoctor::TABLE)->where('server_id', $model->id)->where('expires_at', '>', now());
        if (! $user->root_admin && (int) $model->owner_id !== (int) $user->id) {
            $query->where('user_id', $user->id);
        }

        return new JsonResponse(['logs' => $query->orderByDesc('created_at')->limit(30)->get(['id', 'lines', 'views', 'created_at', 'expires_at', 'findings'])
            ->map(static fn (object $r): array => [
                'id' => (string) $r->id,
                'url' => url('/logs/' . $r->id),
                'lines' => (int) $r->lines,
                'views' => (int) $r->views,
                'problems' => count((array) json_decode((string) $r->findings, true)),
                'created_at' => Carbon::parse($r->created_at)->toIso8601String(),
                'expires_at' => Carbon::parse($r->expires_at)->toIso8601String(),
            ])->all()]);
    }

    public function share(Request $request, string $server): JsonResponse
    {
        [$model, $user] = $this->resolve($request, $server, 'websocket.connect');
        abort_unless($this->shareOn(), 404);
        $data = $request->validate([
            'lines' => ['required', 'array', 'min:1', 'max:' . LogDoctor::MAX_LINES],
            'lines.*' => ['nullable', 'string', 'max:8000'],
        ]);
        $lines = array_map(static fn ($l): string => (string) $l, $data['lines']);
        abort_if(trim(implode('', $lines)) === '', 422, 'The console is empty: there is nothing to share yet.');
        $days = max(1, min(30, (int) $this->settings->get('logdoctor_days', '7')));

        $id = LogDoctor::share($model, (int) $user->id, $lines, $days);
        try {
            \Pterodactyl\Facades\Activity::event('server:console.share')->subject($model)->property(['lines' => count($lines)])->log();
        } catch (Throwable) {
        }
        $row = DB::table(LogDoctor::TABLE)->where('id', $id)->first();

        return new JsonResponse([
            'id' => $id,
            'url' => url('/logs/' . $id),
            'lines' => (int) ($row->lines ?? 0),
            'findings' => json_decode((string) ($row->findings ?? '[]'), true),
            'expires_at' => Carbon::parse($row->expires_at)->toIso8601String(),
        ]);
    }

    public function delete(Request $request, string $server, string $id): JsonResponse
    {
        [$model, $user] = $this->resolve($request, $server, 'websocket.connect');
        $query = DB::table(LogDoctor::TABLE)->where('id', $id)->where('server_id', $model->id);
        if (! $user->root_admin && (int) $model->owner_id !== (int) $user->id) {
            $query->where('user_id', $user->id);
        }
        abort_unless($query->delete() > 0, 404, 'That shared log is gone already.');

        return new JsonResponse(['ok' => true]);
    }

    /** Accepts the Minecraft EULA (https://aka.ms/MinecraftEULA) for the user who clicked the button. */
    public function eula(Request $request, string $server): JsonResponse
    {
        [$model] = $this->resolve($request, $server, 'file.update');
        abort_unless($this->enabled() && $this->settings->get('logdoctor_actions', '1') === '1', 404);
        abort_if(\Pterodactyl\Nexora\ServerStatus::busy($model), 409, 'The server is busy or suspended.');
        $content = "# Accepted in the panel on " . now()->toDateTimeString() . " (https://aka.ms/MinecraftEULA)\neula=true\n";
        try {
            (new WingsFiles($model))->write('/eula.txt', $content);
        } catch (Throwable $e) {
            return new JsonResponse(['message' => mb_substr($e->getMessage(), 0, 300)], 422);
        }
        try {
            \Pterodactyl\Facades\Activity::event('server:file.write')->subject($model)->property(['file' => '/eula.txt'])->log();
        } catch (Throwable) {
        }

        return new JsonResponse(['ok' => true]);
    }

    /* ------------------------------------------------------------------ public */

    public function show(string $id): View
    {
        $row = $this->find($id);
        try {
            DB::table(LogDoctor::TABLE)->where('id', $id)->increment('views');
        } catch (Throwable) {
        }
        $s = $this->settings->all();
        $lines = explode("\n", (string) $row->content);
        $findings = (array) json_decode((string) $row->findings, true);
        $kind = EggKinds::describe((string) $row->game);
        $light = ($s['default_mode'] ?? 'dark') === 'light';
        $pick = static fn (string $key, string $fallback): string => preg_match('/^#[0-9a-fA-F]{6}$/', (string) ($s[$key] ?? '')) ? (string) $s[$key] : $fallback;

        return view('nexora.log', [
            'id' => $id,
            'title' => (string) $row->title,
            'game' => $kind['label'],
            'lines' => array_map(static fn (string $l): array => ['text' => $l, 'level' => LogDoctor::level($l)], $lines),
            'findings' => $findings,
            'created' => Carbon::parse($row->created_at),
            'expires' => Carbon::parse($row->expires_at),
            'site' => [
                'name' => (string) ($s['site_name'] ?? '') ?: (string) config('app.name', 'Pterodactyl'),
                'logo' => $light && ($s['logo_light'] ?? '') !== '' ? (string) $s['logo_light'] : (string) ($s['logo_dark'] ?? ''),
                'home' => ($s['home_enabled'] ?? '0') === '1' ? '/home' : '/',
            ],
            'colors' => [
                'primary' => $pick('color_primary', '#7c5cff'),
                'background' => $light ? $pick('light_background', '#f3f6fb') : $pick('color_background', '#07090f'),
                'card' => $light ? $pick('light_card', '#ffffff') : $pick('color_card', '#0d1220'),
                'border' => $light ? $pick('light_border', '#d8e0ec') : $pick('color_border', '#1f2a40'),
                'foreground' => $light ? $pick('light_foreground', '#0f172a') : $pick('color_foreground', '#eef2ff'),
                'muted' => $light ? $pick('light_muted', '#5b6577') : $pick('color_muted', '#8a94ab'),
                'mode' => $light ? 'light' : 'dark',
            ],
        ]);
    }

    public function raw(string $id): Response
    {
        $row = $this->find($id);

        return new Response((string) $row->content, 200, [
            'Content-Type' => 'text/plain; charset=utf-8',
            'X-Robots-Tag' => 'noindex',
            'X-Content-Type-Options' => 'nosniff',
            'Content-Disposition' => 'inline; filename="' . preg_replace('/[^A-Za-z0-9_.-]+/', '-', (string) $row->title ?: 'console') . '-' . $id . '.log"',
        ]);
    }

    private function find(string $id): object
    {
        abort_unless($this->shareOn(), 404);
        $row = DB::table(LogDoctor::TABLE)->where('id', $id)->where('expires_at', '>', now())->first();
        abort_if($row === null, 404);

        return $row;
    }

    private function enabled(): bool
    {
        return $this->settings->get('logdoctor_enabled', '1') === '1';
    }

    private function shareOn(): bool
    {
        return $this->enabled() && $this->settings->get('logdoctor_share', '1') === '1';
    }

    /** @return array{0: Server, 1: User} */
    private function resolve(Request $request, string $identifier, string $permission): array
    {
        /** @var User $user */
        $user = $request->user();
        /** @var Server|null $server */
        $server = Server::query()->where('uuidShort', $identifier)->orWhere('uuid', $identifier)->first();
        abort_if($server === null, 404, 'Server not found.');
        if ($user->root_admin || (int) $server->owner_id === (int) $user->id) {
            return [$server, $user];
        }
        $permissions = DashboardController::permissionsFor((int) $user->id, (int) $server->id);
        abort_if($permissions === null, 404, 'Server not found.');
        abort_unless(in_array('*', $permissions, true) || in_array($permission, $permissions, true), 403, 'You do not have permission for this on this server.');

        return [$server, $user];
    }
}
