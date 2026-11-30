<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:a9ab6da30c
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Pterodactyl\Nexora\Forum;
use Pterodactyl\Nexora\ForumFilter;

/**
 * Admin -> Forum (/?forum=admin). Administrators only; works while the addon is off, so it can be set up first.
 *
 *   GET  /nexora/api/admin/forum                         settings, categories, filter languages, numbers
 *   POST /nexora/api/admin/forum/settings
 *   POST /nexora/api/admin/forum/categories              create / update ({ id? ... })
 *   POST /nexora/api/admin/forum/categories/order        { ids: [] }
 *   POST /nexora/api/admin/forum/categories/{id}/delete  { move_to }
 *   GET  /nexora/api/admin/forum/members?q=              verified / titled / banned members, or a search
 *   POST /nexora/api/admin/forum/members/{user}          { verified, title, ban: none|hours|permanent, hours, reason }
 *   GET  /nexora/api/admin/forum/reports?status=
 *   POST /nexora/api/admin/forum/reports/{id}            { action: dismiss|delete }
 *   GET  /nexora/api/admin/forum/flags                   blocked posts (word filter)
 *   POST /nexora/api/admin/forum/flags/clear
 *   POST /nexora/api/admin/forum/filter/test             { text, settings? } -> blocked words + masked text
 */
class ForumAdminController extends Controller
{
    private function admin(Request $request): void
    {
        abort_unless((bool) $request->user()?->root_admin, 403, 'Administrators only.');
    }

    private static function iso(mixed $v): ?string
    {
        return $v ? Carbon::parse((string) $v)->toIso8601String() : null;
    }

    /* ------------------------------------------------------------------ shared removal (also used by ForumController) */

    private static function unlink(mixed $images): void
    {
        $list = json_decode((string) ($images ?? '[]'), true);
        foreach (is_array($list) ? $list : [] as $url) {
            if (is_string($url) && str_starts_with($url, '/' . Forum::DIR . '/') && ! str_contains($url, '..')) {
                @unlink(public_path(ltrim($url, '/')));
            }
        }
    }

    public static function removeThread(int $id): void
    {
        $t = DB::table('nexora_forum_threads')->where('id', $id)->first();
        if (! $t) {
            return;
        }
        $posts = DB::table('nexora_forum_posts')->where('thread_id', $id)->get(['id', 'images']);
        foreach ($posts as $p) {
            self::unlink($p->images);
        }
        self::unlink($t->images);
        DB::transaction(function () use ($id, $posts): void {
            DB::table('nexora_forum_likes')->where('target', 'post')->whereIn('target_id', $posts->pluck('id'))->delete();
            DB::table('nexora_forum_likes')->where('target', 'thread')->where('target_id', $id)->delete();
            DB::table('nexora_forum_reports')->where('thread_id', $id)->delete();
            DB::table('nexora_forum_posts')->where('thread_id', $id)->delete();
            DB::table('nexora_forum_threads')->where('id', $id)->delete();
        });
    }

    public static function removePost(int $id): void
    {
        $p = DB::table('nexora_forum_posts')->where('id', $id)->first();
        if (! $p) {
            return;
        }
        self::unlink($p->images);
        DB::transaction(function () use ($p): void {
            DB::table('nexora_forum_likes')->where('target', 'post')->where('target_id', $p->id)->delete();
            DB::table('nexora_forum_reports')->where('post_id', $p->id)->delete();
            DB::table('nexora_forum_posts')->where('id', $p->id)->delete();
            $last = DB::table('nexora_forum_posts')->where('thread_id', $p->thread_id)->orderByDesc('id')->first(['user_id', 'created_at']);
            $t = DB::table('nexora_forum_threads')->where('id', $p->thread_id)->first(['user_id', 'created_at', 'solution_post_id']);
            if ($t) {
                $update = [
                    'replies' => DB::table('nexora_forum_posts')->where('thread_id', $p->thread_id)->count(),
                    'last_user_id' => $last ? $last->user_id : $t->user_id,
                    'last_post_at' => $last ? $last->created_at : $t->created_at,
                ];
                if ((int) $t->solution_post_id === (int) $p->id) {
                    $update += ['solution_post_id' => null, 'solved' => false];
                }
                DB::table('nexora_forum_threads')->where('id', $p->thread_id)->update($update);
            }
        });
    }

    /* ------------------------------------------------------------------ overview + settings */

