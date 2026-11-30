<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:112f73ecb0
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\View\View;
use Pterodactyl\Nexora\BillingModule;
use Pterodactyl\Nexora\Demo;
use Pterodactyl\Nexora\HelpCenter;
use Pterodactyl\Nexora\NexoraSettings;
use Pterodactyl\Nexora\Website;
use Pterodactyl\Http\Controllers\Controller;
use Throwable;

/**
 * All-in-One Website addon, the public side:
 *   GET  /home          the website (guests are sent here from "/")
 *   GET  /home/<slug>   a custom page, or a redirect
 *   POST /home/reviews  a review from a signed in customer (shown after an admin approves it)
 */
class WebsiteController extends Controller
{
    public function __construct(private Website $site) {}

    /** @return array<string, mixed> what every page of the website needs */
    private function shared(Request $request, array $config): array
    {
        $user = $request->user();
        $s = $this->site->settings();
        $me = null;
        if ($user !== null) {
            $full = trim(((string) ($user->name_first ?? '')) . ' ' . ((string) ($user->name_last ?? '')));
            $me = [
                'name' => $full !== '' ? $full : (string) $user->username,
                'username' => (string) $user->username,
                'avatar' => AccountController::avatarFor((int) $user->id),
                'initials' => mb_strtoupper(mb_substr($full !== '' ? $full : (string) $user->username, 0, 1) . (str_contains($full, ' ') ? mb_substr((string) strrchr($full, ' '), 1, 1) : '')),
                'admin' => (bool) $user->root_admin,
            ];
        }

        // Language switcher (Theme Editor → Dashboard → Languages): same list and default as the panel.
        $langList = [];
        $langOn = false;
        try {
            $langOn = $s->bool('language_switcher');
            $savedLangs = (string) $s->get('languages_enabled');
            $langList = $savedLangs === 'en,sr,hr,de,es,fr,ru,it,pt,pl,tr,nl,ro,bg,uk,cs,hu'
                ? NexoraSettings::LANGUAGE_CODES
                : array_values(array_intersect(array_map('trim', explode(',', $savedLangs)), NexoraSettings::LANGUAGE_CODES));
            $langList = $langList === [] ? NexoraSettings::LANGUAGE_CODES : $langList;
            $langDefault = in_array($s->get('default_language', 'en'), NexoraSettings::LANGUAGE_CODES, true) ? $s->get('default_language', 'en') : 'en';
            if (! in_array($langDefault, $langList, true)) {
                array_unshift($langList, $langDefault);
            }
        } catch (Throwable) {
            $langOn = false;
            $langDefault = 'en';
        }

        return [
            'langSwitch' => $langOn && count($langList) > 1,
            'langList' => $langList,
            'langDefault' => $langDefault ?? 'en',
            'config' => $config,
            'name' => $this->site->siteName($config),
            'brandText' => $this->site->brandText($config),
            'logo' => $this->site->logo(),
            'logoLight' => $this->site->logoLight(),
            // No uploaded logo: initials / icon badge or only the name (Theme Editor -> Brand -> Brand Name Style).
            'brandMark' => trim((string) $s->get('logo_dark')) !== '' ? null : \Pterodactyl\Nexora\NexoraSettings::brandMark($s->all()),
            'pages' => $this->site->pages(),
            'me' => $me,
            'register' => $s->bool('register_enabled'),
            'css' => \Pterodactyl\Nexora\NexoraCss::build($s->all()),
            'mode' => $s->get('default_mode', 'dark'),
            'favicon' => $s->get('seo_favicon') !== '' ? $s->get('seo_favicon') : '/nexora/favicon.png',
            'demo' => Demo::isDemoAccount($user),
            // 1.8.38 Help Center addon: "Help Center" in the menu of the website.
            'kbNav' => HelpCenter::enabled($s->all()) && $s->get('kb_nav', '1') === '1' ? ($s->get('kb_title') ?: 'Help Center') : null,
        ];
    }

