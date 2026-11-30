<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:e2dd968471
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;
use Pterodactyl\Nexora\Watchdog;
use Throwable;

/**
 * Server Watchdog + Public Status Page (1.8.29): /server/<id>/watchdog.
 *
 *   GET  /nexora/api/servers/{server}/watchdog          settings, live state, uptime, timeline
 *   POST /nexora/api/servers/{server}/watchdog          restarts, freeze check, alerts   (owner / control.restart)
 *   POST /nexora/api/servers/{server}/watchdog/status   public status page               (owner / settings.rename)
 *   POST /nexora/api/servers/{server}/watchdog/test     a test message to the Discord webhook
 *   POST /nexora/api/servers/{server}/watchdog/clear    empties the timeline
 */
class WatchdogController extends Controller
{
    /** Addresses that can not be a status page name (they look official or clash with files). */
    private const array RESERVED = ['admin', 'api', 'panel', 'status', 'login', 'auth', 'home', 'nexora', 'billing', 'support', 'staff', 'official', 'www'];

    public function show(Request $request, string $server): JsonResponse
    {
        [$model, $can] = $this->resolve($request, $server);
        $row = Watchdog::row((int) $model->id);
        $webhook = Watchdog::webhook($row);
        $statusAllowed = Watchdog::statusFor((int) $model->egg_id);

        return new JsonResponse([
            'settings' => [
                'auto_restart' => (bool) $row->auto_restart,
                'freeze_check' => (bool) $row->freeze_check,
                'freeze_minutes' => (int) $row->freeze_minutes,
                'max_restarts' => min(Watchdog::maxRestarts(), max(1, (int) $row->max_restarts)),
                'notify_panel' => (bool) $row->notify_panel,
                'discord' => [
                    'set' => $webhook !== '',
                    // never the secret part of the webhook
                    'hint' => $webhook !== '' ? (string) preg_replace('#(/webhooks/\d+/).+$#', '$1••••••••', $webhook) : '',
                    'events' => array_values(array_intersect(explode(',', (string) $row->discord_events), array_keys(Watchdog::DISCORD_EVENTS))),
                    'mention' => (string) $row->discord_mention,
                ],
            ],
            'status' => $statusAllowed ? [
                'enabled' => (bool) $row->status_page,
                'slug' => (string) ($row->status_slug ?? ''),
                'address' => (bool) $row->status_address,
                'players' => (bool) $row->status_players,
                'text' => (string) $row->status_text,
                'url' => $row->status_slug ? url('/status/' . $row->status_slug) : '',
                'suggest' => $this->suggestSlug($model),
            ] : null,
            'limits' => [
                'max_restarts' => Watchdog::maxRestarts(),
                'freeze' => Watchdog::freezeAllowed(),
                'discord' => Watchdog::discordAllowed(),
            ],
            'state' => [
                'state' => Watchdog::publicState($row),
                'raw' => (string) $row->last_state,
                'down_since' => $row->down_since ? Carbon::parse($row->down_since)->toIso8601String() : null,
                'down_reason' => (string) $row->down_reason,
                'checked_at' => $row->checked_at ? Carbon::parse($row->checked_at)->toIso8601String() : null,
                'last_running_at' => $row->last_running_at ? Carbon::parse($row->last_running_at)->toIso8601String() : null,
                'players' => $row->players !== null ? (int) $row->players : null,
                'query_known' => (bool) $row->query_known,
                'restart_attempts' => (int) $row->restart_attempts,
                'restarts_hour' => (int) DB::table(Watchdog::EVENTS)->where('server_id', $model->id)->where('type', 'restart')->where('created_at', '>=', now()->subHour())->count(),
            ],
            'history' => Watchdog::history((int) $model->id),
            'events' => Watchdog::events((int) $model->id, 60),
            'event_types' => Watchdog::DISCORD_EVENTS,
            'days' => Watchdog::historyDays(),
            'can' => $can,
        ]);
    }

