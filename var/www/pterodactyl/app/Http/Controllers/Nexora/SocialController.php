<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:9af4971cc0
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Pterodactyl\Contracts\Users\CompletesLogins;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Nexora\NexoraSettings;
use Pterodactyl\Nexora\SocialProviders;
use Pterodactyl\Models\User;
use Throwable;

/**
 * "Continue with Google / Apple / Microsoft / Discord / GitHub / GitLab / Facebook / WHMCS". A small hand-written
 * OAuth2 authorization code flow, so the theme needs no extra composer packages. WHMCS uses its OpenID Connect
 * server (Setup → Staff Management → OpenID Connect) on the address set in the Theme Editor.
 *
 * 1.8.6: Apple (Sign in with Apple: the client secret is a short-lived ES256 token signed with the .p8 key, and Apple
 * posts the answer back), Microsoft (personal, work and school accounts), GitLab (gitlab.com or your own GitLab)
 * and Facebook.
 */
class SocialController extends Controller
{
    private const array PROVIDERS = [
        'google' => [
            'authorize' => 'https://accounts.google.com/o/oauth2/v2/auth',
            'token' => 'https://oauth2.googleapis.com/token',
            'profile' => 'https://openidconnect.googleapis.com/v1/userinfo',
            'scope' => 'openid email profile',
        ],
        'discord' => [
            'authorize' => 'https://discord.com/oauth2/authorize',
            'token' => 'https://discord.com/api/oauth2/token',
            'profile' => 'https://discord.com/api/users/@me',
            'scope' => 'identify email',
        ],
        'github' => [
            'authorize' => 'https://github.com/login/oauth/authorize',
            'token' => 'https://github.com/login/oauth/access_token',
            'profile' => 'https://api.github.com/user',
            'scope' => 'read:user user:email',
        ],
        // 1.8.6. Apple answers with a POST (form_post) when the name / e-mail are asked for; see applePost().
        'apple' => [
            'authorize' => 'https://appleid.apple.com/auth/authorize',
            'token' => 'https://appleid.apple.com/auth/token',
            'profile' => '',
            'scope' => 'name email',
        ],
        // {tenant} is set in provider(): "common" (personal + work / school), "consumers", "organizations" or a tenant id.
        'microsoft' => [
            'authorize' => 'https://login.microsoftonline.com/{tenant}/oauth2/v2.0/authorize',
            'token' => 'https://login.microsoftonline.com/{tenant}/oauth2/v2.0/token',
            'profile' => '',
            'scope' => 'openid email profile',
        ],
        // gitlab.com or the address of your own GitLab (set in provider()).
        'gitlab' => [
            'authorize' => '/oauth/authorize',
            'token' => '/oauth/token',
            'profile' => '/oauth/userinfo',
            'scope' => 'openid profile email',
        ],
        'facebook' => [
            'authorize' => 'https://www.facebook.com/v19.0/dialog/oauth',
            'token' => 'https://graph.facebook.com/v19.0/oauth/access_token',
            'profile' => 'https://graph.facebook.com/v19.0/me?fields=id,name,first_name,last_name,email,picture.width(256).height(256)',
            'scope' => 'email,public_profile',
        ],
        // The address of the WHMCS install is added in provider().
        'whmcs' => [
            'authorize' => '/oauth/authorize.php',
            'token' => '/oauth/token.php',
            'profile' => '/oauth/userinfo.php',
            'scope' => 'openid profile email',
        ],
    ];

    /** Readable name of a provider (the WHMCS one can be renamed in the Theme Editor). */
    private function label(string $provider): string
    {
        return SocialProviders::label($provider, $this->settings);
    }

    public function __construct(private NexoraSettings $settings) {}

    public function redirect(Request $request, string $provider): RedirectResponse
    {
        $config = $this->provider($provider);
        if ($config === null) {
            return $this->fail('This sign in method is not enabled.');
        }

        return $this->toProvider($request, $provider, $config, null);
    }