    public function home(Request $request): View|RedirectResponse|\Illuminate\Http\Response
    {
        // 1.68.2: Admin -> Manage Website shows /home?nx-preview=1 next to the settings: an administrator sees the
        // unsaved changes there (even while the website is still off). Everybody else gets the normal website.
        $config = $this->site->config();
        $preview = false;
        if ($request->query('nx-preview') !== null && (bool) $request->user()?->root_admin) {
            $draft = Cache::get(Website::draftKey((int) $request->user()->id));
            if (is_array($draft)) {
                $config = $draft;
            }
            $preview = true;
        }
        if (! $preview && ! $this->site->enabled()) {
            return redirect('/');
        }
        $bm = BillingModule::make();
        $catalog = [];
        // 1.8.47: why there are no plans, so the page can say it: the Billing Module is off, or it has nothing for sale.
        $billingOn = $bm->enabled();
        if ($billingOn) {
            try {
                $catalog = array_values(array_filter($bm->catalog(), fn (array $c): bool => $c['items'] !== []));
            } catch (Throwable) {
                $catalog = [];
            }
        }
        $billingState = ! $billingOn ? 'off' : ($catalog === [] ? 'empty' : 'ready');

        // Real numbers for the hero (cached for 5 minutes).
        $totals = ['servers' => 0, 'users' => 0];
        try {
            $totals = Cache::remember('nexora:home:totals', 300, fn (): array => [
                'servers' => (int) DB::table('servers')->count(),
                'users' => (int) DB::table('users')->count(),
            ]);
        } catch (Throwable) {
            // keep zeros
        }

        // 1.65.0: Game Slider hero, one slide per game for sale.
        $slides = [];
        if (($config['hero']['layout'] ?? '') === 'slider') {
            try {
                $slides = $this->site->slides($config, $catalog, $bm->currency(), $request->user() !== null);
            } catch (Throwable) {
                $slides = [];
            }
        }

        $page = view('nexora.home.home', $this->shared($request, $config) + [
            'slides' => $slides,
            'totals' => $totals,
            'catalog' => $catalog,
            'billingState' => $billingState,
            'isAdmin' => (bool) $request->user()?->root_admin,
            'currency' => $bm->currency(),
            // 1.8.38: kept for a minute (the live preview of the editor always reads them fresh).
            'games' => $preview ? $this->site->games($config) : Website::cached('games:' . md5(json_encode($config['games'] ?? [])), 60, fn (): array => $this->site->games($config)),
            'locations' => $preview ? $this->site->locations() : Website::cached('locations', 120, fn (): array => $this->site->locations()),
            'reviews' => $preview ? $this->site->reviews() : Website::cached('reviews', 60, fn (): array => $this->site->reviews()),
            'signedIn' => $request->user() !== null,
            'flash' => (string) $request->session()->pull('nexora_review', ''),
            // 1.8.38: the Help Center section of the home page (only while the addon is on).
            'kb' => HelpCenter::enabled($this->site->settings()->all()) ? HelpCenter::data($this->site->settings()->all()) : null,
        ]);

        return $preview ? response($page->render(), 200, ['Cache-Control' => 'no-store']) : $page;
    }

    /**
     * 1.65.0: the Cookie Policy (Theme Editor -> Addons -> Cookie Consent). With the website design when the
     * All-in-One Website is on, otherwise a simple page in the theme colours. Public, no sign in.
     */
    public function cookiePolicy(Request $request): View
    {
        $s = $this->site->settings()->all();
        $html = Website::markdown(\Pterodactyl\Nexora\Consent::policyText($s));
        $title = trim(strip_tags((string) ($s['consent_policy_label'] ?? ''))) ?: 'Cookie Policy';
        if ($this->site->enabled()) {
            return view('nexora.home.page', $this->shared($request, $this->site->config()) + [
                'page' => ['title' => $title, 'html' => $html, 'updated' => ''],
            ]);
        }

        return view('nexora.cookie-policy', [
            'title' => $title,
            'html' => $html,
            'name' => (string) ($s['site_name'] ?? '') ?: (string) config('app.name', 'Pterodactyl'),
            'css' => \Pterodactyl\Nexora\NexoraCss::build($s),
        ]);
    }

