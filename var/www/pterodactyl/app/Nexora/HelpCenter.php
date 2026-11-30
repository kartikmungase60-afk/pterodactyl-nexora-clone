<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:0b283d6d4c
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

/**
 * 1.8.38 Help Center addon (Theme Editor -> Addons -> Help Center): a public knowledge base for the customers of the
 * hosting, on /home/help (and /help), in the design of the website. Categories and articles (Markdown) are written
 * in the Theme Editor and saved with the theme settings (setting "kb_articles", JSON).
 */
final class HelpCenter
{
    public const int MAX_CATEGORIES = 24;

    public const int MAX_ARTICLES = 200;

    public static function enabled(array $s): bool
    {
        return ($s['kb_enabled'] ?? '0') === '1';
    }

    /** Starter content: general articles every game host needs. The owner changes or removes them. */
    public static function defaults(): array
    {
        $a = static fn (string $id, string $cat, string $title, string $body, bool $popular = false): array => [
            'id' => $id, 'cat' => $cat, 'title' => $title, 'slug' => self::slug($title), 'body' => $body, 'popular' => $popular, 'updated' => '2026-11-18',
        ];

        return [
            'categories' => [
                ['id' => 'start', 'title' => 'Getting started', 'icon' => 'rocket', 'text' => 'Your first steps after ordering.'],
                ['id' => 'panel', 'title' => 'Game panel', 'icon' => 'terminal', 'text' => 'Console, files, backups and more.'],
                ['id' => 'billing', 'title' => 'Billing', 'icon' => 'credit-card', 'text' => 'Payments, invoices and renewals.'],
                ['id' => 'games', 'title' => 'Games', 'icon' => 'gamepad', 'text' => 'Guides for the games we host.'],
                ['id' => 'account', 'title' => 'Account & security', 'icon' => 'shield-halved', 'text' => 'Sign in, two-factor and API keys.'],
            ],
            'articles' => [
                $a('a1', 'start', 'How to order your first server', "1. Open **Plans** on the website and pick a game.\n2. Choose a plan and the billing period.\n3. Sign in or create an account.\n4. Pay with card or PayPal.\n\nYour server is created right after the payment and starts on its own. You find it on the dashboard of the game panel.", true),
                $a('a2', 'start', 'Connecting to your server', "Open your server in the panel. The **address** (IP and port) is shown at the top of the console page: click it to copy.\n\nPaste the address in your game's server list (for example *Multiplayer → Add Server* in Minecraft).", true),
                $a('a3', 'panel', 'Uploading files with SFTP', "1. Open your server → **Settings**.\n2. Copy the **SFTP address** and your **username**.\n3. Open an SFTP program like FileZilla or WinSCP.\n4. Connect with the address, the username and your **panel password**.\n\nTip: big worlds and modpacks upload much faster over SFTP than in the browser.", true),
                $a('a4', 'panel', 'Creating and restoring backups', "Open your server → **Backups** → **Create backup**. Backups that are locked are never deleted automatically.\n\nTo restore, open the menu of a backup and pick **Restore**. The server stops while the files are restored."),
                $a('a5', 'panel', 'Scheduled restarts and tasks', "Open your server → **Schedules** → **Create schedule**. Pick when it runs (for example every day at 05:00) and add tasks like *Send command*, *Power action → Restart* or *Create backup*."),
                $a('a6', 'billing', 'Paying an invoice', "Open **Billing → Invoices** in the panel and pick the open invoice. Pay with card or PayPal; the invoice is marked as paid automatically and your server keeps running."),
                $a('a7', 'billing', 'What happens if I do not renew?', "You get an invoice a few days before the due date. If it is not paid in time, the server is **suspended** (your files stay). After some more days without payment the server is deleted. Pay the invoice to unsuspend it right away.", true),
                $a('a8', 'games', 'Installing Minecraft plugins', "Open your server → **Plugins**, search for the plugin and click **Install**. Restart the server to load it.\n\nUploading a .jar yourself: put it in the `plugins` folder with the file manager or SFTP, then restart."),
                $a('a9', 'account', 'Turning on two-factor authentication', "Open **Account → Security** and click **Enable two-factor**. Scan the QR code with an app like Google Authenticator or Authy and enter the code.\n\nKeep the recovery codes somewhere safe: they are the only way back in if you lose your phone."),
                $a('a10', 'account', 'Resetting your password', "On the sign in page click **Forgot password?** and enter your e-mail address. You get a link to choose a new password (check the spam folder too)."),
            ],
        ];
    }

