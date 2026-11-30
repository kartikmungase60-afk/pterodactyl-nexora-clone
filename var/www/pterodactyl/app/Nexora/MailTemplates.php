<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:da9b75081a
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Notifications\Events\NotificationSending;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Throwable;

/**
 * Mail Templates (Admin -> Mail Templates): every e-mail of the panel and of the theme in one branded look.
 *
 *  - Panel e-mails (account created, password reset, added to / removed from a server, server installed, test
 *    mail) are caught when Laravel is about to send them (NotificationSending), sent again with the template,
 *    and the original is cancelled. Turned off: the panel's own e-mails go out as before.
 *  - The Billing Module and Free Servers addons ask compose() for their e-mails.
 *
 * Template text is plain text with {variables}, **bold**, blank lines for paragraphs and "- " lines for lists.
 * Every value is HTML-escaped before it goes into the e-mail; the admin can not write raw HTML.
 */
final class MailTemplates
{
    public const string TABLE = 'nexora_mail_templates';

    private const string BRAND = '_brand';

    /** @var array<string, array<string, mixed>>|null */
    private static ?array $rows = null;

    private static bool $booted = false;

    /* ------------------------------------------------------------------ catalog */

    /**
     * Every e-mail that can be edited. "vars": the variables with a sample value for the preview.
     *
     * @return array<string, array<string, mixed>>
     */
    public static function catalog(): array
    {
        $common = ['name' => 'Alex', 'username' => 'alex', 'email' => 'alex@example.com', 'brand' => 'Nexora Hosting', 'panel_url' => 'https://panel.example.com', 'year' => date('Y')];
        $server = $common + ['server' => 'Survival SMP', 'server_url' => 'https://panel.example.com/server/1a2b3c4d'];

        return [
            'account_created' => [
                'group' => 'Account', 'name' => 'Account created', 'icon' => 'user-plus', 'tone' => 'accent',
                'description' => 'Sent when an administrator (or the Billing Module) creates an account for someone.',
                'vars' => $common + ['button_url' => 'https://panel.example.com/auth/password/reset/…', 'setup' => 'yes'],
                'subject' => 'Welcome to {brand}',
                'preheader' => 'Your account is ready, {name}.',
                'heading' => 'Welcome aboard, {name}!',
                'body' => "An account was created for you on **{brand}**.\n\n- Username: **{username}**\n- Email: **{email}**\n\nUse the button below to set your password and sign in for the first time.",
                'button' => 'Set up my account',
            ],
            'verify_signup' => [
                'group' => 'Account', 'name' => 'Confirm e-mail (sign up)', 'icon' => 'envelope-circle-check', 'tone' => 'accent', 'required' => true,
                'description' => 'Sign up with "Confirm the E-mail First": the link to confirm the address and choose the password. Can not be switched off.',
                'vars' => $common + ['button_url' => 'https://panel.example.com/auth/register?verify=…'],
                'subject' => 'Confirm your e-mail for {brand}',
                'preheader' => 'One click and your account is ready.',
                'heading' => 'Confirm your e-mail',
                'body' => "Hi {name},\n\nThanks for signing up on **{brand}** with the username **{username}**.\n\nConfirm your e-mail address with the button below and choose your password. The link is valid for 24 hours. If you did not sign up, you can ignore this e-mail.",
                'button' => 'Confirm and choose a password',
            ],
            'password_reset' => [
                'group' => 'Account', 'name' => 'Password reset', 'icon' => 'key', 'tone' => 'accent', 'required' => true,
                'description' => 'The link to choose a new password. Can not be switched off.',
                'vars' => $common + ['button_url' => 'https://panel.example.com/auth/password/reset/…'],
                'subject' => 'Reset your {brand} password',
                'preheader' => 'Someone asked for a new password.',
                'heading' => 'Reset your password',
                'body' => "We received a request to reset the password of your account **{username}**.\n\nThe link is valid for 60 minutes. If you did not ask for this, you can ignore this e-mail – your password stays the same.",
                'button' => 'Choose a new password',
            ],
            'added_to_server' => [
                'group' => 'Servers', 'name' => 'Added to a server', 'icon' => 'user-group', 'tone' => 'success',
                'description' => 'Sent when someone becomes a subuser of a server.',
                'vars' => $server,
                'subject' => 'You now have access to {server}',
                'preheader' => 'You were added to {server}.',
                'heading' => 'You were added to a server',
                'body' => "Hi {name},\n\nYou have been added as a subuser of **{server}**. You can now manage it from your dashboard with the permissions the owner gave you.",
                'button' => 'Open server',
            ],
            'removed_from_server' => [
                'group' => 'Servers', 'name' => 'Removed from a server', 'icon' => 'user-minus', 'tone' => 'danger',
                'description' => 'Sent when a subuser loses access to a server.',
                'vars' => $server,
                'subject' => 'Your access to {server} was removed',
                'preheader' => 'You are no longer a subuser of {server}.',
                'heading' => 'Access removed',
                'body' => "Hi {name},\n\nYou are no longer a subuser of **{server}**. If you think this is a mistake, please contact the owner of the server.",
                'button' => 'Open panel',
            ],
            'server_installed' => [
                'group' => 'Servers', 'name' => 'Server installed', 'icon' => 'server', 'tone' => 'success',
                'description' => 'Sent to the owner when a server has finished installing.',
                'vars' => $server,
                'subject' => '{server} is ready',
                'preheader' => 'Your server finished installing.',
                'heading' => 'Your server is ready',
                'body' => "Good news, {name}!\n\n**{server}** has finished installing and is ready to start. Open it on the panel to start it, upload files and invite friends.",
                'button' => 'Open server',
            ],
            'mail_test' => [
                'group' => 'System', 'name' => 'Test e-mail', 'icon' => 'paper-plane', 'tone' => 'accent',
                'description' => 'Admin -> Settings -> Mail -> "Send test" of the panel.',
                'vars' => $common,
                'subject' => '{brand} test e-mail',
                'preheader' => 'Your mail settings work.',
                'heading' => 'It works!',
                'body' => "Hi {name},\n\nThis is a test of the e-mail settings of **{brand}**. If you can read this, your users will get their e-mails too.",
                'button' => 'Open panel',
            ],

            'billing_invoice' => [
                'group' => 'Billing Module', 'name' => 'New invoice', 'icon' => 'file-invoice-dollar', 'tone' => 'warning', 'addon' => 'billing',
                'description' => 'A new invoice was created (new order or renewal).',
                'vars' => $common + ['invoice' => 'INV-000123', 'amount' => '€9.99', 'service' => 'Survival SMP', 'due_date' => 'Nov 21, 2026', 'button_url' => 'https://panel.example.com/?billing=invoices&invoice=123'],
                'subject' => 'Invoice {invoice} – {amount}',
                'preheader' => 'Due on {due_date}.',
                'heading' => 'New invoice for {service}',
                'body' => "Hi {name},\n\nInvoice **{invoice}** for **{service}** over **{amount}** is due on **{due_date}**. Pay it on the panel with card or PayPal to keep your server running.",
                'button' => 'Pay invoice',
            ],
            'billing_reminder' => [
                'group' => 'Billing Module', 'name' => 'Payment reminder', 'icon' => 'bell', 'tone' => 'warning', 'addon' => 'billing',
                'description' => 'The day before an invoice is due.',
                'vars' => $common + ['invoice' => 'INV-000123', 'amount' => '€9.99', 'service' => 'Survival SMP', 'due_date' => 'Nov 21, 2026', 'button_url' => 'https://panel.example.com/?billing=invoices&invoice=123'],
                'subject' => 'Reminder: invoice {invoice} – {amount}',
                'preheader' => 'Due tomorrow.',
                'heading' => 'Your invoice is due tomorrow',
                'body' => "Hi {name},\n\nInvoice **{invoice}** for **{service}** over **{amount}** is due on **{due_date}**. Pay it now to keep your server running without a break.",
                'button' => 'Pay invoice',
            ],
            'billing_paid' => [
                'group' => 'Billing Module', 'name' => 'Payment received', 'icon' => 'circle-check', 'tone' => 'success', 'addon' => 'billing',
                'description' => 'An invoice was paid.',
                'vars' => $common + ['invoice' => 'INV-000123', 'amount' => '€9.99', 'description' => 'Survival SMP – 1 month', 'button_url' => 'https://panel.example.com/?billing=invoices&invoice=123'],
                'subject' => 'Payment received – {invoice}',
                'preheader' => 'Thank you, {name}.',
                'heading' => 'Thank you for your payment',
                'body' => "Hi {name},\n\nWe received **{amount}** for invoice **{invoice}** ({description}). Your receipt is on the panel.",
                'button' => 'View invoice',
            ],
            'billing_ready' => [
                'group' => 'Billing Module', 'name' => 'Server ordered', 'icon' => 'rocket', 'tone' => 'success', 'addon' => 'billing',
                'description' => 'The server of a paid order was created and is installing.',
                'vars' => $server + ['button_url' => 'https://panel.example.com/server/1a2b3c4d'],
                'subject' => '{server} is being installed',
                'preheader' => 'Your order is on its way.',
                'heading' => 'Your server is being installed',
                'body' => "Hi {name},\n\nYour server **{server}** was created and is installing now. It starts on its own when it is ready.",
                'button' => 'Open server',
            ],
            'billing_suspended' => [
                'group' => 'Billing Module', 'name' => 'Service suspended', 'icon' => 'circle-pause', 'tone' => 'danger', 'addon' => 'billing',
                'description' => 'An invoice was not paid and the server was suspended.',
                'vars' => $common + ['service' => 'Survival SMP', 'days' => '7', 'button_url' => 'https://panel.example.com/?billing=invoices'],
                'subject' => '{service} was suspended',
                'preheader' => 'Pay the invoice to bring it back.',
                'heading' => 'Your server was suspended',
                'body' => "Hi {name},\n\n**{service}** was suspended because its invoice was not paid. It will be **deleted in {days} days** with all its files unless the invoice is paid. Paying unsuspends it right away.",
                'button' => 'Pay now',
            ],
            'billing_terminated' => [
                'group' => 'Billing Module', 'name' => 'Service ended', 'icon' => 'trash-can', 'tone' => 'neutral', 'addon' => 'billing',
                'description' => 'A service was cancelled or deleted because it was not paid.',
                'vars' => $common + ['service' => 'Survival SMP', 'reason' => 'was not paid and has been deleted', 'button_url' => 'https://panel.example.com/?billing=games'],
                'subject' => '{service} has ended',
                'preheader' => 'Its server was deleted.',
                'heading' => 'Your service ended',
                'body' => "Hi {name},\n\n**{service}** {reason}. You can order a new server at any time.",
                'button' => 'Order a server',
            ],

            'free_expiring' => [
                'group' => 'Free Servers', 'name' => 'Renew reminder', 'icon' => 'hourglass-half', 'tone' => 'warning', 'addon' => 'free',
                'description' => 'A free server runs out soon.',
                'vars' => $server + ['minutes' => '30', 'duration' => '24 hours', 'button_url' => 'https://panel.example.com/?free=1'],
                'subject' => 'Renew {server} in the next {minutes} minutes',
                'preheader' => 'Press Renew to keep it running.',
                'heading' => 'Your free server needs a renew',
                'body' => "Hi {name},\n\nYour free server **{server}** runs out in about **{minutes} minutes**. Press **Renew** on the panel to keep it running for another {duration}. If it is not renewed it will be switched off.",
                'button' => 'Renew now',
            ],
            'free_suspended' => [
                'group' => 'Free Servers', 'name' => 'Free server suspended', 'icon' => 'circle-pause', 'tone' => 'danger', 'addon' => 'free',
                'description' => 'A free server was suspended (not renewed or not used).',
                'vars' => $server + ['reason' => 'it was not renewed in time', 'delete_in' => 'in 3 days', 'button_url' => 'https://panel.example.com/?free=1'],
                'subject' => '{server} was suspended',
                'preheader' => 'Renew it to bring it back.',
                'heading' => 'Your free server was suspended',
                'body' => "Hi {name},\n\nYour free server **{server}** was suspended because {reason}. It will be **deleted {delete_in}** together with all its files unless you renew it.\n\nPress **Renew** on the panel to bring it back right away.",
                'button' => 'Renew my server',
            ],
            'free_stopped' => [
                'group' => 'Free Servers', 'name' => 'Free server switched off', 'icon' => 'power-off', 'tone' => 'danger', 'addon' => 'free',
                'description' => 'The renew timer ran out and the free server was switched off.',
                'vars' => $server + ['delete_in' => 'in 3 days', 'button_url' => 'https://panel.example.com/?free=1'],
                'subject' => '{server} was switched off',
                'preheader' => 'Renew it to start it again.',
                'heading' => 'Your free server was switched off',
                'body' => "Hi {name},\n\nYour free server **{server}** was switched off because it was not renewed in time. It will be **deleted {delete_in}** together with all its files unless you renew it.\n\nPress **Renew** on the panel to start it again right away.",
                'button' => 'Renew my server',
            ],
            'free_daily' => [
                'group' => 'Free Servers', 'name' => 'Deletion warning', 'icon' => 'triangle-exclamation', 'tone' => 'danger', 'addon' => 'free',
                'description' => 'Daily reminder while a free server is switched off or suspended.',
                'vars' => $server + ['delete_in' => 'in 2 days', 'button_url' => 'https://panel.example.com/?free=1'],
                'subject' => '{server} will be deleted {delete_in}',
                'preheader' => 'Renew it to keep your files.',
                'heading' => 'Your free server will be deleted',
                'body' => "Hi {name},\n\nYour free server **{server}** was not renewed and will be **deleted {delete_in}**, with all of its files. Renew it on the panel to keep it.",
                'button' => 'Renew my server',
            ],
            'free_deleted' => [
                'group' => 'Free Servers', 'name' => 'Free server deleted', 'icon' => 'trash-can', 'tone' => 'neutral', 'addon' => 'free',
                'description' => 'A free server was deleted.',
                'vars' => $server + ['button_url' => 'https://panel.example.com/?free=new'],
                'subject' => '{server} was deleted',
                'preheader' => 'You can create a new one at any time.',
                'heading' => 'Your free server was deleted',
                'body' => "Hi {name},\n\nYour free server **{server}** was not renewed and has been deleted. You can create a new free server on the panel at any time.",
                'button' => 'Create a new server',
            ],
            'forum_reply' => [
                'group' => 'Community Forum', 'name' => 'New reply to a thread', 'icon' => 'comments', 'tone' => 'accent', 'addon' => 'forum',
                'description' => 'Someone answered a thread the user started (at most one e-mail per thread every 30 minutes).',
                'vars' => $common + ['thread' => 'Server crashes after updating to 1.21', 'author' => 'marko', 'excerpt' => 'Delete the old config folder and start it again, the new version writes a fresh one.', 'button_url' => 'https://panel.example.com/?forum=1&t=12'],
                'subject' => '{author} answered "{thread}"',
                'preheader' => '{excerpt}',
                'heading' => 'New reply to your thread',
                'body' => "Hi {name},\n\n**{author}** answered your thread **{thread}**:\n\n> {excerpt}\n\nIf it fixed your problem, mark the reply as the solution so others find it too.",
                'button' => 'Open the thread',
            ],
        ];
    }

