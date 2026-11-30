<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:d184b4ee48
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Nexora\Notifications;
use Throwable;

/**
 * The signed in user's notifications (1.56.0): the bell in the top bar and /?notifications=1.
 *
 *   GET  /nexora/api/notifications          ?filter=all|unread &type=servers|billing|support|account &before=<id> &limit=
 *   GET  /nexora/api/notifications/count    unread count and the newest id (polled by the bell)
 *   POST /nexora/api/notifications/read     {ids: [..]}  (read: false = mark as unread)
 *   POST /nexora/api/notifications/read-all
 *   POST /nexora/api/notifications/delete   {ids: [..]}
 *   POST /nexora/api/notifications/clear    removes every read notification
 */
class NotificationsController extends Controller
{
    /** Filter chips of the page -> notification types. */
    private const array GROUPS = [
        'servers' => ['server_created', 'server_suspended', 'server_unsuspended', 'server_installed', 'added_to_server', 'removed_from_server',
            'free_expiring', 'free_suspended', 'free_daily', 'free_deleted', 'billing_ready'],
        'billing' => ['billing_invoice', 'billing_reminder', 'billing_paid', 'billing_suspended', 'billing_terminated'],
        'support' => ['ticket_answered', 'ticket_closed', 'ticket_new', 'ticket_reply', 'forum_reply'],
        'account' => ['welcome', 'account_created'],
    ];

    public function index(Request $request): JsonResponse
    {
        $userId = (int) $request->user()->id;
        $limit = max(5, min(50, (int) $request->query('limit', '20')));
        try {
            $query = DB::table(Notifications::TABLE)->where('user_id', $userId);
            if ($request->query('filter') === 'unread') {
                $query->whereNull('read_at');
            }
            $type = (string) $request->query('type', '');
            if (isset(self::GROUPS[$type])) {
                $query->whereIn('type', self::GROUPS[$type]);
            }
            if ((int) $request->query('before') > 0) {
                $query->where('id', '<', (int) $request->query('before'));
            }
            $rows = $query->orderByDesc('id')->limit($limit + 1)->get();
        } catch (Throwable) {
            return new JsonResponse(['items' => [], 'more' => false] + $this->counts($userId));
        }

        return new JsonResponse([
            'items' => $rows->take($limit)->map(fn ($r) => $this->row($r))->values(),
            'more' => $rows->count() > $limit,
        ] + $this->counts($userId));
    }

    public function count(Request $request): JsonResponse
    {
        return new JsonResponse($this->counts((int) $request->user()->id));
    }

    public function read(Request $request): JsonResponse
    {
        $ids = $this->ids($request);
        $read = $request->input('read', true) !== false;
        DB::table(Notifications::TABLE)->where('user_id', $request->user()->id)->whereIn('id', $ids)
            ->update(['read_at' => $read ? now() : null]);

        return new JsonResponse($this->counts((int) $request->user()->id));
    }

    public function readAll(Request $request): JsonResponse
    {
        DB::table(Notifications::TABLE)->where('user_id', $request->user()->id)->whereNull('read_at')->update(['read_at' => now()]);

        return new JsonResponse($this->counts((int) $request->user()->id));
    }

    public function delete(Request $request): JsonResponse
    {
        DB::table(Notifications::TABLE)->where('user_id', $request->user()->id)->whereIn('id', $this->ids($request))->delete();

        return new JsonResponse($this->counts((int) $request->user()->id));
    }

    public function clear(Request $request): JsonResponse
    {
        DB::table(Notifications::TABLE)->where('user_id', $request->user()->id)->whereNotNull('read_at')->delete();

        return new JsonResponse($this->counts((int) $request->user()->id));
    }

    /** @return list<int> */
    private function ids(Request $request): array
    {
        $ids = $request->input('ids', []);

        return array_values(array_unique(array_filter(array_map('intval', is_array($ids) ? array_slice($ids, 0, 200) : []), static fn ($i) => $i > 0)));
    }

    /** @return array{unread: int, latest: int, total: int} */
    private function counts(int $userId): array
    {
        try {
            $base = DB::table(Notifications::TABLE)->where('user_id', $userId);

            return [
                'unread' => (clone $base)->whereNull('read_at')->count(),
                'latest' => (int) ((clone $base)->max('id') ?? 0),
                'total' => (clone $base)->count(),
            ];
        } catch (Throwable) {
            return ['unread' => 0, 'latest' => 0, 'total' => 0];
        }
    }

    private function row(object $r): array
    {
        $data = json_decode((string) ($r->data ?? ''), true);

        return [
            'id' => (int) $r->id,
            'type' => (string) $r->type,
            'icon' => (string) $r->icon,
            'tone' => (string) $r->tone,
            'title' => (string) $r->title,
            'body' => (string) ($r->body ?? ''),
            'url' => (string) $r->url,
            'data' => is_array($data) ? $data : (object) [],
            'read' => $r->read_at !== null,
            'created_at' => \Illuminate\Support\Carbon::parse($r->created_at)->toIso8601String(),
        ];
    }
}
