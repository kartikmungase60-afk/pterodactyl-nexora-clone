<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:d682f0f2f4
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

/**
 * Cookie Consent addon (1.65.0): Theme Editor -> Addons -> Cookie Consent.
 *
 * A cookie banner on the website (/home), the panel and the sign in pages: Accept all, Only necessary and
 * Settings (analytics / marketing). The choice is kept in the "nx_consent" cookie for a year and asked
 * again when the policy changes. Ads (Ads addon) wait for "marketing" when the admin wants that.
 * The cookie policy itself is a page of the panel: /cookie-policy.
 */
final class Consent
{
    public const string COOKIE = 'nx_consent';

    public const string DEFAULT_TEXT = 'We use cookies to keep you signed in and to make this site work. With your consent we also use cookies to measure how the site is used and to show ads.';

    public const string DEFAULT_POLICY = <<<'MD'
## What are cookies?

Cookies are small text files a website stores in your browser. Some are needed for the site to work, others are only set when you agree.

## Cookies we always use (necessary)

- **Session cookie** – keeps you signed in to the panel.
- **XSRF-TOKEN** – protects your account against forged requests.
- **nx_consent** – remembers your cookie choice for 12 months.
- Your language, dark / light mode and similar settings are stored in your browser (local storage) and never leave it.

These cookies can not be switched off: without them signing in and ordering would not work.

## Analytics cookies (only with your consent)

Help us understand how visitors use the site, for example which pages are visited most. They are only set when you allow "Analytics".

## Marketing cookies (only with your consent)

Used by advertising partners (for example Google AdSense or other ad networks) to show ads and measure them. They are only set when you allow "Marketing".

## Changing your choice

You can change or withdraw your consent at any time with the cookie button in the corner of the page, or by deleting the cookies in your browser.

## Contact

Questions about this policy? Contact us through the support ticket system or the e-mail address on our website.
MD;

    /** @param array<string, string> $s */
    public static function enabled(array $s): bool
    {
        return ($s['consent_enabled'] ?? '0') === '1';
    }

    /**
     * What the browser gets (window.NexoraConsent), or null when the banner is off for this place.
     *
     * @param  array<string, string>  $s
     * @param  string  $where  website | panel
     * @return array<string, mixed>|null
     */
    public static function publicConfig(array $s, string $where): ?array
    {
        if (! self::enabled($s)) {
            return null;
        }
        if ($where === 'website' && ($s['consent_website'] ?? '1') !== '1') {
            return null;
        }
        if ($where === 'panel' && ($s['consent_panel'] ?? '1') !== '1') {
            return null;
        }
        $label = static fn (string $key, string $fallback, int $max): string => mb_substr(trim(strip_tags((string) ($s[$key] ?? ''))) ?: $fallback, 0, $max);
        $categories = [];
        if (($s['consent_analytics'] ?? '1') === '1') {
            $categories[] = ['id' => 'analytics', 'name' => $label('consent_analytics_name', 'Analytics', 40), 'text' => $label('consent_analytics_text', 'Count visits and see which pages are used, so we can make the site better.', 200)];
        }
        if (($s['consent_marketing'] ?? '1') === '1') {
            $categories[] = ['id' => 'marketing', 'name' => $label('consent_marketing_name', 'Marketing', 40), 'text' => $label('consent_marketing_text', 'Ads from our advertising partners and measuring how they perform.', 200)];
        }
        $url = trim((string) ($s['consent_policy_url'] ?? ''));
        if ($url === '' || ! preg_match('~^(/[^\s"\'<>]*|https?://[^\s"\'<>]+)$~i', $url)) {
            $url = '/cookie-policy';
        }

        return [
            'style' => in_array($s['consent_style'] ?? 'card', ['bar', 'card', 'modal'], true) ? $s['consent_style'] : 'card',
            'title' => $label('consent_title', 'We use cookies', 80),
            'text' => $label('consent_text', self::DEFAULT_TEXT, 600),
            'accept' => $label('consent_accept', 'Accept all', 30),
            'reject' => $label('consent_reject', 'Only necessary', 30),
            'settings' => $label('consent_settings', 'Settings', 30),
            'save' => $label('consent_save', 'Save choice', 30),
            'policy' => ['url' => $url, 'label' => $label('consent_policy_label', 'Cookie Policy', 40)],
            'necessary' => ['name' => $label('consent_necessary_name', 'Necessary', 40), 'text' => $label('consent_necessary_text', 'Sign in, security and your cookie choice. Always on.', 200)],
            'categories' => $categories,
            'icon' => ($s['consent_icon'] ?? '1') === '1',
            'adsWait' => ($s['consent_ads_wait'] ?? '1') === '1',
            // A new version (other categories or policy) asks everybody again.
            'version' => substr(md5(json_encode([array_column($categories, 'id'), (string) ($s['consent_policy_text'] ?? ''), (string) ($s['consent_text'] ?? '')]) ?: ''), 0, 8),
        ];
    }

    /** The policy page text (Markdown). @param array<string, string> $s */
    public static function policyText(array $s): string
    {
        $text = trim((string) ($s['consent_policy_text'] ?? ''));

        return $text !== '' ? $text : self::DEFAULT_POLICY;
    }
}
