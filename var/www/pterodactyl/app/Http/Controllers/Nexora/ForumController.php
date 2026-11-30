<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:8e74755ac8
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Pterodactyl\Models\User;
use Pterodactyl\Nexora\Forum;
use Pterodactyl\Nexora\ForumFilter;
use Pterodactyl\Nexora\NexoraSettings;

/**
 * Community Forum addon (Theme Editor -> Addons -> Community Forum). Users ask about a problem,
 * others answer, the author marks the reply that fixed it as the solution. Posts go through the
 * word filter (Admin -> Forum -> Word Filter) before they are saved.
 *
 *   GET  /nexora/api/forum                          categories, statistics, what the user may do
 *   GET  /nexora/api/forum/threads                  threads (category, search, filter, sort, page)
 *   POST /nexora/api/forum/threads                  new thread (multipart: title, body, category, images[])
 *   GET  /nexora/api/forum/threads/{id}             a thread with its replies
 *   POST /nexora/api/forum/threads/{id}/reply       reply (multipart: body, images[])
 *   POST /nexora/api/forum/threads/{id}/edit        title + text of the first post
 *   POST /nexora/api/forum/threads/{id}/delete
 *   POST /nexora/api/forum/threads/{id}/solution    { post: id|null }
 *   POST /nexora/api/forum/threads/{id}/moderate    admins: pinned, locked, category
 *   POST /nexora/api/forum/posts/{id}/edit
 *   POST /nexora/api/forum/posts/{id}/delete
 *   POST /nexora/api/forum/like                     { target: thread|post, id }  "Helpful"
 *   POST /nexora/api/forum/report                   { thread, post?, reason }
 */
class ForumController extends Controller
{
    private const int PER_PAGE = 20;

    public function __construct(private NexoraSettings $settings)
    {
    }

    private function enabled(): void
    {
        abort_unless($this->settings->bool('forum_enabled'), 404);
    }

    private function me(Request $request): User
    {
        /** @var User $user */
        $user = $request->user();

        return $user;
    }

    private function fail(string $message, int $status = 422, array $extra = []): JsonResponse
    {
        return new JsonResponse(['errors' => [['code' => 'ForumException', 'status' => (string) $status, 'detail' => $message]], 'message' => $message] + $extra, $status);
    }

    private static function iso(mixed $v): ?string
    {
        return $v ? Carbon::parse((string) $v)->toIso8601String() : null;
    }

    /** @return list<string> */
    private static function images(mixed $raw): array
    {
        $list = json_decode((string) ($raw ?? '[]'), true);

        return is_array($list) ? array_values(array_filter($list, 'is_string')) : [];
    }

    /** 1.8.22: administrators and roles with "Forum Moderator" (Admin → Roles). */
    private function isMod(User $user): bool
    {
        return \Pterodactyl\Nexora\Roles::can($user, 'forum.moderate');
    }

    /** Why the user may not post right now, or null. */
    private function blocked(User $user): ?string
    {
        if ($this->isMod($user)) {
            return null;
        }
        if (! \Pterodactyl\Nexora\Roles::can($user, 'forum.post')) {
            return 'Your role can read the forum but not post in it.';
        }
        $ban = Forum::ban((int) $user->id);
        if ($ban) {
            $when = $ban['permanent'] ? 'You are banned from posting in the forum.' : 'You can post again ' . Carbon::parse((string) $ban['until'])->diffForHumans() . '.';

            return trim($when . ($ban['reason'] !== '' ? ' Reason: ' . $ban['reason'] : ''));
        }
        $who = Forum::get('who_can_post');
        if ($who === 'staff') {
            return 'Only the team can post right now. You can still read everything.';
        }
        if ($who === 'customers' && ! DB::table('servers')->where('owner_id', $user->id)->exists()) {
            return 'Only customers with a server can post. You can still read everything.';
        }

        return null;
    }