    public function index(Request $request): JsonResponse
    {
        $this->admin($request);

        return new JsonResponse([
            'settings' => Forum::settings(),
            'defaults' => Forum::defaults(),
            'languages' => ForumFilter::languages(),
            'categories' => $this->categories(),
            'stats' => [
                'threads' => (int) DB::table('nexora_forum_threads')->count(),
                'posts' => (int) DB::table('nexora_forum_posts')->count(),
                'reports' => (int) DB::table('nexora_forum_reports')->where('status', 'open')->count(),
                'flags' => (int) DB::table('nexora_forum_flags')->where('created_at', '>=', now()->subDay())->count(),
                'banned' => (int) DB::table('nexora_forum_members')->where('banned_until', '>', now())->count(),
                'verified' => (int) DB::table('nexora_forum_members')->where('verified', true)->count(),
            ],
            'enabled' => app(\Pterodactyl\Nexora\NexoraSettings::class)->bool('forum_enabled'),
        ]);
    }

    /** @return list<array<string, mixed>> */
    private function categories(): array
    {
        $counts = DB::table('nexora_forum_threads')->selectRaw('category_id, COUNT(*) as c')->groupBy('category_id')->pluck('c', 'category_id');

        return DB::table('nexora_forum_categories')->orderBy('sort')->orderBy('id')->get()->map(fn ($c): array => [
            'id' => (int) $c->id, 'name' => (string) $c->name, 'slug' => (string) $c->slug, 'description' => (string) $c->description,
            'icon' => (string) $c->icon, 'color' => (string) $c->color, 'staffOnly' => (bool) $c->staff_only, 'threads' => (int) ($counts[$c->id] ?? 0),
        ])->all();
    }

    public function saveSettings(Request $request): JsonResponse
    {
        $this->admin($request);
        Forum::save(Forum::clean((array) $request->input('settings', [])));

        return new JsonResponse(['settings' => Forum::settings()]);
    }

    /* ------------------------------------------------------------------ categories */

    public function saveCategory(Request $request): JsonResponse
    {
        $this->admin($request);
        $data = $request->validate([
            'id' => ['nullable', 'integer'],
            'name' => ['required', 'string', 'min:2', 'max:80'],
            'slug' => ['nullable', 'string', 'max:80'],
            'description' => ['nullable', 'string', 'max:255'],
            'icon' => ['nullable', 'string', 'max:48', 'regex:/^[a-z0-9-]+$/'],
            'color' => ['nullable', 'string', 'regex:/^#[0-9a-fA-F]{6}$/'],
            'staffOnly' => ['nullable', 'boolean'],
        ]);
        $id = isset($data['id']) ? (int) $data['id'] : null;
        $slug = Str::slug((string) (($data['slug'] ?? '') ?: $data['name'])) ?: 'category';
        if (in_array($slug, ['new', 'admin'], true)) {
            $slug .= '-1';
        }
        $base = $slug;
        for ($i = 2; DB::table('nexora_forum_categories')->where('slug', $slug)->when($id, fn ($q) => $q->where('id', '!=', $id))->exists(); $i++) {
            $slug = $base . '-' . $i;
        }
        $row = [
            'name' => trim(strip_tags($data['name'])), 'slug' => $slug, 'description' => trim(strip_tags((string) ($data['description'] ?? ''))),
            'icon' => (string) (($data['icon'] ?? '') ?: 'comments'), 'color' => strtolower((string) (($data['color'] ?? '') ?: '#6366f1')),
            'staff_only' => (bool) ($data['staffOnly'] ?? false), 'updated_at' => now(),
        ];
        if ($id) {
            abort_unless(DB::table('nexora_forum_categories')->where('id', $id)->exists(), 404);
            DB::table('nexora_forum_categories')->where('id', $id)->update($row);
        } else {
            $row['sort'] = (int) DB::table('nexora_forum_categories')->max('sort') + 1;
            DB::table('nexora_forum_categories')->insert($row + ['created_at' => now()]);
        }

        return new JsonResponse(['categories' => $this->categories()]);
    }

    public function orderCategories(Request $request): JsonResponse
    {
        $this->admin($request);
        foreach (array_values((array) $request->input('ids', [])) as $i => $id) {
            DB::table('nexora_forum_categories')->where('id', (int) $id)->update(['sort' => $i]);
        }

        return new JsonResponse(['categories' => $this->categories()]);
    }