    public function save(Request $request, string $server): JsonResponse
    {
        [$model, $can] = $this->resolve($request, $server);
        abort_unless($can['edit'], 403, 'You are not allowed to change the watchdog of this server.');
        $data = $request->validate([
            'auto_restart' => ['required', 'boolean'],
            'freeze_check' => ['required', 'boolean'],
            'freeze_minutes' => ['required', 'integer', 'min:2', 'max:15'],
            'max_restarts' => ['required', 'integer', 'min:1', 'max:10'],
            'notify_panel' => ['required', 'boolean'],
            // a new webhook URL; empty / absent = keep the saved one, discord_clear = remove it
            'discord_webhook' => ['nullable', 'string', 'max:300'],
            'discord_clear' => ['nullable', 'boolean'],
            'discord_events' => ['present', 'array', 'max:10'],
            'discord_events.*' => ['string', 'in:' . implode(',', array_keys(Watchdog::DISCORD_EVENTS))],
            'discord_mention' => ['nullable', 'string', 'max:80'],
        ]);

        $columns = [
            'auto_restart' => (bool) $data['auto_restart'],
            'freeze_check' => Watchdog::freezeAllowed() && (bool) $data['freeze_check'],
            'freeze_minutes' => (int) $data['freeze_minutes'],
            'max_restarts' => min(Watchdog::maxRestarts(), (int) $data['max_restarts']),
            'notify_panel' => (bool) $data['notify_panel'],
            'discord_events' => implode(',', array_values(array_unique($data['discord_events']))),
        ];
        $mention = trim((string) ($data['discord_mention'] ?? ''));
        abort_unless(Watchdog::validMention($mention), 422, 'Mention: leave it empty, or use @here, @everyone, <@&role id> or <@user id>.');
        $columns['discord_mention'] = $mention;
        $url = trim((string) ($data['discord_webhook'] ?? ''));
        if (! empty($data['discord_clear'])) {
            $columns['discord_webhook'] = null;
        } elseif ($url !== '') {
            abort_unless(Watchdog::validWebhook($url), 422, 'Paste a Discord webhook URL (Channel settings → Integrations → Webhooks → Copy Webhook URL).');
            abort_unless(Watchdog::discordAllowed(), 422, 'Discord alerts are switched off on this panel.');
            $columns['discord_webhook'] = Crypt::encryptString($url);
        }

        Watchdog::put((int) $model->id, $columns);
        $this->log($model, 'server:watchdog.update', ['auto_restart' => $columns['auto_restart'], 'freeze_check' => $columns['freeze_check']]);

        return $this->show($request, $server);
    }

    public function status(Request $request, string $server): JsonResponse
    {
        [$model, $can] = $this->resolve($request, $server);
        abort_unless($can['status'], 403, 'You are not allowed to change the status page of this server.');
        abort_unless(Watchdog::statusFor((int) $model->egg_id), 404, 'Status pages are not available for this server.');
        $data = $request->validate([
            'enabled' => ['required', 'boolean'],
            'slug' => ['nullable', 'string', 'min:3', 'max:40', 'regex:/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/'],
            'address' => ['required', 'boolean'],
            'players' => ['required', 'boolean'],
            'text' => ['nullable', 'string', 'max:300'],
        ], ['slug.regex' => 'The address may only use small letters, numbers and dashes (not at the start or end).']);

        $slug = (string) ($data['slug'] ?? '');
        if ($data['enabled'] && $slug === '') {
            $slug = $this->suggestSlug($model);
        }
        if ($slug !== '') {
            abort_if(in_array($slug, self::RESERVED, true), 422, 'That address is reserved. Pick another one.');
            $taken = DB::table(Watchdog::TABLE)->where('status_slug', $slug)->where('server_id', '!=', $model->id)->exists();
            abort_if($taken, 422, 'That address is already used by another server. Pick another one.');
        }

        Watchdog::put((int) $model->id, [
            'status_page' => (bool) $data['enabled'],
            'status_slug' => $slug !== '' ? $slug : null,
            'status_address' => (bool) $data['address'],
            'status_players' => (bool) $data['players'],
            'status_text' => trim(strip_tags((string) ($data['text'] ?? ''))),
        ]);
        $this->log($model, 'server:watchdog.status', ['enabled' => (bool) $data['enabled'], 'slug' => $slug]);

        return $this->show($request, $server);
    }

