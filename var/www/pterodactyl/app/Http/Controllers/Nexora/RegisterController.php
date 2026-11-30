<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:e0b86ac852
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Pterodactyl\Contracts\Users\CompletesLogins;
use Pterodactyl\Exceptions\DisplayException;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Models\User;
use Pterodactyl\Nexora\BillingProfile;
use Pterodactyl\Nexora\Countries;
use Pterodactyl\Nexora\NexoraSettings;
use Pterodactyl\Nexora\PasswordStrength;
use Throwable;

/**
 * Self-service sign up. Disabled unless "Enable Sign Up" is on in the Theme Editor.
 *
 * 1.55.0: first and last name (required, optional or hidden), country (its language becomes the
 * account's starting language) and a minimum password strength, all set in Theme Editor ->
 * Sign In Page -> Sign Up. The same rules run in the browser, the server is the one that decides.
 */
class RegisterController extends Controller
{
    /** Letters (any alphabet), spaces, dots, apostrophes and dashes. */
    private const string NAME = '/^[\p{L}\p{M}][\p{L}\p{M}\' .\-]*$/u';

    public function __invoke(Request $request, NexoraSettings $settings, CompletesLogins $logins): JsonResponse
    {
        if (! $settings->bool('register_enabled')) {
            throw new DisplayException('Sign up is currently disabled.');
        }

        $names = (string) $settings->get('register_names', 'required');
        $names = in_array($names, ['required', 'optional', 'off'], true) ? $names : 'required';
        // 1.8.47: billing address on the sign up form (off / optional / required); an address always comes with a country.
        $addressMode = BillingProfile::mode($settings);
        $askCountry = $settings->get('register_country', '1') === '1' || $addressMode !== 'off';
        $nameRule = $names === 'required' ? 'required' : 'nullable';

        // Empty fields count as "not given" (the panel may not turn '' into null by itself), and fields
        // the admin switched off are ignored whatever is sent.
        $clean = static fn ($v): ?string => is_string($v) && trim($v) !== '' ? trim($v) : null;
        $request->merge([
            'name_first' => $names === 'off' ? null : $clean($request->input('name_first')),
            'name_last' => $names === 'off' ? null : $clean($request->input('name_last')),
            'country' => $askCountry ? $clean($request->input('country')) : null,
        ]);

        // 1.8.27: "Confirm the E-mail First": no password here, it is chosen on the page the e-mail link opens.
        $verify = $settings->get('register_verify', '0') === '1';
        $addressRules = [];
        if ($addressMode !== 'off') {
            $request->merge(array_map($clean, array_intersect_key((array) $request->input('address', []), BillingProfile::FIELDS)));
            $addressRules = BillingProfile::rules($addressMode === 'required');
            if (! BillingProfile::companyFields($settings)) {
                unset($addressRules['company'], $addressRules['vat']);
            }
        }
        $data = $request->validate($addressRules + [
            'username' => ['required', 'string', 'min:3', 'max:191', 'regex:/^[a-z0-9]([\w\.-]*[a-z0-9])?$/i', 'unique:users,username'],
            'email' => ['required', 'string', 'email', 'max:191', 'unique:users,email'],
            'password' => $verify ? ['nullable'] : ['required', 'string', 'min:8', 'max:191', 'confirmed'],
            'name_first' => [$nameRule, 'string', 'max:64', 'regex:' . self::NAME],
            'name_last' => [$nameRule, 'string', 'max:64', 'regex:' . self::NAME],
            'country' => [$askCountry ? 'required' : 'nullable', 'string', 'size:2'],
        ], [
            'name_first.required' => 'Please enter your first name.',
            'name_last.required' => 'Please enter your last name.',
            'name_first.regex' => 'Your first name may only contain letters, spaces, dashes and apostrophes.',
            'name_last.regex' => 'Your last name may only contain letters, spaces, dashes and apostrophes.',
            'country.required' => 'Please select your country.',
        ] + BillingProfile::messages());

        $country = strtolower(trim((string) ($data['country'] ?? '')));
        if ($country !== '' && ! Countries::valid($country)) {
            throw ValidationException::withMessages(['country' => 'Please select your country.']);
        }
        if (! $askCountry) {
            $country = '';
        }

        $first = $names === 'off' ? '' : trim((string) ($data['name_first'] ?? ''));
        $last = $names === 'off' ? '' : trim((string) ($data['name_last'] ?? ''));

        // Starting language: the country's (when the admin lets the country decide), else the panel default.
        $theme = $settings->defaultLanguage();
        if ($country !== '' && $settings->get('register_country_lang', '1') === '1') {
            $theme = Countries::language($country, $settings->enabledLanguages(), $theme);
        }
        $profile = [
            'username' => (string) $data['username'], 'email' => (string) $data['email'], 'first' => $first, 'last' => $last,
            'country' => $country, 'language' => $theme,
            'address' => $addressMode !== 'off' ? BillingProfile::clean(array_intersect_key($data, $addressRules)) : [],
        ];

        if ($verify) {
            return $this->startVerification($profile);
        }

        return $this->createAndSignIn($request, $logins, $settings, $profile, (string) $data['password']);
    }