    /**
     * 1.8.38 Help Center addon: the knowledge base (/home/help) and one article (/home/help/<slug>). In the design of
     * the website; it also works while the All-in-One Website itself is off (then only the Help Center is in the menu).
     */
    public function help(Request $request, ?string $slug = null): View|RedirectResponse
    {
        $all = $this->site->settings()->all();
        if (! HelpCenter::enabled($all)) {
            return redirect($this->site->enabled() ? '/home' : '/');
        }
        $kb = HelpCenter::data($all);
        $article = null;
        if ($slug !== null) {
            foreach ($kb['articles'] as $a) {
                if ($a['slug'] === $slug) {
                    $article = $a;
                    break;
                }
            }
            abort_if($article === null, 404);
            $article['html'] = Website::markdown($article['body']);
            $article['minutes'] = HelpCenter::minutes($article['body']);
        }
        $cats = [];
        foreach ($kb['categories'] as $c) {
            $cats[$c['id']] = $c + ['articles' => []];
        }
        foreach ($kb['articles'] as $a) {
            if (isset($cats[$a['cat']])) {
                $cats[$a['cat']]['articles'][] = $a;
            }
        }
        // The search runs in the browser on titles and a plain text version of every article.
        $index = array_map(fn (array $a): array => [
            't' => $a['title'], 's' => $a['slug'], 'c' => $cats[$a['cat']]['title'] ?? '', 'x' => HelpCenter::plain($a['body'], 1500),
        ], $kb['articles']);
        $title = (string) ($all['kb_title'] ?? '') ?: 'Help Center';

        return view('nexora.home.help', $this->shared($request, $this->site->config()) + [
            'kbOnly' => ! $this->site->enabled(),
            'kbActive' => true,
            'kbTitle' => $title,
            'kbSubtitle' => (string) ($all['kb_subtitle'] ?? ''),
            'kbSearch' => ($all['kb_search'] ?? '1') === '1',
            'kbContact' => ['label' => trim((string) ($all['kb_contact_label'] ?? '')), 'url' => Website::url($all['kb_contact_url'] ?? '')],
            'kbCats' => array_values(array_filter($cats, fn (array $c): bool => $c['articles'] !== [])),
            'kbPopular' => array_slice(array_values(array_filter($kb['articles'], fn (array $a): bool => $a['popular'])), 0, 6),
            'kbIndex' => $index,
            'kbQuery' => mb_substr(trim((string) $request->query('q', '')), 0, 80),
            'article' => $article,
            'articleCat' => $article !== null ? ($cats[$article['cat']] ?? null) : null,
            'pageTitle' => ($article !== null ? $article['title'] . ' · ' : '') . $title,
        ]);
    }

    public function helpArticle(Request $request, string $slug): View|RedirectResponse
    {
        return $this->help($request, $slug);
    }

    /** /help and /help/<slug>: short addresses of the Help Center. */
    public function helpRedirect(?string $slug = null): RedirectResponse
    {
        return redirect('/home/help' . ($slug !== null ? '/' . $slug : ''), 301);
    }

    public function page(Request $request, string $slug): View|RedirectResponse
    {
        if (! $this->site->enabled()) {
            return redirect('/');
        }
        $page = DB::table('nexora_pages')->where('slug', $slug)->where('visible', true)->first();
        abort_if($page === null, 404);
        if ($page->type === 'redirect') {
            $url = Website::url($page->url);

            return redirect($url !== '' ? $url : '/home');
        }

        return view('nexora.home.page', $this->shared($request, $this->site->config()) + [
            'page' => [
                'title' => (string) $page->title,
                'html' => Website::markdown((string) ($page->content ?? '')),
                'updated' => $page->updated_at ? \Carbon\CarbonImmutable::parse((string) $page->updated_at)->format('F j, Y') : '',
            ],
        ]);
    }

    public function review(Request $request): RedirectResponse|JsonResponse
    {
        abort_unless($this->site->enabled() && $this->site->config()['reviews']['submit'], 404);
        $user = $request->user();
        abort_if($user === null, 403, 'Sign in to write a review.');
        abort_if(Demo::isDemoAccount($user), 403, 'The demo account can not write reviews.');
        abort_unless(\Pterodactyl\Nexora\Roles::can($user, 'website.review'), 403, 'Your role can not write reviews.');
        $data = $request->validate([
            'rating' => ['required', 'integer', 'min:1', 'max:5'],
            'text' => ['required', 'string', 'min:10', 'max:600'],
            'subtitle' => ['nullable', 'string', 'max:80'],
        ]);
        // One review per customer; a new one replaces the old one and waits for approval again.
        $full = trim(((string) ($user->name_first ?? '')) . ' ' . ((string) ($user->name_last ?? '')));
        $row = [
            'name' => mb_substr($full !== '' ? $full : (string) $user->username, 0, 60),
            'subtitle' => mb_substr(strip_tags(trim((string) ($data['subtitle'] ?? ''))), 0, 80),
            'rating' => (int) $data['rating'],
            'text' => mb_substr(strip_tags(trim($data['text'])), 0, 600),
            'approved' => false,
            'updated_at' => now(),
        ];
        if (Schema::hasTable('nexora_reviews')) {
            DB::table('nexora_reviews')->updateOrInsert(['user_id' => (int) $user->id], $row + ['created_at' => now()]);
        }
        $request->session()->put('nexora_review', 'Thank you! Your review is shown as soon as it is approved.');

        return redirect('/home#reviews');
    }
}
