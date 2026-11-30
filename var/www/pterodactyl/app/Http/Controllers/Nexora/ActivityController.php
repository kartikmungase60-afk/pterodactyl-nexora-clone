<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:7974dd7a4e
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Lang;
use Pterodactyl\Nexora\NexoraSettings;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Models\ActivityLog;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;
use Throwable;

/**
 * Nexora activity log: the account and server activity with readable sentences,
 * categories, search, an actor filter and day grouping done in the browser.
 *   GET /nexora/api/activity                     (account)
 *   GET /nexora/api/servers/{server}/activity    (server, needs activity.read)
 */
class ActivityController extends Controller
{
    private const int PER_PAGE = 30;

    /** @var array<int, string> */
    private array $avatars = [];

    private bool $showIp = true;

    /** 1.8.29: Admin → Activity (root administrators and roles with admin:activity.read see every IP). */
    private bool $adminView = false;

    public function __construct(NexoraSettings $settings)
    {
        $this->showIp = $settings->bool('activity_ip');
    }

    /** Category => event prefixes (after the "namespace:" part, or the whole event). */
    private const array CATEGORIES = [
        'power' => ['server:power.', 'server:reinstall'],
        'console' => ['server:console.'],
        'files' => ['server:file.'],
        'backups' => ['server:backup.'],
        'databases' => ['server:database.'],
        'schedules' => ['server:schedule.', 'server:task.'],
        'users' => ['server:subuser.'],
        'network' => ['server:allocation.'],
        'settings' => ['server:settings.', 'server:startup.', 'server:sftp.', 'server:watchdog.'],
        'auth' => ['auth:'],
        'account' => ['user:'],
        'admin' => ['admin:'],
    ];

    public function account(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        abort_unless(method_exists($user, 'activity'), 404);

        return $this->respond($request, $user->activity()->getQuery()->select('activity_logs.*'), $user, null);
    }

    public function server(Request $request, string $server): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        /** @var Server|null $model */
        $model = Server::query()->where('uuidShort', $server)->orWhere('uuid', $server)->first();
        abort_if($model === null, 404, 'Server not found.');

        $owner = (int) $model->owner_id === (int) $user->id;
        $permissions = ($owner || $user->root_admin) ? ['*'] : DashboardController::permissionsFor((int) $user->id, (int) $model->id);
        abort_if($permissions === null, 404, 'Server not found.');
        abort_unless(in_array('*', $permissions, true) || in_array('activity.read', $permissions, true), 403, 'You do not have permission to view the activity of this server.');

        $query = $model->activity()->getQuery()->select('activity_logs.*');
        if (config('activity.hide_admin_activity')) {
            $members = $model->subusers()->pluck('user_id')->push($model->owner_id)->all();
            $morph = (new User())->getMorphClass();
            $query->where(function (Builder $q) use ($members, $morph): void {
                $q->whereNull('activity_logs.actor_id')
                    ->orWhere('activity_logs.actor_type', '!=', $morph)
                    ->orWhereIn('activity_logs.actor_id', $members)
                    ->orWhereNotIn('activity_logs.actor_id', User::query()->where('root_admin', true)->select('id'));
            });
        }