    /**
     * Ready-made looks. Colours of the page, the card, the text and how the header is drawn.
     *
     * @return array<string, array<string, string>>
     */
    public static function presets(): array
    {
        return [
            'midnight' => ['label' => 'Midnight', 'header' => 'bar', 'bg' => '#0b0b10', 'card' => '#14141b', 'border' => '#26262f', 'title' => '#f4f4f6', 'text' => '#c9c9d3', 'muted' => '#7c7c8a', 'soft' => '#1c1c25'],
            'aurora' => ['label' => 'Aurora', 'header' => 'banner', 'bg' => '#eef1f7', 'card' => '#ffffff', 'border' => '#e3e7ef', 'title' => '#0f172a', 'text' => '#334155', 'muted' => '#8a94a6', 'soft' => '#f5f7fb'],
            'clean' => ['label' => 'Clean', 'header' => 'center', 'bg' => '#f4f5f7', 'card' => '#ffffff', 'border' => '#e6e8ec', 'title' => '#111827', 'text' => '#374151', 'muted' => '#9ca3af', 'soft' => '#f9fafb'],
            'neon' => ['label' => 'Neon', 'header' => 'banner', 'bg' => '#05060d', 'card' => '#0d1020', 'border' => '#1d2340', 'title' => '#ffffff', 'text' => '#c3c8e6', 'muted' => '#6c7396', 'soft' => '#141833'],
            'corporate' => ['label' => 'Corporate', 'header' => 'band', 'bg' => '#e9ecf1', 'card' => '#ffffff', 'border' => '#dde2ea', 'title' => '#0b1324', 'text' => '#3b4558', 'muted' => '#8a93a5', 'soft' => '#f3f5f8'],
            'minimal' => ['label' => 'Minimal', 'header' => 'plain', 'bg' => '#ffffff', 'card' => '#ffffff', 'border' => '#ffffff', 'title' => '#111111', 'text' => '#3a3a3a', 'muted' => '#9a9a9a', 'soft' => '#f6f6f6'],
        ];
    }