    public function deleteCategory(Request $request, int $id): JsonResponse
    {
        $this->admin($request);
        abort_unless(DB::table('nexora_forum_categories')->where('id', $id)->exists(), 404);
        $threads = DB::table('nexora_forum_threads')->where('category_id', $id)->count();
        if ($threads > 0) {
            $to = (int) $request->input('move_to');
            abort_if($to === $id || ! DB::table('nexora_forum_categories')->where('id', $to)->exists(), 422, 'Pick the category its threads move to.');
            DB::table('nexora_forum_threads')->where('category_id', $id)->update(['category_id' => $to]);
        }
        DB::table('nexora_forum_categories')->where('id', $id)->delete();

        return new JsonResponse(['categories' => $this->categories()]);
    }

    /* ------------------------------------------------------------------ members */

    public function members(Request $request): JsonResponse
    {
        $this->admin($request);
        $q = trim((string) $request->query('q', ''));
        if ($q !== '') {
            $like = '%' . str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], mb_substr($q, 0, 80)) . '%';
            $ids = DB::table('users')->where(fn ($w) => $w->where('username', 'like', $like)->orWhere('email', 'like', $like)
                ->orWhere(DB::raw("CONCAT(name_first, ' ', name_last)"), 'like', $like))->orderBy('username')->limit(30)->pluck('id')->all();
        } else {
            $ids = DB::table('nexora_forum_members')->where(fn ($w) => $w->where('verified', true)->orWhereNotNull('title')->orWhere('banned_until', '>', now()))
                ->orderByDesc('updated_at')->limit(100)->pluck('user_id')->all();
            $admins = DB::table('users')->where('root_admin', true)->limit(20)->pluck('id')->all();
            $ids = array_values(array_unique(array_merge($admins, $ids)));
        }
        $people = Forum::authors(array_map('intval', $ids));
        $emails = DB::table('users')->whereIn('id', $ids)->pluck('email', 'id');
        $members = DB::table('nexora_forum_members')->whereIn('user_id', $ids)->get()->keyBy('user_id');
        $flags = DB::table('nexora_forum_flags')->whereIn('user_id', $ids)->selectRaw('user_id, COUNT(*) as c')->groupBy('user_id')->pluck('c', 'user_id');

        $out = [];
        foreach ($people as $id => $p) {
            $m = $members[$id] ?? null;
            $out[] = $p + [
                'email' => (string) ($emails[$id] ?? ''),
                'manualVerified' => (bool) ($m->verified ?? false),
                'ban' => Forum::ban($id),
                'flags' => (int) ($flags[$id] ?? 0),
            ];
        }

        return new JsonResponse(['members' => $out]);
    }

    public function saveMember(Request $request, int $user): JsonResponse
    {
        $this->admin($request);
        abort_unless(DB::table('users')->where('id', $user)->exists(), 404);
        $data = $request->validate([
            'verified' => ['nullable', 'boolean'],
            'title' => ['nullable', 'string', 'max:32'],
            'ban' => ['nullable', 'in:none,keep,hours,permanent'],
            'hours' => ['nullable', 'integer', 'min:1', 'max:8760'],
            'reason' => ['nullable', 'string', 'max:255'],
        ]);
        $row = ['updated_at' => now()];
        if (array_key_exists('verified', $data)) {
            $row['verified'] = (bool) $data['verified'];
        }
        if (array_key_exists('title', $data)) {
            $title = trim(strip_tags((string) $data['title']));
            $row['title'] = $title !== '' ? $title : null;
        }
        $ban = $data['ban'] ?? 'keep';
        if ($ban === 'none') {
            $row += ['banned_until' => null, 'ban_reason' => null];
        } elseif ($ban === 'hours') {
            abort_if((bool) DB::table('users')->where('id', $user)->value('root_admin'), 422, 'Administrators can not be banned.');
            $row += ['banned_until' => now()->addHours((int) ($data['hours'] ?? 24)), 'ban_reason' => trim((string) ($data['reason'] ?? '')) ?: null];
        } elseif ($ban === 'permanent') {
            abort_if((bool) DB::table('users')->where('id', $user)->value('root_admin'), 422, 'Administrators can not be banned.');
            $row += ['banned_until' => Carbon::create(2099, 12, 31), 'ban_reason' => trim((string) ($data['reason'] ?? '')) ?: null];
        }
        if (! DB::table('nexora_forum_members')->where('user_id', $user)->exists()) {
            $row['created_at'] = now();
        }
        DB::table('nexora_forum_members')->updateOrInsert(['user_id' => $user], $row);
        $p = Forum::authors([$user])[$user];
        $m = Forum::member($user);

        return new JsonResponse(['member' => $p + [
            'email' => (string) DB::table('users')->where('id', $user)->value('email'),
            'manualVerified' => (bool) ($m->verified ?? false), 'ban' => Forum::ban($user),
            'flags' => (int) DB::table('nexora_forum_flags')->where('user_id', $user)->count(),
        ]]);
    }

    /* ------------------------------------------------------------------ reports + blocked posts */

    public function reports(Request $request): JsonResponse
    {
        $this->admin($request);
        $status = $request->query('status') === 'closed' ? 'closed' : 'open';
        $rows = DB::table('nexora_forum_reports as r')->leftJoin('nexora_forum_threads as t', 't.id', '=', 'r.thread_id')
            ->leftJoin('nexora_forum_posts as p', 'p.id', '=', 'r.post_id')
            ->where('r.status', $status)->orderByDesc('r.id')->limit(200)
            ->get(['r.*', 't.title as t_title', 't.body as t_body', 't.user_id as t_user', 'p.body as p_body', 'p.user_id as p_user']);
        $people = Forum::authors($rows->flatMap(fn ($r) => [(int) $r->user_id, (int) ($r->post_id ? $r->p_user : $r->t_user)])->all());

        return new JsonResponse(['reports' => $rows->map(fn ($r): array => [
            'id' => (int) $r->id,
            'reason' => (string) $r->reason,
            'status' => (string) $r->status,
            'threadId' => (int) $r->thread_id,
            'postId' => $r->post_id ? (int) $r->post_id : null,
            'title' => (string) ($r->t_title ?? '(deleted)'),
            'content' => mb_substr((string) (($r->post_id ? $r->p_body : $r->t_body) ?? ''), 0, 400),
            'reporter' => $people[(int) $r->user_id] ?? null,
            'author' => $people[(int) ($r->post_id ? $r->p_user : $r->t_user)] ?? null,
            'createdAt' => self::iso($r->created_at),
        ])->all()]);
    }

    public function handleReport(Request $request, int $id): JsonResponse
    {
        $this->admin($request);
        $r = DB::table('nexora_forum_reports')->where('id', $id)->first();
        abort_if($r === null, 404);
        $action = (string) $request->input('action');
        abort_unless(in_array($action, ['dismiss', 'delete'], true), 422);
        if ($action === 'delete') {
            $r->post_id ? self::removePost((int) $r->post_id) : self::removeThread((int) $r->thread_id);
        }
        DB::table('nexora_forum_reports')->where('id', $id)->update(['status' => 'closed', 'handled_by' => $request->user()->id, 'updated_at' => now()]);

        return new JsonResponse(['ok' => true]);
    }

    public function flags(Request $request): JsonResponse
    {
        $this->admin($request);
        $rows = DB::table('nexora_forum_flags')->orderByDesc('id')->limit(200)->get();
        $people = Forum::authors($rows->pluck('user_id')->map(fn ($v) => (int) $v)->all());

        return new JsonResponse(['flags' => $rows->map(fn ($f): array => [
            'id' => (int) $f->id,
            'user' => $people[(int) $f->user_id] ?? null,
            'words' => array_map([ForumFilter::class, 'hide'], array_filter(array_map('trim', explode(',', (string) $f->words)))),
            'excerpt' => (string) $f->excerpt,
            'createdAt' => self::iso($f->created_at),
        ])->all()]);
    }

    public function clearFlags(Request $request): JsonResponse
    {
        $this->admin($request);
        DB::table('nexora_forum_flags')->delete();

        return new JsonResponse(['ok' => true]);
    }

    public function testFilter(Request $request): JsonResponse
    {
        $this->admin($request);
        $text = mb_substr((string) $request->input('text', ''), 0, 5000);
        $settings = $request->has('settings') ? Forum::clean((array) $request->input('settings')) : Forum::settings();
        $settings['filter'] = '1';
        $filter = Forum::filter($settings);
        $hits = $filter?->check($text) ?? [];

        return new JsonResponse([
            'blocked' => array_values($hits),
            'masked' => $settings['filter_mode'] === 'mask' ? $filter?->mask($text) : null,
        ]);
    }
}