    /**
     * Runs the word filter, the link rule and slow mode over new text.
     *
     * @param array<string, string> $fields field => text (title, body)
     *
     * @return array<string, string>|JsonResponse the (possibly masked) fields, or the error
     */
    private function screen(User $user, array $fields): array|JsonResponse
    {
        $staff = $this->isMod($user);
        if (! $staff && Forum::get('allow_links') !== '1') {
            foreach ($fields as $text) {
                if (preg_match('~(https?://|www\.)\S+~i', $text)) {
                    return $this->fail('Links are not allowed in the forum. Write the address without "https://" if you need to.');
                }
            }
        }

        $filter = Forum::filter();
        if ($filter !== null) {
            $hits = [];
            foreach ($fields as $text) {
                array_push($hits, ...$filter->check($text));
            }
            if ($hits && Forum::get('filter_mode') === 'mask') {
                $masked = array_map(fn ($t) => $filter->mask($t), $fields);
                $left = [];
                foreach ($masked as $text) {
                    array_push($left, ...$filter->check($text));
                }
                if (! $left) {
                    $fields = $masked;
                    $hits = [];
                } else {
                    $hits = $left;
                }
            }
            if ($hits) {
                $hits = array_values(array_unique($hits));

                return $this->flag($user, $hits, implode(' / ', $fields));
            }
        }

        $slow = (int) Forum::get('slow_mode');
        if (! $staff && $slow > 0) {
            $last = (int) Cache::get('nx-forum-last:' . $user->id, 0);
            $wait = $last + $slow - time();
            if ($wait > 0) {
                return $this->fail("Slow down a little: you can post again in {$wait} seconds.", 422, ['retry' => $wait]);
            }
        }

        return $fields;
    }

    /** Blocked by the word filter: logged for the admins, repeated attempts mute the user for a while. */
    private function flag(User $user, array $hits, string $text): JsonResponse
    {
        $shown = array_map([ForumFilter::class, 'hide'], array_slice($hits, 0, 5));
        DB::table('nexora_forum_flags')->insert([
            'user_id' => $user->id,
            'words' => mb_substr(implode(', ', $hits), 0, 255),
            'excerpt' => mb_substr(trim((string) preg_replace('/\s+/u', ' ', $text)), 0, 300),
            'created_at' => now(),
        ]);
        $message = 'Your post was not sent: it contains words that are not allowed here (' . implode(', ', $shown) . '). Please keep it friendly and try again.';

        $limit = (int) Forum::get('auto_mute');
        if ($limit > 0 && ! $this->isMod($user)) {
            $count = DB::table('nexora_forum_flags')->where('user_id', $user->id)->where('created_at', '>=', now()->subDay())->count();
            if ($count >= $limit) {
                $hours = max(1, (int) Forum::get('mute_hours'));
                DB::table('nexora_forum_members')->updateOrInsert(['user_id' => $user->id], [
                    'banned_until' => now()->addHours($hours), 'ban_reason' => 'Automatic: blocked words were used too often.', 'updated_at' => now(),
                ]);
                $message .= " You can not post for {$hours} hours now, because this happened {$count} times today.";
            } elseif ($count === $limit - 1) {
                $message .= ' One more time and you will not be able to post for a while.';
            }
        }

        return $this->fail($message, 422, ['blocked' => $shown]);
    }

    private function touch(User $user): void
    {
        Cache::put('nx-forum-last:' . $user->id, time(), 3600);
    }

    /** @return list<string> */
    private function saveImages(Request $request, User $user): array
    {
        if (Forum::get('images') !== '1') {
            return [];
        }
        $max = max(1, (int) Forum::get('max_images'));
        $dir = public_path(Forum::DIR);
        if (! is_dir($dir)) {
            @mkdir($dir, 0755, true);
        }
        $out = [];
        foreach (array_slice((array) $request->file('images', []), 0, $max) as $file) {
            if (! $file || ! $file->isValid()) {
                continue;
            }
            $ext = strtolower($file->guessExtension() ?: '');
            if (! in_array($ext, ['png', 'jpg', 'jpeg', 'webp', 'gif'], true)) {
                continue;
            }
            $name = $user->id . '-' . Str::lower(Str::random(24)) . '.' . $ext;
            $file->move($dir, $name);
            $out[] = '/' . Forum::DIR . '/' . $name;
        }

        return $out;
    }

    /** @return array<string, array<int, string>> */
    private function imageRules(): array
    {
        $max = Forum::get('images') === '1' ? max(1, (int) Forum::get('max_images')) : 0;

        return [
            'images' => ['nullable', 'array', 'max:' . $max],
            'images.*' => ['file', 'image', 'mimes:png,jpg,jpeg,webp,gif', 'max:5120', 'dimensions:max_width=8000,max_height=8000'],
        ];
    }

