<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:256dcd30a2
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Pterodactyl\Http\Controllers\Nexora\AccountController;
use Throwable;

/**
 * Community Forum addon (Theme Editor -> Addons -> Community Forum, settings in Admin -> Forum).
 * Settings, members (verified badge, title, bans), the word filter and the reply e-mail.
 */
final class Forum
{
    public const string DIR = 'nexora/uploads/forum';

    /** @var array<string, string>|null */
    private static ?array $cache = null;

    /** @return array<string, string> */
    public static function defaults(): array
    {
        return [
            'title' => 'Community Forum',
            'intro' => 'Ask a question, share how you fixed a problem and help each other.',
            'rules' => "Be friendly and respectful.\nSearch before you post, maybe it was already answered.\nOne problem per thread, with a clear title.\nPost logs and screenshots, never passwords or tokens.\nMark the reply that helped you as the solution.",
            'who_can_post' => 'all',
            'images' => '1',
            'max_images' => '4',
            'allow_links' => '1',
            'likes' => '1',
            'solutions' => '1',
            'edit_minutes' => '0',
            'slow_mode' => '20',
            'filter' => '1',
            'filter_mode' => 'block',
            'filter_langs' => 'en,sr',
            'filter_insults' => '1',
            'filter_words' => '',
            'filter_allowed' => '',
            'auto_mute' => '3',
            'mute_hours' => '24',
            'verified_admins' => '1',
            'badge_color' => '#0095f6',
            'badge_label' => 'Verified',
            'staff_label' => 'Admin',
            'email_replies' => '1',
        ];
    }

    /** @return array<string, string> */
    public static function settings(): array
    {
        if (self::$cache !== null) {
            return self::$cache;
        }
        $stored = [];
        try {
            $stored = DB::table('nexora_forum_settings')->pluck('value', 'key')->all();
        } catch (Throwable) {
            // Table not migrated yet: defaults.
        }
        $out = self::defaults();
        foreach ($out as $k => $v) {
            if (isset($stored[$k])) {
                $out[$k] = (string) $stored[$k];
            }
        }

        return self::$cache = $out;
    }

    public static function get(string $key): string
    {
        return self::settings()[$key] ?? '';
    }

    public static function on(string $key): bool
    {
        return self::get($key) === '1';
    }

    /** Validated settings from the admin page. @return array<string, string> */
    public static function clean(array $in): array
    {
        $d = self::defaults();
        $cur = self::settings();
        $out = [];
        $bool = ['images', 'allow_links', 'likes', 'solutions', 'filter', 'filter_insults', 'verified_admins', 'email_replies'];
        foreach ($d as $k => $default) {
            $v = array_key_exists($k, $in) ? $in[$k] : $cur[$k];
            if (in_array($k, $bool, true)) {
                $out[$k] = filter_var($v, FILTER_VALIDATE_BOOLEAN) || $v === '1' ? '1' : '0';
                continue;
            }
            $v = is_scalar($v) ? (string) $v : '';
            $out[$k] = match ($k) {
                'title' => mb_substr(trim(strip_tags($v)), 0, 40) ?: $default,
                'intro' => mb_substr(trim(strip_tags($v)), 0, 200),
                'rules' => mb_substr(trim(strip_tags($v)), 0, 3000),
                'who_can_post' => in_array($v, ['all', 'customers', 'staff'], true) ? $v : 'all',
                'max_images' => (string) max(1, min(10, (int) $v)),
                'edit_minutes' => (string) max(0, min(10080, (int) $v)),
                'slow_mode' => (string) max(0, min(3600, (int) $v)),
                'filter_mode' => in_array($v, ['block', 'mask'], true) ? $v : 'block',
                'filter_langs' => implode(',', array_values(array_intersect(array_keys(ForumFilter::languages()), array_map('trim', explode(',', $v))))),
                'filter_words', 'filter_allowed' => implode("\n", ForumFilter::parseList($v)),
                'auto_mute' => (string) max(0, min(50, (int) $v)),
                'mute_hours' => (string) max(1, min(8760, (int) $v)),
                'badge_color' => preg_match('/^#[0-9a-f]{6}$/i', $v) ? strtolower($v) : $default,
                'badge_label' => mb_substr(trim(strip_tags($v)), 0, 24) ?: $default,
                'staff_label' => mb_substr(trim(strip_tags($v)), 0, 20),
                default => $v,
            };
        }

        return $out;
    }

    /** @param array<string, string> $values */
    public static function save(array $values): void
    {
        foreach ($values as $k => $v) {
            DB::table('nexora_forum_settings')->updateOrInsert(['key' => $k], ['value' => $v]);
        }
        self::$cache = null;
    }

    /** What the browser gets in window.NexoraConfig.forum (null while the addon is off). */
    public static function publicConfig(): array
    {
        $s = self::settings();

        return [
            'title' => $s['title'],
            'badgeColor' => $s['badge_color'],
            'badgeLabel' => $s['badge_label'],
        ];
    }

    /* ------------------------------------------------------------------ filter */

    /** The word filter with the admin's settings (null when it is off). */
    public static function filter(?array $s = null): ?ForumFilter
    {
        $s ??= self::settings();
        if ($s['filter'] !== '1') {
            return null;
        }

        return new ForumFilter(
            array_filter(explode(',', $s['filter_langs'])),
            $s['filter_insults'] === '1',
            ForumFilter::parseList($s['filter_words']),
            ForumFilter::parseList($s['filter_allowed']),
        );
    }

    /* ------------------------------------------------------------------ members */