    /* ------------------------------------------------------------------ 1.8.27: confirm the e-mail first */

    private const string PENDING = 'nexora_pending_signups';

    /** Keeps the sign up for 24 hours and e-mails the link. Nothing is created yet. */
    private function startVerification(array $p): JsonResponse
    {
        $token = \Illuminate\Support\Str::random(48);
        try {
            DB::transaction(function () use ($p, $token): void {
                // One open link per address and per username: an older one stops working. Expired ones go too.
                DB::table(self::PENDING)->where('email', $p['email'])->orWhere('username', $p['username'])->orWhere('expires_at', '<', now())->delete();
                DB::table(self::PENDING)->insert([
                    'token' => hash('sha256', $token), 'email' => $p['email'], 'username' => $p['username'],
                    'data' => json_encode($p, JSON_UNESCAPED_UNICODE), 'expires_at' => now()->addDay(), 'created_at' => now(),
                ]);
            });
        } catch (Throwable $e) {
            report($e);
            throw new DisplayException('Sign up is not ready yet (the database update is missing). Please try again later.');
        }

        $url = \Pterodactyl\Nexora\MailTemplates::panelUrl() . \Pterodactyl\Nexora\CustomRoutes::url('register') . '?verify=' . $token;
        $vars = [
            'name' => $p['first'] !== '' ? $p['first'] : $p['username'], 'username' => $p['username'], 'email' => $p['email'],
            'brand' => \Pterodactyl\Nexora\MailTemplates::brandName(), 'panel_url' => \Pterodactyl\Nexora\MailTemplates::panelUrl(),
            'button_url' => $url, 'year' => date('Y'),
        ];
        try {
            \Pterodactyl\Nexora\MailTemplates::send($p['email'], \Pterodactyl\Nexora\MailTemplates::render('verify_signup', array_map('strval', $vars)));
        } catch (Throwable $e) {
            report($e);
            DB::table(self::PENDING)->where('token', hash('sha256', $token))->delete();
            throw new DisplayException('The confirmation e-mail could not be sent. Please try again later or contact the support team.');
        }

        return new JsonResponse(['pending' => true, 'email' => $p['email']]);
    }

    /** The sign up behind an e-mail link, or null (unknown, used or expired). */
    private function pending(string $token): ?object
    {
        if (! preg_match('/^[A-Za-z0-9]{48}$/', $token)) {
            return null;
        }
        try {
            $row = DB::table(self::PENDING)->where('token', hash('sha256', $token))->where('expires_at', '>', now())->first();
        } catch (Throwable) {
            return null;
        }

        return $row ?: null;
    }

    /** POST /auth/register/verify: who the link belongs to (for the "choose your password" page). */
    public function verifyInfo(Request $request, NexoraSettings $settings): JsonResponse
    {
        abort_unless($settings->bool('register_enabled'), 404);
        $row = $this->pending((string) $request->input('token', ''));
        if (! $row) {
            return new JsonResponse(['message' => 'This link has expired or was already used. Please sign up again.'], 410);
        }
        $p = json_decode((string) $row->data, true) ?: [];

        return new JsonResponse(['email' => (string) $row->email, 'username' => (string) $row->username, 'name' => (string) ($p['first'] ?? '')]);
    }