    private function thread(int $id): object
    {
        $t = DB::table('nexora_forum_threads')->where('id', $id)->first();
        abort_if($t === null, 404, 'This thread does not exist (any more).');

        return $t;
    }

    private function canEdit(User $user, int $authorId, mixed $created): bool
    {
        if ($this->isMod($user)) {
            return true;
        }
        if ($authorId !== (int) $user->id || Forum::ban((int) $user->id)) {
            return false;
        }
        $minutes = (int) Forum::get('edit_minutes');

        return $minutes === 0 || Carbon::parse((string) $created)->addMinutes($minutes)->isFuture();
    }

    /* ------------------------------------------------------------------ reading */

    public function index(Request $request): JsonResponse
    {
        $this->enabled();
        $user = $this->me($request);
        $s = Forum::settings();

        $cats = DB::table('nexora_forum_categories')->orderBy('sort')->orderBy('id')->get();
        $threads = DB::table('nexora_forum_threads')->selectRaw('category_id, COUNT(*) as c, SUM(replies) as r, SUM(CASE WHEN solved THEN 1 ELSE 0 END) as s')->groupBy('category_id')->get()->keyBy('category_id');
        $latest = [];
        foreach ($cats as $c) {
            $t = DB::table('nexora_forum_threads')->where('category_id', $c->id)->orderByDesc('last_post_at')->first(['id', 'title', 'last_post_at', 'last_user_id', 'user_id']);
            if ($t) {
                $latest[$c->id] = $t;
            }
        }
        $people = Forum::authors(array_map(fn ($t) => (int) ($t->last_user_id ?: $t->user_id), array_values($latest)));

        $categories = $cats->map(function ($c) use ($threads, $latest, $people): array {
            $n = $threads[$c->id] ?? null;
            $l = $latest[$c->id] ?? null;

            return [
                'id' => (int) $c->id, 'slug' => (string) $c->slug, 'name' => (string) $c->name, 'description' => (string) $c->description,
                'icon' => (string) $c->icon, 'color' => (string) $c->color, 'staffOnly' => (bool) $c->staff_only,
                'threads' => (int) ($n->c ?? 0), 'posts' => (int) ($n->c ?? 0) + (int) ($n->r ?? 0), 'solved' => (int) ($n->s ?? 0),
                'latest' => $l ? ['id' => (int) $l->id, 'title' => (string) $l->title, 'at' => self::iso($l->last_post_at), 'user' => $people[(int) ($l->last_user_id ?: $l->user_id)] ?? null] : null,
            ];
        })->all();

        $totalThreads = (int) DB::table('nexora_forum_threads')->count();
        $totalPosts = (int) DB::table('nexora_forum_posts')->count();
        $solved = (int) DB::table('nexora_forum_threads')->where('solved', true)->count();
        $members = (int) DB::table('nexora_forum_threads')->distinct()->count('user_id');

        $since = now()->subDay();
        $top = DB::table('nexora_forum_posts')->where('created_at', '>=', now()->subDays(30))
            ->selectRaw('user_id, COUNT(*) as c')->groupBy('user_id')->orderByDesc('c')->limit(5)->pluck('c', 'user_id');
        $topPeople = Forum::authors(array_map('intval', array_keys($top->all())));
        $helpers = [];
        foreach ($top as $uid => $c) {
            if (isset($topPeople[(int) $uid])) {
                $helpers[] = $topPeople[(int) $uid] + ['replies' => (int) $c];
            }
        }

        $blocked = $this->blocked($user);

        return new JsonResponse([
            'categories' => $categories,
            'stats' => [
                'threads' => $totalThreads, 'posts' => $totalThreads + $totalPosts, 'solved' => $solved, 'members' => $members,
                'today' => (int) DB::table('nexora_forum_threads')->where('created_at', '>=', $since)->count() + (int) DB::table('nexora_forum_posts')->where('created_at', '>=', $since)->count(),
            ],
            'helpers' => $helpers,
            'me' => Forum::authors([(int) $user->id])[(int) $user->id] + ['canPost' => $blocked === null, 'blocked' => $blocked],
            'settings' => [
                'title' => $s['title'], 'intro' => $s['intro'], 'rules' => $s['rules'],
                'images' => $s['images'] === '1', 'maxImages' => (int) $s['max_images'], 'likes' => $s['likes'] === '1',
                'solutions' => $s['solutions'] === '1', 'links' => $s['allow_links'] === '1' || $this->isMod($user),
                'filter' => $s['filter'] === '1',
            ],
        ]);
    }