    /** The forum row of a user (verified, title, ban). */
    public static function member(int $userId): ?object
    {
        return DB::table('nexora_forum_members')->where('user_id', $userId)->first();
    }

    /** Ban / mute that is still running, else null. @return array{until: ?string, reason: string, permanent: bool}|null */
    public static function ban(int $userId): ?array
    {
        $m = self::member($userId);
        if (! $m || ! $m->banned_until) {
            return null;
        }
        $until = \Carbon\Carbon::parse((string) $m->banned_until);
        if ($until->isPast()) {
            return null;
        }
        $permanent = $until->year >= 2099;

        return ['until' => $permanent ? null : $until->toIso8601String(), 'reason' => (string) ($m->ban_reason ?? ''), 'permanent' => $permanent];
    }

    /**
     * Author cards for a list of users: name, avatar, verified badge, staff tag, title, number of posts.
     *
     * @param list<int> $ids
     *
     * @return array<int, array<string, mixed>>
     */
    public static function authors(array $ids): array
    {
        $ids = array_values(array_unique(array_filter(array_map('intval', $ids))));
        if (! $ids) {
            return [];
        }
        $s = self::settings();
        $users = DB::table('users')->whereIn('id', $ids)->get(['id', 'username', 'name_first', 'name_last', 'root_admin', 'created_at'])->keyBy('id');
        $members = DB::table('nexora_forum_members')->whereIn('user_id', $ids)->get()->keyBy('user_id');
        $threads = DB::table('nexora_forum_threads')->whereIn('user_id', $ids)->selectRaw('user_id, COUNT(*) as c')->groupBy('user_id')->pluck('c', 'user_id');
        $posts = DB::table('nexora_forum_posts')->whereIn('user_id', $ids)->selectRaw('user_id, COUNT(*) as c')->groupBy('user_id')->pluck('c', 'user_id');

        $badges = Roles::badges($ids); // 1.8.22: own roles (Admin → Roles) show as the badge
        $out = [];
        foreach ($ids as $id) {
            $u = $users[$id] ?? null;
            $m = $members[$id] ?? null;
            $staff = $u ? (bool) $u->root_admin : false;
            $out[$id] = [
                'id' => $id,
                'username' => $u ? (string) $u->username : 'deleted-user',
                'name' => $u ? trim(((string) $u->name_first) . ' ' . ((string) $u->name_last)) : '',
                'avatar' => $u ? AccountController::avatarFor($id) : '',
                'verified' => ($m && $m->verified) || ($staff && $s['verified_admins'] === '1'),
                'staff' => $staff,
                'role' => $staff ? $s['staff_label'] : ($badges[$id]['name'] ?? ''),
                'roleColor' => $staff ? '' : ($badges[$id]['color'] ?? ''),
                'title' => $m ? (string) ($m->title ?? '') : '',
                'posts' => (int) ($threads[$id] ?? 0) + (int) ($posts[$id] ?? 0),
                'joined' => $u && $u->created_at ? \Carbon\Carbon::parse((string) $u->created_at)->toIso8601String() : null,
                'deleted' => $u === null,
            ];
        }

        return $out;
    }

    /* ------------------------------------------------------------------ e-mail */

    /** "Someone answered your thread" to the author (at most one e-mail per thread every 30 minutes). */
    public static function mailReply(object $thread, int $replyUserId, string $excerpt): void
    {
        try {
            if ((int) $thread->user_id === $replyUserId) {
                return;
            }
            // 1.56.0: the thread's author always gets a notification in the panel (replies within two minutes are merged).
            $replier = (string) DB::table('users')->where('id', $replyUserId)->value('username');
            $ownerRow = DB::table('users')->where('id', $thread->user_id)->first(['username', 'name_first']);
            if ($ownerRow !== null) {
                Notifications::fromTemplate((int) $thread->user_id, 'forum_reply', [
                    'name' => (string) ($ownerRow->name_first ?: $ownerRow->username),
                    'thread' => (string) $thread->title,
                    'author' => $replier,
                    'excerpt' => mb_substr(trim((string) preg_replace('/\s+/u', ' ', $excerpt)), 0, 160),
                    'button_url' => MailTemplates::panelUrl() . '/?forum=1&t=' . $thread->id,
                ], 'forum:' . $thread->id);
            }
            if (! self::on('email_replies')) {
                return;
            }
            if (! Cache::add('nx-forum-mail:' . $thread->id, 1, 1800)) {
                return;
            }
            $owner = DB::table('users')->where('id', $thread->user_id)->first(['email', 'username', 'name_first']);
            $replier = (string) DB::table('users')->where('id', $replyUserId)->value('username');
            if (! $owner || ! $owner->email) {
                return;
            }
            $vars = [
                'name' => (string) ($owner->name_first ?: $owner->username),
                'username' => (string) $owner->username,
                'email' => (string) $owner->email,
                'thread' => (string) $thread->title,
                'author' => $replier,
                'excerpt' => mb_substr(trim((string) preg_replace('/\s+/u', ' ', $excerpt)), 0, 220),
                'button_url' => MailTemplates::panelUrl() . '/?forum=1&t=' . $thread->id,
            ];
            $mail = MailTemplates::compose('forum_reply', $vars);
            if (is_array($mail) && ! empty($mail['skip'])) {
                return;
            }
            $mail ??= MailTemplates::render('forum_reply', $vars);
            MailTemplates::send((string) $owner->email, $mail);
        } catch (Throwable $e) {
            Log::warning('Nexora forum reply e-mail: ' . $e->getMessage());
        }
    }
}