    /** POST /auth/register/complete: the password for a confirmed e-mail; creates the account and signs in. */
    public function complete(Request $request, NexoraSettings $settings, CompletesLogins $logins): JsonResponse
    {
        abort_unless($settings->bool('register_enabled'), 404);
        $data = $request->validate([
            'token' => ['required', 'string', 'max:64'],
            'password' => ['required', 'string', 'min:8', 'max:191', 'confirmed'],
        ]);
        $row = $this->pending((string) $data['token']);
        if (! $row) {
            return new JsonResponse(['message' => 'This link has expired or was already used. Please sign up again.'], 410);
        }
        $p = json_decode((string) $row->data, true) ?: [];
        if (DB::table('users')->where('username', $row->username)->orWhere('email', $row->email)->exists()) {
            DB::table(self::PENDING)->where('id', $row->id)->delete();

            return new JsonResponse(['message' => 'An account with this username or e-mail was created in the meantime. Please sign in or sign up again.'], 409);
        }
        $profile = [
            'username' => (string) $row->username, 'email' => (string) $row->email, 'first' => (string) ($p['first'] ?? ''), 'last' => (string) ($p['last'] ?? ''),
            'country' => (string) ($p['country'] ?? ''), 'language' => (string) ($p['language'] ?? $settings->defaultLanguage()),
            'address' => is_array($p['address'] ?? null) ? $p['address'] : [],
        ];
        // Checked before the link is used up, so a too weak password can simply be changed and sent again.
        $this->checkStrength($settings, $profile, (string) $data['password']);
        // The link works once, also with two clicks at the same moment.
        if (DB::table(self::PENDING)->where('id', $row->id)->delete() === 0) {
            return new JsonResponse(['message' => 'This link was already used. Please sign in.'], 410);
        }

        return $this->createAndSignIn($request, $logins, $settings, $profile, (string) $data['password']);
    }

    private function checkStrength(NexoraSettings $settings, array $p, string $password): void
    {
        $minimum = PasswordStrength::LEVELS[$settings->get('register_password', 'good')] ?? 3;
        $hints = [$p['username'], strstr($p['email'], '@', true) ?: '', $p['first'], $p['last']];
        if (PasswordStrength::score($password, $hints) < $minimum) {
            $label = [0 => 'basic', 1 => 'weak', 2 => 'fair', 3 => 'good', 4 => 'strong'][$minimum];
            throw ValidationException::withMessages([
                'password' => "This password is too weak. It must be at least \"{$label}\": make it longer and mix upper and lower case letters, numbers and symbols.",
            ]);
        }
    }

    /** Checks the password, creates the account and signs it in. */
    private function createAndSignIn(Request $request, CompletesLogins $logins, NexoraSettings $settings, array $p, string $password): JsonResponse
    {
        $this->checkStrength($settings, $p, $password);
        $first = $p['first'];
        $last = $p['last'];
        $country = $p['country'];
        $theme = $p['language'];
        $data = ['username' => $p['username'], 'email' => $p['email'], 'password' => $password];

        $user = User::query()->create([
            'username' => $data['username'],
            'email' => $data['email'],
            'name_first' => $first !== '' ? $first : $data['username'],
            'name_last' => $last,
            'password' => $data['password'],
            'language' => $this->panelLocale($theme),
        ])->refresh();
        \Pterodactyl\Nexora\Security::ensureHashedPassword($user);
        \Pterodactyl\Nexora\BillingReferrals::attach($user, $request);

        $this->remember((int) $user->id, ['country' => $country, 'language' => $theme]);
        if (array_filter($p['address'] ?? [])) {
            try {
                BillingProfile::save((int) $user->id, $country, $p['address']);
            } catch (Throwable $e) {
                report($e);
            }
        }
        \Pterodactyl\Nexora\Notifications::own((int) $user->id, 'welcome', ['name' => $first !== '' ? $first : (string) $data['username']], '/', 'welcome');

        $response = $logins->complete($user)->toResponseData();

        return new JsonResponse(['data' => $response, 'nexora' => ['language' => $theme, 'country' => $country]]);
    }

    /** The panel's own pages only know the languages it has files for; everything else stays on the panel locale. */
    private function panelLocale(string $theme): string
    {
        $code = str_replace('-', '_', $theme);
        try {
            if ($theme !== '' && function_exists('lang_path') && (is_dir(lang_path($theme)) || is_dir(lang_path($code)))) {
                return is_dir(lang_path($theme)) ? $theme : $code;
            }
        } catch (Throwable) {
            // Fall back below.
        }

        return app()->getLocale();
    }

    /** Country and theme language follow the user to every device (nexora_user_prefs). */
    private function remember(int $userId, array $values): void
    {
        foreach ($values as $key => $value) {
            if ($value === '') {
                continue;
            }
            try {
                DB::table('nexora_user_prefs')->updateOrInsert(
                    ['user_id' => $userId, 'key' => $key],
                    ['value' => json_encode($value), 'updated_at' => now(), 'created_at' => now()]
                );
            } catch (Throwable) {
                // Older install without the prefs table: the browser still remembers the language.
            }
        }
    }
}
