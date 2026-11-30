<?php

/*
 * Nexora Premium Pterodactyl V2 Theme - Copyright (c) 2026 Pteromarket & WajFay, https://pteromarket.com - All rights reserved.
 * Proprietary software. Licensed, not sold. One license = one panel. Redistribution or resale is prohibited.
 * nx-wm:f046480d6b
 */

declare(strict_types=1);

namespace Pterodactyl\Nexora;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Throwable;

/**
 * 1.8.22: how many people tried the demo (Admin → Users → Demo Account → Visitors).
 * One row per day: every "Try the demo" sign in, and how many different visitors (a salted hash of the
 * IP address is kept for that day only, in the cache; no IP address is stored in the database).
 */
final class DemoStats
{
    public const string TABLE = 'nexora_demo_visits';

    public static function record(?string $ip): void
    {
        try {
            $day = now()->toDateString();
            $hash = hash('sha256', $day . '|' . (string) $ip . '|' . (string) config('app.key'));
            $first = Cache::add('nexora:demo-visit:' . $hash, 1, now()->endOfDay());
            $updated = DB::table(self::TABLE)->where('day', $day)->update([
                'visits' => DB::raw('visits + 1'),
                'uniques' => DB::raw('uniques + ' . ($first ? 1 : 0)),
            ]);
            if ($updated === 0) {
                DB::table(self::TABLE)->insertOrIgnore(['day' => $day, 'visits' => 1, 'uniques' => $first ? 1 : 0]);
            }
        } catch (Throwable) {
            // statistics never block the demo
        }
    }

    /** @return array{today: int, week: int, month: int, total: int, uniques_month: int, days: list<array{day: string, visits: int, uniques: int}>, last: string|null} */
    public static function summary(): array
    {
        $empty = ['today' => 0, 'week' => 0, 'month' => 0, 'total' => 0, 'uniques_month' => 0, 'days' => [], 'last' => null];
        try {
            $from = now()->subDays(29)->toDateString();
            $rows = DB::table(self::TABLE)->where('day', '>=', $from)->get()->keyBy(static fn ($r): string => substr((string) $r->day, 0, 10));
            $total = (int) DB::table(self::TABLE)->sum('visits');
        } catch (Throwable) {
            return $empty;
        }
        $days = [];
        $week = $month = $uniques = 0;
        for ($i = 29; $i >= 0; $i--) {
            $d = now()->subDays($i)->toDateString();
            $r = $rows->get($d);
            $v = $r ? (int) $r->visits : 0;
            $u = $r ? (int) $r->uniques : 0;
            $days[] = ['day' => $d, 'visits' => $v, 'uniques' => $u];
            $month += $v;
            $uniques += $u;
            if ($i < 7) {
                $week += $v;
            }
        }
        $last = null;
        try {
            $ts = Cache::get('nexora:demo-last-visit');
            $last = is_int($ts) ? date(DATE_ATOM, $ts) : null;
        } catch (Throwable) {
            $last = null;
        }

        return ['today' => $days[29]['visits'], 'week' => $week, 'month' => $month, 'total' => $total, 'uniques_month' => $uniques, 'days' => $days, 'last' => $last];
    }

    public static function touch(): void
    {
        try {
            Cache::forever('nexora:demo-last-visit', time());
        } catch (Throwable) {
            // ignore
        }
    }

    public static function clear(): void
    {
        try {
            DB::table(self::TABLE)->delete();
            Cache::forget('nexora:demo-last-visit');
        } catch (Throwable) {
            // ignore
        }
    }
}
