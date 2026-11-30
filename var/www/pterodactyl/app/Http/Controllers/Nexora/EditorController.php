<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:51f41b6de6
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\View\View;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Nexora\AiAssistant;
use Pterodactyl\Nexora\AiException;
use Pterodactyl\Nexora\DemoTheme;
use Pterodactyl\Nexora\ThemeAi;
use Pterodactyl\Nexora\ThemeAiLocal;
use Pterodactyl\Nexora\ThemeAiMemory;
use Pterodactyl\Nexora\NexoraCss;
use Pterodactyl\Nexora\NexoraSchema;
use Pterodactyl\Nexora\NexoraSettings;
use Pterodactyl\Models\Egg;

/**
 * Backend of the admin "Theme Editor" (/nexora/editor). Every action is admin only, except for
 * the demo account when the admin lets it use the editor (Admin → Users → Demo Account, see
 * DemoTheme): it only gets the look settings, never secrets, addons, uploads, SEO or CSS.
 */
class EditorController extends Controller
{
    public function __construct(private NexoraSettings $settings) {}

    public function index(Request $request): View
    {
        $demo = $this->authorizeEditor($request);

        $values = $this->settings->all();
        if (! $demo) {
            // Shared demo theme: the admin edits their own theme, not what visitors changed.
            $values = array_merge($values, DemoTheme::adminValues());
        }
        foreach ($values as $key => $value) {
            if (str_ends_with($key, '_client_secret')) {
                $values[$key] = $value === '' ? '' : NexoraSettings::MASK;
            }
        }
        if ($demo) {
            // The demo account sees the real values only of what it may change; everything else
            // (addon setup, links, keys) shows the defaults.
            $values = array_merge(\Pterodactyl\Nexora\NexoraSchema::defaults(), array_intersect_key($values, array_flip(DemoTheme::allowedKeys())));
        }

        $callbacks = [];
        foreach (\Pterodactyl\Nexora\SocialProviders::ALL as $provider) {
            $callbacks[$provider] = url("/auth/social/{$provider}/callback");
        }
        $callbacks['gdrive'] = \Pterodactyl\Nexora\GoogleDrive::redirectUri();
        $callbacks['bm_stripe'] = url('/nexora/billing/webhook/stripe');
        $callbacks['bm_paypal'] = url('/nexora/billing/ipn/paypal');
        $callbacks['bm_paddle'] = url('/nexora/billing/webhook/paddle');
        $callbacks['bm_paddle_checkout'] = url('/nexora/billing/paddle');
        $callbacks['bm_tebex'] = url('/nexora/billing/webhook/tebex');

        $eggs = Egg::query()->orderBy('name')->get()
            ->map(function (Egg $egg): array {
                $nest = \Pterodactyl\Nexora\EggGroups::for((int) $egg->id);

                return ['id' => $egg->id, 'name' => $egg->name, 'nest' => $nest, 'kind' => \Pterodactyl\Nexora\EggKinds::detect((string) $egg->name, $nest)];
            })
            ->all();

        $nodes = [];
        try {
            if ($demo) {
                throw new \RuntimeException('not for the demo account');
            }
            $nodes = \Pterodactyl\Models\Node::query()->orderBy('name')->get(['id', 'name', 'fqdn'])
                ->map(fn ($n): array => ['id' => (int) $n->id, 'name' => (string) $n->name, 'fqdn' => (string) $n->fqdn])->all();
        } catch (\Throwable) {
            $nodes = [];
        }
        // Free Servers addon: locations with their flag and how many nodes they have.
        $locations = [];
        try {
            if ($demo) {
                throw new \RuntimeException('not for the demo account');
            }
            $nodeCounts = \Illuminate\Support\Facades\DB::table('nodes')->selectRaw('location_id, COUNT(*) as c')->groupBy('location_id')->pluck('c', 'location_id');
            $locations = \Illuminate\Support\Facades\DB::table('locations')->orderBy('short')->get(['id', 'short', 'long'])
                ->map(fn ($l): array => [
                    'id' => (int) $l->id, 'short' => (string) $l->short, 'long' => (string) ($l->long ?? ''),
                    'country' => \Pterodactyl\Nexora\FreeServers::country((string) $l->short),
                    'nodes' => (int) ($nodeCounts[$l->id] ?? 0),
                ])->all();
        } catch (\Throwable) {
            $locations = [];
        }
        $previewServer = '';
        try {
            $previewServer = $demo
                ? (string) (\Pterodactyl\Models\Server::query()->whereIn('id', \Pterodactyl\Nexora\Demo::config()['servers'])->orderBy('id')->value('uuidShort') ?? '')
                : (string) (\Pterodactyl\Models\Server::query()->orderBy('id')->value('uuidShort') ?? '');
        } catch (\Throwable) {
            $previewServer = '';
        }

        return view('nexora.editor', [
            'editor' => [
                'sections' => NexoraSchema::sections(),
                'presetGroups' => NexoraSchema::presetGroups(),
                'presets' => NexoraSchema::presets(),
                'looks' => NexoraSchema::looks(),
                // 1.77.0: real game logos for Theme Editor -> Addons.
                'gameLogos' => \Pterodactyl\Nexora\NexoraSettings::gameLogos($values ?? []),
                'lookKeys' => NexoraSchema::lookKeys(),
                'values' => $values,
                'eggs' => $eggs,
                'nodes' => $nodes,
                'locations' => $locations,
                'previewServer' => $previewServer,
                'eggImages' => $this->settings->eggImages(),
                'eggLogos' => $this->settings->eggLogos(),
                'eggKinds' => $this->settings->eggKinds(),
                'kinds' => \Pterodactyl\Nexora\EggKinds::all(),
                'callbacks' => $callbacks,
                'defaults' => NexoraSchema::defaults(),
                'fonts' => \Pterodactyl\Nexora\Fonts::catalog(),
                'version' => trim((string) @file_get_contents(storage_path('nexora/VERSION'))) ?: 'dev',
                'demo' => $demo ? DemoTheme::publicInfo() + ['allowed' => DemoTheme::allowedKeys(), 'sections' => DemoTheme::sections()] : null,
                // AI Designer (1.70.0): which AI service answers (set up in Addons -> AI Assistant).
                'ai' => $demo ? null : $this->aiInfo((int) $request->user()->id),
            ],
        ]);
    }