    /** Account → Overview "Connect": same OAuth flow, the result is linked to the signed in user. */
    public function link(Request $request, string $provider): RedirectResponse
    {
        $config = $this->provider($provider);
        if ($config === null) {
            return $this->accountFail($this->label($provider) . ' is not enabled on this panel.');
        }

        return $this->toProvider($request, $provider, $config, (int) $request->user()->id);
    }

    /** @param array<string, string> $config */
    private function toProvider(Request $request, string $provider, array $config, ?int $linkUser): RedirectResponse
    {
        $state = Str::random(40);
        $request->session()->put('nexora_oauth_state', $state);
        if ($linkUser !== null) {
            $request->session()->put('nexora_oauth_link', $linkUser);
        } else {
            $request->session()->forget('nexora_oauth_link');
        }

        $query = [
            'client_id' => trim($this->settings->get($provider . '_client_id')),
            'redirect_uri' => url("/auth/social/{$provider}/callback"),
            'response_type' => 'code',
            'scope' => $config['scope'],
            'state' => $state,
        ];
        if ($provider === 'google' || $provider === 'microsoft') {
            $query['prompt'] = 'select_account';
        }
        if ($provider === 'apple') {
            // Apple sends the name and e-mail only with a POST back to the panel (applePost()).
            $query['response_mode'] = 'form_post';
        }

        return new RedirectResponse($config['authorize'] . '?' . http_build_query($query));
    }

    /**
     * 1.8.6: Sign in with Apple posts the answer back (form_post), from appleid.apple.com. The panel's session cookie
     * is not sent with such a cross-site POST, so the answer is kept for a minute under a random key and the browser
     * is sent on to the normal callback (a plain GET, which carries the session again), where everything is checked.
     */
    public function applePost(Request $request): RedirectResponse
    {
        $key = Str::random(40);
        $user = (string) $request->input('user', '');
        Cache::put('nexora:apple-cb:' . $key, [
            'code' => mb_substr((string) $request->input('code', ''), 0, 1000),
            'state' => mb_substr((string) $request->input('state', ''), 0, 200),
            'error' => mb_substr((string) $request->input('error', ''), 0, 100),
            'user' => strlen($user) <= 2000 ? $user : '',
        ], 120);

        return new RedirectResponse('/auth/social/apple/callback?nx=' . $key, 303);
    }