    public function threads(Request $request): JsonResponse
    {
        $this->enabled();
        $user = $this->me($request);

        $q = DB::table('nexora_forum_threads as t')->join('nexora_forum_categories as c', 'c.id', '=', 't.category_id')
            ->select('t.*', 'c.slug as c_slug', 'c.name as c_name', 'c.color as c_color', 'c.icon as c_icon');
        $category = trim((string) $request->query('category', ''));
        if ($category !== '') {
            $q->where('c.slug', $category);
        }
        $search = trim((string) $request->query('q', ''));
        if ($search !== '') {
            $like = '%' . str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], mb_substr($search, 0, 80)) . '%';
            $q->where(function ($w) use ($like): void {
                $w->where('t.title', 'like', $like)->orWhere('t.body', 'like', $like)
                    ->orWhereExists(fn ($e) => $e->select(DB::raw(1))->from('nexora_forum_posts as p')->whereColumn('p.thread_id', 't.id')->where('p.body', 'like', $like));
            });
        }
        match ((string) $request->query('filter', 'all')) {
            'unsolved' => $q->where('t.solved', false),
            'solved' => $q->where('t.solved', true),
            'mine' => $q->where('t.user_id', $user->id),
            'unanswered' => $q->where('t.replies', 0),
            default => null,
        };
        $sort = (string) $request->query('sort', 'activity');
        $q->orderByDesc('t.pinned');
        match ($sort) {
            'new' => $q->orderByDesc('t.id'),
            'replies' => $q->orderByDesc('t.replies')->orderByDesc('t.id'),
            'views' => $q->orderByDesc('t.views')->orderByDesc('t.id'),
            default => $q->orderByDesc('t.last_post_at')->orderByDesc('t.id'),
        };

        $total = (clone $q)->count();
        $pages = max(1, (int) ceil($total / self::PER_PAGE));
        $page = max(1, min($pages, (int) $request->query('page', 1)));
        $rows = $q->forPage($page, self::PER_PAGE)->get();

        $likes = DB::table('nexora_forum_likes')->where('target', 'thread')->whereIn('target_id', $rows->pluck('id'))
            ->selectRaw('target_id, COUNT(*) as c')->groupBy('target_id')->pluck('c', 'target_id');
        $people = Forum::authors($rows->flatMap(fn ($t) => [(int) $t->user_id, (int) ($t->last_user_id ?: $t->user_id)])->all());

        return new JsonResponse([
            'threads' => $rows->map(fn ($t): array => [
                'id' => (int) $t->id,
                'title' => (string) $t->title,
                'excerpt' => mb_substr(trim((string) preg_replace('/\s+/u', ' ', preg_replace('/```.*?```/s', ' ', (string) $t->body))), 0, 180),
                'category' => ['slug' => (string) $t->c_slug, 'name' => (string) $t->c_name, 'color' => (string) $t->c_color, 'icon' => (string) $t->c_icon],
                'author' => $people[(int) $t->user_id] ?? null,
                'lastUser' => $people[(int) ($t->last_user_id ?: $t->user_id)] ?? null,
                'pinned' => (bool) $t->pinned, 'locked' => (bool) $t->locked, 'solved' => (bool) $t->solved,
                'views' => (int) $t->views, 'replies' => (int) $t->replies, 'likes' => (int) ($likes[$t->id] ?? 0),
                'images' => count(self::images($t->images)),
                'createdAt' => self::iso($t->created_at), 'lastPostAt' => self::iso($t->last_post_at ?? $t->created_at),
            ])->all(),
            'page' => $page, 'pages' => $pages, 'total' => $total,
        ]);
    }

    public function show(Request $request, int $thread): JsonResponse
    {
        $this->enabled();
        $user = $this->me($request);
        $t = $this->thread($thread);
        if (Cache::add('nx-forum-view:' . $t->id . ':' . $user->id, 1, 3600)) {
            DB::table('nexora_forum_threads')->where('id', $t->id)->increment('views');
            $t->views++;
        }
        $c = DB::table('nexora_forum_categories')->where('id', $t->category_id)->first();
        $posts = DB::table('nexora_forum_posts')->where('thread_id', $t->id)->orderBy('id')->limit(1000)->get();

        $likeRows = DB::table('nexora_forum_likes')
            ->where(fn ($w) => $w->where(fn ($a) => $a->where('target', 'thread')->where('target_id', $t->id))
                ->orWhere(fn ($b) => $b->where('target', 'post')->whereIn('target_id', $posts->pluck('id'))))
            ->get(['target', 'target_id', 'user_id']);
        $count = [];
        $mine = [];
        foreach ($likeRows as $l) {
            $k = $l->target . ':' . $l->target_id;
            $count[$k] = ($count[$k] ?? 0) + 1;
            if ((int) $l->user_id === (int) $user->id) {
                $mine[$k] = true;
            }
        }
        $people = Forum::authors(array_merge([(int) $t->user_id], $posts->pluck('user_id')->map(fn ($v) => (int) $v)->all()));
        $staff = $this->isMod($user);
        $owner = (int) $t->user_id === (int) $user->id;
        $blocked = $this->blocked($user);

        $post = fn (object $p): array => [
            'id' => (int) $p->id,
            'body' => (string) $p->body,
            'images' => self::images($p->images),
            'author' => $people[(int) $p->user_id] ?? null,
            'createdAt' => self::iso($p->created_at),
            'editedAt' => self::iso($p->edited_at),
            'likes' => $count['post:' . $p->id] ?? 0,
            'liked' => isset($mine['post:' . $p->id]),
            'solution' => (int) $t->solution_post_id === (int) $p->id,
            'canEdit' => $this->canEdit($user, (int) $p->user_id, $p->created_at),
            'canDelete' => $staff || ((int) $p->user_id === (int) $user->id && ! Forum::ban((int) $user->id)),
        ];

        return new JsonResponse([
            'thread' => [
                'id' => (int) $t->id, 'title' => (string) $t->title, 'body' => (string) $t->body, 'images' => self::images($t->images),
                'author' => $people[(int) $t->user_id] ?? null,
                'category' => $c ? ['id' => (int) $c->id, 'slug' => (string) $c->slug, 'name' => (string) $c->name, 'color' => (string) $c->color, 'icon' => (string) $c->icon] : null,
                'pinned' => (bool) $t->pinned, 'locked' => (bool) $t->locked, 'solved' => (bool) $t->solved,
                'solutionId' => $t->solution_post_id ? (int) $t->solution_post_id : null,
                'views' => (int) $t->views, 'replies' => (int) $t->replies,
                'likes' => $count['thread:' . $t->id] ?? 0, 'liked' => isset($mine['thread:' . $t->id]),
                'createdAt' => self::iso($t->created_at), 'editedAt' => self::iso($t->edited_at),
                'canEdit' => $this->canEdit($user, (int) $t->user_id, $t->created_at),
                'canDelete' => $staff || ($owner && (int) $t->replies === 0),
                'canSolve' => Forum::get('solutions') === '1' && ($staff || $owner),
                'canReply' => $blocked === null && (! $t->locked || $staff),
            ],
            'posts' => $posts->map($post)->all(),
            'staff' => $staff,
            'blocked' => $blocked,
        ]);
    }

    /* ------------------------------------------------------------------ writing */

    public function store(Request $request): JsonResponse
    {
        $this->enabled();
        $user = $this->me($request);
        if ($why = $this->blocked($user)) {
            return $this->fail($why, 403);
        }
        $request->validate([
            'category' => ['required', 'string', 'max:80'],
            'title' => ['required', 'string', 'min:6', 'max:150'],
            'body' => ['required', 'string', 'min:10', 'max:10000'],
        ] + $this->imageRules(), [], ['body' => 'text']);

        $c = DB::table('nexora_forum_categories')->where('slug', (string) $request->input('category'))->first();
        if (! $c) {
            return $this->fail('Pick a category.');
        }
        if ($c->staff_only && ! $this->isMod($user)) {
            return $this->fail('Only the team can start threads in ' . $c->name . '.', 403);
        }
        $fields = $this->screen($user, ['title' => trim((string) $request->input('title')), 'body' => trim((string) $request->input('body'))]);
        if ($fields instanceof JsonResponse) {
            return $fields;
        }
        $images = $this->saveImages($request, $user);
        $id = (int) DB::table('nexora_forum_threads')->insertGetId([
            'category_id' => $c->id, 'user_id' => $user->id, 'title' => $fields['title'], 'body' => $fields['body'],
            'images' => json_encode($images), 'last_user_id' => $user->id, 'last_post_at' => now(),
            'created_at' => now(), 'updated_at' => now(),
        ]);
        $this->touch($user);

        return new JsonResponse(['id' => $id], 201);
    }

    public function reply(Request $request, int $thread): JsonResponse
    {
        $this->enabled();
        $user = $this->me($request);
        $t = $this->thread($thread);
        if ($why = $this->blocked($user)) {
            return $this->fail($why, 403);
        }
        if ($t->locked && ! $this->isMod($user)) {
            return $this->fail('This thread is locked, new replies are off.', 403);
        }
        $request->validate(['body' => ['required', 'string', 'min:2', 'max:10000']] + $this->imageRules(), [], ['body' => 'reply']);
        $fields = $this->screen($user, ['body' => trim((string) $request->input('body'))]);
        if ($fields instanceof JsonResponse) {
            return $fields;
        }
        $images = $this->saveImages($request, $user);
        $id = (int) DB::table('nexora_forum_posts')->insertGetId([
            'thread_id' => $t->id, 'user_id' => $user->id, 'body' => $fields['body'], 'images' => json_encode($images),
            'created_at' => now(), 'updated_at' => now(),
        ]);
        DB::table('nexora_forum_threads')->where('id', $t->id)->update([
            'replies' => DB::raw('replies + 1'), 'last_user_id' => $user->id, 'last_post_at' => now(), 'updated_at' => now(),
        ]);
        $this->touch($user);
        Forum::mailReply($t, (int) $user->id, $fields['body']);

        return new JsonResponse(['id' => $id], 201);
    }

    public function editThread(Request $request, int $thread): JsonResponse
    {
        $this->enabled();
        $user = $this->me($request);
        $t = $this->thread($thread);
        abort_unless($this->canEdit($user, (int) $t->user_id, $t->created_at), 403, 'You can not edit this thread (any more).');
        $request->validate(['title' => ['required', 'string', 'min:6', 'max:150'], 'body' => ['required', 'string', 'min:10', 'max:10000']]);
        $fields = $this->screen($user, ['title' => trim((string) $request->input('title')), 'body' => trim((string) $request->input('body'))]);
        if ($fields instanceof JsonResponse) {
            return $fields;
        }
        DB::table('nexora_forum_threads')->where('id', $t->id)->update(['title' => $fields['title'], 'body' => $fields['body'], 'edited_at' => now(), 'updated_at' => now()]);

        return new JsonResponse(['ok' => true]);
    }

    public function editPost(Request $request, int $post): JsonResponse
    {
        $this->enabled();
        $user = $this->me($request);
        $p = DB::table('nexora_forum_posts')->where('id', $post)->first();
        abort_if($p === null, 404);
        abort_unless($this->canEdit($user, (int) $p->user_id, $p->created_at), 403, 'You can not edit this reply (any more).');
        $request->validate(['body' => ['required', 'string', 'min:2', 'max:10000']]);
        $fields = $this->screen($user, ['body' => trim((string) $request->input('body'))]);
        if ($fields instanceof JsonResponse) {
            return $fields;
        }
        DB::table('nexora_forum_posts')->where('id', $p->id)->update(['body' => $fields['body'], 'edited_at' => now(), 'updated_at' => now()]);

        return new JsonResponse(['ok' => true]);
    }

    public function deleteThread(Request $request, int $thread): JsonResponse
    {
        $this->enabled();
        $user = $this->me($request);
        $t = $this->thread($thread);
        $own = (int) $t->user_id === (int) $user->id && (int) $t->replies === 0;
        abort_unless($this->isMod($user) || $own, 403, 'Threads with replies can only be removed by the team.');
        ForumAdminController::removeThread((int) $t->id);

        return new JsonResponse(['ok' => true]);
    }

    public function deletePost(Request $request, int $post): JsonResponse
    {
        $this->enabled();
        $user = $this->me($request);
        $p = DB::table('nexora_forum_posts')->where('id', $post)->first();
        abort_if($p === null, 404);
        abort_unless($this->isMod($user) || ((int) $p->user_id === (int) $user->id && ! Forum::ban((int) $user->id)), 403);
        ForumAdminController::removePost((int) $p->id);

        return new JsonResponse(['ok' => true]);
    }

    public function solution(Request $request, int $thread): JsonResponse
    {
        $this->enabled();
        abort_unless(Forum::get('solutions') === '1', 404);
        $user = $this->me($request);
        $t = $this->thread($thread);
        abort_unless($this->isMod($user) || (int) $t->user_id === (int) $user->id, 403, 'Only the author of the thread can pick the solution.');
        $postId = $request->input('post') !== null ? (int) $request->input('post') : null;
        if ($postId !== null) {
            abort_unless(DB::table('nexora_forum_posts')->where('id', $postId)->where('thread_id', $t->id)->exists(), 422, 'That reply is not in this thread.');
        }
        DB::table('nexora_forum_threads')->where('id', $t->id)->update(['solution_post_id' => $postId, 'solved' => $postId !== null, 'updated_at' => now()]);

        return new JsonResponse(['solved' => $postId !== null, 'solutionId' => $postId]);
    }

    public function moderate(Request $request, int $thread): JsonResponse
    {
        $this->enabled();
        abort_unless($this->isMod($this->me($request)), 403);
        $t = $this->thread($thread);
        $data = [];
        foreach (['pinned', 'locked', 'solved'] as $k) {
            if ($request->has($k)) {
                $data[$k] = $request->boolean($k);
            }
        }
        if (isset($data['solved']) && ! $data['solved']) {
            $data['solution_post_id'] = null;
        }
        if ($request->filled('category')) {
            $c = DB::table('nexora_forum_categories')->where('slug', (string) $request->input('category'))->first();
            abort_if($c === null, 422, 'Unknown category.');
            $data['category_id'] = $c->id;
        }
        if ($data) {
            DB::table('nexora_forum_threads')->where('id', $t->id)->update($data + ['updated_at' => now()]);
        }

        return new JsonResponse(['ok' => true]);
    }

    public function like(Request $request): JsonResponse
    {
        $this->enabled();
        abort_unless(Forum::get('likes') === '1', 404);
        $user = $this->me($request);
        $target = (string) $request->input('target');
        $id = (int) $request->input('id');
        abort_unless(in_array($target, ['thread', 'post'], true), 422);
        $row = DB::table($target === 'thread' ? 'nexora_forum_threads' : 'nexora_forum_posts')->where('id', $id)->first(['user_id']);
        abort_if($row === null, 404);
        if ((int) $row->user_id === (int) $user->id) {
            return $this->fail('You can not mark your own post as helpful.');
        }
        $where = ['target' => $target, 'target_id' => $id, 'user_id' => $user->id];
        $liked = ! DB::table('nexora_forum_likes')->where($where)->exists();
        if ($liked) {
            DB::table('nexora_forum_likes')->insertOrIgnore($where + ['created_at' => now()]);
        } else {
            DB::table('nexora_forum_likes')->where($where)->delete();
        }

        return new JsonResponse(['liked' => $liked, 'likes' => DB::table('nexora_forum_likes')->where('target', $target)->where('target_id', $id)->count()]);
    }

    public function report(Request $request): JsonResponse
    {
        $this->enabled();
        $user = $this->me($request);
        $data = $request->validate(['thread' => ['required', 'integer'], 'post' => ['nullable', 'integer'], 'reason' => ['required', 'string', 'min:3', 'max:500']]);
        $t = $this->thread((int) $data['thread']);
        $postId = isset($data['post']) ? (int) $data['post'] : null;
        if ($postId !== null) {
            abort_unless(DB::table('nexora_forum_posts')->where('id', $postId)->where('thread_id', $t->id)->exists(), 404);
        }
        $exists = DB::table('nexora_forum_reports')->where('user_id', $user->id)->where('thread_id', $t->id)->where('post_id', $postId)->where('status', 'open')->exists();
        if (! $exists) {
            DB::table('nexora_forum_reports')->insert([
                'user_id' => $user->id, 'thread_id' => $t->id, 'post_id' => $postId, 'reason' => trim((string) $data['reason']),
                'status' => 'open', 'created_at' => now(), 'updated_at' => now(),
            ]);
        }

        return new JsonResponse(['ok' => true, 'message' => 'Thanks, the team will take a look.']);
    }
}