    /** @return array<string, string> */
    public static function brandDefaults(): array
    {
        return [
            'enabled' => '1',
            'preset' => 'midnight',
            'name' => '',
            'logo' => '',
            'logo_height' => '36',
            'accent' => '',
            'accent2' => '',
            'button' => 'filled',
            'radius' => '14',
            'footer' => 'You get this e-mail because you have an account on {brand}.',
            'address' => '',
            'support' => '',
            'website' => '',
            'discord' => '',
            'from_name' => '',
        ];
    }

    /* ------------------------------------------------------------------ storage */

    /** @return array<string, array<string, mixed>> */
    private static function rows(): array
    {
        if (self::$rows !== null) {
            return self::$rows;
        }
        $out = [];
        try {
            foreach (DB::table(self::TABLE)->get() as $r) {
                $data = json_decode((string) $r->data, true);
                if (is_array($data)) {
                    $out[(string) $r->key] = $data;
                }
            }
        } catch (Throwable) {
            // not migrated yet: built-in texts
        }

        return self::$rows = $out;
    }

    private static function put(string $key, array $data): void
    {
        DB::table(self::TABLE)->updateOrInsert(['key' => $key], ['data' => json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), 'updated_at' => now()]);
        self::$rows = null;
    }

    /** @return array<string, string> */
    public static function brand(): array
    {
        $saved = self::rows()[self::BRAND] ?? [];

        return array_merge(self::brandDefaults(), array_map('strval', array_intersect_key($saved, self::brandDefaults())));
    }

    public static function enabled(): bool
    {
        return self::brand()['enabled'] === '1';
    }

    /** @return array<string, string> subject, preheader, heading, body, button, enabled, button_on */
    public static function template(string $key): array
    {
        $def = self::catalog()[$key] ?? null;
        if ($def === null) {
            return [];
        }
        $saved = self::rows()[$key] ?? [];
        $base = [
            'enabled' => '1',
            'subject' => (string) $def['subject'],
            'preheader' => (string) $def['preheader'],
            'heading' => (string) $def['heading'],
            'body' => (string) $def['body'],
            'button' => (string) $def['button'],
            'button_on' => '1',
        ];

        return array_merge($base, array_map('strval', array_intersect_key($saved, $base)));
    }

    /** @param array<string, mixed> $input */
    public static function cleanBrand(array $input): array
    {
        $b = self::brand();
        $hex = static fn ($v): string => is_string($v) && preg_match('/^#[0-9a-fA-F]{6}$/', $v) ? strtolower($v) : '';
        $url = static fn ($v): string => is_string($v) && preg_match('#^https?://[^\s"\'<>]{1,300}$#i', trim($v)) ? trim($v) : '';
        $text = static fn ($v, int $max): string => mb_substr(trim(strip_tags(is_scalar($v) ? (string) $v : '')), 0, $max);

        if (array_key_exists('enabled', $input)) {
            $b['enabled'] = filter_var($input['enabled'], FILTER_VALIDATE_BOOLEAN) ? '1' : '0';
        }
        if (isset($input['preset']) && isset(self::presets()[(string) $input['preset']])) {
            $b['preset'] = (string) $input['preset'];
        }
        foreach (['accent', 'accent2'] as $k) {
            if (array_key_exists($k, $input)) {
                $b[$k] = $hex($input[$k]);
            }
        }
        if (array_key_exists('logo', $input)) {
            $logo = is_string($input['logo']) ? trim($input['logo']) : '';
            $b['logo'] = $logo === '' || preg_match('#^(/nexora/[A-Za-z0-9/._-]{1,200}|https://[^\s"\'<>()]{1,300})$#', $logo) ? $logo : $b['logo'];
        }
        if (isset($input['logo_height'])) {
            $b['logo_height'] = (string) max(20, min(80, (int) $input['logo_height']));
        }
        if (isset($input['radius'])) {
            $b['radius'] = (string) max(0, min(28, (int) $input['radius']));
        }
        if (isset($input['button']) && in_array($input['button'], ['filled', 'pill', 'outline'], true)) {
            $b['button'] = (string) $input['button'];
        }
        foreach (['name' => 60, 'from_name' => 60, 'footer' => 300, 'address' => 200] as $k => $max) {
            if (array_key_exists($k, $input)) {
                $b[$k] = $text($input[$k], $max);
            }
        }
        if (array_key_exists('support', $input)) {
            $s = trim((string) $input['support']);
            $b['support'] = filter_var($s, FILTER_VALIDATE_EMAIL) ? $s : $url($s);
        }
        foreach (['website', 'discord'] as $k) {
            if (array_key_exists($k, $input)) {
                $b[$k] = $url($input[$k]);
            }
        }

        return $b;
    }

    /** @param array<string, mixed> $input */
    public static function cleanTemplate(string $key, array $input): array
    {
        $t = self::template($key);
        $def = self::catalog()[$key];
        $text = static fn ($v, int $max): string => mb_substr(str_replace("\r", '', is_scalar($v) ? (string) $v : ''), 0, $max);
        foreach (['subject' => 200, 'preheader' => 200, 'heading' => 200, 'button' => 60] as $k => $max) {
            if (array_key_exists($k, $input)) {
                $t[$k] = trim(preg_replace('/\s+/', ' ', $text($input[$k], $max)) ?? '');
            }
        }
        if (array_key_exists('body', $input)) {
            $t['body'] = trim($text($input['body'], 6000));
        }
        if (array_key_exists('enabled', $input)) {
            $t['enabled'] = ! empty($def['required']) || filter_var($input['enabled'], FILTER_VALIDATE_BOOLEAN) ? '1' : '0';
        }
        if (array_key_exists('button_on', $input)) {
            $t['button_on'] = filter_var($input['button_on'], FILTER_VALIDATE_BOOLEAN) ? '1' : '0';
        }
        // Never an empty e-mail: fall back to the built-in text.
        foreach (['subject', 'heading', 'body'] as $k) {
            if ($t[$k] === '') {
                $t[$k] = (string) $def[$k];
            }
        }

        return $t;
    }

    public static function saveBrand(array $brand): void
    {
        self::put(self::BRAND, $brand);
    }

    public static function saveTemplate(string $key, array $template): void
    {
        self::put($key, $template);
    }

    public static function resetTemplate(string $key): void
    {
        DB::table(self::TABLE)->where('key', $key)->delete();
        self::$rows = null;
    }

    /* ------------------------------------------------------------------ rendering */

    private static function settings(): NexoraSettings
    {
        return app(NexoraSettings::class);
    }

    public static function panelUrl(): string
    {
        return rtrim((string) config('app.url'), '/');
    }

    /** Brand name: Mail Templates -> Brand name, else the theme's Site Name, else the panel name. */
    public static function brandName(?array $brand = null): string
    {
        $brand ??= self::brand();
        if ($brand['name'] !== '') {
            return $brand['name'];
        }
        try {
            $site = self::settings()->get('site_name');
        } catch (Throwable) {
            $site = '';
        }

        return $site !== '' ? $site : (string) config('app.name', 'Pterodactyl');
    }

    private static function absolute(string $url): string
    {
        if ($url === '') {
            return '';
        }

        return str_starts_with($url, '/') ? self::panelUrl() . $url : $url;
    }

    /** Accent colours: own colours, else the theme's primary / accent colour. @return array{0: string, 1: string} */
    private static function accents(array $brand): array
    {
        $theme = '#4f7cff';
        $theme2 = '#22d3ee';
        try {
            $s = self::settings();
            $theme = preg_match('/^#[0-9a-f]{6}$/i', $s->get('color_primary')) ? $s->get('color_primary') : $theme;
            $theme2 = preg_match('/^#[0-9a-f]{6}$/i', $s->get('color_accent')) ? $s->get('color_accent') : $theme2;
        } catch (Throwable) {
            // defaults
        }
        $a = $brand['accent'] !== '' ? $brand['accent'] : $theme;
        $b = $brand['accent2'] !== '' ? $brand['accent2'] : ($brand['accent'] !== '' ? $brand['accent'] : $theme2);

        return [$a, $b];
    }

    private static function toneColor(string $tone, string $accent): string
    {
        return match ($tone) {
            'success' => '#22c55e',
            'warning' => '#f59e0b',
            'danger' => '#ef4444',
            'neutral' => '#64748b',
            default => $accent,
        };
    }

    private static function readable(string $hex): string
    {
        return class_exists(NexoraCss::class) ? NexoraCss::readable($hex) : '#ffffff';
    }

    private static function e(string $s): string
    {
        return htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }

    /** {variable} -> value (no HTML). Unknown variables stay as they are, so a typo is visible in the preview. */
    public static function fill(string $text, array $vars): string
    {
        return (string) preg_replace_callback('/\{([a-z_]{1,30})\}/', static fn (array $m): string => array_key_exists($m[1], $vars) ? (string) $vars[$m[1]] : $m[0], $text);
    }

    /** Template text -> safe HTML: escaped first, then **bold**, paragraphs, "- " lists, "> " quotes. */
    private static function bodyHtml(string $body, array $vars, array $p, string $accent): string
    {
        $html = '';
        foreach (preg_split("/\n{2,}/", trim($body)) ?: [] as $block) {
            $lines = explode("\n", trim($block));
            $isList = $lines !== [] && count(array_filter($lines, static fn ($l) => preg_match('/^\s*[-*•]\s+/', $l) === 1)) === count($lines);
            $inline = static function (string $line) use ($vars, $p): string {
                $s = self::e(self::fill($line, $vars));
                $s = (string) preg_replace('/\*\*(.+?)\*\*/s', '<strong style="color:' . $p['title'] . ';font-weight:700">$1</strong>', $s);

                return $s;
            };
            $isQuote = $lines !== [] && count(array_filter($lines, static fn ($l) => str_starts_with(ltrim($l), '>')) ) === count($lines);
            if ($isQuote) {
                $text = implode('<br>', array_map(static fn ($l) => $inline(ltrim((string) preg_replace('/^\s*>\s?/', '', $l))), $lines));
                $html .= '<table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 16px;width:100%"><tr><td style="padding:12px 16px;background:' . $p['soft'] . ';border-left:3px solid ' . $accent . ';border-radius:6px;color:' . $p['text'] . ';font-size:15px;line-height:1.6;font-style:italic">' . $text . '</td></tr></table>';
            } elseif ($isList) {
                $items = '';
                foreach ($lines as $l) {
                    $items .= '<tr><td width="18" valign="top" style="padding:3px 0;color:' . $accent . ';font-size:15px;line-height:1.6">&#8226;</td><td style="padding:3px 0;color:' . $p['text'] . ';font-size:15px;line-height:1.6">' . $inline((string) preg_replace('/^\s*[-*•]\s+/', '', $l)) . '</td></tr>';
                }
                $html .= '<table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 16px;padding:12px 16px;width:100%;background:' . $p['soft'] . ';border-radius:10px">' . $items . '</table>';
            } else {
                $html .= '<p style="margin:0 0 16px;color:' . $p['text'] . ';font-size:15px;line-height:1.65">' . implode('<br>', array_map($inline, $lines)) . '</p>';
            }
        }

        return $html;
    }

    /** Plain text version of the e-mail (for clients that do not show HTML, and for spam filters). */
    private static function bodyText(array $t, array $vars, string $url, array $brand): string
    {
        $out = self::fill($t['heading'], $vars) . "\n\n" . str_replace('**', '', self::fill($t['body'], $vars));
        if ($t['button_on'] === '1' && $url !== '') {
            $out .= "\n\n" . self::fill($t['button'], $vars) . ': ' . $url;
        }

        return $out . "\n\n-- \n" . self::fill($brand['footer'], $vars) . "\n";
    }

    /**
     * The e-mail of a template. $template / $brand: unsaved values from the editor (preview, test).
     *
     * @param  array<string, string>  $vars
     * @return array{subject: string, html: string, text: string}
     */
    public static function render(string $key, array $vars, ?array $template = null, ?array $brand = null): array
    {
        $def = self::catalog()[$key];
        $t = $template ?? self::template($key);
        $b = $brand ?? self::brand();
        $p = self::presets()[$b['preset']] ?? self::presets()['midnight'];
        [$accent, $accent2] = self::accents($b);
        $tone = self::toneColor((string) ($def['tone'] ?? 'accent'), $accent);
        $brandName = self::brandName($b);
        $vars = ['brand' => $brandName, 'panel_url' => self::panelUrl(), 'year' => date('Y')] + $vars;
        $vars['support'] = $b['support'];

        $logo = $b['logo'];
        if ($logo === '') {
            try {
                $light = in_array($b['preset'], ['aurora', 'clean', 'corporate', 'minimal'], true) && $p['header'] !== 'banner' && $p['header'] !== 'band';
                $logo = $light && self::settings()->get('logo_light') !== '' ? self::settings()->get('logo_light') : (self::settings()->get('logo_dark') ?: '/nexora/logo.png');
            } catch (Throwable) {
                $logo = '/nexora/logo.png';
            }
        }
        $logo = self::absolute($logo);
        $logoH = (int) $b['logo_height'];
        $radius = (int) $b['radius'];
        $url = (string) ($vars['button_url'] ?? $vars['server_url'] ?? $vars['panel_url']);
        $url = preg_match('#^https?://#i', $url) ? $url : self::panelUrl();

        $subject = trim(self::fill($t['subject'], $vars));
        $preheader = self::e(self::fill($t['preheader'], $vars));
        $heading = self::e(self::fill($t['heading'], $vars));
        $body = self::bodyHtml($t['body'], $vars, $p, $tone);
        $btnText = self::e(self::fill($t['button'], $vars));
        $onTone = self::readable($tone);

        $btnStyle = match ($b['button']) {
            'pill' => 'background:' . $tone . ';color:' . $onTone . ';border-radius:999px;border:2px solid ' . $tone,
            'outline' => 'background:transparent;color:' . $tone . ';border-radius:' . max(6, $radius - 4) . 'px;border:2px solid ' . $tone,
            default => 'background:' . $tone . ';color:' . $onTone . ';border-radius:' . max(6, $radius - 4) . 'px;border:2px solid ' . $tone,
        };
        $button = $t['button_on'] === '1' && $btnText !== ''
            ? '<table role="presentation" cellspacing="0" cellpadding="0" style="margin:8px 0 6px"><tr><td style="border-radius:' . max(6, $radius - 4) . 'px" bgcolor="' . ($b['button'] === 'outline' ? $p['card'] : $tone) . '">'
                . '<a href="' . self::e($url) . '" target="_blank" style="display:inline-block;padding:13px 26px;font-size:15px;font-weight:700;text-decoration:none;' . $btnStyle . '">' . $btnText . '</a></td></tr></table>'
                . '<p style="margin:14px 0 0;color:' . $p['muted'] . ';font-size:12px;line-height:1.5;word-break:break-all">If the button does not work, open this link: <a href="' . self::e($url) . '" style="color:' . $tone . '">' . self::e($url) . '</a></p>'
            : '';

        $logoImg = '<img src="' . self::e($logo) . '" alt="' . self::e($brandName) . '" height="' . $logoH . '" style="display:block;height:' . $logoH . 'px;width:auto;border:0;outline:none">';
        $nameSpan = static fn (string $color, string $align = 'left'): string => '<td style="padding-left:12px;color:' . $color . ';font-size:17px;font-weight:800;letter-spacing:-.01em" align="' . $align . '">' . self::e($brandName) . '</td>';
        $logoRow = static fn (string $color, string $align = 'left'): string => '<table role="presentation" cellspacing="0" cellpadding="0"' . ($align === 'center' ? ' align="center"' : '') . '><tr><td>' . $logoImg . '</td>' . $nameSpan($color, $align) . '</tr></table>';

        $gradient = 'background-color:' . $accent . ';background-image:linear-gradient(135deg,' . $accent . ',' . $accent2 . ')';
        $header = match ($p['header']) {
            'banner' => '<tr><td style="' . $gradient . ';padding:30px 34px;border-radius:' . $radius . 'px ' . $radius . 'px 0 0">' . $logoRow(self::readable($accent)) . '</td></tr>',
            'band' => '<tr><td style="background:' . $accent . ';padding:20px 34px;border-radius:' . $radius . 'px ' . $radius . 'px 0 0">' . $logoRow(self::readable($accent)) . '</td></tr>'
                . '<tr><td style="height:4px;background:' . $tone . ';font-size:0;line-height:0">&nbsp;</td></tr>',
            'center' => '<tr><td style="height:4px;background:' . $tone . ';border-radius:' . $radius . 'px ' . $radius . 'px 0 0;font-size:0;line-height:0">&nbsp;</td></tr>',
            'plain' => '',
            default => '<tr><td style="height:4px;' . $gradient . ';border-radius:' . $radius . 'px ' . $radius . 'px 0 0;font-size:0;line-height:0">&nbsp;</td></tr>'
                . '<tr><td style="padding:28px 34px 0">' . $logoRow($p['title']) . '</td></tr>',
        };
        $above = $p['header'] === 'center' || $p['header'] === 'plain'
            ? '<tr><td style="padding:0 0 22px"' . ($p['header'] === 'center' ? ' align="center"' : '') . '>' . $logoRow($p['title'], $p['header'] === 'center' ? 'center' : 'left') . '</td></tr>'
            : '';

        $links = [];
        if ($b['website'] !== '') {
            $links[] = '<a href="' . self::e($b['website']) . '" style="color:' . $p['muted'] . ';text-decoration:underline">Website</a>';
        }
        if ($b['discord'] !== '') {
            $links[] = '<a href="' . self::e($b['discord']) . '" style="color:' . $p['muted'] . ';text-decoration:underline">Discord</a>';
        }
        if ($b['support'] !== '') {
            $support = filter_var($b['support'], FILTER_VALIDATE_EMAIL) ? 'mailto:' . $b['support'] : $b['support'];
            $links[] = '<a href="' . self::e($support) . '" style="color:' . $p['muted'] . ';text-decoration:underline">Support</a>';
        }
        $footer = '<p style="margin:0 0 6px">' . self::e(self::fill($b['footer'], $vars)) . '</p>'
            . ($b['address'] !== '' ? '<p style="margin:0 0 6px">' . self::e($b['address']) . '</p>' : '')
            . ($links !== [] ? '<p style="margin:0">' . implode(' &nbsp;·&nbsp; ', $links) . '</p>' : '')
            . '<p style="margin:8px 0 0">&copy; ' . date('Y') . ' ' . self::e($brandName) . '</p>';

        $cardBorder = $b['preset'] === 'minimal' ? 'border:0' : 'border:1px solid ' . $p['border'];
        $html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            . '<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>' . self::e($subject) . '</title></head>'
            . '<body style="margin:0;padding:0;background:' . $p['bg'] . ';-webkit-font-smoothing:antialiased">'
            . '<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">' . $preheader . '&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;</div>'
            . '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="' . $p['bg'] . '" style="background:' . $p['bg'] . ';padding:36px 14px;font-family:Inter,Segoe UI,Roboto,Helvetica,Arial,sans-serif"><tr><td align="center">'
            . '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px">'
            . $above
            . '<tr><td><table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="' . $p['card'] . '" style="background:' . $p['card'] . ';' . $cardBorder . ';border-radius:' . $radius . 'px;border-collapse:separate">'
            . $header
            . '<tr><td style="padding:' . ($p['header'] === 'bar' ? '26' : '34') . 'px 34px 34px"><h1 style="margin:0 0 18px;color:' . $p['title'] . ';font-size:24px;line-height:1.3;font-weight:800;letter-spacing:-.02em">' . $heading . '</h1>' . $body . $button . '</td></tr>'
            . '</table></td></tr>'
            . '<tr><td style="padding:22px 20px 0;color:' . $p['muted'] . ';font-size:12px;line-height:1.6" align="center">' . $footer . '</td></tr>'
            . '</table></td></tr></table></body></html>';

        return ['subject' => $subject !== '' ? $subject : $brandName, 'html' => $html, 'text' => self::bodyText($t, $vars, $t['button_on'] === '1' ? $url : '', $b)];
    }

    /** Sample values of a template (preview and test e-mails), with the real brand and panel address. */
    public static function sample(string $key): array
    {
        $vars = self::catalog()[$key]['vars'] ?? [];
        $base = self::panelUrl();
        foreach ($vars as $k => $v) {
            if (is_string($v) && str_starts_with($v, 'https://panel.example.com')) {
                $vars[$k] = $base . substr($v, strlen('https://panel.example.com'));
            }
        }
        $vars['brand'] = self::brandName();
        $vars['panel_url'] = $base;

        return array_map('strval', $vars);
    }

    /* ------------------------------------------------------------------ sending */

    public static function send(string $to, array $mail): void
    {
        $brand = self::brand();
        $from = $brand['from_name'];
        Mail::send([], [], static function ($message) use ($to, $mail, $from): void {
            $message->to($to)->subject($mail['subject']);
            if ($from !== '') {
                $address = (string) config('mail.from.address');
                if ($address !== '') {
                    $message->from($address, $from);
                }
            }
            $message->html($mail['html']);
            $message->text($mail['text']);
        });
    }

    /**
     * For the Billing Module and Free Servers: the e-mail of a template, or null when Mail Templates are off
     * (the addon then uses its own built-in e-mail). An e-mail switched off here returns ['skip' => true].
     *
     * @return array{subject: string, html: string, text: string}|array{skip: true}|null
     */
    public static function compose(string $key, array $vars): ?array
    {
        try {
            if (! self::enabled() || ! isset(self::catalog()[$key])) {
                return null;
            }
            if (self::template($key)['enabled'] !== '1') {
                return ['skip' => true];
            }

            return self::render($key, array_map('strval', $vars));
        } catch (Throwable $e) {
            Log::warning('Nexora mail templates: ' . $e->getMessage());

            return null;
        }
    }

    /* ------------------------------------------------------------------ panel e-mails */

    /** Hooks into Laravel's notifications once (from routes/nexora.php, also on queue workers). */
    public static function boot(): void
    {
        if (self::$booted) {
            return;
        }
        self::$booted = true;
        Event::listen(NotificationSending::class, [self::class, 'intercept']);
    }

    /**
     * A panel notification is about to be mailed: send the template instead and cancel the original
     * (returning false stops Laravel from sending it). Anything unexpected lets the original go out.
     */
    public static function intercept(NotificationSending $event): ?bool
    {
        if ($event->channel !== 'mail') {
            return null;
        }
        try {
            $key = self::keyFor($event->notification);
            if ($key === null || ! self::enabled()) {
                return null;
            }
            $template = self::template($key);
            if ($template['enabled'] !== '1') {
                return false; // switched off in Admin -> Mail Templates: nothing is sent
            }
            $to = (string) ($event->notifiable->email ?? '');
            if (! filter_var($to, FILTER_VALIDATE_EMAIL)) {
                return null;
            }
            $vars = self::varsFor($key, $event->notification, $event->notifiable);
            self::send($to, self::render($key, $vars));

            return false;
        } catch (Throwable $e) {
            Log::warning('Nexora mail templates: the panel e-mail was sent without the template: ' . $e->getMessage());

            return null;
        }
    }

    private static function keyFor(object $notification): ?string
    {
        return match (class_basename($notification)) {
            'AccountCreated' => 'account_created',
            'SendPasswordReset', 'ResetPassword' => 'password_reset',
            'AddedToServer' => 'added_to_server',
            'RemovedFromServer' => 'removed_from_server',
            'ServerInstalled' => 'server_installed',
            'MailTested' => 'mail_test',
            default => null,
        };
    }

    /** @return array<string, string> */
    private static function userVars(object $user): array
    {
        $first = trim((string) ($user->name_first ?? ''));
        $username = (string) ($user->username ?? '');

        return ['name' => $first !== '' ? $first : $username, 'username' => $username, 'email' => (string) ($user->email ?? '')];
    }

    /** The {variables} of a panel e-mail, for its in-panel notification (Notifications). @return array<string, string> */
    public static function notificationVars(string $key, object $notification, object $notifiable): array
    {
        return self::varsFor($key, $notification, $notifiable);
    }

    /** @return array<string, string> */
    private static function varsFor(string $key, object $n, object $notifiable): array
    {
        $base = self::panelUrl();
        $vars = self::userVars($notifiable);
        $read = static function (object $o, string $prop): mixed {
            try {
                return (new \ReflectionProperty($o, $prop))->getValue($o);
            } catch (Throwable) {
                return null;
            }
        };

        switch ($key) {
            case 'account_created':
                $user = $read($n, 'user') ?? $notifiable;
                $vars = self::userVars($user);
                $token = $read($n, 'token');
                $vars['setup'] = $token ? 'yes' : 'no';
                $vars['button_url'] = $token ? $base . '/auth/password/reset/' . $token . '?email=' . urlencode((string) $user->email) : $base . CustomRoutes::url('login');
                break;
            case 'password_reset':
                $token = (string) ($read($n, 'token') ?? '');
                $vars['button_url'] = $base . '/auth/password/reset/' . $token . '?email=' . urlencode($vars['email']);
                break;
            case 'added_to_server':
            case 'removed_from_server':
                $s = (array) ($read($n, 'server') ?? []);
                $vars['server'] = (string) ($s['name'] ?? '');
                if (! empty($s['user'])) {
                    $vars['name'] = (string) $s['user'];
                }
                $vars['server_url'] = $key === 'added_to_server' && ! empty($s['uuidShort']) ? $base . '/server/' . $s['uuidShort'] : $base . '/';
                $vars['button_url'] = $vars['server_url'];
                break;
            case 'server_installed':
                $server = $read($n, 'server');
                $vars['server'] = (string) ($server->name ?? '');
                $vars['server_url'] = $server && ! empty($server->uuidShort) ? $base . '/server/' . $server->uuidShort : $base . '/';
                $vars['button_url'] = $vars['server_url'];
                break;
            default:
                $vars['button_url'] = $base . '/';
        }

        return $vars;
    }

    /* ------------------------------------------------------------------ test */

    /** One test e-mail per admin and 10 seconds. */
    public static function canTest(int $userId): bool
    {
        return Cache::add('nexora-mail-test-' . $userId, 1, 10);
    }
}
