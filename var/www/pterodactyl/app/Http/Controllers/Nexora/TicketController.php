<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:5a8eb125f3
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Pterodactyl\Nexora\NexoraSettings;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;

/**
 * Ticket System addon (Theme Editor → Addons → Tickets). Users open a ticket for one of their
 * servers (problem, description, pictures), talk with the staff and rate the help at the end.
 * Admins (root) see and answer every ticket.
 */
class TicketController extends Controller
{
    private const string DIR = 'nexora/uploads/tickets';
    private const array CATEGORIES = ['technical', 'billing', 'account', 'other'];
    private const array PRIORITIES = ['low', 'normal', 'high', 'urgent'];

    public function __construct(private NexoraSettings $settings)
    {
    }

    private function enabled(): void
    {
        abort_unless($this->settings->bool('tickets_enabled'), 404);
    }

    private function me(Request $request): User
    {
        /** @var User $user */
        $user = $request->user();

        return $user;
    }

    private function isStaff(User $user): bool
    {
        // 1.8.22: administrators and roles with "Support Team" (Admin → Roles).
        return \Pterodactyl\Nexora\Roles::can($user, 'tickets.staff');
    }

    /** The ticket row if the user may see it (owner or admin), else 404. */
    private function find(Request $request, int $id): object
    {
        $ticket = DB::table('nexora_tickets')->where('id', $id)->first();
        abort_if($ticket === null, 404);
        $user = $this->me($request);
        abort_unless($this->isStaff($user) || (int) $ticket->user_id === (int) $user->id, 404);

        return $ticket;
    }

    public function servers(Request $request): JsonResponse
    {
        $this->enabled();
        $user = $this->me($request);
        $list = $user->accessibleServers()->orderBy('servers.name')->limit(200)->get()
            ->map(fn ($s): array => ['id' => (string) $s->uuidShort, 'name' => (string) $s->name])->all();

        return new JsonResponse(['servers' => $list]);
    }

    public function index(Request $request): JsonResponse
    {
        $this->enabled();
        $user = $this->me($request);
        $staff = $this->isStaff($user);
        $all = $staff && $request->query('scope') === 'all';

        $query = DB::table('nexora_tickets as t')
            ->leftJoin('servers as s', 's.id', '=', 't.server_id')
            ->leftJoin('users as u', 'u.id', '=', 't.user_id')
            ->select('t.*', 's.name as server_name', 's.uuidShort as server_uuid', 'u.username as username')
            ->orderByDesc(DB::raw('COALESCE(t.last_reply_at, t.created_at)'));
        if (! $all) {
            $query->where('t.user_id', $user->id);
        }
        $status = (string) $request->query('status', '');
        if (in_array($status, ['open', 'answered', 'closed'], true)) {
            $query->where('t.status', $status);
        }
        $q = trim((string) $request->query('q', ''));
        if ($q !== '') {
            $like = '%' . str_replace(['%', '_'], ['\\%', '\\_'], $q) . '%';
            $query->where(function ($w) use ($like): void {
                $w->where('t.subject', 'like', $like)->orWhere('u.username', 'like', $like)->orWhere('s.name', 'like', $like);
            });
        }
        $rows = $query->limit(300)->get()->map(fn ($t): array => $this->row($t, $all))->all();

        $base = DB::table('nexora_tickets');
        if (! $all) {
            $base->where('user_id', $user->id);
        }
        $counts = (clone $base)->selectRaw('status, COUNT(*) as c')->groupBy('status')->pluck('c', 'status');
        $avg = (clone $base)->whereNotNull('rating')->avg('rating');

        return new JsonResponse([
            'tickets' => $rows,
            'staff' => $staff,
            'scope' => $all ? 'all' : 'mine',
            'counts' => [
                'open' => (int) ($counts['open'] ?? 0),
                'answered' => (int) ($counts['answered'] ?? 0),
                'closed' => (int) ($counts['closed'] ?? 0),
            ],
            'rating' => $avg !== null ? round((float) $avg, 2) : null,
        ]);
    }