        return $this->respond($request, $query, $user, $model);
    }

    private function respond(Request $request, Builder $query, User $user, ?Server $server): JsonResponse
    {
        $data = $request->validate([
            'page' => ['nullable', 'integer', 'min:1', 'max:1000'],
            'category' => ['nullable', 'string', 'in:' . implode(',', array_keys(self::CATEGORIES))],
            'q' => ['nullable', 'string', 'max:80'],
            'actor' => ['nullable', 'integer', 'min:1'],
        ]);

        $disabled = defined(ActivityLog::class . '::DISABLED_EVENTS') ? ActivityLog::DISABLED_EVENTS : ['server:file.upload'];
        $query->whereNotIn('activity_logs.event', $disabled);

        if (! empty($data['category'])) {
            $prefixes = self::CATEGORIES[$data['category']];
            $query->where(function (Builder $q) use ($prefixes): void {
                foreach ($prefixes as $prefix) {
                    $q->orWhere('activity_logs.event', 'like', str_replace(['%', '_'], ['\%', '\_'], $prefix) . '%');
                }
            });
        }
        if (! empty($data['q'])) {
            $like = '%' . str_replace(['%', '_'], ['\%', '\_'], trim($data['q'])) . '%';
            $query->where(function (Builder $q) use ($like): void {
                $q->where('activity_logs.event', 'like', $like)
                    ->orWhere('activity_logs.properties', 'like', $like)
                    ->orWhere('activity_logs.ip', 'like', $like);
            });
        }
        if (! empty($data['actor'])) {
            $query->where('activity_logs.actor_type', (new User())->getMorphClass())->where('activity_logs.actor_id', (int) $data['actor']);
        }

        $page = (int) ($data['page'] ?? 1);
        $rows = $query->with('actor')->orderByDesc('activity_logs.timestamp')->orderByDesc('activity_logs.id')
            ->skip(($page - 1) * self::PER_PAGE)->take(self::PER_PAGE + 1)->get();
        $more = $rows->count() > self::PER_PAGE;

        $items = [];
        foreach ($rows->take(self::PER_PAGE) as $log) {
            $items[] = $this->entry($log, $user);
        }

        return new JsonResponse([
            'items' => $items,
            'page' => $page,
            'more' => $more,
            'actors' => $page === 1 && $server !== null ? $this->actors($server) : null,
        ]);
    }

    /** @return array<string, mixed> */
    private function entry(ActivityLog $log, User $user): array
    {
        $actor = $log->actor;
        $isUser = $actor instanceof User;
        $canIp = $this->showIp && ($this->adminView || $user->root_admin || ($isUser && (int) $actor->id === (int) $user->id) || ($log->actor_id === null));

        try {
            $props = method_exists($log, 'propertyValues') ? $log->propertyValues() : (array) ($log->properties?->all() ?? []);
        } catch (Throwable) {
            $props = [];
        }
        if (! $canIp && array_key_exists('ip', $props)) {
            unset($props['ip']);
        }

        $event = (string) $log->event;

        return [
            'id' => sha1((string) $log->id),
            'event' => $event,
            'category' => $this->category($event),
            'text' => $this->describe($event, $props, $log->description),
            'actor' => $isUser ? [
                'id' => (int) $actor->id,
                'username' => (string) $actor->username,
                'name' => trim(($actor->name_first ?? '') . ' ' . ($actor->name_last ?? '')),
                'avatar' => $this->avatars[(int) $actor->id] ??= AccountController::avatarFor((int) $actor->id),
                'you' => (int) $actor->id === (int) $user->id,
            ] : null,
            'api' => ($log->api_key_id ?? 0) > 0,
            'ip' => $canIp ? $log->ip : null,
            'agent' => is_string($props['useragent'] ?? null) ? mb_substr($props['useragent'], 0, 300) : '',
            'properties' => $this->extraProperties($props),
            'timestamp' => $log->timestamp?->toAtomString() ?? '',
        ];
    }

    /* ------------------------------------------------------------------ 1.8.29 Admin → Activity */

    /** Scopes of Admin → Activity: which part of the panel's log is listed. */
    private const array ADMIN_SCOPES = ['all', 'admin', 'auth', 'failed', 'servers', 'accounts'];

    /**
     * GET /nexora/api/admin/activity: every event of the panel with filters.
     * ?scope=all|admin|auth|failed|servers|accounts &category= &q= &user= (name / e-mail) &user_id= &server= (id / short id)
     * &ip= &from=YYYY-MM-DD &to=YYYY-MM-DD &page=
     */
    public function admin(Request $request): JsonResponse
    {
        $user = $this->adminUser($request);
        [$query, $data] = $this->adminQuery($request);
        $page = (int) ($data['page'] ?? 1);
        $rows = $query->with('actor')->orderByDesc('activity_logs.timestamp')->orderByDesc('activity_logs.id')
            ->skip(($page - 1) * self::PER_PAGE)->take(self::PER_PAGE + 1)->get();
        $more = $rows->count() > self::PER_PAGE;
        $rows = $rows->take(self::PER_PAGE);
        $subjects = $this->subjectsOf($rows->pluck('id')->map(static fn ($id): int => (int) $id)->all());

        $items = [];
        foreach ($rows as $log) {
            $items[] = $this->entry($log, $user) + ['subjects' => $subjects[(int) $log->id] ?? [], 'failed' => $this->isFailure((string) $log->event)];
        }

        return new JsonResponse(['items' => $items, 'page' => $page, 'more' => $more]);
    }

    /** GET /nexora/api/admin/activity/stats: counters of the last 24 hours, 14 days per day, top users and failed IPs. */
    public function adminStats(Request $request): JsonResponse
    {
        $this->adminUser($request);
        $disabled = $this->disabledEvents();
        $since = now()->subDay();
        $count = static fn (callable $where): int => (int) $where(ActivityLog::query()->where('timestamp', '>=', $since)->whereNotIn('event', $disabled))->count();
        $like = static fn (string $p): string => str_replace(['%', '_'], ['\%', '\_'], $p) . '%';

        $day = [
            'total' => $count(static fn ($q) => $q),
            'admin' => $count(static fn ($q) => $q->where('event', 'like', $like('admin:'))),
            'signins' => $count(static fn ($q) => $q->where('event', 'auth:success')),
            'failed' => $count(fn ($q) => $this->whereFailure($q)),
            'power' => $count(static fn ($q) => $q->where('event', 'like', $like('server:power.'))),
            'users' => (int) ActivityLog::query()->where('timestamp', '>=', $since)->whereNotNull('actor_id')->where('actor_type', (new User())->getMorphClass())->distinct()->count('actor_id'),
        ];

        $from = now()->startOfDay()->subDays(13);
        $series = [];
        try {
            $grammar = ActivityLog::query()->getQuery()->getGrammar();
            [$t, $e] = [$grammar->wrap('timestamp'), $grammar->wrap('event')];
            $rows = ActivityLog::query()->where('timestamp', '>=', $from)->whereNotIn('event', $disabled)
                ->selectRaw("DATE({$t}) as d, COUNT(*) as total, SUM(CASE WHEN {$e} LIKE 'admin:%' THEN 1 ELSE 0 END) as admin, SUM(CASE WHEN {$e} LIKE 'auth:%' THEN 1 ELSE 0 END) as auth, SUM(CASE WHEN ({$e} LIKE 'auth:%fail%' OR {$e} = 'auth:ip-blocked') THEN 1 ELSE 0 END) as failed")
                ->groupByRaw("DATE({$t})")->toBase()->get();
            $byDay = [];
            foreach ($rows as $r) {
                $byDay[substr((string) $r->d, 0, 10)] = $r;
            }
            for ($i = 0; $i < 14; $i++) {
                $d = $from->copy()->addDays($i)->format('Y-m-d');
                $r = $byDay[$d] ?? null;
                $series[] = ['date' => $d, 'total' => (int) ($r->total ?? 0), 'admin' => (int) ($r->admin ?? 0), 'auth' => (int) ($r->auth ?? 0), 'failed' => (int) ($r->failed ?? 0)];
            }
        } catch (Throwable) {
            $series = [];
        }

        $week = now()->subDays(7);
        $morph = (new User())->getMorphClass();
        $top = ActivityLog::query()->where('timestamp', '>=', $week)->where('actor_type', $morph)->whereNotNull('actor_id')->whereNotIn('event', $disabled)
            ->selectRaw('actor_id, COUNT(*) as n')->groupBy('actor_id')->orderByDesc('n')->limit(6)->toBase()->get();
        $names = User::query()->whereIn('id', $top->pluck('actor_id'))->get(['id', 'username', 'email', 'root_admin'])->keyBy('id');
        $failedIps = $this->whereFailure(ActivityLog::query()->where('timestamp', '>=', $week))
            ->whereNotNull('ip')->selectRaw('ip, COUNT(*) as n, MAX(timestamp) as last')->groupBy('ip')->orderByDesc('n')->limit(6)->toBase()->get();

        return new JsonResponse([
            'day' => $day,
            'series' => $series,
            'top_users' => $top->map(fn ($r): array => [
                'id' => (int) $r->actor_id,
                'username' => (string) ($names[$r->actor_id]->username ?? ('#' . $r->actor_id)),
                'admin' => (bool) ($names[$r->actor_id]->root_admin ?? false),
                'avatar' => $this->avatars[(int) $r->actor_id] ??= AccountController::avatarFor((int) $r->actor_id),
                'count' => (int) $r->n,
            ])->values()->all(),
            'failed_ips' => $this->showIp ? $failedIps->map(static fn ($r): array => ['ip' => (string) $r->ip, 'count' => (int) $r->n, 'last' => \Illuminate\Support\Carbon::parse($r->last)->toIso8601String()])->values()->all() : [],
        ]);
    }

    /** GET /nexora/api/admin/activity/export: the filtered list as CSV (at most 5,000 rows). */
    public function adminExport(Request $request): \Symfony\Component\HttpFoundation\StreamedResponse
    {
        $user = $this->adminUser($request);
        [$query] = $this->adminQuery($request);
        $rows = $query->with('actor')->orderByDesc('activity_logs.timestamp')->orderByDesc('activity_logs.id')->limit(5000)->get();
        $subjects = [];
        foreach ($rows->pluck('id')->chunk(500) as $chunk) {
            $subjects += $this->subjectsOf($chunk->map(static fn ($id): int => (int) $id)->all());
        }
        $name = 'activity-' . now()->format('Y-m-d-His') . '.csv';

        return response()->streamDownload(function () use ($rows, $subjects, $user): void {
            $out = fopen('php://output', 'w');
            fputcsv($out, ['Time (UTC)', 'User', 'Event', 'Description', 'Subjects', 'IP', 'API key']);
            foreach ($rows as $log) {
                $e = $this->entry($log, $user);
                $subs = implode(', ', array_map(static fn (array $s): string => $s['type'] . ': ' . $s['name'], $subjects[(int) $log->id] ?? []));
                $cells = [$log->timestamp?->utc()->format('Y-m-d H:i:s') ?? '', $e['actor']['username'] ?? 'System', $e['event'], $e['text'], $subs, (string) ($e['ip'] ?? ''), $e['api'] ? 'yes' : ''];
                // no spreadsheet formulas from user text
                fputcsv($out, array_map(static fn ($c): string => preg_match('/^[=+\-@\t\r]/', (string) $c) ? "'" . $c : (string) $c, $cells));
            }
            fclose($out);
        }, $name, ['Content-Type' => 'text/csv; charset=utf-8']);
    }

    /** Root administrators, or members of a role with the panel's admin:activity.read (Admin → Roles). */
    private function adminUser(Request $request): User
    {
        /** @var User|null $user */
        $user = $request->user();
        $allowed = $user !== null && ($user->root_admin || in_array('admin:activity.read', \Pterodactyl\Nexora\Roles::panelOf($user)['admin'], true));
        abort_unless($allowed, 403, 'You are not allowed to see the activity of the panel.');
        $this->adminView = true;

        return $user;
    }

    /** @return array{0: Builder, 1: array<string, mixed>} */
    private function adminQuery(Request $request): array
    {
        $data = $request->validate([
            'page' => ['nullable', 'integer', 'min:1', 'max:2000'],
            'scope' => ['nullable', 'string', 'in:' . implode(',', self::ADMIN_SCOPES)],
            'category' => ['nullable', 'string', 'in:' . implode(',', array_keys(self::CATEGORIES))],
            'q' => ['nullable', 'string', 'max:80'],
            'user' => ['nullable', 'string', 'max:120'],
            'user_id' => ['nullable', 'integer', 'min:1'],
            'server' => ['nullable', 'string', 'max:40'],
            'ip' => ['nullable', 'string', 'max:64'],
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d'],
        ]);
        $escape = static fn (string $v): string => str_replace(['%', '_'], ['\%', '\_'], $v);
        $query = ActivityLog::query()->select('activity_logs.*')->whereNotIn('activity_logs.event', $this->disabledEvents());

        match ($data['scope'] ?? 'all') {
            'admin' => $query->where('activity_logs.event', 'like', 'admin:%'),
            'auth' => $query->where('activity_logs.event', 'like', 'auth:%'),
            'failed' => $this->whereFailure($query),
            'servers' => $query->where('activity_logs.event', 'like', 'server:%'),
            'accounts' => $query->where('activity_logs.event', 'like', 'user:%'),
            default => null,
        };
        if (! empty($data['category'])) {
            $prefixes = self::CATEGORIES[$data['category']];
            $query->where(function (Builder $q) use ($prefixes, $escape): void {
                foreach ($prefixes as $prefix) {
                    $q->orWhere('activity_logs.event', 'like', $escape($prefix) . '%');
                }
            });
        }
        if (! empty($data['q'])) {
            $like = '%' . $escape(trim($data['q'])) . '%';
            $query->where(function (Builder $q) use ($like): void {
                $q->where('activity_logs.event', 'like', $like)
                    ->orWhere('activity_logs.properties', 'like', $like)
                    ->orWhere('activity_logs.description', 'like', $like);
            });
        }
        $morph = (new User())->getMorphClass();
        if (! empty($data['user_id'])) {
            $query->where('activity_logs.actor_type', $morph)->where('activity_logs.actor_id', (int) $data['user_id']);
        } elseif (! empty($data['user'])) {
            $like = '%' . $escape(trim($data['user'])) . '%';
            $ids = User::query()->where(static fn ($q) => $q->where('username', 'like', $like)->orWhere('email', 'like', $like))->limit(200)->pluck('id')->all();
            $query->where('activity_logs.actor_type', $morph)->whereIn('activity_logs.actor_id', $ids === [] ? [0] : $ids);
        }
        if (! empty($data['server'])) {
            $sid = Server::query()->where('uuidShort', $data['server'])->orWhere('uuid', $data['server'])
                ->when(ctype_digit((string) $data['server']), static fn ($q) => $q->orWhere('id', (int) $data['server']))->value('id');
            $serverMorph = (new Server())->getMorphClass();
            $query->whereExists(static function ($q) use ($sid, $serverMorph): void {
                $q->selectRaw('1')->from('activity_log_subjects as nxs')->whereColumn('nxs.activity_log_id', 'activity_logs.id')
                    ->where('nxs.subject_type', $serverMorph)->where('nxs.subject_id', (int) ($sid ?? 0));
            });
        }
        if (! empty($data['ip'])) {
            $query->where('activity_logs.ip', 'like', $escape(trim($data['ip'])) . '%');
        }
        if (! empty($data['from'])) {
            $query->where('activity_logs.timestamp', '>=', \Illuminate\Support\Carbon::parse($data['from'])->startOfDay());
        }
        if (! empty($data['to'])) {
            $query->where('activity_logs.timestamp', '<=', \Illuminate\Support\Carbon::parse($data['to'])->endOfDay());
        }

        return [$query, $data];
    }

    private function whereFailure(Builder $query): Builder
    {
        return $query->where(static function (Builder $q): void {
            $q->where('activity_logs.event', 'like', 'auth:%fail%')->orWhere('activity_logs.event', 'auth:ip-blocked');
        });
    }

    private function isFailure(string $event): bool
    {
        return (str_starts_with($event, 'auth:') && str_contains($event, 'fail')) || $event === 'auth:ip-blocked';
    }

    /** @return list<string> */
    private function disabledEvents(): array
    {
        return defined(ActivityLog::class . '::DISABLED_EVENTS') ? ActivityLog::DISABLED_EVENTS : ['server:file.upload'];
    }

    /**
     * What every log line is about (servers, users, nodes ...), for the links in Admin → Activity.
     *
     * @param  list<int>  $ids
     * @return array<int, list<array{type: string, id: int, name: string, short: string}>>
     */
    private function subjectsOf(array $ids): array
    {
        if ($ids === []) {
            return [];
        }
        try {
            $rows = \Illuminate\Support\Facades\DB::table('activity_log_subjects')->whereIn('activity_log_id', $ids)->get(['activity_log_id', 'subject_type', 'subject_id']);
        } catch (Throwable) {
            return [];
        }
        $serverMorph = (new Server())->getMorphClass();
        $userMorph = (new User())->getMorphClass();
        $serverIds = $rows->where('subject_type', $serverMorph)->pluck('subject_id')->unique()->all();
        $userIds = $rows->where('subject_type', $userMorph)->pluck('subject_id')->unique()->all();
        $servers = $serverIds === [] ? collect() : \Illuminate\Support\Facades\DB::table('servers')->whereIn('id', $serverIds)->get(['id', 'name', 'uuidShort'])->keyBy('id');
        $users = $userIds === [] ? collect() : \Illuminate\Support\Facades\DB::table('users')->whereIn('id', $userIds)->get(['id', 'username'])->keyBy('id');

        $out = [];
        foreach ($rows as $r) {
            $type = (string) $r->subject_type;
            $sid = (int) $r->subject_id;
            if ($type === $serverMorph) {
                $s = $servers[$sid] ?? null;
                $out[(int) $r->activity_log_id][] = ['type' => 'server', 'id' => $sid, 'name' => $s ? (string) $s->name : 'Deleted server #' . $sid, 'short' => $s ? (string) $s->uuidShort : ''];
            } elseif ($type === $userMorph) {
                $u = $users[$sid] ?? null;
                $out[(int) $r->activity_log_id][] = ['type' => 'user', 'id' => $sid, 'name' => $u ? (string) $u->username : 'Deleted user #' . $sid, 'short' => ''];
            } elseif (in_array($type, ['node', 'egg', 'location', 'mount', 'allocation', 'database_host'], true)) {
                $out[(int) $r->activity_log_id][] = ['type' => $type, 'id' => $sid, 'name' => ucfirst(str_replace('_', ' ', $type)) . ' #' . $sid, 'short' => ''];
            }
        }

        return $out;
    }

    private function category(string $event): string
    {
        foreach (self::CATEGORIES as $name => $prefixes) {
            foreach ($prefixes as $prefix) {
                if (str_starts_with($event, $prefix)) {
                    return $name;
                }
            }
        }

        return 'other';
    }

    /** @param array<string, mixed> $props */
    private function describe(string $event, array $props, ?string $description): string
    {
        $key = 'activity.' . str_replace(':', '.', $event);
        $count = null;
        foreach ($props as $k => $v) {
            if (is_array($v)) {
                $count = count($v);
                break;
            }
        }

        $line = null;
        foreach ($count !== null ? [$key . ($count === 1 ? '_one' : '_other'), $key] : [$key, $key . '_other'] as $candidate) {
            if (Lang::has($candidate)) {
                $line = Lang::get($candidate);
                break;
            }
        }
        if (! is_string($line)) {
            return $description !== null && $description !== '' ? $description : $this->humanize($event);
        }
        $props['count'] = $props['count'] ?? $count;

        return (string) preg_replace_callback('/:([a-z_]+)((?:\.\d+)?)/i', function (array $m) use ($props): string {
            $value = $props[$m[1]] ?? null;
            if ($m[2] !== '' && is_array($value)) {
                $value = $value[(int) substr($m[2], 1)] ?? null;
            }
            if (is_array($value)) {
                $value = implode(', ', array_slice(array_map(fn ($v): string => is_scalar($v) ? (string) $v : '…', $value), 0, 3)) . (count($value) > 3 ? '…' : '');
            }
            if (is_bool($value)) {
                $value = $value ? 'yes' : 'no';
            }

            return $value === null ? $m[0] : (string) $value;
        }, $line);
    }

    private function humanize(string $event): string
    {
        $part = str_contains($event, ':') ? substr($event, strpos($event, ':') + 1) : $event;

        return ucfirst(str_replace(['.', '-', '_'], ' ', $part));
    }

    /**
     * Properties worth showing as details (not the ones already in the sentence).
     *
     * @param  array<string, mixed>  $props
     * @return array<string, string>
     */
    private function extraProperties(array $props): array
    {
        $out = [];
        foreach ($props as $k => $v) {
            if ($k === 'useragent' || $k === 'ip') {
                continue;
            }
            $out[(string) $k] = is_scalar($v) || $v === null ? (string) json_encode($v, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) : (string) json_encode($v, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
            $out[(string) $k] = mb_substr(trim($out[(string) $k], '"'), 0, 2000);
            if (count($out) >= 12) {
                break;
            }
        }

        return $out;
    }

    /** @return list<array{id: int, username: string}> */
    private function actors(Server $server): array
    {
        try {
            $ids = $server->subusers()->pluck('user_id')->push($server->owner_id)->unique()->all();

            return User::query()->whereIn('id', $ids)->orderBy('username')->limit(50)->get(['id', 'username'])
                ->map(fn (User $u): array => ['id' => (int) $u->id, 'username' => (string) $u->username])->all();
        } catch (Throwable) {
            return [];
        }
    }
}
