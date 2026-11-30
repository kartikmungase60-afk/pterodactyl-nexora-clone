<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:7ce5174dd5
 */

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Nexora;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Nexora\NexoraSchema;
use Pterodactyl\Nexora\NexoraSettings;
use Throwable;

/**
 * Small per-user settings that follow the user to every device.
 *
 *   GET  /nexora/api/prefs/{key}
 *   POST /nexora/api/prefs/{key}   {value}   (null removes it)
 *
 *   server_menu       order and collapsed groups of the server menu in the sidebar
 *   overview_layout   the user's own arrangement of the server Overview blocks (only when the admin
 *                     allows it: Theme Editor -> Layout -> Overview Page -> Let Users Arrange)
 *   language          the theme language the user picked (1.55.0: first set from the sign up country)
 *   country           the country chosen on the sign up form (1.55.0)
 *   card_style        the user's own server card style on the dashboard (1.57.0)
 */
class PrefsController extends Controller
{
    private const string TABLE = 'nexora_user_prefs';

    private const array KEYS = ['server_menu', 'overview_layout', 'language', 'country', 'card_style'];

    public function show(Request $request, string $key): JsonResponse
    {
        abort_unless(in_array($key, self::KEYS, true), 404);
        try {
            $raw = DB::table(self::TABLE)->where('user_id', $request->user()->id)->where('key', $key)->value('value');
        } catch (Throwable) {
            $raw = null;
        }

        return new JsonResponse(['value' => $raw === null ? null : json_decode((string) $raw, true)]);
    }

    public function save(Request $request, string $key): JsonResponse
    {
        abort_unless(in_array($key, self::KEYS, true), 404);
        $value = $request->input('value');
        $where = ['user_id' => $request->user()->id, 'key' => $key];
        if ($key === 'overview_layout' && $value !== null) {
            // Without the admin's permission nothing is stored (resetting is always allowed).
            abort_unless(app(NexoraSettings::class)->bool('ov_user_move'), 403, 'Moving the Overview blocks is turned off.');
        }
        if ($value === null) {
            DB::table(self::TABLE)->where($where)->delete();

            return new JsonResponse(['value' => null]);
        }
        $json = json_encode($this->clean($key, $value));
        abort_if($json === false || strlen($json) > 8000, 422, 'This setting is too large.');
        DB::table(self::TABLE)->updateOrInsert($where, ['value' => $json, 'updated_at' => now(), 'created_at' => now()]);

        return new JsonResponse(['value' => json_decode($json, true)]);
    }

    /**
     * Overview layout: {blocks: [{id, on, span}]}. Only known blocks, each once, spans from the
     * allowed list. The admin's switches decide at display time what the user may hide or resize.
     */
    private function cleanOverview(mixed $value): array
    {
        $known = [];
        foreach (NexoraSchema::overviewBlocks() as $b) {
            $known[$b['id']] = true;
        }
        $seen = [];
        $blocks = [];
        foreach (array_slice(is_array($value['blocks'] ?? null) ? $value['blocks'] : [], 0, 20) as $item) {
            $id = is_array($item) && is_string($item['id'] ?? null) ? $item['id'] : '';
            if (! isset($known[$id]) || isset($seen[$id])) {
                continue;
            }
            $seen[$id] = true;
            $row = ['id' => $id, 'on' => filter_var($item['on'] ?? true, FILTER_VALIDATE_BOOLEAN)];
            $span = (int) ($item['span'] ?? 0);
            if (in_array($span, [3, 4, 6, 8, 12], true)) {
                $row['span'] = $span;
            }
            $blocks[] = $row;
        }

        return ['blocks' => $blocks];
    }

    /** Keeps only the expected shape: {groups: [{id, items: [id]}], collapsed: [id]}. */
    private function clean(string $key, mixed $value): mixed
    {
        if ($key === 'language') {
            abort_unless(is_string($value) && in_array($value, NexoraSettings::LANGUAGE_CODES, true), 422, 'Unknown language.');

            return $value;
        }
        if ($key === 'card_style') {
            abort_unless(is_string($value) && in_array($value, NexoraSettings::CARD_STYLES, true), 422, 'Unknown card style.');

            return $value;
        }
        if ($key === 'country') {
            abort_unless(is_string($value) && \Pterodactyl\Nexora\Countries::valid($value), 422, 'Unknown country.');

            return $value;
        }
        if ($key === 'overview_layout') {
            return $this->cleanOverview($value);
        }

        $id = static fn ($v): ?string => is_string($v) && preg_match('/^[a-z0-9_-]{1,40}$/', $v) ? $v : null;
        $groups = [];
        foreach (array_slice(is_array($value['groups'] ?? null) ? $value['groups'] : [], 0, 30) as $g) {
            $gid = $id($g['id'] ?? null);
            if ($gid === null) {
                continue;
            }
            $items = array_values(array_filter(array_map($id, array_slice(is_array($g['items'] ?? null) ? $g['items'] : [], 0, 60))));
            $groups[] = ['id' => $gid, 'items' => $items];
        }
        $collapsed = array_values(array_filter(array_map($id, array_slice(is_array($value['collapsed'] ?? null) ? $value['collapsed'] : [], 0, 30))));

        return ['groups' => $groups, 'collapsed' => $collapsed];
    }
}
