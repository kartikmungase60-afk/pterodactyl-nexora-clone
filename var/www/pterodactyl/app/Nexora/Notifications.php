<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:e2bf291c90
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Notifications\Events\NotificationSending;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * In-panel notifications (1.56.0): the bell in the top bar and the page /?notifications=1.
 *
 * Always on. Every e-mail the panel and the theme send (Mail Templates catalog) also becomes a
 * notification - with the same heading and text the admin set there - plus a few that have no e-mail:
 * server created, server suspended / unsuspended, ticket answered, new ticket (admins), welcome.
 * Sending an e-mail can be switched off per e-mail; the notification still arrives.
 *
 * A notification belongs to one user. "group" merges notifications about the same thing that arrive
 * within two minutes (e.g. "server suspended" from the panel and "service suspended" from the Billing
 * Module): the later, more detailed one replaces the first instead of showing both.
 */
final class Notifications
{
    public const string TABLE = 'nexora_notifications';

    /** Kept per user; older ones are removed. */
    private const int KEEP = 300;

    private static bool $booted = false;

    /** Types that have no e-mail: [icon, tone, title, body]. {vars} are filled in. */
    private const array OWN = [
        'welcome' => ['hand-sparkles', 'accent', 'Welcome to {brand}, {name}!', 'Your account is ready. Create or order a server, and find everything about your account under Account.'],
        'server_created' => ['server', 'success', '{server} was created', 'Your new server is being installed. It is ready in a moment - you get a notification when it is done.'],
        'server_suspended' => ['circle-pause', 'danger', '{server} was suspended', 'The server can not be started while it is suspended. Contact support if you think this is a mistake.'],
        'server_unsuspended' => ['circle-play', 'success', '{server} is active again', 'The suspension was lifted. You can start the server again.'],
        'ticket_answered' => ['life-ring', 'accent', 'Support answered your ticket', '#{ticket} {subject}'],
        'ticket_closed' => ['circle-check', 'neutral', 'Your ticket was closed', '#{ticket} {subject}'],
        'ticket_new' => ['life-ring', 'warning', 'New support ticket from {author}', '#{ticket} {subject}'],
        'ticket_reply' => ['comment-dots', 'warning', '{author} replied to a ticket', '#{ticket} {subject}'],
    ];

    /* ------------------------------------------------------------------ writing */

    /**
     * Adds a notification. Never throws: a notification must not break what caused it.
     *
     * @param array<string, scalar|null> $data values the page may use to translate the text
     */
    public static function push(int $userId, string $type, string $title, string $body = '', string $url = '', string $icon = 'bell', string $tone = 'accent', ?string $group = null, array $data = []): void
    {
        if ($userId <= 0 || trim($title) === '') {
            return;
        }
        try {
            $row = [
                'type' => mb_substr($type, 0, 40),
                'icon' => preg_match('/^[a-z0-9-]{1,40}$/', $icon) ? $icon : 'bell',
                'tone' => in_array($tone, ['accent', 'success', 'warning', 'danger', 'neutral'], true) ? $tone : 'accent',
                'title' => mb_substr(trim($title), 0, 190),
                'body' => mb_substr(trim($body), 0, 600),
                'url' => mb_substr(self::localUrl($url), 0, 500),
                'data' => json_encode(array_map(static fn ($v) => is_scalar($v) || $v === null ? $v : (string) json_encode($v), $data), JSON_UNESCAPED_UNICODE),
                'group_key' => $group !== null ? mb_substr($group, 0, 120) : null,
            ];

            if ($group !== null) {
                $recent = DB::table(self::TABLE)->where('user_id', $userId)->where('group_key', $row['group_key'])
                    ->where('created_at', '>=', now()->subMinutes(2))->orderByDesc('id')->value('id');
                if ($recent !== null) {
                    DB::table(self::TABLE)->where('id', $recent)->update($row + ['read_at' => null, 'updated_at' => now()]);

                    return;
                }
            }

            DB::table(self::TABLE)->insert($row + ['user_id' => $userId, 'created_at' => now(), 'updated_at' => now()]);

            // Keep the table small: only the newest KEEP per user.
            if (random_int(1, 20) === 1) {
                $cut = DB::table(self::TABLE)->where('user_id', $userId)->orderByDesc('id')->skip(self::KEEP)->value('id');
                if ($cut !== null) {
                    DB::table(self::TABLE)->where('user_id', $userId)->where('id', '<=', $cut)->delete();
                }
            }
        } catch (Throwable $e) {
            Log::info('Nexora notifications: could not add "' . $type . '": ' . $e->getMessage());
        }
    }