    public function callback(Request $request, string $provider, CompletesLogins $logins): RedirectResponse
    {
        // Where the answer of the provider is: the query string, or (Apple) what applePost() kept.
        $answer = ['code' => (string) $request->query('code', ''), 'state' => (string) $request->query('state', ''), 'error' => (string) $request->query('error', ''), 'user' => ''];
        if ($provider === 'apple') {
            $key = (string) $request->query('nx', '');
            $kept = preg_match('/^[A-Za-z0-9]{40}$/', $key) ? Cache::pull('nexora:apple-cb:' . $key) : null;
            $answer = is_array($kept) ? $kept + $answer : ['code' => '', 'state' => '', 'error' => 'missing', 'user' => ''];
        }

        $linkUser = (int) $request->session()->pull('nexora_oauth_link', 0);
        $linking = $linkUser > 0;
        $fail = fn (string $message): RedirectResponse => $linking ? $this->accountFail($message) : $this->fail($message);

        $config = $this->provider($provider);
        if ($config === null) {
            return $fail('This sign in method is not enabled.');
        }

        $expected = (string) $request->session()->pull('nexora_oauth_state', '');
        if ($answer['error'] !== '' || $expected === '' || ! hash_equals($expected, (string) $answer['state'])) {
            return $fail($linking ? 'Connecting was cancelled or could not be verified. Please try again.' : 'The sign in was cancelled or could not be verified. Please try again.');
        }
        // Linking only for the user who started it, and only while still signed in.
        if ($linking && (int) ($request->user()?->id ?? 0) !== $linkUser) {
            return $this->fail('Your session changed. Sign in and connect the account again.');
        }
        if (! $linking && $request->user() !== null) {
            return new RedirectResponse(\Pterodactyl\Nexora\CustomRoutes::url('dashboard'));
        }

        try {
            $tokens = Http::asForm()->acceptJson()->timeout(15)->post($config['token'], [
                'grant_type' => 'authorization_code',
                'code' => (string) $answer['code'],
                'redirect_uri' => url("/auth/social/{$provider}/callback"),
                'client_id' => trim($this->settings->get($provider . '_client_id')),
                'client_secret' => $provider === 'apple' ? $this->appleClientSecret() : $this->settings->get($provider . '_client_secret'),
            ])->throw()->json();
            $tokens = is_array($tokens) ? $tokens : [];
            $token = (string) ($tokens['access_token'] ?? '');

            if ($provider === 'apple' || $provider === 'microsoft') {
                // The id_token comes straight from the provider's token endpoint over TLS, in exchange for our own
                // client secret, so its claims can be read as they are (OpenID Connect, code flow).
                $profile = $this->idTokenClaims((string) ($tokens['id_token'] ?? ''));
                if ($provider === 'apple' && is_array($profile)) {
                    // The name is only sent once, the very first time, next to the code.
                    $user = json_decode((string) $answer['user'], true);
                    $profile['given_name'] = (string) ($user['name']['firstName'] ?? '');
                    $profile['family_name'] = (string) ($user['name']['lastName'] ?? '');
                }
            } else {
                $profile = Http::withToken($token)->acceptJson()->timeout(15)->withHeaders(['User-Agent' => 'Nexora-Panel'])->get($config['profile'])->throw()->json();
            }
            // GitHub only returns a public e-mail on /user: read the verified primary one.
            if ($provider === 'github' && is_array($profile)) {
                try {
                    $emails = Http::withToken((string) $token)->acceptJson()->withHeaders(['User-Agent' => 'Nexora-Panel'])
                        ->get('https://api.github.com/user/emails')->json();
                    foreach (is_array($emails) ? $emails : [] as $mail) {
                        if (is_array($mail) && ! empty($mail['primary']) && ! empty($mail['verified'])) {
                            $profile['email'] = (string) $mail['email'];
                            $profile['email_verified'] = true;
                        }
                    }
                } catch (Throwable) {
                    // no e-mail scope: only linking by an existing connection works
                }
            }
        } catch (Throwable) {
            return $fail('Could not complete ' . ($linking ? 'connecting ' : 'sign in with ') . $this->label($provider) . '.');
        }

        if (! is_array($profile)) {
            return $fail('Could not read your ' . $this->label($provider) . ' profile.');
        }

        $normalized = $this->normalize($provider, $profile);
        if ($normalized['id'] === '') {
            return $fail('Could not read your ' . $this->label($provider) . ' profile.');
        }

        if ($linking) {
            $existing = DB::table('nexora_social_accounts')->where('provider', $provider)->where('provider_id', $normalized['id'])->first();
            if ($existing !== null && (int) $existing->user_id !== $linkUser) {
                return $this->accountFail('This ' . $this->label($provider) . ' account is already connected to another panel account.');
            }
            // One account per provider: replace an older link of this user.
            DB::table('nexora_social_accounts')->where('user_id', $linkUser)->where('provider', $provider)
                ->where('provider_id', '!=', $normalized['id'])->delete();
            $this->saveLink($provider, $normalized, $linkUser, $existing !== null ? null : 'manual');

            return new RedirectResponse('/account?nexora_linked=' . $provider);
        }

        $link = DB::table('nexora_social_accounts')
            ->where('provider', $provider)->where('provider_id', $normalized['id'])->first();
        $user = $link ? User::query()->find($link->user_id) : null;
        if ($user !== null) {
            $this->saveLink($provider, $normalized, (int) $user->id, null);
        }

        $via = null;
        if ($user === null) {
            if ($normalized['email'] === '' || ! $normalized['verified']) {
                return $this->fail($this->label($provider) . ' did not return a verified email address.');
            }

            $user = User::query()->where('email', $normalized['email'])->first();
            $via = 'auto';
            // An administrator account is never taken over by a matching e-mail alone: the admin signs in with
            // the password and connects the provider from Account -> Overview (that link is used from then on).
            if ($user !== null && $user->root_admin) {
                return $this->fail('This email belongs to an administrator account. Sign in with your password, then connect ' . $this->label($provider) . ' from your account page.');
            }
            if ($user === null) {
                if (! $this->settings->bool('register_enabled')) {
                    return $this->fail('No account exists for this email and sign up is disabled.');
                }
                $user = $this->createUser($normalized);
                $via = 'signup';
            }

            // A user keeps one account per provider: an older one is replaced.
            DB::table('nexora_social_accounts')->where('user_id', $user->id)->where('provider', $provider)
                ->where('provider_id', '!=', $normalized['id'])->delete();
            $this->saveLink($provider, $normalized, (int) $user->id, $via);
        }

        if ($user->use_totp) {
            return $this->fail('This account uses two-factor authentication. Please sign in with your password.');
        }

        $result = $logins->complete($user);
        if (! $result->complete) {
            return new RedirectResponse(\Pterodactyl\Nexora\CustomRoutes::url('login'));
        }
        $target = (string) ($result->intended ?: \Pterodactyl\Nexora\CustomRoutes::url('dashboard'));
        if (preg_match('#^https?://#i', $target) && parse_url($target, PHP_URL_HOST) === $request->getHost()) {
            $target = (parse_url($target, PHP_URL_PATH) ?: '/') . (($q = parse_url($target, PHP_URL_QUERY)) ? '?' . $q : '');
        }
        // 1.79.0: "/\host" is read as "//host" by browsers, so it is refused too (open redirect after sign in).
        if (! str_starts_with($target, '/') || str_starts_with($target, '//') || str_starts_with($target, '/\\')) {
            $target = \Pterodactyl\Nexora\CustomRoutes::url('dashboard');
        }
        $notice = http_build_query(['nexora_notice' => ($via ?? '') === 'signup' ? 'register' : 'login', 'via' => $provider]);

        return new RedirectResponse($target . (str_contains($target, '?') ? '&' : '?') . $notice);
    }