    /** @return array<string, mixed> */
    private function aiInfo(int $userId): array
    {
        $ai = AiAssistant::make();

        return [
            // What Nexora AI learned about this administrator (1.72.0).
            'memory' => ThemeAiMemory::for($userId)->summary(),
            'configured' => $ai->configured(),
            'provider' => $ai->provider(),
            'providerLabel' => AiAssistant::PROVIDERS[$ai->provider()][0],
            'model' => $ai->model(),
            'providers' => array_map(fn (array $p): string => $p[0], AiAssistant::PROVIDERS),
        ];
    }

    /**
     * POST /nexora/api/ai-design: the AI Designer. Sends the admin's wish with the editor's current values
     * to the AI and returns the checked settings to apply (nothing is saved here). Admins only.
     */
    public function aiDesign(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);
        $data = $request->validate([
            'message' => ['required', 'string', 'min:2', 'max:2000'],
            'history' => ['nullable', 'array', 'max:24'],
            'values' => ['nullable', 'array'],
            'ai' => ['nullable', 'array'],
            'engine' => ['nullable', 'string', 'in:builtin,service'],
            'last' => ['nullable', 'array', 'max:20'],
            'last.*' => ['string', 'max:60'],
        ]);

        // Nexora AI, built into the theme: no API key, no external service, nothing leaves the server.
        if (($data['engine'] ?? 'builtin') !== 'service') {
            $values = array_map(static fn ($v): string => is_scalar($v) ? (string) $v : '', array_intersect_key((array) ($data['values'] ?? []), NexoraSchema::defaults()));
            $values += array_map('strval', NexoraSchema::defaults());
            $memory = ThemeAiMemory::for((int) $request->user()->id);
            try {
                $answer = (new ThemeAiLocal())->design(trim((string) $data['message']), $values, $memory, array_values(array_filter((array) ($data['last'] ?? []), 'is_string')));
                $result = (new ThemeAi(AiAssistant::make()))->apply($answer, $values, true);
            } catch (\Throwable $e) {
                report($e);

                return new JsonResponse(['message' => 'Nexora AI could not finish this request. Please try again.'], 500);
            }
            // Every change counts a little for the taste; Undo takes it back (POST /api/ai-memory).
            if ($result['values'] !== []) {
                $memory->learn((array) ($answer['learn'] ?? []), 1.0);
            }
            $memory->save();
            $result['skipped'] = [];
            if (! empty($answer['action'])) {
                $result['action'] = $answer['action'];
            }

            return new JsonResponse($result + [
                'engine' => 'builtin',
                'learn' => $result['values'] !== [] ? (array) ($answer['learn'] ?? []) : [],
                'suggest' => array_slice((array) ($answer['suggest'] ?? []), 0, 6),
                'memory' => $memory->summary(),
            ]);
        }