    /** A notification of one of the theme's own types (OWN), with {vars}. */
    public static function own(int $userId, string $type, array $vars, string $url = '', ?string $group = null): void
    {
        if (! isset(self::OWN[$type])) {
            return;
        }
        try {
            [$icon, $tone, $title, $body] = self::OWN[$type];
            $vars = array_map(static fn ($v) => is_scalar($v) ? (string) $v : '', $vars) + ['brand' => MailTemplates::brandName()];
            self::push($userId, $type, MailTemplates::fill($title, $vars), MailTemplates::fill($body, $vars), $url, $icon, $tone, $group, $vars);
        } catch (Throwable $e) {
            Log::info('Nexora notifications: "' . $type . '": ' . $e->getMessage());
        }
    }

    /**
     * The notification of an e-mail of the Mail Templates catalog (billing_paid, free_suspended, forum_reply...):
     * its heading and its text (without greeting and formatting), its icon and colour, its button link.
     */
    public static function fromTemplate(int $userId, string $key, array $vars, ?string $group = null): void
    {
        try {
            $item = MailTemplates::catalog()[$key] ?? null;
            if ($item === null) {
                return;
            }
            $template = MailTemplates::enabled() ? MailTemplates::template($key) : [];
            $vars = array_map('strval', $vars) + ['brand' => MailTemplates::brandName(), 'panel_url' => MailTemplates::panelUrl(), 'year' => date('Y')];
            $heading = MailTemplates::fill((string) (($template['heading'] ?? '') !== '' ? $template['heading'] : $item['heading']), $vars);
            $body = MailTemplates::fill((string) (($template['body'] ?? '') !== '' ? $template['body'] : $item['body']), $vars);
            $tone = ['accent' => 'accent', 'success' => 'success', 'warning' => 'warning', 'danger' => 'danger', 'neutral' => 'neutral'][$item['tone'] ?? 'accent'] ?? 'accent';
            self::push($userId, $key, $heading, self::plain($body), (string) ($vars['button_url'] ?? $vars['server_url'] ?? ''), (string) ($item['icon'] ?? 'bell'), $tone, $group, $vars);
        } catch (Throwable $e) {
            Log::info('Nexora notifications: template "' . $key . '": ' . $e->getMessage());
        }
    }

    /** Mail template text -> one short plain paragraph: no greeting, no **bold**, lists joined. */
    public static function plain(string $text): string
    {
        $paragraphs = preg_split('/\n\s*\n/', trim(str_replace("\r", '', $text))) ?: [];
        if (count($paragraphs) > 1 && preg_match('/^(hi|hello|hey|good news|dear)\b[^\n]{0,40}[,!]?$/i', trim($paragraphs[0]))) {
            array_shift($paragraphs);
        }
        $out = implode(' ', array_map(static function (string $p): string {
            $lines = array_map(static fn ($l) => trim((string) preg_replace('/^\s*(?:[-*]\s+|>\s*)/', '', $l)), explode("\n", $p));

            return implode(' · ', array_filter($lines, static fn ($l) => $l !== ''));
        }, $paragraphs));
        $out = str_replace('**', '', $out);

        return mb_substr(trim((string) preg_replace('/\s+/u', ' ', $out)), 0, 600);
    }

    /** Links inside the panel are stored without the panel address, so they open in the app. */
    private static function localUrl(string $url): string
    {
        $url = trim($url);
        if ($url === '') {
            return '';
        }
        foreach ([MailTemplates::panelUrl(), rtrim((string) config('app.url'), '/')] as $base) {
            if ($base !== '' && str_starts_with($url, $base)) {
                $url = substr($url, strlen($base));

                return $url === '' ? '/' : $url;
            }
        }

        return preg_match('~^(/|https?://)~i', $url) ? $url : '';
    }

