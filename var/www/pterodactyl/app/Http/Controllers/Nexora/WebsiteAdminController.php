<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:cc84ba51b6
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Pterodactyl\Nexora\NexoraSettings;
use Pterodactyl\Nexora\Website;
use Pterodactyl\Http\Controllers\Controller;

/**
 * Admin → Manage Website (/?website=admin): the content of the All-in-One Website addon.
 */
class WebsiteAdminController extends Controller
{
    public function __construct(private Website $site, private NexoraSettings $settings) {}

    private function admin(Request $request): void
    {
        abort_unless((bool) $request->user()?->root_admin, 403, 'Only administrators can manage the website.');
        abort_unless(Website::ready(), 409, 'The website tables are missing. Run "php artisan migrate --force" on the panel.');
    }

    private function fail(string $message, int $status = 422): JsonResponse
    {
        return new JsonResponse(['errors' => [['code' => 'WebsiteException', 'status' => (string) $status, 'detail' => $message]], 'message' => $message], $status);
    }

    /** @return array<string, mixed> */
    private function pageRow(object $p): array
    {
        return [
            'id' => (int) $p->id,
            'slug' => (string) $p->slug,
            'title' => (string) $p->title,
            'type' => (string) $p->type,
            'content' => (string) ($p->content ?? ''),
            'url' => (string) $p->url,
            'new_tab' => (bool) $p->new_tab,
            'place' => (string) $p->place,
            'sort' => (int) $p->sort,
            'visible' => (bool) $p->visible,
        ];
    }

    /** @return array<string, mixed> */
    private function reviewRow(object $r): array
    {
        return [
            'id' => (int) $r->id,
            'user_id' => $r->user_id ? (int) $r->user_id : null,
            'name' => (string) $r->name,
            'subtitle' => (string) $r->subtitle,
            'avatar' => (string) $r->avatar,
            'rating' => (int) $r->rating,
            'text' => (string) $r->text,
            'approved' => (bool) $r->approved,
            'sort' => (int) $r->sort,
            'created_at' => $r->created_at ? \Carbon\CarbonImmutable::parse((string) $r->created_at)->toIso8601String() : null,
        ];
    }

    public function show(Request $request): JsonResponse
    {
        $this->admin($request);

        return new JsonResponse([
            'enabled' => $this->settings->bool('home_enabled'),
            'billing' => $this->settings->bool('bm_enabled'),
            'guest_redirect' => $this->settings->get('home_guest_redirect', '1') === '1',
            'site_name' => $this->settings->get('site_name') ?: (string) config('app.name', 'Pterodactyl'),
            'config' => $this->site->config(),
            'defaults' => Website::defaults(),
            'pages' => DB::table('nexora_pages')->orderBy('sort')->orderBy('id')->get()->map(fn ($p): array => $this->pageRow($p))->all(),
            'reviews' => DB::table('nexora_reviews')->orderBy('approved')->orderBy('sort')->orderByDesc('id')->get()->map(fn ($r): array => $this->reviewRow($r))->all(),
            'eggs' => DB::table('eggs')->orderBy('name')->get(['id', 'name'])->map(fn ($e): array => ['id' => (int) $e->id, 'name' => (string) $e->name])->all(),
            'socials' => Website::SOCIALS,
            // 1.8.38: website presets, the layouts of every section and the fonts for the titles.
            'presets' => Website::presets(),
            'variants' => Website::VARIANTS,
            'eyebrows' => Website::EYEBROWS,
            'fonts' => \Pterodactyl\Nexora\Fonts::options(['display', 'gaming', 'sans']),
            'kb' => \Pterodactyl\Nexora\HelpCenter::enabled($this->settings->all()),
            // 1.65.0: the games for sale, for the Game Slider (hero).
            'categories' => (function (): array {
                try {
                    return DB::table(\Pterodactyl\Nexora\BillingModule::T_CATEGORIES)->orderBy('sort')->orderBy('name')->get(['id', 'name', 'image', 'icon', 'visible'])
                        ->map(fn ($c): array => ['id' => (int) $c->id, 'name' => (string) $c->name, 'image' => (string) $c->image, 'icon' => (string) $c->icon, 'visible' => (bool) $c->visible])->all();
                } catch (\Throwable) {
                    return [];
                }
            })(),
        ]);
    }

    public function saveConfig(Request $request): JsonResponse
    {
        $this->admin($request);

        return new JsonResponse(['config' => $this->site->save((array) $request->input('config', []))]);
    }

    /**
     * 1.68.2: the live preview next to Manage Website. The unsaved settings are cleaned the same way as when saving
     * and kept for this administrator for 30 minutes; /home?nx-preview=1 then shows them. Nothing is published.
     */
    public function preview(Request $request): JsonResponse
    {
        $this->admin($request);
        Cache::put(Website::draftKey((int) $request->user()->id), Website::clean((array) $request->input('config', [])), 1800);

        return new JsonResponse(['ok' => true]);
    }

