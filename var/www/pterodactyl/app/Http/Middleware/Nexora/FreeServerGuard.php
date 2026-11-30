<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:fae765a97c
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Middleware\Nexora;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Pterodactyl\Nexora\FreeHibernation;
use Pterodactyl\Nexora\FreeServers;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

/**
 * Free Servers (1.64.0).
 *
 *  1. A free server whose renew timer ran out stays off: Start / Restart through the panel are refused
 *     with "Press Renew" (the scheduler also kills it within a minute when it is started another way).
 *  2. The timers also run without the panel's cron: when the scheduler has not run for two minutes, the
 *     next page request runs it once, after the answer was sent (the user does not wait for it).
 *
 * Pushed onto the "web" and "api" groups from routes/nexora.php.
 */
class FreeServerGuard
{
    public function handle(Request $request, Closure $next): Response
    {
        if ($request->isMethod('post') && preg_match('#^api/client/servers/([A-Za-z0-9-]{8,36})/power$#', trim($request->path(), '/'), $m)) {
            $signal = (string) $request->input('signal', '');
            if (in_array($signal, ['start', 'restart'], true) && $this->isOff($m[1])) {
                return response()->json(['errors' => [[
                    'code' => 'FreeServerExpired',
                    'status' => '409',
                    'detail' => 'This free server was switched off because it was not renewed in time. Press Renew to start it again.',
                ]]], 409);
            }
            // 1.8.32 Hibernation: the plugin is put in place before the server starts.
            if (in_array($signal, ['start', 'restart'], true)) {
                FreeHibernation::beforeStart($m[1]);
            }
        }
        // 1.8.32 Hibernation: the file manager can not delete, move or overwrite the plugin of a free server.
        $blocked = FreeHibernation::blockedFileRequest($request);
        if ($blocked !== null) {
            return response()->json(['errors' => [['code' => 'FreeServerProtectedFile', 'status' => '403', 'detail' => $blocked]]], 403);
        }

        $response = $next($request);
        $this->catchUp();

        return $response;
    }

    private function isOff(string $identifier): bool
    {
        try {
            $id = DB::table('servers')->where('uuidShort', $identifier)->orWhere('uuid', $identifier)->value('id');
            if ($id === null) {
                return false;
            }
            $row = DB::table(FreeServers::TABLE)->where('server_id', $id)->first();

            return $row !== null && FreeServers::isStopped($row);
        } catch (Throwable) {
            return false;
        }
    }

    /** Runs the Free Servers timers after this request when the scheduler has been quiet for 2 minutes. */
    private function catchUp(): void
    {
        try {
            $last = Cache::get('nexora:free-tick-at');
            if ($last !== null && strtotime((string) $last) > time() - 120) {
                return;
            }
            if (! Cache::add('nexora:free-tick-lazy', 1, 60)) {
                return;
            }
            app()->terminating(static function (): void {
                try {
                    FreeServers::tick();
                    FreeHibernation::tick();
                } catch (Throwable) {
                    // runs after the answer was sent; never let it surface as an error
                }
            });
        } catch (Throwable) {
            // never break a request
        }
    }
}
