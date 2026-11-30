<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:ff776510e0
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Nexora\LocationFlags;
use Throwable;

/**
 * Admin -> Locations: the flag of every location. Administrators only.
 *
 *   GET  /nexora/api/admin/locations                    locations with their flag (auto / picked / uploaded)
 *   POST /nexora/api/admin/locations/{location}/flag    pick a country flag ("" = automatic from the short code)
 *   POST /nexora/api/admin/locations/{location}/upload  upload an own flag picture
 *   POST /nexora/api/admin/locations/{location}/reset   back to the automatic flag
 */
class AdminLocationsController extends Controller
{
    private function admin(Request $request): void
    {
        abort_unless((bool) $request->user()?->root_admin, 403, 'Administrators only.');
    }

    private function exists(int $location): object
    {
        $row = DB::table('locations')->where('id', $location)->first(['id', 'short', 'long']);
        abort_if($row === null, 404, 'Location not found.');

        return $row;
    }

    /** @return array<string, mixed> */
    private function out(object $l, ?array $manual = null, array $nodes = []): array
    {
        $flag = LocationFlags::resolve((int) $l->id, (string) $l->short, (string) ($l->long ?? ''), $manual);

        return [
            'id' => (int) $l->id,
            'short' => (string) $l->short,
            'long' => (string) ($l->long ?? ''),
            'nodes' => (int) ($nodes[$l->id] ?? 0),
            ...$flag,
        ];
    }

    public function index(Request $request): JsonResponse
    {
        $this->admin($request);

        $manual = LocationFlags::all();
        $nodes = DB::table('nodes')->select('location_id', DB::raw('count(*) as c'))->groupBy('location_id')->pluck('c', 'location_id')->all();
        $out = [];
        foreach (DB::table('locations')->orderBy('short')->get(['id', 'short', 'long']) as $l) {
            $out[] = $this->out($l, $manual, $nodes);
        }

        return new JsonResponse([
            'locations' => $out,
            'flags' => LocationFlags::available(),
            'defaults' => LocationFlags::DEFAULTS,
        ]);
    }

    public function save(Request $request, int $location): JsonResponse
    {
        $this->admin($request);
        $l = $this->exists($location);
        $data = $request->validate(['country' => ['nullable', 'string', 'max:2']]);
        $country = strtolower(trim((string) ($data['country'] ?? '')));
        if ($country !== '' && ! in_array($country, LocationFlags::available(), true)) {
            return new JsonResponse(['message' => 'There is no flag for that country.'], 422);
        }

        $current = LocationFlags::all()[$location] ?? ['country' => '', 'image' => ''];
        try {
            // "Automatic" ($country = '') clears the pick and the uploaded picture; a pick drops the picture too,
            // so what the admin chose last is what is shown.
            LocationFlags::set($location, $country, null);
            $this->forget($current['image']);
        } catch (Throwable) {
            return new JsonResponse(['message' => 'The flag could not be saved. Run "php artisan migrate" and try again.'], 503);
        }
        return new JsonResponse($this->out($l));
    }

    public function upload(Request $request, int $location): JsonResponse
    {
        $this->admin($request);
        $l = $this->exists($location);
        $request->validate(['file' => ['required', 'file', 'mimes:png,jpg,jpeg,webp,gif,svg', 'max:1024']]);

        $file = $request->file('file');
        $ext = strtolower($file->getClientOriginalExtension() ?: $file->extension());
        // 1.79.0: the file name decides the extension on disk, so only picture extensions are accepted (a picture
        // named "flag.html" passed the content check and was saved as a page in public/).
        $ext = $ext === 'jpeg' ? 'jpg' : $ext;
        abort_unless(in_array($ext, ['png', 'jpg', 'webp', 'gif', 'svg'], true), 422, 'Upload a PNG, JPG, WEBP, GIF or SVG picture.');
        if ($ext === 'svg') {
            // An SVG is code: refuse scripts and event handlers.
            // An SVG is code. A list of bad words can be tricked (entities, <animate>, <use href=data:...>), so the
            // file is rebuilt from a list of allowed drawing elements and attributes instead; anything else is dropped.
            $svg = LocationFlags::cleanSvg((string) file_get_contents($file->getRealPath()));
            if ($svg === null) {
                return new JsonResponse(['message' => 'This SVG could not be read or contains scripts, it cannot be used as a flag.'], 422);
            }
            file_put_contents($file->getRealPath(), $svg);
        } elseif (@getimagesize($file->getRealPath()) === false) {
            return new JsonResponse(['message' => 'This file is not a picture.'], 422);
        }

        $directory = public_path('nexora/flags/custom');
        if (! is_dir($directory)) {
            mkdir($directory, 0755, true);
        }
        $name = 'loc' . $location . '-' . Str::lower(Str::random(10)) . '.' . $ext;
        $file->move($directory, $name);

        $old = LocationFlags::all()[$location] ?? ['country' => '', 'image' => ''];
        try {
            LocationFlags::set($location, $old['country'], '/nexora/flags/custom/' . $name);
        } catch (Throwable) {
            @unlink($directory . '/' . $name);

            return new JsonResponse(['message' => 'The flag could not be saved. Run "php artisan migrate" and try again.'], 503);
        }
        $this->forget($old['image']);

        return new JsonResponse($this->out($l));
    }

    public function reset(Request $request, int $location): JsonResponse
    {
        $this->admin($request);
        $l = $this->exists($location);
        $old = LocationFlags::all()[$location] ?? ['country' => '', 'image' => ''];
        try {
            LocationFlags::set($location, null, null);
        } catch (Throwable) {
            return new JsonResponse(['message' => 'The flag could not be reset.'], 503);
        }
        $this->forget($old['image']);

        return new JsonResponse($this->out($l));
    }

    /** Deletes an uploaded flag file (only inside the custom folder). */
    private function forget(string $url): void
    {
        if (preg_match('~^/nexora/flags/custom/([A-Za-z0-9._-]+)$~', $url, $m)) {
            @unlink(public_path('nexora/flags/custom/' . $m[1]));
        }
    }
}