    public function toggle(Request $request): JsonResponse
    {
        $this->admin($request);
        $values = [];
        if ($request->has('enabled')) {
            $values['home_enabled'] = $request->boolean('enabled') ? '1' : '0';
        }
        if ($request->has('guest_redirect')) {
            $values['home_guest_redirect'] = $request->boolean('guest_redirect') ? '1' : '0';
        }
        $this->settings->save($values);

        return new JsonResponse(['enabled' => $this->settings->bool('home_enabled'), 'guest_redirect' => $this->settings->get('home_guest_redirect', '1') === '1']);
    }

    public function savePage(Request $request): JsonResponse
    {
        $this->admin($request);
        $data = $request->validate([
            'id' => ['nullable', 'integer'],
            'title' => ['required', 'string', 'max:120'],
            'slug' => ['nullable', 'string', 'max:80'],
            'type' => ['required', 'in:page,redirect'],
            'content' => ['nullable', 'string', 'max:200000'],
            'url' => ['nullable', 'string', 'max:500'],
            'new_tab' => ['boolean'],
            'place' => ['required', 'in:none,navbar,footer,both'],
            'sort' => ['nullable', 'integer', 'min:0', 'max:10000'],
            'visible' => ['boolean'],
        ]);
        $slug = Str::slug((string) ($data['slug'] ?? '') !== '' ? (string) $data['slug'] : $data['title']);
        if ($slug === '' || in_array($slug, ['reviews'], true)) {
            return $this->fail('Pick another address for the page.');
        }
        if (DB::table('nexora_pages')->where('slug', $slug)->when(! empty($data['id']), fn ($q) => $q->where('id', '!=', $data['id']))->exists()) {
            return $this->fail('A page with the address /home/' . $slug . ' already exists.');
        }
        $url = Website::url($data['url'] ?? '');
        if ($data['type'] === 'redirect' && $url === '') {
            return $this->fail('Enter where the redirect goes (https://… or /path).');
        }
        $row = [
            'slug' => $slug,
            'title' => trim(strip_tags($data['title'])),
            'type' => $data['type'],
            'content' => $data['type'] === 'page' ? (string) ($data['content'] ?? '') : null,
            'url' => $data['type'] === 'redirect' ? $url : '',
            'new_tab' => (bool) ($data['new_tab'] ?? false),
            'place' => $data['place'],
            'sort' => (int) ($data['sort'] ?? 0),
            'visible' => (bool) ($data['visible'] ?? true),
            'updated_at' => now(),
        ];
        if (! empty($data['id'])) {
            DB::table('nexora_pages')->where('id', $data['id'])->update($row);
            $id = (int) $data['id'];
        } else {
            $id = (int) DB::table('nexora_pages')->insertGetId($row + ['created_at' => now()]);
        }

        return new JsonResponse(['page' => $this->pageRow(DB::table('nexora_pages')->find($id))]);
    }

    public function deletePage(Request $request, int $id): JsonResponse
    {
        $this->admin($request);
        DB::table('nexora_pages')->where('id', $id)->delete();

        return new JsonResponse(['deleted' => true]);
    }

    public function saveReview(Request $request): JsonResponse
    {
        $this->admin($request);
        $data = $request->validate([
            'id' => ['nullable', 'integer'],
            'name' => ['required', 'string', 'max:60'],
            'subtitle' => ['nullable', 'string', 'max:80'],
            'avatar' => ['nullable', 'string', 'max:500'],
            'rating' => ['required', 'integer', 'min:1', 'max:5'],
            'text' => ['required', 'string', 'max:600'],
            'approved' => ['boolean'],
            'sort' => ['nullable', 'integer', 'min:0', 'max:10000'],
        ]);
        $avatar = trim((string) ($data['avatar'] ?? ''));
        $row = [
            'name' => trim(strip_tags($data['name'])),
            'subtitle' => trim(strip_tags((string) ($data['subtitle'] ?? ''))),
            'avatar' => preg_match('~^(/nexora/[A-Za-z0-9/._-]+|https?://[^\s"\'<>()]+)$~i', $avatar) ? $avatar : '',
            'rating' => (int) $data['rating'],
            'text' => trim(strip_tags($data['text'])),
            'approved' => (bool) ($data['approved'] ?? true),
            'sort' => (int) ($data['sort'] ?? 0),
            'updated_at' => now(),
        ];
        if (! empty($data['id'])) {
            DB::table('nexora_reviews')->where('id', $data['id'])->update($row);
            $id = (int) $data['id'];
        } else {
            $id = (int) DB::table('nexora_reviews')->insertGetId($row + ['created_at' => now()]);
        }
        Website::flushCache();

        return new JsonResponse(['review' => $this->reviewRow(DB::table('nexora_reviews')->find($id))]);
    }

    public function deleteReview(Request $request, int $id): JsonResponse
    {
        $this->admin($request);
        DB::table('nexora_reviews')->where('id', $id)->delete();
        Website::flushCache();

        return new JsonResponse(['deleted' => true]);
    }
}