    /** @return array<string, string>|null */
    private function provider(string $provider): ?array
    {
        if (! isset(self::PROVIDERS[$provider])) {
            return null;
        }

        if (! SocialProviders::ready($provider, $this->settings)) {
            return null;
        }
        $config = self::PROVIDERS[$provider];
        if ($provider === 'microsoft') {
            $tenant = strtolower(trim($this->settings->get('microsoft_tenant')));
            $tenant = preg_match('/^(common|consumers|organizations|[0-9a-f-]{36}|[a-z0-9.-]+\.[a-z]{2,})$/', $tenant) ? $tenant : 'common';
            foreach (['authorize', 'token'] as $k) {
                $config[$k] = str_replace('{tenant}', $tenant, $config[$k]);
            }
        }
        if ($provider === 'gitlab') {
            $base = rtrim(trim($this->settings->get('gitlab_url')), '/') ?: 'https://gitlab.com';
            foreach (['authorize', 'token', 'profile'] as $k) {
                $config[$k] = $base . $config[$k];
            }
        }
        if ($provider === 'whmcs') {
            $base = rtrim(trim($this->settings->get('whmcs_url')), '/');
            if (! preg_match('#^https?://[^\s"\'<>]+$#i', $base)) {
                return null;
            }
            foreach (['authorize', 'token', 'profile'] as $k) {
                $config[$k] = $base . $config[$k];
            }
        }

        return $config;
    }

