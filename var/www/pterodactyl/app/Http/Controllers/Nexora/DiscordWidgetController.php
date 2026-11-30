<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:677987d95a
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Nexora\NexoraSettings;
use Throwable;

/**
 * Discord server widget for the dashboard side box (Theme Editor -> Dashboard -> Side Box).
 *   GET /nexora/api/discord-widget
 *
 * The server id comes from the theme settings, never from the request, so the endpoint can only
 * ever ask Discord about the one server the admin chose. The answer is cached for a minute.
 */
class DiscordWidgetController extends Controller
{
    public function show(NexoraSettings $settings): JsonResponse
    {
        $s = $settings->all();
        $id = trim((string) ($s['dash_discord_id'] ?? ''));
        if (($s['dash_side_type'] ?? 'activity') !== 'discord' || ! preg_match('/^\d{15,25}$/', $id)) {
            return new JsonResponse(['error' => 'not_configured'], 404);
        }

        $data = Cache::remember('nexora:discord-widget:' . $id, 60, function () use ($id): array {
            try {
                $response = Http::timeout(8)->acceptJson()->get("https://discord.com/api/guilds/{$id}/widget.json");
            } catch (Throwable) {
                return ['error' => 'unreachable'];
            }
            if ($response->status() === 403) {
                return ['error' => 'disabled'];
            }
            if (! $response->successful()) {
                return ['error' => 'unreachable'];
            }

            $json = (array) $response->json();
            $members = [];
            foreach (array_slice((array) ($json['members'] ?? []), 0, 100) as $m) {
                if (! is_array($m)) {
                    continue;
                }
                $avatar = (string) ($m['avatar_url'] ?? '');
                $members[] = [
                    'name' => mb_substr((string) ($m['username'] ?? ''), 0, 40),
                    'status' => in_array($m['status'] ?? '', ['online', 'idle', 'dnd'], true) ? $m['status'] : 'online',
                    'avatar' => str_starts_with($avatar, 'https://cdn.discordapp.com/') ? $avatar : '',
                    'game' => mb_substr((string) (($m['game']['name'] ?? '')), 0, 40),
                ];
            }

            return [
                'name' => mb_substr((string) ($json['name'] ?? ''), 0, 60),
                'invite' => (string) ($json['instant_invite'] ?? ''),
                'online' => (int) ($json['presence_count'] ?? count($members)),
                'members' => $members,
            ];
        });

        return new JsonResponse($data, 200);
    }
}