        // The AI service: saved in Addons -> AI Assistant, or typed in the AI Designer and not saved yet.
        $override = array_intersect_key((array) ($data['ai'] ?? []), array_flip(['ai_provider', 'ai_api_key_client_secret', 'ai_base_url', 'ai_model']));
        $ai = AiAssistant::make()->with(array_filter($override, 'is_string'));
        if (! $ai->configured()) {
            return new JsonResponse(['message' => 'Set up the AI service first: pick a service and enter its API key.', 'setup' => true], 422);
        }

        try {
            $result = (new ThemeAi($ai))->design(
                trim((string) $data['message']),
                (array) ($data['history'] ?? []),
                (array) ($data['values'] ?? []),
                $this->settings->get('site_name') ?: (string) config('app.name', 'Pterodactyl')
            );
        } catch (AiException $e) {
            return new JsonResponse(['message' => $e->getMessage()], 502);
        } catch (\Throwable $e) {
            report($e);

            return new JsonResponse(['message' => 'The AI Designer could not finish this request. Please try again.'], 500);
        }
        $ai->count((int) $request->user()->id, (int) $result['tokens']);
        unset($result['tokens']);

        return new JsonResponse($result + ['engine' => 'service']);
    }

    /**
     * POST /nexora/api/ai-memory: the administrator undid a change (dislike), applied it again (like) or wants
     * Nexora AI to forget their taste. Admins only.
     */
    public function aiMemory(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);
        $data = $request->validate([
            'action' => ['required', 'string', 'in:like,dislike,forget'],
            'tokens' => ['nullable', 'array', 'max:20'],
            'tokens.*' => ['string', 'max:60'],
        ]);
        $memory = ThemeAiMemory::for((int) $request->user()->id);
        if ($data['action'] === 'forget') {
            $memory->forget();
        } else {
            $memory->learn(array_values(array_filter((array) ($data['tokens'] ?? []), 'is_string')), $data['action'] === 'like' ? 1.0 : -2.0);
        }
        $memory->save();

        return new JsonResponse(['memory' => $memory->summary()]);
    }

    public function save(Request $request): JsonResponse
    {
        $demo = $this->authorizeEditor($request);

        $values = $request->input('values', []);
        $values = is_array($values) ? $values : [];
        if ($demo) {
            DemoTheme::save($values, $this->settings);

            return new JsonResponse(['saved' => true, 'demo' => DemoTheme::mode()]);
        }
        $this->settings->save($values);
        DemoTheme::adminSaved();

        return new JsonResponse(['saved' => true]);
    }

    /** Builds the CSS for unsaved values so the editor preview can update live. */
    public function css(Request $request): JsonResponse
    {
        $demo = $this->authorizeEditor($request);

        $input = $request->input('values', []);
        if ($demo && is_array($input)) {
            $input = DemoTheme::filter($input);
        }
        $merged = array_merge($this->settings->all(), is_array($input) ? array_map(
            static fn ($v): string => is_scalar($v) ? (string) $v : '',
            $input
        ) : []);

        return new JsonResponse([
            'css' => NexoraCss::compile($merged),
            'config' => $this->settings->previewConfig($merged),
        ]);
    }

    /**
     * Sign In Page -> Background: YouTube video. Asks YouTube's oEmbed whether the video exists and
     * may be embedded, so the editor can say why the background stays empty instead of guessing:
     *   200 -> ok (title, channel, picture), 401/403 -> the owner turned embedding off,
     *   400/404 -> no such video (or private). Remembered for 10 minutes.
     */
    public function youtube(Request $request): JsonResponse
    {
        $this->authorizeEditor($request);

        $id = NexoraSettings::youtubeId((string) $request->input('value', ''));
        if ($id === '') {
            return new JsonResponse(['state' => 'invalid', 'id' => '']);
        }

        $result = \Illuminate\Support\Facades\Cache::remember('nexora:youtube:' . $id, 600, static function () use ($id): array {
            try {
                $response = \Illuminate\Support\Facades\Http::timeout(8)->acceptJson()->get('https://www.youtube.com/oembed', [
                    'url' => 'https://www.youtube.com/watch?v=' . $id,
                    'format' => 'json',
                ]);
            } catch (\Throwable) {
                return ['state' => 'unknown'];
            }
            $status = $response->status();
            if ($status === 200) {
                return [
                    'state' => 'ok',
                    'title' => mb_substr((string) $response->json('title', ''), 0, 200),
                    'author' => mb_substr((string) $response->json('author_name', ''), 0, 120),
                ];
            }
            if ($status === 401 || $status === 403) {
                return ['state' => 'blocked'];
            }
            if ($status === 400 || $status === 404) {
                return ['state' => 'missing'];
            }

            return ['state' => 'unknown'];
        });

        return new JsonResponse($result + ['id' => $id, 'thumb' => 'https://i.ytimg.com/vi/' . $id . '/mqdefault.jpg']);
    }

    public function reset(Request $request): JsonResponse
    {
        if ($this->authorizeEditor($request)) {
            // Demo account: only its own sandbox theme can be thrown away.
            abort_unless(DemoTheme::mode() === 'sandbox', 403, 'This action is disabled in the demo.');
            DemoTheme::clear();

            return new JsonResponse(['reset' => true]);
        }
        $this->settings->reset();
        DemoTheme::adminSaved();

        return new JsonResponse(['reset' => true]);
    }

    public function upload(Request $request): JsonResponse
    {
        $this->authorizeAdmin($request);

        if ($request->input('kind') === 'favicon') {
            // Favicons may also be .ico files (not covered by Laravel's "image" rule).
            $request->validate(['file' => ['required', 'file', 'mimes:png,ico,jpg,jpeg,webp,gif', 'max:2048']]);
        } else {
            $request->validate(['file' => ['required', 'file', 'image', 'mimes:png,jpg,jpeg,webp,gif', 'max:5120']]);
        }

        $file = $request->file('file');
        $directory = public_path('nexora/uploads');
        if (! is_dir($directory)) {
            mkdir($directory, 0755, true);
        }

        $name = Str::lower(Str::random(28)) . '.' . $file->extension();
        $file->move($directory, $name);

        return new JsonResponse(['url' => '/nexora/uploads/' . $name]);
    }

    private function authorizeAdmin(Request $request): void
    {
        abort_unless($request->user()?->root_admin, 403, 'Only administrators can use the theme editor.');
    }

    /** Admin (false) or the demo account with the editor switched on (true); anyone else gets a 403. */
    private function authorizeEditor(Request $request): bool
    {
        $user = $request->user();
        if ($user?->root_admin) {
            return false;
        }
        abort_unless(DemoTheme::editorAllowed($user), 403, 'Only administrators can use the theme editor.');

        return true;
    }
}