    /**
     * @param  array<string, mixed>  $p
     * @return array{id: string, email: string, verified: bool, name: string, first: string, last: string, avatar: string}
     */
    private function normalize(string $provider, array $p): array
    {
        if ($provider === 'google') {
            return [
                'id' => (string) ($p['sub'] ?? ''),
                'email' => strtolower((string) ($p['email'] ?? '')),
                'verified' => ($p['email_verified'] ?? false) === true,
                'name' => (string) ($p['name'] ?? ''),
                'first' => (string) ($p['given_name'] ?? ''),
                'last' => (string) ($p['family_name'] ?? ''),
                'avatar' => (string) ($p['picture'] ?? ''),
            ];
        }

        if ($provider === 'apple') {
            $first = (string) ($p['given_name'] ?? '');
            $last = (string) ($p['family_name'] ?? '');
            $verified = $p['email_verified'] ?? false;

            return [
                'id' => (string) ($p['sub'] ?? ''),
                'email' => strtolower((string) ($p['email'] ?? '')),
                // Apple sends true or "true". "Hide my email" addresses (privaterelay.appleid.com) are verified too.
                'verified' => $verified === true || $verified === 'true',
                'name' => trim($first . ' ' . $last),
                'first' => $first,
                'last' => $last,
                'avatar' => '',
            ];
        }

        if ($provider === 'microsoft') {
            $email = strtolower((string) ($p['email'] ?? ''));
            // Personal Microsoft accounts always have a verified address. In work / school accounts the e-mail is set
            // by the organisation and is only trusted when Microsoft marks it as verified (xms_edov), so a user can not
            // take over a panel account by setting someone else's address in their own tenant.
            $personal = ($p['tid'] ?? '') === '9188040d-6c67-4c5b-b112-36a304b66dad';
            $edov = $p['xms_edov'] ?? false;

            return [
                'id' => (string) ($p['oid'] ?? $p['sub'] ?? '') !== '' ? (string) ($p['tid'] ?? '') . ':' . (string) ($p['oid'] ?? $p['sub']) : '',
                'email' => $email,
                'verified' => $email !== '' && ($personal || $edov === true || $edov === 1 || $edov === '1' || $edov === 'true'),
                'name' => (string) ($p['name'] ?? ''),
                'first' => (string) ($p['given_name'] ?? Str::before((string) ($p['name'] ?? ''), ' ')),
                'last' => (string) ($p['family_name'] ?? (str_contains((string) ($p['name'] ?? ''), ' ') ? Str::after((string) $p['name'], ' ') : '')),
                'avatar' => '',
            ];
        }

        if ($provider === 'gitlab') {
            $name = (string) ($p['name'] ?? '');

            return [
                'id' => (string) ($p['sub'] ?? ''),
                'email' => strtolower((string) ($p['email'] ?? '')),
                'verified' => ($p['email_verified'] ?? false) === true,
                'name' => $name !== '' ? $name : (string) ($p['nickname'] ?? ''),
                'first' => $name !== '' ? (string) Str::before($name, ' ') : (string) ($p['nickname'] ?? ''),
                'last' => $name !== '' && str_contains($name, ' ') ? (string) Str::after($name, ' ') : '',
                'avatar' => (string) ($p['picture'] ?? ''),
            ];
        }

        if ($provider === 'facebook') {
            return [
                'id' => (string) ($p['id'] ?? ''),
                'email' => strtolower((string) ($p['email'] ?? '')),
                // Facebook only gives out confirmed e-mail addresses.
                'verified' => ($p['email'] ?? '') !== '',
                'name' => (string) ($p['name'] ?? ''),
                'first' => (string) ($p['first_name'] ?? ''),
                'last' => (string) ($p['last_name'] ?? ''),
                'avatar' => (string) ($p['picture']['data']['url'] ?? ''),
            ];
        }

        if ($provider === 'github') {
            $name = (string) ($p['name'] ?? '');

            return [
                'id' => (string) ($p['id'] ?? ''),
                'email' => strtolower((string) ($p['email'] ?? '')),
                'verified' => ($p['email_verified'] ?? false) === true,
                'name' => $name !== '' ? $name : (string) ($p['login'] ?? ''),
                'first' => $name !== '' ? (string) Str::before($name, ' ') : (string) ($p['login'] ?? ''),
                'last' => $name !== '' && str_contains($name, ' ') ? (string) Str::after($name, ' ') : '',
                'avatar' => (string) ($p['avatar_url'] ?? ''),
            ];
        }
        if ($provider === 'whmcs') {
            // The client's own billing account: WHMCS only answers for e-mails it has. A missing
            // "email_verified" counts as verified, an explicit false does not.
            return [
                'id' => (string) ($p['sub'] ?? ''),
                'email' => strtolower((string) ($p['email'] ?? '')),
                'verified' => ($p['email_verified'] ?? true) !== false,
                'name' => (string) ($p['name'] ?? trim(($p['given_name'] ?? '') . ' ' . ($p['family_name'] ?? ''))),
                'first' => (string) ($p['given_name'] ?? ''),
                'last' => (string) ($p['family_name'] ?? ''),
                'avatar' => '',
            ];
        }

        return [
            'id' => (string) ($p['id'] ?? ''),
            'email' => strtolower((string) ($p['email'] ?? '')),
            'verified' => ($p['verified'] ?? false) === true,
            'name' => (string) ($p['global_name'] ?? $p['username'] ?? ''),
            'first' => (string) ($p['global_name'] ?? $p['username'] ?? ''),
            'last' => '',
            'avatar' => isset($p['avatar']) && is_string($p['avatar']) && preg_match('/^[a-z0-9_]+$/i', $p['avatar']) && preg_match('/^\d+$/', (string) ($p['id'] ?? ''))
                ? 'https://cdn.discordapp.com/avatars/' . $p['id'] . '/' . $p['avatar'] . '.png?size=128'
                : '',
        ];
    }