    public static function defaultJson(): string
    {
        return (string) json_encode(self::defaults(), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    }

    public static function slug(string $text): string
    {
        $slug = trim((string) preg_replace('/[^a-z0-9]+/', '-', strtolower(\Illuminate\Support\Str::ascii($text))), '-');

        return substr($slug !== '' ? $slug : 'article', 0, 80);
    }

    private static function str(mixed $v, int $max): string
    {
        return is_scalar($v) ? mb_substr(trim(strip_tags((string) $v)), 0, $max) : '';
    }

    /**
     * Cleans what the editor sends. Unknown fields are dropped, slugs are unique, articles of a removed category move
     * to the first category.
     *
     * @return array{categories: list<array<string, string>>, articles: list<array<string, mixed>>}
     */
    public static function clean(mixed $raw): array
    {
        $data = is_string($raw) ? json_decode($raw, true) : $raw;
        if (! is_array($data)) {
            return self::defaults();
        }
        $cats = [];
        $catIds = [];
        foreach (array_slice(is_array($data['categories'] ?? null) ? array_values($data['categories']) : [], 0, self::MAX_CATEGORIES) as $c) {
            if (! is_array($c)) {
                continue;
            }
            $title = self::str($c['title'] ?? '', 60);
            $id = preg_match('/^[a-z0-9_-]{1,24}$/i', (string) ($c['id'] ?? '')) ? (string) $c['id'] : substr(md5($title . count($cats)), 0, 8);
            if ($title === '' || isset($catIds[$id])) {
                continue;
            }
            $catIds[$id] = true;
            $icon = strtolower(self::str($c['icon'] ?? '', 40));
            $cats[] = ['id' => $id, 'title' => $title, 'icon' => preg_match('/^[a-z0-9-]{1,40}$/', $icon) ? $icon : 'book', 'text' => self::str($c['text'] ?? '', 160)];
        }
        $first = $cats[0]['id'] ?? '';
        $arts = [];
        $slugs = [];
        foreach (array_slice(is_array($data['articles'] ?? null) ? array_values($data['articles']) : [], 0, self::MAX_ARTICLES) as $i => $a) {
            if (! is_array($a)) {
                continue;
            }
            $title = self::str($a['title'] ?? '', 120);
            if ($title === '') {
                continue;
            }
            $slug = self::slug(is_scalar($a['slug'] ?? null) && trim((string) $a['slug']) !== '' ? (string) $a['slug'] : $title);
            $base = $slug;
            $n = 2;
            while (isset($slugs[$slug])) {
                $slug = substr($base, 0, 74) . '-' . $n++;
            }
            $slugs[$slug] = true;
            $cat = (string) ($a['cat'] ?? '');
            $arts[] = [
                'id' => preg_match('/^[a-z0-9_-]{1,24}$/i', (string) ($a['id'] ?? '')) ? (string) $a['id'] : 'a' . substr(md5($slug), 0, 8),
                'cat' => isset($catIds[$cat]) ? $cat : $first,
                'title' => $title,
                'slug' => $slug,
                // Markdown; raw HTML is removed when it is shown (Website::markdown).
                'body' => is_scalar($a['body'] ?? null) ? mb_substr((string) $a['body'], 0, 20000) : '',
                'popular' => ($a['popular'] ?? false) === true || ($a['popular'] ?? '') === '1',
                'updated' => is_scalar($a['updated'] ?? null) && preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $a['updated']) ? (string) $a['updated'] : date('Y-m-d'),
            ];
        }

        return ['categories' => $cats, 'articles' => $arts];
    }

    /** For NexoraSettings::clean (field type "kbarticles"). */
    public static function cleanArticles(mixed $raw): string
    {
        return (string) json_encode(self::clean($raw), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    }

    /** @return array{categories: list<array<string, string>>, articles: list<array<string, mixed>>} */
    public static function data(array $s): array
    {
        return self::clean((string) ($s['kb_articles'] ?? ''));
    }

    /** Plain text of Markdown, for excerpts and the search. */
    public static function plain(string $markdown, int $max = 400): string
    {
        $t = (string) preg_replace(['/`{1,3}[^`]*`{1,3}/', '/!\[[^\]]*\]\([^)]*\)/', '/\[([^\]]*)\]\([^)]*\)/', '/[#>*_~\-]+/', '/\s+/'], [' ', ' ', '$1', ' ', ' '], $markdown);

        return mb_substr(trim($t), 0, $max);
    }

    /** Reading time in minutes. */
    public static function minutes(string $markdown): int
    {
        return max(1, (int) round(str_word_count(self::plain($markdown, 20000)) / 200));
    }
}