    /** @return array<string, mixed> */
    private function row(object $t, bool $withUser): array
    {
        return [
            'id' => (int) $t->id,
            'subject' => (string) $t->subject,
            'category' => (string) $t->category,
            'priority' => (string) $t->priority,
            'status' => (string) $t->status,
            'server' => $t->server_uuid ? ['id' => (string) $t->server_uuid, 'name' => (string) $t->server_name] : null,
            'user' => $withUser ? (string) ($t->username ?? '') : null,
            'rating' => $t->rating !== null ? (int) $t->rating : null,
            'last_reply_staff' => (bool) $t->last_reply_staff,
            'created_at' => $this->iso($t->created_at),
            'updated_at' => $this->iso($t->last_reply_at ?? $t->created_at),
        ];
    }

    private function iso(mixed $v): ?string
    {
        return $v ? \Carbon\Carbon::parse((string) $v)->toIso8601String() : null;
    }

    public function show(Request $request, int $ticket): JsonResponse
    {
        $this->enabled();
        $row = $this->find($request, $ticket);
        $user = $this->me($request);
        $staff = $this->isStaff($user);

        $info = DB::table('nexora_tickets as t')
            ->leftJoin('servers as s', 's.id', '=', 't.server_id')
            ->leftJoin('users as u', 'u.id', '=', 't.user_id')
            ->select('t.*', 's.name as server_name', 's.uuidShort as server_uuid', 'u.username as username')
            ->where('t.id', $row->id)->first();

        $messages = DB::table('nexora_ticket_messages as m')
            ->leftJoin('users as u', 'u.id', '=', 'm.user_id')
            ->select('m.*', 'u.username as username')
            ->where('m.ticket_id', $row->id)->orderBy('m.id')->get()
            ->map(function ($m) use ($user): array {
                $images = json_decode((string) ($m->images ?? '[]'), true);

                return [
                    'id' => (int) $m->id,
                    'body' => (string) $m->body,
                    'staff' => (bool) $m->is_staff,
                    'mine' => (int) $m->user_id === (int) $user->id,
                    'author' => (string) ($m->username ?? ''),
                    'images' => is_array($images) ? array_values($images) : [],
                    'created_at' => $this->iso($m->created_at),
                ];
            })->all();

        return new JsonResponse([
            'ticket' => $this->row($info, $staff) + [
                'rating_comment' => (string) ($row->rating_comment ?? ''),
                'closed_at' => $this->iso($row->closed_at),
            ],
            'messages' => $messages,
            'staff' => $staff,
            'owner' => (int) $row->user_id === (int) $user->id,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $this->enabled();
        $user = $this->me($request);
        abort_unless(\Pterodactyl\Nexora\Roles::can($user, 'tickets.create') || $this->isStaff($user), 403, 'Your role can not open tickets.');
        $maxImages = max(0, min(8, (int) $this->settings->get('tickets_max_images', '3')));
        $requireServer = $this->settings->bool('tickets_require_server');

        $rules = [
            'subject' => ['required', 'string', 'min:3', 'max:120'],
            'message' => ['required', 'string', 'min:5', 'max:5000'],
            'server' => [$requireServer ? 'required' : 'nullable', 'string', 'max:64'],
            'category' => ['nullable', 'string'],
            'priority' => ['nullable', 'string'],
            'images' => ['nullable', 'array', 'max:' . $maxImages],
            'images.*' => ['file', 'image', 'mimes:png,jpg,jpeg,webp,gif', 'max:4096', 'dimensions:max_width=6000,max_height=6000'],
        ];
        $request->validate($rules);

        $max = max(1, min(50, (int) $this->settings->get('tickets_max_open', '5')));
        $open = DB::table('nexora_tickets')->where('user_id', $user->id)->where('status', '!=', 'closed')->count();
        abort_if($open >= $max && ! $this->isStaff($user), 429, "You can have at most {$max} open tickets. Close one first.");

        $serverId = null;
        if ($request->filled('server')) {
            $server = $user->accessibleServers()->where('servers.uuidShort', (string) $request->input('server'))->first();
            abort_if($server === null, 422, 'Pick one of your servers.');
            $serverId = (int) $server->id;
        }

        $category = in_array($request->input('category'), self::CATEGORIES, true) ? $request->input('category') : 'other';
        $priority = in_array($request->input('priority'), self::PRIORITIES, true) ? $request->input('priority') : 'normal';
        $images = $this->saveImages($request, $maxImages, $user);

        $id = DB::transaction(function () use ($user, $serverId, $request, $category, $priority, $images): int {
            $id = (int) DB::table('nexora_tickets')->insertGetId([
                'user_id' => $user->id, 'server_id' => $serverId,
                'subject' => trim((string) $request->input('subject')), 'category' => $category, 'priority' => $priority,
                'status' => 'open', 'last_reply_at' => now(), 'last_reply_staff' => false,
                'created_at' => now(), 'updated_at' => now(),
            ]);
            DB::table('nexora_ticket_messages')->insert([
                'ticket_id' => $id, 'user_id' => $user->id, 'is_staff' => false,
                'body' => trim((string) $request->input('message')), 'images' => json_encode($images),
                'created_at' => now(), 'updated_at' => now(),
            ]);

            return $id;
        });

        // 1.56.0: the admins see the new ticket in their notifications.
        foreach (\Pterodactyl\Nexora\Notifications::admins() as $adminId) {
            if ($adminId !== (int) $user->id) {
                \Pterodactyl\Nexora\Notifications::own($adminId, 'ticket_new', [
                    'ticket' => $id, 'subject' => trim((string) $request->input('subject')), 'author' => (string) $user->username,
                ], '/?tickets=1&t=' . $id . '&scope=all', 'ticket:' . $id);
            }
        }

        return new JsonResponse(['id' => $id], 201);
    }

    public function reply(Request $request, int $ticket): JsonResponse
    {
        $this->enabled();
        $row = $this->find($request, $ticket);
        $user = $this->me($request);
        $staff = $this->isStaff($user);
        $maxImages = max(0, min(8, (int) $this->settings->get('tickets_max_images', '3')));

        $request->validate([
            'message' => ['required', 'string', 'min:1', 'max:5000'],
            'images' => ['nullable', 'array', 'max:' . $maxImages],
            'images.*' => ['file', 'image', 'mimes:png,jpg,jpeg,webp,gif', 'max:4096', 'dimensions:max_width=6000,max_height=6000'],
        ]);
        abort_if($row->status === 'closed' && ! $staff, 422, 'This ticket is closed.');

        $images = $this->saveImages($request, $maxImages, $user);
        DB::table('nexora_ticket_messages')->insert([
            'ticket_id' => $row->id, 'user_id' => $user->id, 'is_staff' => $staff && (int) $row->user_id !== (int) $user->id,
            'body' => trim((string) $request->input('message')), 'images' => json_encode($images),
            'created_at' => now(), 'updated_at' => now(),
        ]);
        $asStaff = $staff && (int) $row->user_id !== (int) $user->id;
        DB::table('nexora_tickets')->where('id', $row->id)->update([
            'status' => $asStaff ? 'answered' : 'open',
            'closed_at' => null, 'closed_by' => null,
            'last_reply_at' => now(), 'last_reply_staff' => $asStaff, 'updated_at' => now(),
        ]);

        // 1.56.0: the owner hears about a staff answer, the admins about the owner's reply.
        $vars = ['ticket' => (int) $row->id, 'subject' => (string) $row->subject, 'author' => (string) $user->username];
        if ($asStaff) {
            \Pterodactyl\Nexora\Notifications::own((int) $row->user_id, 'ticket_answered', $vars, '/?tickets=1&t=' . $row->id, 'ticket:' . $row->id);
        } else {
            foreach (\Pterodactyl\Nexora\Notifications::admins() as $adminId) {
                if ($adminId !== (int) $user->id) {
                    \Pterodactyl\Nexora\Notifications::own($adminId, 'ticket_reply', $vars, '/?tickets=1&t=' . $row->id . '&scope=all', 'ticket:' . $row->id);
                }
            }
        }

        return new JsonResponse(['ok' => true]);
    }

    public function close(Request $request, int $ticket): JsonResponse
    {
        $this->enabled();
        $row = $this->find($request, $ticket);
        DB::table('nexora_tickets')->where('id', $row->id)->update([
            'status' => 'closed', 'closed_at' => now(), 'closed_by' => $this->me($request)->id, 'updated_at' => now(),
        ]);
        if ((int) $row->user_id !== (int) $this->me($request)->id) {
            \Pterodactyl\Nexora\Notifications::own((int) $row->user_id, 'ticket_closed', ['ticket' => (int) $row->id, 'subject' => (string) $row->subject], '/?tickets=1&t=' . $row->id);
        }

        return new JsonResponse(['ok' => true]);
    }

    public function reopen(Request $request, int $ticket): JsonResponse
    {
        $this->enabled();
        $row = $this->find($request, $ticket);
        abort_unless($this->isStaff($this->me($request)) || $row->rating === null, 403);
        DB::table('nexora_tickets')->where('id', $row->id)->update(['status' => 'open', 'closed_at' => null, 'closed_by' => null, 'updated_at' => now()]);

        return new JsonResponse(['ok' => true]);
    }

    public function rate(Request $request, int $ticket): JsonResponse
    {
        $this->enabled();
        abort_unless($this->settings->bool('tickets_rating'), 404);
        $row = $this->find($request, $ticket);
        abort_unless((int) $row->user_id === (int) $this->me($request)->id, 403, 'Only the ticket owner can rate it.');
        abort_unless($row->status === 'closed', 422, 'Close the ticket first, then rate the help you got.');
        abort_if($row->rating !== null, 422, 'This ticket is already rated.');
        $data = $request->validate(['rating' => ['required', 'integer', 'between:1,5'], 'comment' => ['nullable', 'string', 'max:1000']]);
        DB::table('nexora_tickets')->where('id', $row->id)->update([
            'rating' => (int) $data['rating'], 'rating_comment' => trim((string) ($data['comment'] ?? '')) ?: null,
            'rated_at' => now(), 'updated_at' => now(),
        ]);

        return new JsonResponse(['ok' => true]);
    }

    public function delete(Request $request, int $ticket): JsonResponse
    {
        $this->enabled();
        abort_unless($this->isStaff($this->me($request)), 403);
        $row = $this->find($request, $ticket);
        DB::table('nexora_ticket_messages')->where('ticket_id', $row->id)->delete();
        DB::table('nexora_tickets')->where('id', $row->id)->delete();

        return new JsonResponse(['ok' => true]);
    }

    /** @return list<string> public URLs of the saved pictures */
    private function saveImages(Request $request, int $max, User $user): array
    {
        if ($max < 1 || ! $this->settings->bool('tickets_images')) {
            return [];
        }
        $dir = public_path(self::DIR);
        if (! is_dir($dir)) {
            @mkdir($dir, 0755, true);
        }
        $out = [];
        foreach (array_slice((array) $request->file('images', []), 0, $max) as $file) {
            if (! $file || ! $file->isValid()) {
                continue;
            }
            $ext = strtolower((string) $file->guessExtension()); // 1.66.1: from the content only, never the name the browser sent
            if (! in_array($ext, ['png', 'jpg', 'jpeg', 'webp', 'gif'], true)) {
                continue;
            }
            $name = $user->id . '-' . Str::random(20) . '.' . $ext;
            $file->move($dir, $name);
            $out[] = '/' . self::DIR . '/' . $name;
        }

        return $out;
    }
}
