<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:01aa2e9d5c
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\View\View;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Models\Server;
use Pterodactyl\Nexora\EggKinds;
use Pterodactyl\Nexora\Fonts;
use Pterodactyl\Nexora\NexoraSettings;
use Pterodactyl\Nexora\Subdomains;
use Pterodactyl\Nexora\Watchdog;
use Throwable;

/**
 * Public Status Page (1.8.29, Theme Editor → Addons → Public Status Page). No account needed.
 *
 *   GET /status/{slug}              the page
 *   GET /status/{slug}.json         the same data for bots and websites
 *   GET /status/{slug}/banner.svg   a 560 × 96 image for websites, forums and Discord
 *
 * Everything comes from what the watchdog stored in the last minute: opening the page never reaches the node.
 */
class StatusPageController extends Controller
{
    public function __construct(private NexoraSettings $settings) {}

    public function page(string $slug): View
    {
        $data = $this->data($slug);
        $s = $this->settings->all();
        $font = (string) ($s['font'] ?? 'jakarta');
        $light = ($s['default_mode'] ?? 'dark') === 'light';
        $pick = static fn (string $key, string $fallback): string => preg_match('/^#[0-9a-fA-F]{6}$/', (string) ($s[$key] ?? '')) ? (string) $s[$key] : $fallback;

        return view('nexora.status', [
            'd' => $data,
            'site' => [
                'name' => (string) ($s['site_name'] ?? '') ?: (string) config('app.name', 'Pterodactyl'),
                'logo' => $light && ($s['logo_light'] ?? '') !== '' ? (string) $s['logo_light'] : (string) ($s['logo_dark'] ?? ''),
                'home' => ($s['home_enabled'] ?? '0') === '1' ? '/home' : '/',
                'brand' => ($s['status_brand'] ?? '1') === '1',
                'index' => ($s['status_index'] ?? '0') === '1',
            ],
            'colors' => [
                'primary' => $pick('color_primary', '#7c5cff'),
                'background' => $light ? $pick('light_background', '#f3f6fb') : $pick('color_background', '#07090f'),
                'card' => $light ? $pick('light_card', '#ffffff') : $pick('color_card', '#0d1220'),
                'border' => $light ? $pick('light_border', '#d8e0ec') : $pick('color_border', '#1f2a40'),
                'foreground' => $light ? $pick('light_foreground', '#0f172a') : $pick('color_foreground', '#eef2ff'),
                'muted' => $light ? $pick('light_muted', '#5b6577') : $pick('color_muted', '#8a94ab'),
                'mode' => $light ? 'light' : 'dark',
            ],
            'fontFace' => Fonts::face($font),
            'fontStack' => Fonts::stack($font) ?? 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
        ]);
    }

    public function json(string $slug): JsonResponse
    {
        $d = $this->data($slug);
        unset($d['events'], $d['look']);

        return (new JsonResponse($d))->header('Access-Control-Allow-Origin', '*')->header('Cache-Control', 'public, max-age=30');
    }

    public function banner(string $slug): Response
    {
        $d = $this->data($slug);
        $svg = view('nexora.status-banner', ['d' => $d, 'primary' => preg_match('/^#[0-9a-fA-F]{6}$/', (string) $this->settings->get('color_primary')) ? $this->settings->get('color_primary') : '#7c5cff'])->render();

        return new Response($svg, 200, [
            'Content-Type' => 'image/svg+xml; charset=utf-8',
            'Cache-Control' => 'public, max-age=60',
            'Access-Control-Allow-Origin' => '*',
            'X-Content-Type-Options' => 'nosniff',
            'Content-Security-Policy' => "default-src 'none'; style-src 'unsafe-inline'; img-src data:",
        ]);
    }

    /** @return array<string, mixed> */
    private function data(string $slug): array
    {
        abort_unless(Watchdog::enabled() && $this->settings->bool('status_pages'), 404);

        return Cache::remember('nexora:status:' . $slug, 30, function () use ($slug): array {
            $row = DB::table(Watchdog::TABLE)->where('status_slug', $slug)->where('status_page', true)->first();
            abort_if($row === null, 404);
            /** @var Server|null $server */
            $server = Server::query()->with('allocation')->find($row->server_id);
            abort_if($server === null || ! Watchdog::statusFor((int) $server->egg_id), 404);

            $kind = EggKinds::describe(Watchdog::kindOf($server));
            try {
                $egg = DB::table('eggs')->where('id', $server->egg_id)->first(['name']);
                $look = $this->settings->eggLook((int) $server->egg_id, (string) ($egg->name ?? ''), '', (string) ($server->image ?? ''));
            } catch (Throwable) {
                $look = ['image' => '', 'logo' => '', 'kind' => $kind];
            }
            $own = (string) $this->settings->get('game_logo_' . $kind['id']);
            $history = Watchdog::history((int) $server->id);
            $peak = max(array_merge([0], array_column($history['hours'], 'players')));
            $incidents = array_values(array_filter(Watchdog::events((int) $server->id, 40), static fn (array $e): bool => in_array($e['type'], ['crash', 'freeze', 'recovered'], true)));

            return [
                'name' => (string) $server->name,
                'slug' => $slug,
                'text' => (string) $row->status_text,
                'game' => ['id' => $kind['id'], 'label' => $kind['label']],
                'state' => Watchdog::publicState($row),
                'players' => (bool) $row->status_players && $row->players !== null ? (int) $row->players : null,
                'players_peak_24h' => (bool) $row->status_players ? $peak : null,
                'address' => (bool) $row->status_address ? $this->address($server) : null,
                'uptime' => ['24h' => $history['uptime24h'], '7d' => $history['uptime7d'], '30d' => $history['uptime30d']],
                'days' => array_map(static fn (array $b): array => ['date' => substr($b['at'], 0, 10), 'status' => $b['status'], 'up' => $b['up'], 'down' => $b['down']], $history['days']),
                'hours' => array_map(static fn (array $b): array => ['at' => $b['at'], 'status' => $b['status'], 'players' => $b['players']], $history['hours']),
                'since' => $row->last_running_at && Watchdog::publicState($row) === 'online' ? Carbon::parse($row->last_running_at)->toIso8601String() : null,
                'events' => array_slice($incidents, 0, 6),
                'look' => [
                    'logo' => $own !== '' ? $own : ((string) ($look['logo'] ?? '') !== '' ? (string) $look['logo'] : (string) ($kind['official'] ?? '')),
                    'image' => (string) ($look['image'] ?? ''),
                    'from' => (string) ($kind['from'] ?? '#334155'),
                    'to' => (string) ($kind['to'] ?? '#0f172a'),
                ],
                'updated_at' => $row->checked_at ? Carbon::parse($row->checked_at)->toIso8601String() : null,
            ];
        });
    }

    /** The address players use: the server's subdomain (Subdomains addon), the IP alias, or IP:port. */
    private function address(Server $server): string
    {
        try {
            $sub = Subdomains::make();
            if ($sub->enabledFor((int) $server->egg_id)) {
                $row = DB::table(Subdomains::TABLE)->where('server_id', $server->id)->orderBy('id')->first();
                if ($row) {
                    $address = (string) ($sub->format($row)['address'] ?? '');
                    if ($address !== '') {
                        return $address;
                    }
                }
            }
        } catch (Throwable) {
        }
        $allocation = $server->allocation;
        if ($allocation === null) {
            return '';
        }

        return ($allocation->ip_alias ?: $allocation->ip) . ':' . $allocation->port;
    }
}