    /** @param  array{id: string, email: string, verified: bool, name: string, first: string, last: string}  $p */
    private function createUser(array $p): User
    {
        $base = (string) Str::of($p['name'] !== '' ? $p['name'] : Str::before($p['email'], '@'))
            ->lower()->replaceMatches('/[^a-z0-9]/', '')->limit(20, '');
        if (strlen($base) < 3) {
            $base = 'user' . $base;
        }

        $username = $base;
        while (User::query()->where('username', $username)->exists()) {
            $username = $base . random_int(100, 99999);
        }

        $user = User::query()->create([
            'username' => $username,
            'email' => $p['email'],
            'name_first' => $p['first'] !== '' ? $p['first'] : $username,
            'name_last' => $p['last'],
            'password' => Str::random(40),
            'language' => app()->getLocale(),
        ])->refresh();
        \Pterodactyl\Nexora\Security::ensureHashedPassword($user);
        \Pterodactyl\Nexora\BillingReferrals::attach($user, request());
        \Pterodactyl\Nexora\Notifications::own((int) $user->id, 'welcome', ['name' => (string) $user->name_first], '/', 'welcome');

        return $user;
    }

    /**
     * Stores / refreshes a link with the details shown on the account page.
     *
     * @param  array{id: string, email: string, verified: bool, name: string, first: string, last: string, avatar: string}  $p
     */
    private function saveLink(string $provider, array $p, int $userId, ?string $via): void
    {
        $avatar = preg_match('#^https://(lh\d\.googleusercontent\.com|cdn\.discordapp\.com|avatars\.githubusercontent\.com|gitlab\.com|secure\.gravatar\.com|www\.gravatar\.com|platform-lookaside\.fbsbx\.com|scontent[a-z0-9.-]*\.fbcdn\.net)/[^\s"\'<>]+$#', $p['avatar']) ? mb_substr($p['avatar'], 0, 500) : null;
        $values = [
            'user_id' => $userId,
            'updated_at' => now(),
        ];
        try {
            $values += ['email' => $p['email'] !== '' ? mb_substr($p['email'], 0, 191) : null, 'name' => $p['name'] !== '' ? mb_substr($p['name'], 0, 191) : null, 'avatar' => $avatar];
            $exists = DB::table('nexora_social_accounts')->where('provider', $provider)->where('provider_id', $p['id'])->exists();
            if (! $exists) {
                $values['created_at'] = now();
                $values['via'] = $via ?? 'manual';
            } elseif ($via !== null) {
                $values['via'] = $via;
            }
            DB::table('nexora_social_accounts')->updateOrInsert(['provider' => $provider, 'provider_id' => $p['id']], $values);
        } catch (Throwable) {
            // Columns missing (migration not run yet): keep the plain link.
            DB::table('nexora_social_accounts')->updateOrInsert(
                ['provider' => $provider, 'provider_id' => $p['id']],
                ['user_id' => $userId, 'created_at' => now(), 'updated_at' => now()]
            );
        }
    }