    /* ------------------------------------------------------------------ hooks */

    /**
     * Panel events: e-mails of the panel (added to / removed from a server, server installed, account created),
     * new servers and suspensions. Called from routes/nexora.php before MailTemplates::boot(), so this runs
     * first and sees every panel e-mail, also the ones the templates replace or switch off.
     */
    public static function boot(): void
    {
        if (self::$booted) {
            return;
        }
        self::$booted = true;

        Event::listen(NotificationSending::class, static function (NotificationSending $event): void {
            if ($event->channel !== 'mail') {
                return;
            }
            try {
                $userId = (int) ($event->notifiable->id ?? 0);
                $key = match (class_basename($event->notification)) {
                    'AddedToServer' => 'added_to_server',
                    'RemovedFromServer' => 'removed_from_server',
                    'ServerInstalled' => 'server_installed',
                    'AccountCreated' => 'account_created',
                    default => null,
                };
                if ($userId <= 0 || $key === null) {
                    return;
                }
                $vars = MailTemplates::notificationVars($key, $event->notification, $event->notifiable);
                if ($key === 'account_created') {
                    // The set-up link is for the e-mail only; the notification just says hello.
                    self::own($userId, 'welcome', ['name' => $vars['name'] ?? ''], '/account', 'welcome');

                    return;
                }
                $group = isset($vars['server_url']) ? 'server:' . basename((string) $vars['server_url']) . ':' . $key : null;
                self::fromTemplate($userId, $key, $vars, $group);
            } catch (Throwable $e) {
                Log::info('Nexora notifications: panel notification: ' . $e->getMessage());
            }
        });

        $server = \Pterodactyl\Models\Server::class;
        if (! class_exists($server)) {
            return;
        }
        // Never let a notification break creating or suspending a server: everything is caught.
        $server::created(static function ($s): void {
            try {
                $short = (string) ($s->uuidShort ?? '');
                self::own((int) ($s->owner_id ?? 0), 'server_created', ['server' => (string) ($s->name ?? 'Your server')], $short !== '' ? '/server/' . $short : '/', 'server:' . $short . ':created');
            } catch (Throwable $e) {
                Log::info('Nexora notifications: server created: ' . $e->getMessage());
            }
        });
        $server::updated(static function ($s): void {
            try {
                if (! $s->wasChanged('status')) {
                    return;
                }
                $now = ServerStatus::of($s->getAttribute('status'));
                $before = ServerStatus::of($s->getOriginal('status'));
                $short = (string) ($s->uuidShort ?? '');
                $vars = ['server' => (string) ($s->name ?? 'Your server')];
                if ($now === 'suspended' && $before !== 'suspended') {
                    self::own((int) $s->owner_id, 'server_suspended', $vars, '/', 'server:' . $short . ':suspend');
                } elseif ($before === 'suspended' && $now !== 'suspended') {
                    self::own((int) $s->owner_id, 'server_unsuspended', $vars, $short !== '' ? '/server/' . $short : '/', 'server:' . $short . ':unsuspend');
                }
            } catch (Throwable $e) {
                Log::info('Nexora notifications: server status: ' . $e->getMessage());
            }
        });
    }

    /** The group of billing / free server notifications about a server, so they replace the panel's own one. */
    public static function serverGroup(?int $serverId, string $what): ?string
    {
        if (! $serverId) {
            return null;
        }
        try {
            $short = (string) DB::table('servers')->where('id', $serverId)->value('uuidShort');
        } catch (Throwable) {
            return null;
        }

        return $short !== '' ? 'server:' . $short . ':' . $what : null;
    }

    /** Root admins (new tickets and replies go to them). @return list<int> */
    public static function admins(): array
    {
        try {
            return DB::table('users')->where('root_admin', true)->limit(50)->pluck('id')->map(static fn ($id) => (int) $id)->all();
        } catch (Throwable) {
            return [];
        }
    }
}
