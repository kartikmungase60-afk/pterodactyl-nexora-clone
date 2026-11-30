<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:a381ee350a
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Nexora\NexoraSettings;
use Pterodactyl\Models\Server;

class PublicController extends Controller
{
    public function __construct(private NexoraSettings $settings) {}

    /**
     * Maps server identifiers to the image of their egg, for the servers the
     * current user can see. Used by the dashboard server cards.
     */
    public function serverImages(Request $request): JsonResponse
    {
        $images = $this->settings->eggImages();
        if ($images === [] || ! $this->settings->bool('card_images')) {
            return new JsonResponse([]);
        }

        $user = $request->user();
        $query = $user->root_admin ? Server::query() : $user->accessibleServers();

        $map = [];
        foreach ($query->whereIn('servers.egg_id', array_keys($images))->get() as $server) {
            $url = $images[(string) $server->egg_id] ?? null;
            if ($url === null) {
                continue;
            }
            foreach (array_filter([$server->uuidShort, $server->uuid, $server->identifier ?? null]) as $key) {
                $map[(string) $key] = $url;
            }
        }

        return new JsonResponse($map);
    }
}