    public function test(Request $request, string $server): JsonResponse
    {
        [$model, $can] = $this->resolve($request, $server);
        abort_unless($can['edit'], 403, 'You are not allowed to change the watchdog of this server.');
        abort_unless(Watchdog::discordAllowed(), 422, 'Discord alerts are switched off on this panel.');
        $data = $request->validate(['discord_webhook' => ['nullable', 'string', 'max:300'], 'discord_mention' => ['nullable', 'string', 'max:80']]);
        $url = trim((string) ($data['discord_webhook'] ?? ''));
        if ($url === '') {
            $url = Watchdog::webhook(Watchdog::row((int) $model->id));
        }
        abort_if($url === '', 422, 'Paste a Discord webhook URL first.');
        $mention = trim((string) ($data['discord_mention'] ?? ''));
        $error = Watchdog::discord($url, $model, 'test', 'Alerts of this server will arrive in this channel.', Watchdog::validMention($mention) ? $mention : '');
        abort_if($error !== '', 422, $error);

        return new JsonResponse(['ok' => true]);
    }

    public function clear(Request $request, string $server): JsonResponse
    {
        [$model, $can] = $this->resolve($request, $server);
        abort_unless($can['edit'], 403, 'You are not allowed to change the watchdog of this server.');
        DB::table(Watchdog::EVENTS)->where('server_id', $model->id)->delete();

        return $this->show($request, $server);
    }

    /** @return array{0: Server, 1: array{edit: bool, status: bool}} */
    private function resolve(Request $request, string $identifier): array
    {
        /** @var User $user */
        $user = $request->user();
        /** @var Server|null $server */
        $server = Server::query()->where('uuidShort', $identifier)->orWhere('uuid', $identifier)->first();
        abort_if($server === null, 404, 'Server not found.');
        $owner = (int) $server->owner_id === (int) $user->id;
        $permissions = ($owner || $user->root_admin) ? ['*'] : DashboardController::permissionsFor((int) $user->id, (int) $server->id);
        abort_if($permissions === null, 404, 'Server not found.');
        abort_unless(Watchdog::watches((int) $server->egg_id), 404, 'The watchdog is not enabled for this server.');
        $has = static fn (string $p): bool => in_array('*', $permissions, true) || in_array($p, $permissions, true);

        return [$server, ['edit' => $has('control.restart'), 'status' => $has('settings.rename')]];
    }

    /** "survival-smp" from the server name, free on this panel. */
    private function suggestSlug(Server $server): string
    {
        $base = trim((string) preg_replace('/[^a-z0-9]+/', '-', strtolower(\Illuminate\Support\Str::ascii((string) $server->name))), '-');
        $base = substr($base !== '' && strlen($base) >= 3 && ! in_array($base, self::RESERVED, true) ? $base : 'server-' . strtolower((string) $server->uuidShort), 0, 32);
        $base = rtrim($base, '-');
        $slug = $base;
        for ($i = 2; $i < 50; $i++) {
            $owner = DB::table(Watchdog::TABLE)->where('status_slug', $slug)->value('server_id');
            if ($owner === null || (int) $owner === (int) $server->id) {
                return $slug;
            }
            $slug = $base . '-' . $i;
        }

        return 'server-' . strtolower((string) $server->uuidShort);
    }

    private function log(Server $server, string $event, array $properties): void
    {
        try {
            \Pterodactyl\Facades\Activity::event($event)->subject($server)->property($properties)->log();
        } catch (Throwable) {
            // the log is a bonus
        }
    }
}