    /**
     * Sign in with Apple: the client secret is a token (ES256) signed with the .p8 key of the Apple developer account,
     * valid for 10 minutes. Team ID, Key ID and Services ID come from the Theme Editor.
     */
    private function appleClientSecret(): string
    {
        $pem = $this->applePem($this->settings->get('apple_client_secret'));
        $key = $pem !== '' ? openssl_pkey_get_private($pem) : false;
        if ($key === false) {
            throw new \RuntimeException('The Apple private key (.p8) can not be read.');
        }
        $b64 = static fn (string $v): string => rtrim(strtr(base64_encode($v), '+/', '-_'), '=');
        $header = $b64((string) json_encode(['alg' => 'ES256', 'kid' => strtoupper(trim($this->settings->get('apple_key_id')))]));
        $now = time();
        $claims = $b64((string) json_encode([
            'iss' => strtoupper(trim($this->settings->get('apple_team_id'))),
            'iat' => $now,
            'exp' => $now + 600,
            'aud' => 'https://appleid.apple.com',
            'sub' => trim($this->settings->get('apple_client_id')),
        ]));
        if (! openssl_sign($header . '.' . $claims, $der, $key, OPENSSL_ALGO_SHA256)) {
            throw new \RuntimeException('The Apple client secret could not be signed.');
        }

        return $header . '.' . $claims . '.' . $b64(self::derToJose($der));
    }

    /** The .p8 key as pasted (also on one line, without the line breaks) back into PEM form. */
    private function applePem(string $raw): string
    {
        $body = preg_replace('/-----(BEGIN|END)[A-Z ]*-----|\s+/', '', $raw);
        if (! is_string($body) || $body === '' || ! preg_match('#^[A-Za-z0-9+/=]+$#', $body)) {
            return '';
        }

        return "-----BEGIN PRIVATE KEY-----\n" . chunk_split($body, 64, "\n") . "-----END PRIVATE KEY-----\n";
    }

    /** OpenSSL signs ECDSA in DER; JWT (ES256) wants the two 32 byte numbers R and S one after the other. */
    private static function derToJose(string $der): string
    {
        $pos = 2;
        if ((ord($der[1]) & 0x80) !== 0) {
            $pos += ord($der[1]) & 0x7F;
        }
        $parts = [];
        for ($i = 0; $i < 2; $i++) {
            $pos++; // 0x02 INTEGER
            $len = ord($der[$pos++]);
            $int = substr($der, $pos, $len);
            $pos += $len;
            $parts[] = str_pad(ltrim($int, "\x00"), 32, "\x00", STR_PAD_LEFT);
        }

        return $parts[0] . $parts[1];
    }

    /** @return array<string, mixed>|null */
    private function idTokenClaims(string $jwt): ?array
    {
        $parts = explode('.', $jwt);
        if (count($parts) !== 3) {
            return null;
        }
        $json = base64_decode(strtr($parts[1], '-_', '+/') . str_repeat('=', (4 - strlen($parts[1]) % 4) % 4), true);
        $claims = $json !== false ? json_decode($json, true) : null;

        return is_array($claims) ? $claims : null;
    }

    private function accountFail(string $message): RedirectResponse
    {
        return new RedirectResponse('/account?nexora_link_error=' . urlencode($message));
    }

    private function fail(string $message): RedirectResponse
    {
        return new RedirectResponse(\Pterodactyl\Nexora\CustomRoutes::url('login') . '?nexora_error=' . urlencode($message));
    }
}
